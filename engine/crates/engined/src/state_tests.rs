//! `state.rs`'s tests: the fingerprint, the reads at attach (the app's files, missing, corrupt, a
//! ledger not to be written over), the durable write, and the journal kept, folded in or taken away.

use super::*;

/// A scratch directory of this test's own, under cargo's target dir so nothing escapes it.
fn scratch(name: &str) -> PathBuf {
    let dir = std::env::temp_dir().join(format!("engined-state-{name}-{}", std::process::id()));
    let _ = fs::remove_dir_all(&dir);
    fs::create_dir_all(&dir).expect("a scratch dir");
    dir
}

/// The app's exact bytes for both files, hand-written.
const APP_LEDGER: &str = r#"{"version":3,"sources":[{"key":"baseline","rows":[]},{"key":"primitive_freeport","rows":[{"mobKey":"a rat","spellKey":"malosi","family":"cast","casterKind":"self","casterLevel":51,"mobLevel":20,"debuffs":"","rank":0,"overchannel":false,"week":"2026-W34","resist":4,"land":7,"dmg":{"9":2},"firstTs":1000,"lastTs":2000}]}]}"#;
const APP_OVERLAY: &str = r#"{"version":2,"updatedAt":"2026-08-19T16:21:54.000Z","sources":[{"key":"baseline","messages":[]},{"key":"primitive_freeport","messages":[{"text":"You feel much faster.","role":"landing","spells":[{"spell":"Alacrity","count":3}]}]}]}"#;

#[test]
fn the_fingerprint_is_the_apps_own_function() {
    // FNV-1a offset basis, paired with a length of zero.
    assert_eq!(fingerprint(""), "0:811c9dc5");
    // Length is UTF-16 code units, so an astral character counts as two — the app's number.
    assert_eq!(fingerprint("\u{1F600}").split(':').next(), Some("2"));
    assert_ne!(fingerprint("a"), fingerprint("b"));
}

#[test]
fn the_apps_files_are_read_and_the_baseline_buckets_are_refused() {
    let dir = scratch("read");
    fs::write(dir.join(RESIST_LEDGER), APP_LEDGER).expect("the ledger is written");
    fs::write(dir.join(MESSAGE_OVERLAY), APP_OVERLAY).expect("the register is written");
    let state = StateDir::new(&dir).read(None);
    assert_eq!(state.resist.len(), 1);
    assert_eq!(state.resist[0].key, "primitive_freeport");
    assert_eq!(state.overlay.len(), 1);
    assert_eq!(state.overlay[0].0, "primitive_freeport");
    let _ = fs::remove_dir_all(&dir);
}

#[test]
fn a_missing_directory_reads_as_empty_and_says_nothing_fatal() {
    let state = StateDir::new(Path::new("C:/nowhere/there-is-no-such-profile")).read(None);
    assert!(state.resist.is_empty());
    assert!(state.overlay.is_empty());
}

#[test]
fn a_corrupt_file_reads_as_empty() {
    let dir = scratch("corrupt");
    fs::write(
        dir.join(RESIST_LEDGER),
        r#"{"version":3,"sources":[{"key":"#,
    )
    .expect("half a ledger is written");
    fs::write(dir.join(MESSAGE_OVERLAY), "not json at all").expect("junk is written");
    let mut store = StateDir::new(&dir);
    let state = store.read(None);
    assert!(state.resist.is_empty());
    assert!(state.overlay.is_empty());
    // The torn file holds other characters' buckets: this generation must not write over it.
    assert!(!store.ledger_writable);
    let _ = fs::remove_dir_all(&dir);
}

/// A torn ledger across two launches. This run does not write over it; the app keeps the torn bytes
/// aside and puts the whole buckets back at the path (`main/resist/ledgerFile.ts`), and the next
/// attach seeds them all. An absent file instead seeds nothing and is written afresh, which is how
/// the other characters' buckets were lost.
#[test]
fn a_torn_ledger_repaired_by_the_app_seeds_every_character() {
    let dir = scratch("repaired");
    let path = dir.join(RESIST_LEDGER);
    let other = APP_LEDGER.replace("primitive_freeport", "alt_server");
    let bucket =
        |text: &str| text[text.rfind(r#"{"key""#).expect("a bucket")..text.len() - 2].to_owned();
    let whole = format!(
        r#"{{"version":3,"sources":[{},{}]}}"#,
        bucket(&other),
        bucket(APP_LEDGER)
    );
    let mut store = StateDir::new(&dir);

    fs::write(&path, &whole[..whole.len() - 9]).expect("written");
    assert!(store.read(None).resist.is_empty());
    assert!(!store.ledger_writable, "a torn file is not written over");

    fs::write(&path, &whole).expect("written");
    let seeded = store.read(Some("primitive_freeport"));
    let keys: Vec<&str> = seeded.resist.iter().map(|s| s.key.as_str()).collect();
    assert_eq!(keys, ["alt_server", "primitive_freeport"]);
    assert!(store.ledger_writable);
    let _ = fs::remove_dir_all(&dir);
}

#[test]
fn only_a_missing_or_overwritable_ledger_is_written_over() {
    let dir = scratch("writable");
    let mut store = StateDir::new(&dir);
    let _ = store.read(None);
    assert!(store.ledger_writable, "a missing file has nothing to lose");
    fs::write(dir.join(RESIST_LEDGER), APP_LEDGER).expect("the ledger is written");
    let _ = store.read(None);
    assert!(store.ledger_writable, "this build's own file");
    fs::write(dir.join(RESIST_LEDGER), r#"{"version":4,"sources":[]}"#).expect("written");
    let _ = store.read(None);
    assert!(!store.ledger_writable, "a newer build's file");
    let _ = fs::remove_dir_all(&dir);
}

/// Something at the path that is there and cannot be read: a directory, on every system.
fn unreadable(path: &Path) {
    let _ = fs::remove_file(path);
    fs::create_dir(path).expect("a directory in the file's place");
}

/// Finding of 2026-12-26: one failed read of the overlay or of a journal at attach was taken for an
/// empty one, and the next write beat wrote over every other character's data.
#[test]
fn an_unreadable_overlay_or_journal_is_not_written_over() {
    let dir = scratch("unreadable");
    let ledger_journal = dir.join("resist-ledger.json.journal");
    let overlay_journal = dir.join("message-overlay.json.journal");
    let fresh = || {
        fs::write(dir.join(RESIST_LEDGER), APP_LEDGER).expect("the ledger is written");
        fs::write(dir.join(MESSAGE_OVERLAY), APP_OVERLAY).expect("the register is written");
        StateDir::new(&dir)
    };
    let mut store = fresh();
    let _ = store.read(None);
    assert!(store.ledger_writable && store.overlay_writable);

    // The journals: each file is still read, and neither is written.
    unreadable(&ledger_journal);
    unreadable(&overlay_journal);
    let mut store = fresh();
    let state = store.read(None);
    assert_eq!((state.resist.len(), state.overlay.len()), (1, 1));
    assert!(!store.ledger_writable && !store.overlay_writable);
    fs::remove_dir(&ledger_journal).expect("removed");
    fs::remove_dir(&overlay_journal).expect("removed");

    // The overlay itself.
    let mut store = fresh();
    unreadable(&dir.join(MESSAGE_OVERLAY));
    let state = store.read(None);
    assert!(state.overlay.is_empty());
    assert!(store.ledger_writable && !store.overlay_writable);

    // The file is readable again by the first write beat, and is still left alone.
    fs::remove_dir(dir.join(MESSAGE_OVERLAY)).expect("removed");
    fs::write(dir.join(MESSAGE_OVERLAY), APP_OVERLAY).expect("the register is written");
    store.write(&fold::registered(fold::ClusterDeps::default()));
    settle_writes();
    assert_eq!(
        fs::read_to_string(dir.join(MESSAGE_OVERLAY)).expect("readable"),
        APP_OVERLAY
    );
    let _ = fs::remove_dir_all(&dir);
}

/// Damage inside a file is not a failed read: a journal whose tail is not text is folded in up to
/// there, as any damaged one is, rather than stopping every later write.
#[test]
fn a_journal_that_is_not_text_is_damaged_not_unreadable() {
    let dir = scratch("not-text");
    fs::write(dir.join(MESSAGE_OVERLAY), APP_OVERLAY).expect("the register is written");
    let journal = dir.join("message-overlay.json.journal");
    let mut bytes = state_journal::header_line(&fingerprint(APP_OVERLAY)).into_bytes();
    bytes.extend_from_slice(b"12:ab \xff\xfe\n");
    fs::write(&journal, bytes).expect("the journal is written");
    let mut store = StateDir::new(&dir);
    let state = store.read(None);
    assert!(store.overlay_writable);
    assert_eq!(state.overlay.len(), 1);
    settle_writes();
    assert!(!journal.exists(), "taken away as a damaged one is");
    let _ = fs::remove_dir_all(&dir);
}

#[test]
fn a_durable_write_leaves_no_scratch_file_and_replaces_the_target() {
    let dir = scratch("durable");
    let path = dir.join(RESIST_LEDGER);
    fs::write(&path, "the previous ledger").expect("a previous ledger");
    write_durable(&path, APP_LEDGER).expect("the write lands");
    assert_eq!(fs::read_to_string(&path).expect("readable"), APP_LEDGER);
    // `<path>.tmp` beside it, gone. A scratch file left behind holds a whole user ledger on a
    // volume that may have just said it had no room.
    assert!(!dir.join("resist-ledger.json.tmp").exists());
    let _ = fs::remove_dir_all(&dir);
}

#[test]
fn a_clean_journal_is_kept_at_attach_and_any_other_is_folded_in_or_taken_away() {
    let dir = scratch("journal");
    fs::write(dir.join(RESIST_LEDGER), APP_LEDGER).expect("the ledger is written");
    let row = r#"{"mobKey":"a bat","spellKey":"malosi","family":"cast","casterKind":"self","casterLevel":51,"mobLevel":20,"debuffs":"","rank":0,"overchannel":false,"week":"2026-W34","resist":1,"land":1,"dmg":{},"firstTs":1000,"lastTs":2000}"#;
    let record = format!(r#"{{"seq":1,"sources":[{{"key":"other_server","all":[{row}]}}]}}"#);
    let journal = dir.join("resist-ledger.json.journal");
    let text =
        state_journal::header_line(&fingerprint(APP_LEDGER)) + &state_journal::frame(&record);
    fs::write(&journal, &text).expect("the journal is written");
    let state = StateDir::new(&dir).read(None);
    let keys: Vec<&str> = state.resist.iter().map(|s| s.key.as_str()).collect();
    assert_eq!(keys, ["other_server", "primitive_freeport"]);
    settle_writes();
    // Clean and short of the fold-in line: kept as it is, and the file is not rewritten.
    assert_eq!(fs::read_to_string(&journal).expect("kept"), text);
    assert_eq!(
        fs::read_to_string(dir.join(RESIST_LEDGER)).expect("readable"),
        APP_LEDGER
    );

    // Ending in a cut-short line: folded in at attach, so nothing is appended after it.
    fs::write(&journal, text.clone() + "12:ab {\"seq\":2").expect("written");
    let state = StateDir::new(&dir).read(None);
    assert_eq!(state.resist.len(), 2);
    settle_writes();
    assert!(!journal.exists(), "a damaged journal is folded in");
    let folded = fs::read_to_string(dir.join(RESIST_LEDGER)).expect("readable");
    assert!(folded.contains(r#""key":"other_server""#), "{folded}");
    assert!(folded.starts_with(r#"{"version":3,"#), "{folded}");

    // Past the fold-in line (half the file, at least 1 MiB): folded in at attach.
    fs::write(dir.join(RESIST_LEDGER), APP_LEDGER).expect("the ledger is written");
    let mut long = state_journal::header_line(&fingerprint(APP_LEDGER));
    while long.len() <= 1 << 20 {
        long.push_str(&state_journal::frame(&record));
    }
    fs::write(&journal, &long).expect("written");
    let state = StateDir::new(&dir).read(None);
    assert_eq!(state.resist.len(), 2);
    settle_writes();
    assert!(!journal.exists(), "a journal past the line is folded in");
    assert!(fs::read_to_string(dir.join(RESIST_LEDGER))
        .expect("readable")
        .contains(r#""key":"other_server""#));

    // A journal beside a file that is gone still reads, and its file is written back.
    fs::remove_file(dir.join(RESIST_LEDGER)).expect("removed");
    let text = state_journal::header_line(&fingerprint("")) + &state_journal::frame(&record);
    fs::write(&journal, text).expect("the journal is written");
    let state = StateDir::new(&dir).read(None);
    assert_eq!(state.resist.len(), 1);
    settle_writes();
    assert!(!journal.exists());
    assert!(dir.join(RESIST_LEDGER).exists());

    // A journal for other bytes is set aside and changes nothing.
    let text = state_journal::header_line("1:0") + &state_journal::frame(&record);
    fs::write(&journal, text).expect("the journal is written");
    fs::write(dir.join(RESIST_LEDGER), APP_LEDGER).expect("the ledger is written");
    let state = StateDir::new(&dir).read(None);
    assert_eq!(state.resist.len(), 1);
    assert_eq!(state.resist[0].key, "primitive_freeport");
    settle_writes();
    assert!(!journal.exists(), "a stale journal is taken away");
    assert_eq!(
        fs::read_to_string(dir.join(RESIST_LEDGER)).expect("readable"),
        APP_LEDGER
    );
    let _ = fs::remove_dir_all(&dir);
}

/// The generation's first record appends to the journal the attach kept, and says only what
/// the attached character's bucket holds differently from the disk's copy.
#[test]
fn the_first_record_appends_to_the_kept_journal_and_says_only_what_changed() {
    use fold::modules::resist::ledger::{CasterKind, Family, ResistLedgerStore, RowSpec};
    let dir = scratch("first-record");
    fs::write(dir.join(RESIST_LEDGER), APP_LEDGER).expect("the ledger is written");
    let row = r#"{"mobKey":"a bat","spellKey":"malosi","family":"cast","casterKind":"self","casterLevel":51,"mobLevel":20,"debuffs":"","rank":0,"overchannel":false,"week":"2026-W34","resist":1,"land":1,"dmg":{},"firstTs":1000,"lastTs":2000}"#;
    let record = format!(r#"{{"seq":1,"sources":[{{"key":"other_server","all":[{row}]}}]}}"#);
    let journal = dir.join("resist-ledger.json.journal");
    let kept =
        state_journal::header_line(&fingerprint(APP_LEDGER)) + &state_journal::frame(&record);
    fs::write(&journal, &kept).expect("the journal is written");
    let own = "primitive_freeport";
    let mut store = StateDir::new(&dir);
    let state = store.read(Some(own));
    // The attach: seed, empty this character's bucket, re-derive it as it was plus one row.
    let mut ledger = ResistLedgerStore::new();
    fold::modules::resist::ledger_file::seed_store(&mut ledger, state.resist.clone());
    ledger.begin_source(own);
    for source in state.resist.into_iter().filter(|s| s.key == own) {
        for row in source.rows {
            ledger.bucket_mut(own).seed_row(row.into_row());
        }
    }
    let spec = RowSpec {
        mob_key: "a gnoll pup".to_owned(),
        zone: None,
        spell_key: "malosi".to_owned(),
        family: Family::Cast,
        caster_kind: CasterKind::SelfCast,
        caster_level: Some(51),
        mob_level: Some(9),
        mob_level_lo: None,
        mob_level_hi: None,
        debuffs: String::new(),
        rank: 0,
        overchannel: Some(false),
        caster_classes: None,
        week: Some("2026-W34".to_owned()),
    };
    ledger.bucket_mut(own).row(spec, 3_000).land += 1;
    store.ledger.settle(&ledger, Some(own));
    let Plan::Record { json } = store.ledger.plan(&ledger) else {
        panic!("the first record")
    };
    assert!(!json.contains(r#""all":"#), "{json}");
    assert!(json.contains(r#"["i",0,{"mobKey":"a gnoll pup""#), "{json}");
    store.send_record(&store.ledger_file, json);
    settle_writes();
    let now = fs::read_to_string(&journal).expect("the journal");
    assert!(
        now.starts_with(&kept),
        "appended to the kept journal: {now}"
    );
    assert_eq!(
        fs::read_to_string(dir.join(RESIST_LEDGER)).expect("readable"),
        APP_LEDGER
    );
    let (folded, _) = state_journal::compact_ledger(APP_LEDGER, &now);
    let whole = serde_json::to_string(&fold::modules::resist::ledger_file::ledger_file_of(&ledger))
        .expect("serializes");
    assert_eq!(folded.expect("folds"), whole);
    let _ = fs::remove_dir_all(&dir);
}

#[test]
fn a_write_into_a_missing_directory_creates_it() {
    let dir = scratch("makedir").join("not").join("yet");
    write_durable(&dir.join(RESIST_LEDGER), APP_LEDGER).expect("the write lands");
    assert!(dir.join(RESIST_LEDGER).exists());
    let _ = fs::remove_dir_all(
        dir.parent()
            .and_then(Path::parent)
            .expect("the scratch root"),
    );
}
