//! `resist.changes`: the resist rows of the character being played that moved since a reader last
//! looked, a page at a time.
//!
//! The app's cards read its own copy of `resist-ledger.json`, and this engine is the file's only
//! writer, once a minute. This is how what the fold files reaches that copy while the player plays,
//! with no file read: the whole bucket once per attach, then only the rows that moved.
//!
//! Only the attached character's bucket is answered. The others cannot change while the engine runs.
//!
//! THE CURSOR names the fold that gave it out (process, attach, bucket) and a place in its bucket.
//! Any other cursor reads as "from the start", so a reader left over from another character, another
//! launch or a re-read log is handed the whole bucket and never a difference against the wrong one.

use std::sync::atomic::{AtomicU64, Ordering};

use fold::modules::resist::ledger::{ChangeScan, ResistLedgerStore};
use fold::modules::resist::ledger_file::ResistRowFile;
use protocol::generated::{
    ErrorCode, ReplyResult, ResistChangesRequest, ResistChangesResult, ResistLedgerRow,
};

use crate::ingest::{Ask, ResistChangesAsk};
use crate::ops::{error, reply, Outcome};
use crate::world::World;

/// The most rows one page carries: about half a megabyte of JSON, a few milliseconds of the app's
/// main thread. Changes while playing are a handful of rows.
pub const PAGE_ROWS: usize = 2_000;

/// One page, in the ledger file's own row shape.
pub struct Page {
    pub source: String,
    pub cursor: String,
    pub reset: bool,
    pub more: bool,
    pub rows: Vec<ResistRowFile>,
}

impl Page {
    /// The page on the wire. Built off the ingest thread: this is where the rows become JSON.
    #[must_use]
    pub fn into_result(self) -> ResistChangesResult {
        let row = |r: ResistRowFile| match serde_json::to_value(r) {
            Ok(serde_json::Value::Object(map)) => Some(ResistLedgerRow(map)),
            _ => None,
        };
        ResistChangesResult {
            source: self.source,
            cursor: self.cursor,
            reset: self.reset,
            more: self.more,
            resist_rows: self.rows.into_iter().filter_map(row).collect(),
        }
    }
}

/// Answer one `resist.changes` from the fold `world` is running.
///
/// Refused with nobody to ask, and while the log is still being read.
pub fn answer(world: &World, request: ResistChangesRequest) -> Outcome {
    let since = request.params.since;
    let asked = world.ask_fold(|answer| Ask::ResistChanges(ResistChangesAsk { since, answer }));
    match asked {
        Err(why) => error(request.id, ErrorCode::Unavailable, why),
        Ok(None) => error(
            request.id,
            ErrorCode::Unavailable,
            "the log is still being read, so the resist ledger is not whole".to_owned(),
        ),
        Ok(Some(page)) => reply(
            request.id,
            ReplyResult::ResistChangesResult(page.into_result()),
        ),
    }
}

/// A number no other fold of this process has.
#[must_use]
pub fn next_run() -> u64 {
    static RUNS: AtomicU64 = AtomicU64::new(1);
    RUNS.fetch_add(1, Ordering::Relaxed)
}

/// Which bucket a cursor is about. The process's start is in it because a respawned engine counts
/// its attaches from one again.
fn bucket_id(run: u64, generation: u64) -> String {
    static STARTED: std::sync::OnceLock<i64> = std::sync::OnceLock::new();
    let started = STARTED.get_or_init(crate::ingest::wall_clock_ms);
    format!("{}-{started}-{run}-{generation}", std::process::id())
}

/// `<bucket>/<after>/<at>/<slot>`, `after` empty for a scan of every row.
fn cursor_of(bucket: &str, scan: ChangeScan) -> String {
    let after = scan.after.map(|n| n.to_string()).unwrap_or_default();
    format!("{bucket}/{after}/{}/{}", scan.at, scan.slot)
}

fn scan_of(cursor: &str, bucket: &str) -> Option<ChangeScan> {
    let mut parts = cursor.strip_prefix(bucket)?.strip_prefix('/')?.split('/');
    let after = match parts.next()? {
        "" => None,
        n => Some(n.parse().ok()?),
    };
    let at = parts.next()?.parse().ok()?;
    let slot = parts.next()?.parse().ok()?;
    Some(ChangeScan { after, at, slot })
}

/// The page of `source`'s rows after `since`. `None` when the ledger holds no such bucket.
#[must_use]
pub fn page(
    ledger: &ResistLedgerStore,
    source: &str,
    run: u64,
    since: Option<&str>,
    limit: usize,
) -> Option<Page> {
    let bucket = ledger.bucket(source)?;
    let id = bucket_id(run, ledger.generation());
    let at = bucket.revision();
    let held = since.and_then(|cursor| scan_of(cursor, &id));
    let scan = match held {
        // A finished scan: the next one takes what moved after it.
        Some(done) if done.slot == 0 => ChangeScan {
            after: Some(done.at),
            at,
            slot: 0,
        },
        Some(half) => half,
        None => ChangeScan {
            after: None,
            at,
            slot: 0,
        },
    };
    let (rows, next) = bucket.changed(scan, limit);
    Some(Page {
        source: source.to_owned(),
        cursor: cursor_of(&id, next),
        reset: held.is_none(),
        more: next.slot != 0,
        rows: rows.into_iter().map(ResistRowFile::of).collect(),
    })
}

#[cfg(test)]
#[path = "resist_changes_tests.rs"]
mod tests;
