//! The Veeshan's Peak raid target "Drolvarg Looters" (owner, 2026-12-13: "i killed that 7th boss with
//! malkil but it's not reflecting in the app"). `tests/fixtures/vp-drolvarg-looters.log` is the owner's
//! run of 2026-12-13 00:35 to 00:53 cut to the lines that matter, every player renamed (`Primitive` is
//! you; `Fennick`, `Orsolo`, `Tamrel` the group): Commander Grimsnarl with three of the five drolvarg
//! names as his adds, Venril Sathir's parting shout, then the pack of five and its two pets, the chest
//! and the achievement. No line names "Drolvarg Looters"; the kills module files it at the Scoundrel's
//! death, at the instance's tier (owner, 2027-01-01: the Scoundrel is the only one that has to die).
//!
//! `vp-scoundrel-kills.log` is made up: all five down, the Scoundrel alone (with a pet, then uncredited),
//! the Scoundrel outside the Peak, and its pet alone. `vp-scoundrel-kills.expected.json` is what it folds
//! to; `tests/logArchiveRefold.test.mts` takes the same file as an archive's second reading. Write it
//! again with `EQC_WRITE_LOOTERS_FIXTURE=1`.

use eqlog::event::Ev;
use eqlog::{Clock, Parser, Tz};
use fold::event::Event;
use fold::modules::kills::KillsModule;
use fold::EqModule;
use serde_json::{json, Value};
use std::path::PathBuf;

const ZONE_LINE: &str = "You have entered Veeshan's Peak - Group 2 (Adaptive).";

fn fixture_path(name: &str) -> PathBuf {
    PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("../../../tests/fixtures")
        .join(name)
}

fn fixture() -> String {
    std::fs::read_to_string(fixture_path("vp-drolvarg-looters.log")).expect("the fixture log")
}

fn fold_kills(text: &str) -> Value {
    fold_state(text)["mobs"].clone()
}

fn fold_state(text: &str) -> Value {
    let parser = Parser::new(
        Clock::new(Tz::get("America/Los_Angeles").unwrap()),
        None,
        Some("Primitive".to_string()),
    );
    let mut m = KillsModule::new();
    for (seq, raw) in text.lines().enumerate() {
        let mut ev = Ev::new();
        if parser.parse_event(raw, seq as i64, &mut ev) {
            m.on_event(
                &Event::from_json(ev.finish()).expect("a JSON object"),
                false,
            );
        }
    }
    m.snapshot()["state"].clone()
}

#[test]
fn each_scoundrel_death_in_the_peak_is_one_kill_of_the_looters() {
    let text = std::fs::read_to_string(fixture_path("vp-scoundrel-kills.log")).expect("the log");
    let state = fold_state(&text);
    let looters = &state["mobs"]["drolvarg looters"];
    assert_eq!(looters["count"], 3, "three in the Peak: {looters}");
    assert_eq!(looters["credited"], 2, "the third printed no experience");
    assert_eq!(looters["tiers"]["1"]["count"], 1);
    assert_eq!(looters["tiers"]["2"]["count"], 2);
    assert_eq!(
        looters["zones"],
        json!({ "Veeshan's Peak - Group 2 (Adaptive)": 2, "Veeshan's Peak - Group 1 (Awakened)": 1 })
    );
    let scoundrel = &state["mobs"]["drolvarg scoundrel"];
    assert_eq!(scoundrel["count"], 4, "its own kills, Karnor's Castle too");
    let path = fixture_path("vp-scoundrel-kills.expected.json");
    if std::env::var_os("EQC_WRITE_LOOTERS_FIXTURE").is_some() {
        let text = serde_json::to_string_pretty(&state).expect("json") + "\n";
        std::fs::write(&path, text).expect("written");
    }
    let want: Value =
        serde_json::from_str(&std::fs::read_to_string(&path).expect("expected")).expect("json");
    assert_eq!(state, want);
}

#[test]
fn all_five_down_is_one_credited_kill_in_the_peak_at_the_scoundrels_death() {
    let text = fixture();
    assert!(text.contains(ZONE_LINE));
    let mobs = fold_kills(&text);
    let pack = &mobs["drolvarg looters"];
    assert_eq!(pack["display"], "Drolvarg Looters");
    assert_eq!(pack["count"], 1, "one kill, not five: {pack}");
    assert_eq!(pack["credited"], 1);
    assert_eq!(pack["bestTier"], 2, "Group 2 (Adaptive)");
    assert_eq!(
        pack["zones"],
        json!({ "Veeshan's Peak - Group 2 (Adaptive)": 1 })
    );
    let scoundrel = &mobs["drolvarg scoundrel"];
    assert_eq!(
        pack["lastTs"], scoundrel["lastTs"],
        "filed at the Scoundrel's death, 00:53:33"
    );
    // Grimsnarl's adds and the other four are kills of their own; the pets are other names.
    assert_eq!(mobs["drolvarg mender"]["count"], 2);
    assert_eq!(mobs["drolvarg tracker"]["count"], 1);
    assert_eq!(mobs["drolvarg mender pet"]["count"], 1);
    assert_eq!(mobs["venril sathir"]["count"], 1);
}

#[test]
fn the_same_fight_outside_the_peak_files_no_looters() {
    let text = fixture();
    for zone in ["Karnor's Castle - Group", "The Skyfire Mountains"] {
        let moved = text.replace(ZONE_LINE, &format!("You have entered {zone}."));
        let mobs = fold_kills(&moved);
        assert!(mobs.get("drolvarg looters").is_none(), "{zone}");
        assert_eq!(
            mobs["drolvarg scoundrel"]["count"], 1,
            "{zone}: the members still count"
        );
    }
}
