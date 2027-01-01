//! YOUR OWN SWINGS AND CASTS in one segment: the counts the Combat tab's Fight tips read (W5,
//! `docs/community/plans/BASICALLY_DONE/2026-12-22-competitor-features.md`), and the per-fight record the deferred
//! Accuracy plan will compare weapons with (`2026-12-22-accuracy-procs.md`).
//!
//! Nothing here is a new reading of the log. The swing counts are re-read off your own row
//! (`SourceStat`): landed melee + slay hits, and the avoided swings `route_miss` already books by
//! outcome. The one new tally is your cast lifecycle (`You begin casting`, `Your spell fizzles!`,
//! `Your spell is interrupted.`, `You regain your concentration`), which no aggregate counted.
//!
//! THE OPENING CAST. A fight opens on the first line that attributes damage, so the nuke that
//! pulled it began casting a few seconds before the fight existed. Cast lines with no fight open
//! wait in a carry; the fight that opens within [`CARRY_MS`] of the last of them takes them. A buff
//! cast just before a pull is counted in that pull too, which is the honest cost of the rule: the
//! log does not say which cast was meant for which fight.
//!
//! THE LOG DOES NOT NAME THE HAND. A swing line never says main hand or off hand (`RoundsView`
//! says the same), so every count here is both hands together.

use crate::combat::aggregate::{Agg, SourceStat};
use crate::combat::encounter::Encounter;
use crate::combat::state::EngineState;
use crate::combat::views::swing_hits;
use crate::event::Kind;
use serde::{Deserialize, Serialize};

/// How long a cast with no fight open waits for the fight it opened, in ms. The longest common cast
/// times are under 10 s; the margin covers the travel time of the landing line.
pub const CARRY_MS: i64 = 12_000;

/// How many of your other fights make "your usual" (`usual_of`): recent enough to be the same
/// gear and level, enough to smooth one odd pull.
pub const USUAL_FIGHTS: usize = 30;

/// One line of your own cast lifecycle.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum CastLine {
    Begin,
    Fizzle,
    Interrupt,
    /// `You regain your concentration and continue your casting.`: the interrupt did not cost it.
    Resume,
}

impl CastLine {
    /// Your own cast line of this kind, or `None` for any other line (another player's cast too).
    pub fn of(kind: Kind) -> Option<CastLine> {
        Some(match kind {
            Kind::CastBegin => CastLine::Begin,
            Kind::CastFizzle => CastLine::Fizzle,
            Kind::CastInterrupted => CastLine::Interrupt,
            Kind::CastResumed => CastLine::Resume,
            _ => return None,
        })
    }
}

/// Your cast lifecycle in one segment, as the log states it.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct CastTally {
    pub begun: i64,
    pub fizzled: i64,
    pub interrupted: i64,
    pub resumed: i64,
}

impl CastTally {
    pub fn note(&mut self, line: CastLine) {
        match line {
            CastLine::Begin => self.begun += 1,
            CastLine::Fizzle => self.fizzled += 1,
            CastLine::Interrupt => self.interrupted += 1,
            CastLine::Resume => self.resumed += 1,
        }
    }

    pub fn add(&mut self, o: &CastTally) {
        self.begun += o.begun;
        self.fizzled += o.fizzled;
        self.interrupted += o.interrupted;
        self.resumed += o.resumed;
    }
}

/// Cast lines seen while no fight was open, waiting for the fight they may have opened.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct CastCarry {
    tally: CastTally,
    /// ts of the newest line in `tally`; 0 when empty.
    last_ts: i64,
}

impl CastCarry {
    fn note(&mut self, line: CastLine, ts: i64) {
        if self.last_ts == 0 || ts - self.last_ts > CARRY_MS {
            self.tally = CastTally::default();
        }
        self.tally.note(line);
        self.last_ts = ts;
    }

    /// What a fight opening at `ts` takes: the carry when its newest line is recent enough. The
    /// carry is emptied either way, so a stale one never reaches a later fight.
    pub fn take(&mut self, ts: i64) -> Option<CastTally> {
        let c = std::mem::take(self);
        (c.last_ts > 0 && ts - c.last_ts <= CARRY_MS).then_some(c.tally)
    }
}

/// Fold one of your cast lines: into the live stay, and into the open fight or the carry.
pub fn note_cast(st: &mut EngineState, line: CastLine, ts: i64) {
    st.zone_agg.casts.note(line);
    match st.fresh_encounter(ts) {
        Some(enc) => enc.agg.casts.note(line),
        None => st.cast_carry.note(line, ts),
    }
}

/// Your swings and casts in one segment, the compact record a fight's summary keeps.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OwnTally {
    /// Landed melee + slay hits plus avoided swings: every weapon swing and melee skill you tried.
    pub swings: i64,
    /// Landed melee + slay hits.
    pub hits: i64,
    /// Critical melee + slay hits.
    pub crits: i64,
    /// Avoided swings by outcome. `miss` is a plain miss; the other four are the mob's defences.
    pub miss: i64,
    pub dodge: i64,
    pub parry: i64,
    pub riposte: i64,
    pub block: i64,
    /// Landed spell + DoT hits and full resists: the resist rate's two halves, as the meter's
    /// `resistPct` counts them.
    pub spell_hits: i64,
    pub resists: i64,
    /// Casts begun, fizzled, and interrupted for good (an interrupt you recovered from is not one).
    pub casts: i64,
    pub fizzles: i64,
    pub interrupts: i64,
    /// Your own attacking time (first to last action in each fight), the uptime numerator.
    pub own_ms: i64,
}

impl OwnTally {
    pub fn of(agg: &Agg) -> OwnTally {
        let c = &agg.casts;
        let mut t = OwnTally {
            casts: c.begun,
            fizzles: c.fizzled,
            interrupts: (c.interrupted - c.resumed).max(0),
            ..OwnTally::default()
        };
        if let Some(you) = agg.out.get("you") {
            t.add_row(you);
        }
        t
    }

    fn add_row(&mut self, s: &SourceStat) {
        let cat = |name: &str| s.by_category.get(name);
        self.hits = swing_hits(s);
        self.crits = ["melee", "slay"]
            .iter()
            .map(|c| cat(c).map_or(0, |x| x.crits))
            .sum();
        // Slots in `MissType` order: miss, dodge, parry, riposte, block (absorb is a rune, no skill).
        [self.miss, self.dodge, self.parry, self.riposte, self.block] =
            [s.miss[0], s.miss[1], s.miss[2], s.miss[3], s.miss[4]];
        self.swings = self.hits + s.misses;
        self.spell_hits = cat("spell").map_or(0, |x| x.hits) + cat("dot").map_or(0, |x| x.hits);
        self.resists = s.resists;
        self.own_ms = s.clock.ms();
    }

    pub fn is_empty(&self) -> bool {
        self.swings == 0 && self.casts == 0 && self.spell_hits == 0 && self.resists == 0
    }

    fn add(&mut self, o: &OwnTally) {
        self.swings += o.swings;
        self.hits += o.hits;
        self.crits += o.crits;
        self.miss += o.miss;
        self.dodge += o.dodge;
        self.parry += o.parry;
        self.riposte += o.riposte;
        self.block += o.block;
        self.spell_hits += o.spell_hits;
        self.resists += o.resists;
        self.casts += o.casts;
        self.fizzles += o.fizzles;
        self.interrupts += o.interrupts;
        self.own_ms += o.own_ms;
    }
}

/// A fight's record: from its frozen summary when it has one, else from its aggregate.
fn tally_of(e: &Encounter) -> OwnTally {
    e.summary
        .as_ref()
        .and_then(|s| s.own)
        .unwrap_or_else(|| OwnTally::of(&e.agg))
}

/// YOUR USUAL: your newest [`USUAL_FIGHTS`] other finalized fights in which you swung or cast,
/// summed, so a rate over it weighs each swing once. What a tip compares this fight with, so "high"
/// means high for you and never a threshold presented as a game fact.
#[derive(Debug, Clone, Copy, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OwnUsual {
    pub fights: usize,
    pub total: OwnTally,
}

pub fn usual_of(st: &EngineState, except_id: &str) -> Option<OwnUsual> {
    let mut u = OwnUsual {
        fights: 0,
        total: OwnTally::default(),
    };
    let others = st.history.iter().rev().filter(|e| e.id != except_id);
    for t in others
        .map(tally_of)
        .filter(|t| !t.is_empty())
        .take(USUAL_FIGHTS)
    {
        u.fights += 1;
        u.total.add(&t);
    }
    (u.fights > 0).then_some(u)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_carry_reaches_a_fight_that_opens_soon_after() {
        let mut c = CastCarry::default();
        c.note(CastLine::Begin, 1_000);
        c.note(CastLine::Fizzle, 2_000);
        let t = c.take(2_000 + CARRY_MS).expect("recent enough");
        assert_eq!((t.begun, t.fizzled), (1, 1));
        assert!(c.take(2_000).is_none(), "taken once");
    }

    #[test]
    fn a_stale_carry_is_dropped_not_handed_on() {
        let mut c = CastCarry::default();
        c.note(CastLine::Begin, 1_000);
        assert!(c.take(1_000 + CARRY_MS + 1).is_none());
        // ...and a stale carry restarts rather than adding up across a long quiet spell.
        c.note(CastLine::Begin, 1_000);
        c.note(CastLine::Begin, 1_000 + CARRY_MS + 1);
        assert_eq!(c.take(1_000 + CARRY_MS + 2).map(|t| t.begun), Some(1));
    }

    #[test]
    fn an_interrupt_recovered_from_is_not_counted() {
        let mut agg = Agg::new();
        for l in [
            CastLine::Begin,
            CastLine::Interrupt,
            CastLine::Resume,
            CastLine::Begin,
            CastLine::Interrupt,
        ] {
            agg.casts.note(l);
        }
        let t = OwnTally::of(&agg);
        assert_eq!((t.casts, t.interrupts, t.fizzles), (2, 1, 0));
        assert!(t.swings == 0 && !t.is_empty());
    }
}
