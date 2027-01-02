//! `src/main/modules/kills.ts` plus the pure core it reuses from `src/main/log/reducers.ts`
//! (`isCountedKill`, `recordKill`) and `src/shared/kills.ts` (`killTotals`).
//!
//! The four scalars are derived, never incremented: `tiers` is the record and `kill_totals` folds
//! it after every write, so `bestTier` and `lastTs` cannot describe two different kills.
//!
//! The credit join carries `progression.ts`'s exact semantics: an experience line claims BACKWARD
//! inside `KILL_EXP_JOIN_MS`, a claim CONSUMES the line, and every death line consumes — including
//! the ones this module does not count. An unclaimed older line is replaced rather than kept: a
//! stale line handed to a later kill is a fabricated attribution.
//!
//! The tier is the zone you were standing in. `zone.unwrap_or("")` is a real answer rather than a
//! fallback: a kill folded before the first `You have entered` may not claim d0, and
//! `zone_tier("")` is `TIER_UNKNOWN` for exactly that.
//!
//! A bare zone name is not always the open world — a base-difficulty raid or personal instance
//! prints the same bare `You have entered <zone>.` line the open world does. So this module
//! remembers the creating-instance notice (yours) or the accepted invite to a group mate's instance
//! (whose creation your log never prints), and it lives here rather than in `zone_tier`, which is a
//! pure fold of a NAME shared with other readers. Four properties keep the memory honest: it is
//! EVIDENCE, not proximity (a later bare re-entry with no fresh notice still stamps d0); it
//! overrides `TIER_OPEN_WORLD` and nothing else (d1-d4 and the suffixed d0 already state an
//! instance, and `TIER_UNKNOWN` stays unknown — law 1); it expires, checked at use so nothing has
//! to sweep; and it is character-scoped, cleared by the epoch alongside the KillMap.

use crate::event::{Event, Kind};
use crate::jsfn::{starts_with_you_word, zone_id_key, zone_tier, TIER_OPEN_WORLD, TIER_UNKNOWN};
use crate::jsmap::JsMap;
use crate::knowledge::Knowledge;
use crate::message_overlay::message_text_of;
use crate::modules::crawl_kills::{invite_of, EVIDENCE_MS};
use crate::modules::kills_alias::also_counts_for;
use crate::modules::kills_leaving::leaving_boss;
use crate::modules::met::SharedMet;
use crate::EqModule;
use eqlog::names::{id_key, id_key_ref, is_player_shaped_name};
use serde::Serialize;
use serde_json::{json, Value};
use std::collections::{HashMap, HashSet};
use std::sync::Arc;

/// `shared/kills.ts KILLS_SHAPE_VERSION`.
const KILLS_SHAPE_VERSION: i64 = 5;

/// `shared/kills.ts KILL_EXP_JOIN_MS` — how far back a kill line may reach for the exp line that
/// credits it. Measured at 0–1 s; 2.5 s is slack over the observed spread, not a hunt.
const KILL_EXP_JOIN_MS: i64 = 2500;

/// How long a remembered creating-instance notice keeps answering for its zone.
///
/// Seven days is the weekly lockout period — the longest span over which the answer could still
/// matter. It is a bound on a memory, not a measurement: the game states nothing about when an
/// instance dies. Generous in the direction that costs least, since an expired notice just returns
/// the kill to the open world.
const INSTANCE_NOTICE_TTL_MS: i64 = 7 * 24 * 60 * 60 * 1000;

#[derive(Debug, Clone, Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct KillTierRun {
    count: i64,
    first_ts: i64,
    last_ts: i64,
    credited: i64,
    last_credited_ts: i64,
}

#[derive(Debug, Clone, Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct KillInfo {
    count: i64,
    best_tier: i64,
    first_ts: i64,
    last_ts: i64,
    credited: i64,
    display: String,
    tiers: JsMap<KillTierRun>,
    /// Kills per zone the player stood in, as the zone line printed it (tiers apart; owner,
    /// 2026-11-28: a page titled with its zone rates its loot over that zone's kills). A kill before
    /// the log's first zone line is in no zone. Served only when a kill had one (`shared/kills.ts`).
    #[serde(default, skip_serializing_if = "JsMap::is_empty")]
    zones: JsMap<i64>,
}

#[derive(Default, serde::Serialize, serde::Deserialize)]
pub struct KillsModule {
    kills: JsMap<KillInfo>,
    zone: Option<String>,
    seq: i64,
    /// The experience line the next kill line may claim — the timestamp is all this module needs.
    pending_exp_ts: Option<i64>,
    /// The instance memory — `zoneIdKey` of a zone seen to have an instance created, against the
    /// timestamp of the most recent such notice.
    ///
    /// A plain `HashMap` rather than a [`JsMap`]: nothing publishes it, so no iteration order of it
    /// is observable. The ordered map is only right where a `values()` walk reaches a snapshot.
    instances: HashMap<String, i64>,
    /// Invites into a group mate's instance waiting for the zone line accepting prints, with their
    /// times. Only that line proves the invite was taken.
    #[serde(default)]
    invites: Vec<(i64, String)>,
    /// The announce cursor — see [`crate::announce`]. Only a recorded kill and a rebirth change the
    /// KillMap, which is the whole of `snapshot()`; the other four arms mutate state nobody reads.
    announce: crate::announce::Announce,
    /// Player-shaped names a pet line spoke for (claim, pet say, ally leader): a pet, never a mob.
    pets: HashSet<String>,
    /// The mob catalog, for a one-word killer that is a mob all the same (`Terror`). Production
    /// only: replay and parity install none, so there a one-word victim dying to a mob is refused.
    #[serde(skip)]
    knowledge: Option<Arc<dyn Knowledge>>,
    /// Where each counted kill is handed to `met` (`met.rs`); none in a fold without that module.
    #[serde(skip)]
    met: Option<SharedMet>,
}

impl KillsModule {
    pub fn new() -> Self {
        Self::default()
    }

    /// A kills module that hands each counted kill to `met`.
    pub fn sharing(met: SharedMet) -> Self {
        Self {
            met: Some(met),
            ..Self::default()
        }
    }

    /// Hand `met` the kill just recorded under `key`; `first` is its spelling when the key is new.
    fn hand_to_met(&self, key: &str, first: Option<&str>) {
        if let (Some(met), Some(info)) = (&self.met, self.kills.get(key)) {
            met.borrow_mut().note_kill(key, first, info);
        }
    }

    /// The experience line this kill line claims, if any. Claiming CONSUMES it.
    fn take_exp(&mut self, ts: i64) -> bool {
        match self.pending_exp_ts.take() {
            Some(at) => ts >= at && ts - at <= KILL_EXP_JOIN_MS,
            None => false,
        }
    }

    /// A player or a pet died: the same rule the gaps module files players by, plus the pets the
    /// log named. Your own blow (`bySelf`) is always a kill.
    fn is_friendly_death(&self, ev: &Event) -> bool {
        let Some(name) = ev.str("name").filter(|_| !ev.bool("bySelf")) else {
            return false;
        };
        let known_mob = |k: &str| self.knowledge.as_ref().is_some_and(|kn| kn.known_mob(k));
        // A charmed named mob answers `/pet leader` too, and is a mob again once the charm breaks.
        let pet = self.pets.contains(id_key_ref(name).as_ref()) && !known_mob(name);
        is_player_death(name, ev.str("killer"), known_mob) || pet
    }

    /// An instance of `zone` was entered or created at `ts`. A max, not an assignment: a replay is
    /// chronological, but a fold must not depend on it, and a late older notice must not un-refresh
    /// the entry.
    fn remember_instance(&mut self, zone: &str, ts: i64) {
        let at = self.instances.entry(zone_id_key(zone)).or_insert(ts);
        *at = (*at).max(ts);
    }

    /// The zone line an invite named: you took it. Only a bare line is worth remembering, since any
    /// other already states its instance's difficulty.
    fn take_invite(&mut self, ts: i64) {
        let line = self.zone.clone().unwrap_or_default();
        self.invites.retain(|(at, _)| ts - at <= EVIDENCE_MS);
        let Some(i) = self.invites.iter().rposition(|(_, zone)| *zone == line) else {
            return;
        };
        self.invites.remove(i);
        if zone_tier(&line).1 == TIER_OPEN_WORLD {
            self.remember_instance(&line, ts);
        }
    }

    /// A line with no kind of its own here: an invite into an instance, or a boss's parting shout.
    fn on_text(&mut self, ts: i64, text: &str) {
        if let Some(line) = invite_of(text) {
            self.invites.push((ts, line));
            return;
        }
        if let Some(boss) = leaving_boss(text, self.zone.as_deref().unwrap_or("")) {
            self.file_kill(boss, ts, true);
        }
    }

    /// Is there a live creating-instance notice for this zone at `ts`?
    ///
    /// Reading rather than consuming, unlike [`Self::take_exp`] beside it: an experience line
    /// credits exactly one kill, while one instance holds a whole evening's clear. The window has
    /// the same shape as the credit join's, so a notice can never reach a kill that preceded it.
    fn inside_a_remembered_instance(&self, zone: &str, ts: i64) -> bool {
        match self.instances.get(&zone_id_key(zone)) {
            Some(&at) => ts >= at && ts - at <= INSTANCE_NOTICE_TTL_MS,
            None => false,
        }
    }

    /// Count the kill just recorded under `key` in the zone the player stands in; a kill before
    /// the first zone line is in none.
    fn count_in_zone(&mut self, key: &str) {
        let Some(zone) = self.zone.as_deref().filter(|z| !z.is_empty()) else {
            return;
        };
        if let Some(info) = self.kills.get_mut(key) {
            *info.zones.get_or_insert_with(zone, || 0) += 1;
        }
    }

    /// Count one kill of `name` in the zone the player stands in.
    fn file_kill(&mut self, name: &str, ts: i64, credited: bool) {
        let zone = self.zone.as_deref().unwrap_or("");
        let mut tier = zone_tier(zone).1;
        // The narrow override — see the header. Only this one answer moves.
        if tier == TIER_OPEN_WORLD && self.inside_a_remembered_instance(zone, ts) {
            tier = 0;
        }
        // Key by the canonical lowercase name so the two casings EQ emits for one mob fold into a
        // single entry; keep the raw name for display.
        let key = id_key(name);
        let first = !self.kills.contains_key(&key);
        record_kill(&mut self.kills, &key, name, tier, ts, credited);
        self.count_in_zone(&key);
        self.hand_to_met(&key, first.then_some(name));
        self.announce.changed(self.seq);
    }
}

/// `shared/kills.ts killTotals` — the five scalars, folded from the per-tier runs.
///
/// `bestTier` seeds at the floor of the key ordering, not at 0: a record whose only runs are
/// open-world has no difficulty to report, and seeding 0 would claim a base-instance clear it never
/// made. Iteration order cannot move any of these (a max, a min, two sums).
fn kill_totals(tiers: &JsMap<KillTierRun>) -> (i64, i64, i64, i64, i64) {
    let mut count = 0;
    let mut best_tier = TIER_UNKNOWN;
    let mut first_ts = 0;
    let mut last_ts = 0;
    let mut credited = 0;
    for (key, run) in tiers.iter() {
        if run.count <= 0 {
            continue;
        }
        count += run.count;
        best_tier = best_tier.max(key.parse::<i64>().unwrap_or(0));
        first_ts = if first_ts != 0 {
            first_ts.min(run.first_ts)
        } else {
            run.first_ts
        };
        last_ts = last_ts.max(run.last_ts);
        credited += run.credited;
    }
    (count, best_tier, first_ts, last_ts, credited)
}

/// `main/log/reducers.ts recordKill`, in place.
fn record_kill(
    kills: &mut JsMap<KillInfo>,
    key: &str,
    display: &str,
    tier: i64,
    ts: i64,
    credited: bool,
) {
    if !kills.contains_key(key) {
        kills.insert(
            key.to_string(),
            KillInfo {
                count: 0,
                best_tier: 0,
                first_ts: 0,
                last_ts: 0,
                credited: 0,
                display: display.to_string(),
                tiers: JsMap::new(),
                zones: JsMap::new(),
            },
        );
    }
    let k = kills.get_mut(key).expect("just inserted");
    let tier_key = tier.to_string();
    if !k.tiers.contains_key(&tier_key) {
        k.tiers.insert(
            tier_key.clone(),
            KillTierRun {
                count: 0,
                first_ts: ts,
                last_ts: ts,
                credited: 0,
                last_credited_ts: 0,
            },
        );
    }
    let run = k.tiers.get_mut(&tier_key).expect("just inserted");
    run.count += 1;
    run.first_ts = run.first_ts.min(ts);
    run.last_ts = run.last_ts.max(ts);
    if credited {
        run.credited += 1;
        // A max, not an assignment: a replay is chronological, but a fold must not depend on it.
        run.last_credited_ts = run.last_credited_ts.max(ts);
    }
    let (count, best_tier, first_ts, last_ts, cred) = kill_totals(&k.tiers);
    k.count = count;
    k.best_tier = best_tier;
    k.first_ts = first_ts;
    k.last_ts = last_ts;
    k.credited = cred;
}

impl EqModule for KillsModule {
    crate::persist_state!(keep: [knowledge, met], shared: []);

    fn id(&self) -> &'static str {
        "kills"
    }

    fn reset(&mut self) {
        self.kills.clear();
        self.zone = None;
        self.seq = 0;
        self.pending_exp_ts = None;
        self.instances.clear();
        self.invites.clear();
        self.announce.reset();
        self.pets.clear();
    }

    fn on_event(&mut self, ev: &Event, _live: bool) {
        self.seq = ev.seq();
        match ev.kind_of() {
            Kind::Epoch => {
                // Character rebirth: the KillMap belongs to the dead character, and so do the
                // instances it stood in — a notice names a player, and that player is gone.
                self.kills.clear();
                self.pending_exp_ts = None;
                self.instances.clear();
                self.invites.clear();
                self.pets.clear();
                self.announce.changed(self.seq);
                return;
            }
            Kind::Zone => {
                self.zone = ev.str("zone").map(str::to_string);
                self.take_invite(ev.ts());
                return;
            }
            Kind::InstanceCreate => {
                if let Some(zone) = ev.str("zone") {
                    self.remember_instance(zone, ev.ts());
                }
                return;
            }
            Kind::ExpGain => {
                self.pending_exp_ts = Some(ev.ts());
                return;
            }
            Kind::PetClaim | Kind::PetSay | Kind::AllyPetLeader => {
                let pet = ev.str("name").or_else(|| ev.str("pet"));
                // An article-led name (a charmed `a gnoll`) is every other `a gnoll` too.
                if let Some(pet) = pet.filter(|p| is_player_shaped_name(p)) {
                    self.pets.insert(id_key(pet));
                }
                return;
            }
            Kind::Death => {}
            _ => {
                self.on_text(ev.ts(), message_text_of(ev.raw()));
                return;
            }
        }
        // Consumed BEFORE the counted filter, as progression.ts does: the line belongs to the kill
        // it precedes whoever landed the blow, and leaving it pending would hand your experience to
        // the next mob that dies near you.
        let credited = self.take_exp(ev.ts());
        if !is_counted_kill(ev) || self.is_friendly_death(ev) {
            return;
        }
        let name = ev.str("name").unwrap_or_default();
        self.file_kill(name, ev.ts(), credited);
        if let Some(target) = also_counts_for(name, self.zone.as_deref().unwrap_or("")) {
            self.file_kill(target, ev.ts(), credited);
        }
    }

    /// Moves on a counted kill, or a rebirth. See the `announce` field.
    fn published_seq(&self) -> Option<i64> {
        Some(self.announce.cursor())
    }

    fn snapshot(&self) -> Value {
        json!({
            "seq": self.seq,
            "state": { "v": KILLS_SHAPE_VERSION, "mobs": self.kills }
        })
    }

    fn install_knowledge(&mut self, k: &Arc<dyn Knowledge>) {
        self.knowledge = Some(Arc::clone(k));
    }
}

/// `main/log/reducers.ts isCountedKill` — self-slain always counts; slain-by counts only when the
/// killer isn't you.
fn is_counted_kill(ev: &Event) -> bool {
    if ev.bool("bySelf") {
        return true;
    }
    match ev.str("killer") {
        // An empty killer string is falsy in the TS and does not disqualify.
        Some(killer) if !killer.is_empty() => !starts_with_you_word(killer),
        _ => true,
    }
}

/// A player (or a player's pet) dying to a mob: a player-shaped victim the catalog does not name a
/// mob (`concard.rs con_card_is_player`), and a killer that is not player-shaped or that
/// `known_mob` names a mob anyway (`Terror`). Kills and gaps share it.
pub fn is_player_death(
    victim: &str,
    killer: Option<&str>,
    known_mob: impl Fn(&str) -> bool,
) -> bool {
    let killer_is_mob = killer.is_some_and(|k| !is_player_shaped_name(k) || known_mob(k));
    is_player_shaped_name(victim) && !known_mob(victim) && killer_is_mob
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::knowledge::{Answer, Miss, OwnLoot};

    /// A catalog that knows two one-word mobs and nothing else.
    struct Catalog;

    impl Knowledge for Catalog {
        fn item(&self, _name: &str) -> Answer {
            unreachable!("kills asks the catalog only")
        }
        fn identity_keys(&self, mob: &str) -> Vec<String> {
            vec![id_key(mob)]
        }
        fn mob(&self, _name: &str, _loot: &dyn OwnLoot) -> Answer {
            unreachable!("kills asks the catalog only")
        }
        fn known_mob(&self, name: &str) -> bool {
            matches!(id_key(name).as_str(), "trakanon" | "terror")
        }
        fn take_misses(&self) -> Vec<Miss> {
            Vec::new()
        }
    }

    fn fold(lines: &[&str]) -> Value {
        fold_with(KillsModule::new(), lines)
    }

    fn fold_with(mut m: KillsModule, lines: &[&str]) -> Value {
        for line in lines {
            m.on_event(&Event::from_json(line).expect("a JSON event"), false);
        }
        m.snapshot()["state"]["mobs"].clone()
    }

    fn fold_knowing(lines: &[&str]) -> Vec<String> {
        let mut m = KillsModule::new();
        m.install_knowledge(&(Arc::new(Catalog) as Arc<dyn Knowledge>));
        let mobs = fold_with(m, lines);
        mobs.as_object().expect("mobs").keys().cloned().collect()
    }

    /// A one-word named mob is a mob whoever kills it, and a pet line it spoke while charmed does
    /// not make it a pet for good.
    #[test]
    fn a_catalog_mob_dying_to_a_mob_or_after_a_pet_line_is_a_kill() {
        let keys = fold_knowing(&[
            r#"{"kind":"death","seq":1,"ts":1000,"raw":"d","name":"Trakanon","bySelf":false,"killer":"a goblin sentry"}"#,
            r#"{"kind":"allyPetLeader","seq":2,"ts":2000,"raw":"l","pet":"Terror","owner":"Malkil"}"#,
            r#"{"kind":"death","seq":3,"ts":3000,"raw":"d","name":"Terror","bySelf":false,"killer":"Rykkerr"}"#,
        ]);
        assert_eq!(keys, ["terror", "trakanon"]);
    }

    /// The catalog's one-word mob killing a player-shaped name the catalog lacks: a player died.
    /// Without the catalog `Terror` reads as a player and the death counts.
    #[test]
    fn a_player_slain_by_a_catalog_mob_is_not_a_kill() {
        let line = r#"{"kind":"death","seq":1,"ts":1000,"raw":"d","name":"Rykkerr","bySelf":false,"killer":"Terror"}"#;
        assert!(fold_knowing(&[line]).is_empty());
        assert!(fold(&[line]).get("rykkerr").is_some());
    }

    /// A pet named by the dead character is no pet of the next one.
    #[test]
    fn the_epoch_forgets_the_pets() {
        let mobs = fold(&[
            r#"{"kind":"petClaim","seq":1,"ts":1000,"raw":"p","name":"Gobekn","via":"leader"}"#,
            r#"{"kind":"epoch","seq":2,"ts":2000,"raw":"e"}"#,
            r#"{"kind":"death","seq":3,"ts":3000,"raw":"d","name":"Gobekn","bySelf":false,"killer":"Rykkerr"}"#,
        ]);
        let keys: Vec<&String> = mobs.as_object().expect("mobs").keys().collect();
        assert_eq!(keys, ["gobekn"], "{mobs}");
    }

    /// The tiers a Plane of Sky kill at `kill_ts` files under, after an invite at 1,000 ms and the
    /// zone line at `zone_ts`.
    fn sky_tiers(invite_zone: &str, zone_ts: i64, kill_ts: i64) -> Vec<String> {
        let mobs = fold(&[
            &format!(
                r#"{{"kind":"unknown","seq":1,"ts":1000,"raw":"[Mon Dec 14 19:52:37 2026] Malkil has asked you to join the instance: {invite_zone}.        Would you like to join? Accepting will incur you a charge or replay timer."}}"#
            ),
            &format!(
                r#"{{"kind":"zone","seq":2,"ts":{zone_ts},"raw":"z","zone":"The Plane of Sky"}}"#
            ),
            &format!(
                r#"{{"kind":"death","seq":3,"ts":{kill_ts},"raw":"d","name":"Keeper of Souls","bySelf":true}}"#
            ),
        ]);
        let tiers = mobs["keeper of souls"]["tiers"].as_object().expect("tiers");
        tiers.keys().cloned().collect()
    }

    /// A group mate's base-difficulty instance prints the open world's zone line and no creation, so
    /// the invite is what says the kill was in one.
    #[test]
    fn a_kill_in_a_group_mates_normal_instance_is_not_an_open_world_kill() {
        assert_eq!(
            sky_tiers("The Plane of Sky 0 (Normal)", 31_000, 60_000),
            ["0"]
        );
        // Another zone's invite, and one left unanswered past its window, say nothing.
        assert_eq!(
            sky_tiers("Kedge Keep - Group 0 (Normal)", 31_000, 60_000),
            ["-1"]
        );
        let late = 1_000 + EVIDENCE_MS + 1;
        assert_eq!(
            sky_tiers("The Plane of Sky 0 (Normal)", late, late + 1),
            ["-1"]
        );
    }

    /// Owner, 2026-11-28: one name killed in two zones keeps each zone's count, tiers apart as the
    /// zone line printed them; a kill before the first zone line counts in no zone.
    #[test]
    fn each_kill_counts_in_the_zone_it_was_made_in() {
        let mobs = fold(&[
            r#"{"kind":"death","seq":1,"ts":1000,"raw":"d","name":"a kobold","bySelf":true}"#,
            r#"{"kind":"zone","seq":2,"ts":2000,"raw":"z","zone":"The Warrens"}"#,
            r#"{"kind":"death","seq":3,"ts":3000,"raw":"d","name":"a kobold","bySelf":true}"#,
            r#"{"kind":"zone","seq":4,"ts":4000,"raw":"z","zone":"The Rathe Mountains"}"#,
            r#"{"kind":"death","seq":5,"ts":5000,"raw":"d","name":"A kobold","bySelf":true}"#,
            r#"{"kind":"death","seq":6,"ts":6000,"raw":"d","name":"a kobold","bySelf":true}"#,
            r#"{"kind":"death","seq":7,"ts":7000,"raw":"d","name":"a gnoll","bySelf":true}"#,
        ]);
        assert_eq!(mobs["a kobold"]["count"], 4);
        assert_eq!(
            mobs["a kobold"]["zones"],
            json!({ "The Warrens": 1, "The Rathe Mountains": 2 })
        );
        let early =
            fold(&[r#"{"kind":"death","seq":1,"ts":1000,"raw":"d","name":"a rat","bySelf":true}"#]);
        assert!(
            early["a rat"].get("zones").is_none(),
            "no zone yet: none is served"
        );
    }

    /// No catalog here: `Gobekn` slain by `Terror` is refused by the pet set alone.
    #[test]
    fn a_player_or_your_pet_dying_is_not_a_kill() {
        let mobs = fold(&[
            r#"{"kind":"petClaim","seq":1,"ts":1000,"raw":"p","name":"Gobekn","via":"leader"}"#,
            r#"{"kind":"death","seq":2,"ts":2000,"raw":"d","name":"Gonekn","bySelf":false,"killer":"a gnoll"}"#,
            r#"{"kind":"death","seq":3,"ts":3000,"raw":"d","name":"Gobekn","bySelf":false,"killer":"Terror"}"#,
            r#"{"kind":"death","seq":4,"ts":4000,"raw":"d","name":"a gnoll","bySelf":false,"killer":"Gobekn"}"#,
            r#"{"kind":"death","seq":5,"ts":5000,"raw":"d","name":"Fippy","bySelf":true}"#,
        ]);
        let keys: Vec<&String> = mobs.as_object().expect("mobs").keys().collect();
        assert_eq!(keys, ["a gnoll", "fippy"], "{mobs}");
    }
}
