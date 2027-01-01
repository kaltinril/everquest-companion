//! Two live pets with one name: yours and a group mate's (owner, 2026-12-22, Q23 "sure"; bug test
//! row 14 of `plans/BASICALLY_DONE/2026-12-22-competitor-features.md`; `combat/pettwin.rs`).
//!
//! Every line here has the shape of a real line in the owner's logs: the Master tell (the
//! `told you, 'Attacking ... Master.'` lines of `tests/fixtures/`), Malkil's Xabantik naming its
//! leader on 2026-11-19 (`ally_pet_reused_name.rs`), a slash, a death. The two pets alive at once
//! is composed from those shapes: no log in the repo has the case.

use eqlog::event::Ev;
use eqlog::{Clock, Parser, Tz};
use fold::combat::{CombatEngine, SnapshotOpts};
use fold::event::Event;
use serde_json::Value;

/// Folded as the live tail does.
fn fold(lines: &[&str]) -> Value {
    let parser = Parser::new(
        Clock::new(Tz::get("America/Los_Angeles").unwrap()),
        None,
        Some("Primitive".to_string()),
    );
    let mut engine = CombatEngine::new();
    engine.set_player_name("Primitive");
    let mut now = 0;
    for (seq, raw) in lines.iter().enumerate() {
        let mut ev = Ev::new();
        assert!(parser.parse_event(raw, seq as i64, &mut ev), "{raw}");
        let ev = Event::from_json(ev.finish()).expect("a JSON object");
        now = ev.ts();
        engine.on_event(&ev, true, None);
    }
    let opts = SnapshotOpts {
        selected_id: Some("zone".to_string()),
        ..SnapshotOpts::full()
    };
    engine.snapshot(now, &opts, None)
}

/// (kind, name, total) of every damage row in the stay you are in.
fn rows(snap: &Value) -> Vec<(String, String, i64)> {
    let entities = snap["selected"]["entities"].as_array().expect("entities");
    let cell = |r: &Value, k: &str| r[k].as_str().unwrap().to_string();
    (entities.iter())
        .map(|r| {
            (
                cell(r, "kind"),
                cell(r, "name"),
                r["total"].as_i64().unwrap(),
            )
        })
        .collect()
}

fn row(kind: &str, name: &str, total: i64) -> (String, String, i64) {
    (kind.to_string(), name.to_string(), total)
}

/// Your live pets' names, as the Pets tab reads them.
fn own_pets(snap: &Value) -> Vec<String> {
    (snap["ownPets"].as_array().into_iter().flatten())
        .map(|p| p["name"].as_str().unwrap().to_string())
        .collect()
}

const ENTER: &str = "[Thu Nov 19 23:00:00 2026] You have entered The Ruins of Old Paineel.";
const MY_TELL: &str =
    "[Thu Nov 19 23:00:02 2026] Xabantik told you, 'Attacking a rock golem Master.'";
const HIT_100: &str =
    "[Thu Nov 19 23:00:05 2026] Xabantik slashes a rock golem for 100 points of damage.";
const THEIR_LEADER: &str = "[Thu Nov 19 23:00:06 2026] Xabantik says, 'My leader is Malkil.'";
const HIT_300: &str =
    "[Thu Nov 19 23:00:08 2026] Xabantik slashes a rock golem for 300 points of damage.";
const MINE: &str = "[Thu Nov 19 23:00:09 2026] You slash a rock golem for 50 points of damage.";
const ONE_DIES: &str = "[Thu Nov 19 23:00:10 2026] Xabantik has been slain by a rock golem!";
const HIT_40: &str =
    "[Thu Nov 19 23:00:12 2026] Xabantik slashes a rock golem for 40 points of damage.";
const HIT_25: &str =
    "[Thu Nov 19 23:00:16 2026] Xabantik slashes a rock golem for 25 points of damage.";

const SHARED: &str = "Pet (Xabantik) - yours or Malkil's";
const SHARED_LEFT: &str = "Pet (Xabantik) - yours or Malkil's (one died)";

/// Both alive: what came before the group mate's pet named its leader stays yours, what came after
/// is one of the two and books on neither.
#[test]
fn a_group_mates_live_pet_with_your_pets_name_is_not_taken_for_yours() {
    let snap = fold(&[ENTER, MY_TELL, HIT_100, THEIR_LEADER, HIT_300, MINE]);
    let rows = rows(&snap);
    assert!(rows.contains(&row("pet", "Xabantik", 100)), "{rows:?}");
    assert!(rows.contains(&row("other", SHARED, 300)), "{rows:?}");
    assert!(rows.iter().all(|r| r.0 != "allyPet"), "{rows:?}");
    assert_eq!(own_pets(&snap), vec!["Xabantik"], "your pet is still yours");
}

/// One of the two dies: your claim stays, and the lines after the death are the survivor's, whose
/// owner the log has not said yet.
#[test]
fn a_death_of_the_name_does_not_end_your_claim() {
    let snap = fold(&[
        ENTER,
        MY_TELL,
        HIT_100,
        THEIR_LEADER,
        HIT_300,
        ONE_DIES,
        HIT_40,
    ]);
    let rows = rows(&snap);
    assert_eq!(own_pets(&snap), vec!["Xabantik"]);
    assert!(rows.contains(&row("pet", "Xabantik", 100)), "{rows:?}");
    assert!(rows.contains(&row("other", SHARED, 300)), "{rows:?}");
    assert!(rows.contains(&row("other", SHARED_LEFT, 40)), "{rows:?}");
}

/// Your pet's Master tell after the death: the one that died was theirs. The survivor's lines since
/// the death move to your pet, and the name is yours alone again.
#[test]
fn your_tell_after_the_death_says_the_survivor_is_yours() {
    let tell = "[Thu Nov 19 23:00:15 2026] Xabantik told you, 'Attacking a rock golem Master.'";
    let snap = fold(&[
        ENTER,
        MY_TELL,
        HIT_100,
        THEIR_LEADER,
        HIT_300,
        ONE_DIES,
        HIT_40,
        tell,
        HIT_25,
    ]);
    let rows = rows(&snap);
    assert_eq!(own_pets(&snap), vec!["Xabantik"]);
    assert!(rows.contains(&row("pet", "Xabantik", 165)), "{rows:?}");
    assert!(rows.contains(&row("other", SHARED, 300)), "{rows:?}");
    assert!(rows.iter().all(|r| r.1 != SHARED_LEFT), "{rows:?}");
}

/// Their leader line after the death: the one that died was yours. Your claim ends, and the
/// survivor's lines since the death are the group mate's pet's.
#[test]
fn their_leader_line_after_the_death_says_the_survivor_is_theirs() {
    let again = "[Thu Nov 19 23:00:15 2026] Xabantik says, 'My leader is Malkil.'";
    let snap = fold(&[
        ENTER,
        MY_TELL,
        HIT_100,
        THEIR_LEADER,
        HIT_300,
        ONE_DIES,
        HIT_40,
        again,
        HIT_25,
    ]);
    let rows = rows(&snap);
    assert!(own_pets(&snap).is_empty(), "{:?}", snap["ownPets"]);
    assert!(rows.contains(&row("pet", "Xabantik", 100)), "{rows:?}");
    assert!(rows.contains(&row("other", SHARED, 300)), "{rows:?}");
    assert!(
        rows.contains(&row("allyPet", "Pet (Xabantik) - Malkil", 65)),
        "{rows:?}"
    );
}

/// A second death line: neither is alive, your pet is gone, and what the survivor did stays
/// "yours or Malkil's".
#[test]
fn a_second_death_ends_both() {
    let second = "[Thu Nov 19 23:00:20 2026] Xabantik has been slain by a rock golem!";
    let snap = fold(&[
        ENTER,
        MY_TELL,
        HIT_100,
        THEIR_LEADER,
        HIT_300,
        ONE_DIES,
        HIT_40,
        second,
    ]);
    let rows = rows(&snap);
    assert!(own_pets(&snap).is_empty(), "{:?}", snap["ownPets"]);
    assert!(rows.contains(&row("other", SHARED_LEFT, 40)), "{rows:?}");
}

/// Without a twin nothing changes: your pet's death still ends your claim.
#[test]
fn a_lone_pets_death_still_ends_your_claim() {
    let snap = fold(&[ENTER, MY_TELL, HIT_100, ONE_DIES]);
    assert!(own_pets(&snap).is_empty(), "{:?}", snap["ownPets"]);
}

/// The pet nudge (`combat/petnudge.rs`) is answered by YOUR claim only: a group mate's pet naming
/// its leader while your summon is waiting leaves the nudge up. The summon line is the p2
/// fixture's (`tests/fixtures/p2-pet-arc-bound.log`, 12:35:43).
#[test]
fn a_twins_leader_line_does_not_answer_the_pet_nudge() {
    let summon = "[Thu Nov 19 23:00:07 2026] You begin casting Kintaz's Animation.";
    let snap = fold(&[ENTER, MY_TELL, HIT_100, summon, THEIR_LEADER]);
    assert!(snap.get("petNudge").is_none(), "inside the grace: {snap}");
    // The same lines, read 11 s after the summon: past the grace, so the nudge is up.
    let later = "[Thu Nov 19 23:00:18 2026] You slash a rock golem for 50 points of damage.";
    let snap = fold(&[ENTER, MY_TELL, HIT_100, summon, THEIR_LEADER, later]);
    assert!(snap.get("petNudge").is_some(), "{:?}", snap.get("petNudge"));
}

/// A mob you never fought kills your summoned pet: with no hostile of its name alive, the dead one
/// is your pet, and it leaves the Pets tab.
#[test]
fn a_summoned_pet_killed_by_an_unfought_mob_is_gone() {
    let snap = fold(&[
        ENTER,
        MY_TELL,
        "[Thu Nov 19 23:00:10 2026] Xabantik has been slain by a gnoll shaman!",
    ]);
    assert!(own_pets(&snap).is_empty(), "{:?}", snap["ownPets"]);
}
