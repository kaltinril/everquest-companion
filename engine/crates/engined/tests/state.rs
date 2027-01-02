//! The app's `userData` reaches the fold over a real socket.
//!
//! `src/state.rs` owns what a durable write is and `src/foldsink.rs`'s tests own what a seeded sink
//! holds; this suite owns the claim neither can make — that `session.attach`'s optional `stateDir`
//! travels from a client's message through the op table, the world and the ingest thread into the
//! fold that answers `module.snapshot`.
//!
//! Proven through `resist` because its whole published surface is two integers, so a seeded bucket
//! is visible in the served state and an unseeded one is unmistakably absent.
//!
//! The write half is out of scope: its cadence is sixty beats of a 1 Hz heartbeat, so it is driven
//! directly in `foldsink.rs`'s own tests. Only a real process can prove the wire.

mod harness;

use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU32, Ordering};
use std::time::{Duration, Instant};

use harness::{attach, attach_with_state, health, module_snapshot, resist_changes, Client, Engine};
use protocol::generated::{EngineMessage, HealthResultStatus, ReplyResult, ResistChangesResult};

const FIXTURE: &str = "cw2-loadout-swap-aug2.log";

/// A failure mechanism, never a synchronization one — every assertion waits on a condition.
const PATIENCE: Duration = Duration::from_secs(120);

/// One persisted bucket, in the app's exact bytes, for a character whose log is not the one being
/// folded — the case the per-source register exists for. It is knowledge nothing can re-derive, so
/// it must survive the attach untouched.
const OTHER_CHARACTERS_LEDGER: &str = r#"{"version":3,"sources":[{"key":"someone_bertox","rows":[{"mobKey":"a bat","spellKey":"malosi","family":"cast","casterKind":"self","casterLevel":51,"mobLevel":20,"debuffs":"","rank":0,"overchannel":false,"week":"2026-W34","resist":4,"land":7,"dmg":{"9":2},"firstTs":1000,"lastTs":2000}]}]}"#;

fn repo_root() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR"))
        .ancestors()
        .nth(3)
        .expect("the crate is three levels below the repo root")
        .to_path_buf()
}

/// A scratch directory holding one staged log and one scratch profile.
struct Scratch(PathBuf);

impl Scratch {
    fn new(tag: &str) -> Self {
        static N: AtomicU32 = AtomicU32::new(0);
        let dir = std::env::temp_dir().join(format!(
            "engined-state-wire-{}-{}-{tag}",
            std::process::id(),
            N.fetch_add(1, Ordering::Relaxed)
        ));
        std::fs::create_dir_all(&dir).expect("a scratch dir");
        Self(dir)
    }

    fn stage_log(&self) -> PathBuf {
        let source = repo_root().join("tests").join("fixtures").join(FIXTURE);
        let bytes = std::fs::read(&source)
            .unwrap_or_else(|e| panic!("the fixture at {} is readable: {e}", source.display()));
        let path = self.0.join("eqlog_Primitive_freeport.txt");
        let mut out = std::fs::File::create(&path).expect("the scratch log");
        out.write_all(&bytes).expect("the scratch log takes bytes");
        out.flush().expect("flush");
        path
    }

    /// The scratch `userData`, holding the app's own resist ledger.
    fn stage_profile(&self) -> PathBuf {
        let dir = self.0.join("profile");
        std::fs::create_dir_all(&dir).expect("a scratch profile");
        std::fs::write(dir.join("resist-ledger.json"), OTHER_CHARACTERS_LEDGER)
            .expect("the ledger is written");
        dir
    }
}

impl Drop for Scratch {
    fn drop(&mut self) {
        let _ignored = std::fs::remove_dir_all(&self.0);
    }
}

fn skip(message: &EngineMessage) {
    assert!(
        matches!(
            message,
            EngineMessage::Reply(_)
                | EngineMessage::ErrorReply(_)
                | EngineMessage::EpochMessage(_)
                | EngineMessage::ResetMessage(_)
                | EngineMessage::ModuleChangedMessage(_)
        ),
        "nothing else belongs on this stream: {message:?}"
    );
}

fn ask_health(client: &mut Client, id: i64) -> protocol::generated::HealthResult {
    client.send(&health(id));
    loop {
        match client.recv() {
            EngineMessage::Reply(reply) if *reply.id == id => {
                let ReplyResult::HealthResult(result) = reply.result else {
                    panic!("session.health answers with a HealthResult");
                };
                return result;
            }
            other => skip(&other),
        }
    }
}

fn settle_live(client: &mut Client, id: &mut i64) {
    let deadline = Instant::now() + PATIENCE;
    loop {
        *id += 1;
        if matches!(ask_health(client, *id).status, HealthResultStatus::Live) {
            return;
        }
        assert!(Instant::now() < deadline, "the fold never went live");
        std::thread::sleep(Duration::from_millis(10));
    }
}

/// How many distinct creatures the served resist ledger is about — the second of its two integers,
/// and the one that moves by exactly one when a bucket holding one unfamiliar mob is seeded.
fn resist_mobs(client: &mut Client, id: i64) -> i64 {
    client.send(&module_snapshot(id, "resist"));
    loop {
        match client.recv() {
            EngineMessage::Reply(reply) if *reply.id == id => {
                let ReplyResult::ModuleSnapshotResult(result) = reply.result else {
                    panic!("module.snapshot answers with a ModuleSnapshotResult");
                };
                return result.state["mobs"].as_i64().expect("a mob count");
            }
            other => skip(&other),
        }
    }
}

#[test]
fn an_attach_carrying_a_state_dir_seeds_the_served_fold_and_one_without_it_does_not() {
    let scratch = Scratch::new("wire");
    let log = scratch.stage_log();
    let profile = scratch.stage_profile();

    // The app's attach: log path and profile directory. `a bat` appears nowhere in the fixture, only
    // in the seeded ledger, so the mob count carries the seed's own evidence.
    let with_state = Engine::start();
    let mut client = with_state.connected();
    client.send(&attach_with_state(
        1,
        &log.to_string_lossy(),
        Some(&profile.to_string_lossy()),
    ));
    let mut id = 100;
    settle_live(&mut client, &mut id);
    id += 1;
    let seeded = resist_mobs(&mut client, id);

    // …and the same log with no `stateDir` at all: the file-free attach every other client makes.
    let bare = Engine::start();
    let mut plain = bare.connected();
    plain.send(&attach(1, &log.to_string_lossy()));
    let mut plain_id = 200;
    settle_live(&mut plain, &mut plain_id);
    plain_id += 1;
    let unseeded = resist_mobs(&mut plain, plain_id);

    assert_eq!(
        seeded,
        unseeded + 1,
        "the seeded bucket contributes exactly the one creature the log never mentions"
    );

    // The file is not moved, renamed or rewritten by an attach: reading a profile is a read.
    assert_eq!(
        std::fs::read_to_string(profile.join("resist-ledger.json")).expect("readable"),
        OTHER_CHARACTERS_LEDGER
    );
}

#[test]
fn a_state_dir_that_does_not_exist_is_an_ordinary_attach() {
    // A profile directory the app named before Electron created it, or one on an unmounted volume:
    // every read failure is an empty seed and the fold goes live regardless. A persisted nicety may
    // never be the reason a log does not get folded.
    let scratch = Scratch::new("missing");
    let log = scratch.stage_log();

    let engine = Engine::start();
    let mut client = engine.connected();
    client.send(&attach_with_state(
        1,
        &log.to_string_lossy(),
        Some("C:/nowhere/there-is-no-such-profile"),
    ));
    let mut id = 100;
    settle_live(&mut client, &mut id);
    id += 1;
    // It answers, which is the whole claim: nothing was seeded and nothing refused.
    resist_mobs(&mut client, id);
}

fn ask_changes(client: &mut Client, id: &mut i64, since: Option<&str>) -> ResistChangesResult {
    *id += 1;
    client.send(&resist_changes(*id, since));
    loop {
        match client.recv() {
            EngineMessage::Reply(reply) if *reply.id == *id => {
                let ReplyResult::ResistChangesResult(page) = reply.result else {
                    panic!("resist.changes answers with a ResistChangesResult");
                };
                return page;
            }
            other => skip(&other),
        }
    }
}

/// The rows about one mob, as (resist, land).
fn about(page: &ResistChangesResult, mob: &str) -> Vec<(i64, i64)> {
    let int = |row: &protocol::generated::ResistLedgerRow, key: &str| {
        row.get(key)
            .and_then(serde_json::Value::as_i64)
            .unwrap_or(0)
    };
    page.resist_rows
        .iter()
        .filter(|row| row.get("mobKey").and_then(serde_json::Value::as_str) == Some(mob))
        .map(|row| (int(row, "resist"), int(row, "land")))
        .collect()
}

#[test]
fn a_resist_written_while_playing_is_handed_out_once_and_a_switch_starts_the_other_bucket() {
    let scratch = Scratch::new("changes");
    let log = scratch.0.join("eqlog_Primitive_freeport.txt");
    let other = scratch.0.join("eqlog_Second_bertox.txt");
    let line = |n: u32| {
        format!("[Wed Aug 19 16:00:{n:02} 2026] A fire giant warrior resisted your Malosi!\n")
    };
    std::fs::write(&log, line(1) + &line(2)).expect("the log");
    std::fs::write(&other, line(1)).expect("the other log");
    let profile = scratch.stage_profile();
    let profile = profile.to_str().expect("utf-8");
    let mob = "a fire giant warrior";

    let engine = Engine::start();
    let mut client = engine.connected();
    let mut id = 1;
    client.send(&attach_with_state(
        id,
        log.to_str().expect("utf-8"),
        Some(profile),
    ));
    settle_live(&mut client, &mut id);

    let whole = ask_changes(&mut client, &mut id, None);
    assert!(whole.reset && !whole.more);
    assert_eq!(whole.source, "primitive_freeport");
    assert_eq!(about(&whole, mob), [(2, 0)]);
    assert!(
        about(&whole, "a bat").is_empty(),
        "another character's rows are the file's"
    );

    let mut tail = std::fs::OpenOptions::new()
        .append(true)
        .open(&log)
        .expect("the log");
    tail.write_all(line(3).as_bytes()).expect("a live line");
    let deadline = Instant::now() + PATIENCE;
    let moved = loop {
        let page = ask_changes(&mut client, &mut id, Some(&whole.cursor));
        if !page.resist_rows.is_empty() {
            break page;
        }
        assert!(Instant::now() < deadline, "the live resist never arrived");
        std::thread::sleep(Duration::from_millis(10));
    };
    assert!(!moved.reset);
    assert_eq!(about(&moved, mob), [(3, 0)], "the row's whole count");
    let quiet = ask_changes(&mut client, &mut id, Some(&moved.cursor));
    assert!(quiet.resist_rows.is_empty() && !quiet.reset);

    // The switch: the old cursor is about another bucket, so the new one comes whole.
    id += 1;
    client.send(&attach_with_state(
        id,
        other.to_str().expect("utf-8"),
        Some(profile),
    ));
    settle_live(&mut client, &mut id);
    let switched = ask_changes(&mut client, &mut id, Some(&moved.cursor));
    assert!(switched.reset);
    assert_eq!(switched.source, "second_bertox");
    assert_eq!(about(&switched, mob), [(1, 0)]);
}
