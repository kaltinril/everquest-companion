//! `exportWitness` over `tests/fixtures/export-witness.log`, through the real parser, equals what main
//! read from the log's text before it: `export-witness.expected.json` is written from those reads'
//! own patterns (`tests/exportWitness.test.mts` holds it to them). Times are ms after the first line.

use eqlog::event::Ev;
use eqlog::{Clock, Parser, Tz};
use fold::event::Event;
use fold::modules::export_witness::ExportWitnessModule;
use fold::EqModule;
use serde_json::{json, Value};

const LOG: &str = include_str!("../../../../tests/fixtures/export-witness.log");
const EXPECTED: &str = include_str!("../../../../tests/fixtures/export-witness.expected.json");

fn fold(text: &str) -> ExportWitnessModule {
    let parser = Parser::new(
        Clock::new(Tz::get("America/Los_Angeles").unwrap()),
        None,
        Some("Tester".to_string()),
    );
    let mut m = ExportWitnessModule::new();
    for (seq, raw) in text.lines().enumerate() {
        let mut ev = Ev::new();
        if parser.parse_event(raw, seq as i64, &mut ev) {
            let ev = Event::from_json(ev.finish()).expect("a JSON object");
            m.on_event(&ev, false);
        }
    }
    m
}

/// The state with every time as ms after the first line.
fn from_first(m: &ExportWitnessModule) -> Value {
    let mut s = m.snapshot()["state"].take();
    let first = s["first"].as_i64().expect("a first line");
    for row in s["left"].as_array_mut().expect("rows") {
        row[0] = json!(row[0].as_i64().expect("ts") - first);
    }
    for row in s["who"].as_array_mut().expect("rows") {
        row["ts"] = json!(row["ts"].as_i64().expect("ts") - first);
    }
    s["first"] = json!(0);
    s
}

#[test]
fn the_engine_reads_the_lines_main_read() {
    let expected: Value = serde_json::from_str(EXPECTED).expect("json");
    assert_eq!(from_first(&fold(LOG)), expected);
}

#[test]
fn a_saved_state_goes_on_as_if_never_stopped() {
    let whole = fold(LOG);
    let saved = serde_json::to_string(&whole).expect("saves");
    let back: ExportWitnessModule = serde_json::from_str(&saved).expect("reads back");
    assert_eq!(back.snapshot(), whole.snapshot());
    assert_eq!(back.published_seq(), whole.published_seq());
}
