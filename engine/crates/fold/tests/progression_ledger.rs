//! `progression`'s coin and death columns, driven through the real module with the owner's lines.

use fold::event::Event;
use fold::modules::progression::ProgressionModule;
use fold::EqModule;
use serde_json::{json, Value};

fn fold(lines: &[&str]) -> Value {
    let mut m = ProgressionModule::new();
    for line in lines {
        m.on_event(&Event::from_json(line).expect("object"), false);
    }
    m.snapshot()["state"].clone()
}

#[test]
fn corpse_coin_and_auto_sold_loot_are_summed_in_copper() {
    let s = fold(&[
        r#"{"kind":"coin","seq":0,"ts":1000,"raw":"[Tue Oct 06 18:14:40 2026] You receive 4 silver and 1 copper from the corpse.","source":"corpse","coins":{"silver":4,"copper":1}}"#,
        r#"{"kind":"loot","seq":1,"ts":2000,"raw":"[Tue Oct 06 18:14:47 2026] You looted a Rat Eye from a pack rat's corpse and sold it for 1 gold, 7 silver and 9 copper.","item":"Rat Eye","disposition":"sold"}"#,
    ]);
    assert_eq!(s["coinTs"], json!([1000, 2000]));
    assert_eq!(s["coinCopper"], json!([41, 179]));
}

#[test]
fn every_denomination_counts_and_the_merchant_clause_is_not_read() {
    let s = fold(&[
        r#"{"kind":"coin","seq":0,"ts":1000,"raw":"[x] You receive 1 platinum 1 gold 4 silver 3 copper from Klok Koglin for the Cracked Staff(s).","source":"vendor"}"#,
        r#"{"kind":"coin","seq":1,"ts":2000,"raw":"[x] You received 2 platinum, 3 gold, 5 silver and 8 copper from that item.","source":"item"}"#,
        r#"{"kind":"coin","seq":2,"ts":3000,"raw":"[x] You receive 1,200 platinum from the corpse.","source":"corpse"}"#,
    ]);
    assert_eq!(s["coinCopper"], json!([1143, 2358, 1_200_000]));
}

#[test]
fn ordinary_loot_and_a_free_sale_carry_no_coin() {
    let s = fold(&[
        r#"{"kind":"loot","seq":0,"ts":1000,"raw":"[x] You have looted a Rat Eye from a pack rat's corpse.","item":"Rat Eye"}"#,
        r#"{"kind":"loot","seq":1,"ts":2000,"raw":"[x] You looted a Rat Eye from a pack rat's corpse and sold it for free.","disposition":"sold"}"#,
    ]);
    assert_eq!(s["coinTs"], json!([]));
}

#[test]
fn deaths_keep_their_killer_and_a_bare_you_died_after_one_is_not_a_second_death() {
    let s = fold(&[
        r#"{"kind":"playerDeath","seq":0,"ts":1000,"raw":"[x] You have been slain by Trooper Axyl!","killer":"Trooper Axyl"}"#,
        r#"{"kind":"playerDeath","seq":1,"ts":1000,"raw":"[x] You died."}"#,
        r#"{"kind":"playerDeath","seq":2,"ts":9000,"raw":"[x] You have been slain by a shiverback!","killer":"a shiverback"}"#,
        r#"{"kind":"playerDeath","seq":3,"ts":60000,"raw":"[x] You died."}"#,
    ]);
    assert_eq!(s["deathTs"], json!([1000, 9000, 60000]));
    assert_eq!(
        s["deathKiller"],
        json!(["Trooper Axyl", "a shiverback", ""])
    );
}

#[test]
fn a_rebirth_clears_both_columns() {
    let s = fold(&[
        r#"{"kind":"coin","seq":0,"ts":1000,"raw":"[x] You receive 5 gold from the corpse."}"#,
        r#"{"kind":"playerDeath","seq":1,"ts":2000,"raw":"[x] You have been slain by a bat!","killer":"a bat"}"#,
        r#"{"kind":"epoch","seq":2,"ts":3000,"raw":""}"#,
    ]);
    assert_eq!(s["coinTs"], json!([]));
    assert_eq!(s["deathTs"], json!([]));
}

#[test]
fn a_merchant_sale_keeps_the_item_it_was_for_and_other_coin_keeps_none() {
    let s = fold(&[
        r#"{"kind":"coin","seq":0,"ts":1000,"raw":"[x] You receive 3 gold 8 silver 1 copper from Klok Nylsi for the Brownie Brain(s).","source":"vendor"}"#,
        r#"{"kind":"coin","seq":1,"ts":2000,"raw":"[x] You receive 4 silver from the corpse.","source":"corpse"}"#,
        r#"{"kind":"loot","seq":2,"ts":3000,"raw":"[x] You looted a Rat Eye from a pack rat's corpse and sold it for 1 gold.","item":"Rat Eye","disposition":"sold"}"#,
    ]);
    assert_eq!(s["coinSold"], json!(["Brownie Brain", "", ""]));
    assert_eq!(s["coinCopper"], json!([381, 40, 100]));
}

/// A day's first second, far from 0 and on a whole hour.
const T0: i64 = 1_790_000_000_000 / HOUR * HOUR;
const SEC: i64 = 1_000;
const MIN: i64 = 60 * SEC;
const HOUR: i64 = 60 * MIN;

/// Feeds made-up lines through the real module.
struct Play {
    m: ProgressionModule,
    seq: i64,
}

impl Play {
    fn new() -> Self {
        Play {
            m: ProgressionModule::new(),
            seq: 0,
        }
    }

    fn event(&mut self, ts: i64, mut fields: Value) {
        self.seq += 1;
        fields["seq"] = json!(self.seq);
        fields["ts"] = json!(ts);
        let ev = Event::from_json(&fields.to_string()).expect("object");
        self.m.on_event(&ev, false);
    }

    fn zone(&mut self, ts: i64, zone: &str) {
        self.event(ts, json!({"kind": "zone", "raw": "", "zone": zone}));
    }

    fn corpse(&mut self, ts: i64, silver: i64) {
        let raw = format!("[x] You receive {silver} silver from the corpse.");
        self.event(ts, json!({"kind": "coin", "raw": raw, "source": "corpse"}));
    }

    fn vendor(&mut self, ts: i64, item: &str) {
        let raw = format!("[x] You receive 7 silver from Klok Nylsi for the {item}(s).");
        self.event(ts, json!({"kind": "coin", "raw": raw, "source": "vendor"}));
    }

    fn auto_sale(&mut self, ts: i64, item: &str, count: i64, price: &str) {
        let raw = format!("[x] You looted a {item} from a rat's corpse and sold it for {price}.");
        self.event(
            ts,
            json!({"kind": "loot", "raw": raw, "item": item, "count": count, "disposition": "sold"}),
        );
    }

    fn state(&self) -> Value {
        self.m.snapshot()["state"].clone()
    }

    /// The module saved as a checkpoint and read back.
    fn resumed(self) -> Self {
        let mut saved = Vec::new();
        self.m.save_state(&mut saved).expect("saves");
        let mut m = ProgressionModule::new();
        m.restore_state(&saved).expect("restores");
        Play { m, seq: self.seq }
    }
}

fn ints(s: &Value, col: &str) -> Vec<i64> {
    let col = s[col].as_array().expect("a column");
    col.iter().map(|v| v.as_i64().expect("a number")).collect()
}

/// The copper received in `[from, to)`.
fn copper_between(s: &Value, from: i64, to: i64) -> i64 {
    let rows = ints(s, "coinTs").into_iter().zip(ints(s, "coinCopper"));
    rows.filter(|(ts, _)| (from..to).contains(ts))
        .map(|(_, c)| c)
        .sum()
}

#[test]
fn coin_past_the_cap_keeps_every_zone_whole() {
    let mut p = Play::new();
    // 15,000 equal coins in each of two zones, one every six seconds: 25 hours a zone.
    for z in 0..2 {
        p.zone(T0 + z * 25 * HOUR, &format!("Zone {z}"));
        for i in 0..15_000 {
            p.corpse(T0 + z * 25 * HOUR + i * 6 * SEC, 1);
        }
    }
    let s = p.state();
    assert_eq!(copper_between(&s, T0, T0 + 25 * HOUR), 150_000);
    assert_eq!(copper_between(&s, T0 + 25 * HOUR, T0 + 50 * HOUR), 150_000);
    // Any hour of the merged part reads whole too, and nothing says the record was cut.
    for h in 0..50 {
        let got = copper_between(&s, T0 + h * HOUR, T0 + (h + 1) * HOUR);
        assert_eq!(got, 6_000, "hour {h}");
    }
    assert_eq!(
        (&s["windowStart"], &s["dropped"], &s["floors"]),
        (&json!(0), &json!(0), &json!({"coin": 0}))
    );
    assert!(ints(&s, "coinTs").len() < 21_024);
}

#[test]
fn below_the_cap_the_columns_are_the_lines_and_nothing_else_is_said() {
    let mut p = Play::new();
    for i in 0..19_999 {
        p.corpse(T0 + i * SEC, 1);
    }
    let s = p.state();
    let want: Vec<i64> = (0..19_999).map(|i| T0 + i * SEC).collect();
    assert_eq!(ints(&s, "coinTs"), want);
    for key in [
        "floors",
        "mergedSaleItem",
        "mergedSaleEach",
        "mergedSaleLines",
    ] {
        assert!(s.get(key).is_none(), "{key}");
    }
}

#[test]
fn a_merged_row_never_spans_a_zone_level_login_who_or_party_change() {
    let mut p = Play::new();
    let mut want = Vec::new();
    p.event(
        T0 - MIN,
        json!({"kind": "expGain", "raw": "", "pct": 1.0, "party": false}),
    );
    // Ten-minute blocks: a stop in the middle of a minute, coin on both sides of it.
    for k in 0..6_000 {
        let at = T0 + k * 10 * MIN;
        let stop = at + 30 * SEC;
        p.corpse(at, 1);
        p.corpse(at + 10 * SEC, 1);
        match k % 6 {
            0 => p.zone(stop, "Befallen"),
            1 => p.event(stop, json!({"kind": "level", "raw": "", "level": 9})),
            2 => p.event(
                stop,
                json!({"kind": "offlineGap", "raw": "", "fromTs": stop - 5 * SEC, "toTs": stop}),
            ),
            3 => p.event(stop, json!({"kind": "selfWho", "raw": "", "level": 9})),
            4 => p.event(
                stop,
                json!({"kind": "expGain", "raw": "", "pct": 1.0, "party": k % 12 == 4}),
            ),
            _ => p.event(stop, json!({"kind": "aaSpend", "raw": "", "ability": "x"})),
        }
        for i in 1..3 {
            p.corpse(stop + i * 10 * SEC, 2);
        }
        want.push((at, stop));
    }
    let s = p.state();
    assert!(ints(&s, "coinTs").len() < 21_024);
    for (k, (at, stop)) in want.into_iter().enumerate() {
        assert_eq!(copper_between(&s, at, stop), 20, "before stop {k}");
        assert_eq!(copper_between(&s, stop, at + MIN), 40, "after stop {k}");
    }
}

#[test]
fn a_merchant_sale_past_the_cap_stays_its_own_row_in_order() {
    let mut p = Play::new();
    for i in 0..30_000 {
        p.corpse(T0 + i * 6 * SEC, 1);
        if i % 10 == 0 {
            p.vendor(T0 + i * 6 * SEC, &format!("Item {i}"));
        }
    }
    let s = p.state();
    let ts = ints(&s, "coinTs");
    assert!(
        ts.windows(2).all(|w| w[0] <= w[1]),
        "the column stays in time order"
    );
    let sold = s["coinSold"].as_array().expect("a column");
    let sales: Vec<(i64, &str)> = ts
        .iter()
        .zip(sold)
        .map(|(t, v)| (*t, v.as_str().expect("text")))
        .filter(|(_, v)| !v.is_empty())
        .collect();
    assert_eq!(sales.len(), 3_000);
    for (k, (t, item)) in sales.into_iter().enumerate() {
        let i = k as i64 * 10;
        assert_eq!((t, item), (T0 + i * 6 * SEC, format!("Item {i}").as_str()));
    }
}

#[test]
fn what_an_item_sold_for_on_loot_survives_the_merge() {
    let mut p = Play::new();
    // Ten seconds apart: one alone, a stack alone, two in one second, one beside a corpse's coin,
    // one beside an item sold for free.
    for i in 0..5_000 {
        let at = T0 + i * 50 * SEC;
        p.auto_sale(at, "Rat Eye", 1, "3 silver");
        p.auto_sale(at + 10 * SEC, "Bone Chips", 4, "1 gold");
        p.auto_sale(at + 20 * SEC, "Pearl", 1, "5 gold");
        p.auto_sale(at + 20 * SEC, "Pearl", 1, "6 gold");
        p.auto_sale(at + 30 * SEC, "Opal", 1, "8 gold");
        p.corpse(at + 30 * SEC, 1);
        p.auto_sale(at + 40 * SEC, "Jade", 1, "9 gold");
        p.event(
            at + 40 * SEC,
            json!({"kind": "loot", "raw": "[x] You looted a Rag and sold it for free.", "item": "Rag", "disposition": "sold"}),
        );
    }
    let s = p.state();
    assert_eq!(s["mergedSaleItem"], json!(["Rat Eye", "Bone Chips"]));
    assert_eq!(s["mergedSaleEach"], json!([30.0, 25.0]));
    // Merged and still printed add up to every sale; a merged row is never on a whole second.
    let (ts, copper) = (ints(&s, "coinTs"), ints(&s, "coinCopper"));
    let left = |c: i64| {
        let rows = ts.iter().zip(&copper);
        rows.filter(|(t, x)| **t % SEC == 0 && **x == c).count() as i64
    };
    let lines = ints(&s, "mergedSaleLines");
    assert_eq!((lines[0] + left(30), lines[1] + left(100)), (5_000, 5_000));
    assert!(lines[0] > 1_000);
    let all = copper_between(&s, T0, i64::MAX);
    assert_eq!(all, 5_000 * (30 + 100 + 1_100 + 810 + 900));
}

#[test]
fn a_long_history_stays_bounded_and_a_resume_merges_as_a_full_read_does() {
    // 250,000 lines over five months without a pause.
    let mut whole = Play::new();
    let mut cut = Play::new();
    for i in 0..250_000_i64 {
        let ts = T0 + i * 50 * SEC;
        whole.corpse(ts, 1 + i % 5);
        cut.corpse(ts, 1 + i % 5);
        if i % 61_000 == 60_999 {
            cut = cut.resumed();
        }
    }
    let s = whole.state();
    assert!(ints(&s, "coinTs").len() < 21_024);
    assert_eq!(copper_between(&s, 0, i64::MAX), 250_000 * 30);
    assert_eq!(s, cut.state());
}
