use super::{achievement_of, AchievementLogModule};
use crate::event::Event;
use crate::EqModule;
use serde_json::{json, Value};

fn feed(m: &mut AchievementLogModule, seq: i64, ts: i64, kind: &str, line: &str) {
    let mut ev = json!({ "kind": kind, "seq": seq, "ts": ts, "raw": line });
    if kind == "classUnlock" {
        ev["className"] = json!("Paladin");
    }
    m.on_event(&Event::from_json(&ev.to_string()).expect("object"), false);
}

fn rows(m: &AchievementLogModule) -> Value {
    m.snapshot()["state"].clone()
}

/// The owner's lines (2026-12-06): the race unlock files, with its time; the cursor moves past it.
#[test]
fn the_owners_race_unlock_line_files_the_achievement() {
    let mut m = AchievementLogModule::new();
    feed(&mut m, 1, 1_000, "unknown", "[Sun Dec 06 23:31:39 2026] Your faction standing with Eldritch Collective could not possibly get any better.");
    assert_eq!(rows(&m), json!([]));
    assert_eq!(m.published_seq(), Some(0), "a faction line files nothing");
    feed(
        &mut m,
        2,
        1_000,
        "unknown",
        "[Sun Dec 06 23:31:39 2026] You have completed achievement: Race Unlock - Gnome",
    );
    assert_eq!(
        rows(&m),
        json!([{ "ts": 1_000, "name": "Race Unlock - Gnome" }])
    );
    assert_eq!(m.published_seq(), Some(3));
}

/// The parser's `classUnlock` line is an achievement too, named as the game printed it.
#[test]
fn a_class_unlock_line_files_its_achievement() {
    let mut m = AchievementLogModule::new();
    feed(
        &mut m,
        1,
        500,
        "classUnlock",
        "[Sun Aug 09 10:00:00 2026] You have completed achievement: Primary Class Unlock - Paladin",
    );
    assert_eq!(
        rows(&m),
        json!([{ "ts": 500, "name": "Primary Class Unlock - Paladin" }])
    );
}

/// First sighting wins, case folded; a repeat announces nothing.
#[test]
fn a_repeat_keeps_the_first_instant() {
    let mut m = AchievementLogModule::new();
    feed(
        &mut m,
        1,
        1_000,
        "unknown",
        "[Sun Dec 06 23:31:39 2026] You have completed achievement: Eldritch Collective",
    );
    let cursor = m.published_seq();
    feed(
        &mut m,
        2,
        9_000,
        "unknown",
        "[Mon Dec 07 10:00:00 2026] You have completed achievement: eldritch collective",
    );
    assert_eq!(
        rows(&m),
        json!([{ "ts": 1_000, "name": "Eldritch Collective" }])
    );
    assert_eq!(m.published_seq(), cursor);
}

/// Another player's completion, and a chat line quoting the sentence, are not this character's.
#[test]
fn only_the_characters_own_line_counts() {
    let mut m = AchievementLogModule::new();
    feed(
        &mut m,
        1,
        1,
        "unknown",
        "[Sun Dec 06 23:31:39 2026] Soandso has completed achievement: Race Unlock - Gnome",
    );
    feed(&mut m, 2, 2, "unknown", "[Sun Dec 06 23:31:39 2026] Soandso tells the guild, 'You have completed achievement: Race Unlock - Gnome'");
    assert_eq!(rows(&m), json!([]));
    assert_eq!(
        achievement_of("You have completed achievement: Tinkering (50)"),
        Some("Tinkering (50)")
    );
}

/// A rebirth clears the ledger: the dead character's achievements are not this one's.
#[test]
fn a_rebirth_clears_the_ledger() {
    let mut m = AchievementLogModule::new();
    feed(
        &mut m,
        1,
        1,
        "unknown",
        "[Sun Jul 26 10:00:00 2026] You have completed achievement: Race Unlock - Gnome",
    );
    feed(&mut m, 2, 2, "epoch", "");
    assert_eq!(rows(&m), json!([]));
    feed(
        &mut m,
        3,
        3,
        "unknown",
        "[Sun Dec 06 23:31:39 2026] You have completed achievement: Race Unlock - Gnome",
    );
    assert_eq!(
        rows(&m),
        json!([{ "ts": 3, "name": "Race Unlock - Gnome" }])
    );
}
