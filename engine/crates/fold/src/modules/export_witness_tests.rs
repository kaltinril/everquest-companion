//! `exportWitness`: the room it keeps, what it lets go of, and how far back a `/who` is served. The
//! line shapes are in `fold/tests/export_witness_lines.rs`, against the reads it replaced.

use super::{ExportWitnessModule, LEFT_CAP, WHO_LINES};
use crate::event::Event;
use crate::EqModule;
use serde_json::{json, Value};

fn feed(m: &mut ExportWitnessModule, ev: Value) {
    m.on_event(&Event::from_json(&ev.to_string()).expect("object"), false);
}

fn destroyed(m: &mut ExportWitnessModule, seq: i64, ts: i64) {
    feed(
        m,
        json!({ "kind": "loot", "seq": seq, "ts": ts, "raw": "r", "item": "Opal", "disposition": "destroyed", "count": 1 }),
    );
}

fn who(m: &mut ExportWitnessModule, seq: i64, ts: i64) {
    feed(
        m,
        json!({ "kind": "selfWho", "seq": seq, "ts": ts, "raw": "r", "level": 50, "classes": ["PAL"] }),
    );
}

fn state(m: &ExportWitnessModule) -> Value {
    m.snapshot()["state"].clone()
}

#[test]
fn past_its_room_it_says_which_lines_it_let_go_of() {
    let mut m = ExportWitnessModule::new();
    for i in 0..LEFT_CAP as i64 {
        destroyed(&mut m, i, 1_000 + i);
    }
    assert_eq!(state(&m)["dropped"], Value::Null);
    destroyed(&mut m, 20_000, 30_000);
    destroyed(&mut m, 20_001, 30_001);
    let s = state(&m);
    assert_eq!(s["dropped"], 1_001);
    assert_eq!(s["left"].as_array().expect("rows").len(), LEFT_CAP);
    assert_eq!(s["first"], 1_000);
}

#[test]
fn a_who_is_served_for_its_last_lines_only() {
    let mut m = ExportWitnessModule::new();
    who(&mut m, 1, 1_000);
    let later = |m: &mut ExportWitnessModule, seq| {
        feed(
            m,
            json!({ "kind": "unknown", "seq": seq, "ts": 2_000, "raw": "r" }),
        )
    };
    later(&mut m, 1 + WHO_LINES);
    assert_eq!(
        state(&m)["who"],
        json!([{ "ts": 1_000, "classes": ["PAL"] }])
    );
    later(&mut m, 2 + WHO_LINES);
    assert_eq!(state(&m)["who"], json!([]));
}

#[test]
fn its_cursor_moves_on_a_filed_line_and_not_on_others() {
    let mut m = ExportWitnessModule::new();
    feed(
        &mut m,
        json!({ "kind": "unknown", "seq": 1, "ts": 1_000, "raw": "r" }),
    );
    let begun = m.published_seq();
    feed(
        &mut m,
        json!({ "kind": "unknown", "seq": 2, "ts": 1_000, "raw": "r" }),
    );
    feed(
        &mut m,
        json!({ "kind": "coin", "seq": 3, "ts": 1_000, "raw": "r", "source": "npc", "npc": "Zok" }),
    );
    feed(
        &mut m,
        json!({ "kind": "loot", "seq": 4, "ts": 1_000, "raw": "r", "item": "Opal", "disposition": "sold" }),
    );
    assert_eq!(m.published_seq(), begun);
    destroyed(&mut m, 5, 2_000);
    assert!(m.published_seq() > begun);
}
