//! Tests for `ledger.rs`.

use super::*;

#[test]
fn the_iso_week_belongs_to_the_year_containing_its_thursday() {
    // 2026-08-19 is a Wednesday in ISO week 34.
    assert_eq!(iso_week_key(1_787_184_000_000), "2026-W34");
    // 1970-01-01 was a Thursday, so epoch week zero is 1970-W01.
    assert_eq!(iso_week_key(0), "1970-W01");
    // The year-boundary rule: 2019-12-30 (a Monday) is already 2020-W01.
    assert_eq!(iso_week_key(1_577_664_000_000), "2020-W01");
    // …and 2021-01-01 (a Friday) is still 2020-W53.
    assert_eq!(iso_week_key(1_609_459_200_000), "2020-W53");
    // Zero-padded to two digits, because the string is compared lexicographically.
    assert_eq!(iso_week_key(1_704_672_000_000), "2024-W02");
}

#[test]
fn the_later_week_is_a_string_compare_and_absent_loses() {
    assert_eq!(
        later_week(None, Some("2026-W01")).as_deref(),
        Some("2026-W01")
    );
    assert_eq!(
        later_week(Some("2026-W01"), None).as_deref(),
        Some("2026-W01")
    );
    assert_eq!(later_week(None, None), None);
    assert_eq!(
        later_week(Some("2026-W52"), Some("2027-W01")).as_deref(),
        Some("2027-W01")
    );
}

#[test]
fn the_histogram_gives_up_past_the_cap_and_folds_what_it_had_into_lands() {
    let mut row = ResistRow {
        spec: RowSpec {
            mob_key: "a rat".into(),
            zone: None,
            spell_key: "shock of frost".into(),
            family: Family::Cast,
            caster_kind: CasterKind::SelfCast,
            caster_level: None,
            mob_level: None,
            mob_level_lo: None,
            mob_level_hi: None,
            debuffs: String::new(),
            rank: 0,
            overchannel: Some(false),
            caster_classes: None,
            week: Some("2026-W34".into()),
        },
        resist: 0,
        land: 0,
        immune: 0,
        dmg: HashMap::new(),
        variable: false,
        first_ts: 0,
        last_ts: 0,
    };
    for n in 0..MAX_DISTINCT_DAMAGE_VALUES as i64 {
        add_damage(&mut row, n);
    }
    assert_eq!(row.dmg.len(), MAX_DISTINCT_DAMAGE_VALUES);
    assert!(!row.variable);
    add_damage(&mut row, 999);
    assert!(row.variable);
    assert!(row.dmg.is_empty());
    // The 32 it had, plus the one that broke the cap.
    assert_eq!(row.land, MAX_DISTINCT_DAMAGE_VALUES as i64 + 1);
    add_damage(&mut row, 1);
    assert_eq!(row.land, MAX_DISTINCT_DAMAGE_VALUES as i64 + 2);
}

#[test]
fn the_row_key_states_the_class_count_only_where_it_changes_rc() {
    let base = RowSpec {
        mob_key: "a rat".into(),
        zone: Some("Innothule Swamp".into()),
        spell_key: "malosi".into(),
        family: Family::Cast,
        caster_kind: CasterKind::SelfCast,
        caster_level: Some(51),
        mob_level: Some(20),
        mob_level_lo: Some(18),
        mob_level_hi: Some(22),
        debuffs: String::new(),
        rank: 0,
        overchannel: Some(false),
        caster_classes: Some(3),
        week: Some("2026-W34".into()),
    };
    // The zone and the catalog range ride the row and are not in the key.
    assert_eq!(
        row_key(&base),
        "a rat|malosi|cast|self|51|20||0|-||2026-W34"
    );
    let oc = RowSpec {
        overchannel: Some(true),
        ..base.clone()
    };
    assert_eq!(
        row_key(&oc),
        "a rat|malosi|cast|self|51|20||0|oc|3|2026-W34"
    );
    let unknown = RowSpec {
        overchannel: None,
        caster_level: None,
        mob_level: None,
        ..base
    };
    // Three empties in a row: the two unknown levels and the empty debuff list.
    assert_eq!(row_key(&unknown), "a rat|malosi|cast|self||||0|?||2026-W34");
}
