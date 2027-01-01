//! `exportWitness`: what the log says about an inventory export, for main's two readers of one
//! (`src/shared/exportWitness.ts`), so main never opens the log for it.
//!
//! - LEAVING: the copies each line says went away, so a fall in count between two exports can be told
//!   from a move into the Dragon's Hoard (owner, 2026-12-07). The parser's events, one per line kind:
//!   - `You successfully destroyed 1 Minotaur Horn +4.`: a `loot` with disposition `destroyed`.
//!   - `You offered 2 Wind Rune Ozah to Holwin.`: an `offer`. One that bounced still counts: it reads
//!     low for that item and never invents a copy.
//!   - `You receive 13 platinum 6 gold from Klok Esrek for the Opal(s).`: a `coin` from a vendor. The
//!     line states no count, so it is one copy at least. A sale for something that is not coin stays
//!     an unknown line, and its item is read here.
//! - WHO: the character's own `/who` rows with a race, which `combo` does not keep. Only those of the
//!   last [`WHO_LINES`] lines: the player types it just before the export, and an old one names a
//!   loadout since swapped.
//! - COVERAGE: `first` is the first stamped line read, `dropped` the newest leaving line let go for
//!   room. Main judges nothing that began before them without asking the archives.
//! - Not cleared at the launch epoch: an export is a file, and outlives it.

use super::combo::as_class_abbr;
use crate::event::{Event, Kind};
use crate::message_overlay::message_text_of;
use crate::EqModule;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::VecDeque;

/// The most leaving lines kept, newest. The owner's log has about 7 in a MB.
const LEFT_CAP: usize = 10_000;
/// How far back an own `/who` row is served, in log lines: about 8 MB of them.
pub const WHO_LINES: i64 = 100_000;
const WHO_CAP: usize = 1_000;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
struct WhoRow {
    ts: i64,
    seq: i64,
    classes: Vec<String>,
    race: Option<String>,
}

#[derive(Default, Serialize, Deserialize)]
pub struct ExportWitnessModule {
    first: Option<i64>,
    dropped: Option<i64>,
    /// (when, the item as the line spells it, how many at least), in log order.
    left: VecDeque<(i64, String, i64)>,
    who: VecDeque<WhoRow>,
    seq: i64,
    announce: crate::announce::Announce,
}

/// The item of a sale line whose payment is not coin, which the parser leaves unknown.
fn sold_for_other(text: &str) -> Option<&str> {
    let body = text.strip_prefix("You receive ")?.strip_suffix("(s).")?;
    let (paid, item) = body.rsplit_once(" for the ")?;
    (paid.contains(" from ") && !item.is_empty()).then_some(item)
}

/// The copies a line took away.
fn leaving<'a>(ev: &'a Event) -> Option<(&'a str, i64)> {
    match ev.kind_of() {
        Kind::Loot if ev.str("disposition") == Some("destroyed") => {
            Some((ev.str("item")?, ev.int("count").unwrap_or(1)))
        }
        Kind::Offer => Some((ev.str("item")?, ev.int("count").unwrap_or(1))),
        Kind::Coin if ev.str("source") == Some("vendor") => Some((ev.str("item")?, 1)),
        Kind::Unknown => Some((sold_for_other(message_text_of(ev.raw()))?, 1)),
        _ => None,
    }
}

/// An own `/who` row: one to three distinct known classes, or it says nothing.
fn who_row(ev: &Event) -> Option<WhoRow> {
    let classes = ev.arr_str("classes");
    let distinct = (1..classes.len()).all(|i| !classes[..i].contains(&classes[i]));
    let known = classes.iter().all(|c| as_class_abbr(c).is_some());
    ((1..=3).contains(&classes.len()) && distinct && known).then(|| WhoRow {
        ts: ev.ts(),
        seq: ev.seq(),
        classes: classes.iter().map(ToString::to_string).collect(),
        race: ev.str("race").map(str::to_string),
    })
}

impl ExportWitnessModule {
    pub fn new() -> Self {
        Self::default()
    }

    fn line(&mut self, ev: &Event) -> bool {
        if ev.kind_of() == Kind::SelfWho {
            let Some(row) = who_row(ev) else { return false };
            let oldest = ev.seq() - WHO_LINES;
            self.who.retain(|r| r.seq >= oldest);
            if self.who.len() == WHO_CAP {
                self.who.pop_front();
            }
            self.who.push_back(row);
            return true;
        }
        let Some((item, n)) = leaving(ev) else {
            return false;
        };
        if self.left.len() == LEFT_CAP {
            let gone = self.left.pop_front().map(|l| l.0);
            self.dropped = self.dropped.max(gone);
        }
        self.left.push_back((ev.ts(), item.to_string(), n));
        true
    }
}

impl EqModule for ExportWitnessModule {
    fn id(&self) -> &'static str {
        "exportWitness"
    }

    crate::persist_state!(keep: [], shared: []);

    fn reset(&mut self) {
        *self = Self::default();
    }

    fn on_event(&mut self, ev: &Event, _live: bool) {
        self.seq = ev.seq();
        // A line whose stamp does not read is no evidence of when.
        if ev.ts() == 0 {
            return;
        }
        let begins = self.first.is_none();
        self.first.get_or_insert(ev.ts());
        if self.line(ev) || begins {
            self.announce.changed(self.seq);
        }
    }

    /// Moves on a filed line and on the log's first. See [`crate::announce`].
    fn published_seq(&self) -> Option<i64> {
        Some(self.announce.cursor())
    }

    /// `{ first, dropped, left: [[ts, item, n]], who: [{ ts, classes, race? }] }`, in log order.
    fn snapshot(&self) -> Value {
        let who: Vec<Value> = (self.who.iter())
            .filter(|r| r.seq >= self.seq - WHO_LINES)
            .map(|r| match &r.race {
                Some(race) => json!({ "ts": r.ts, "classes": r.classes, "race": race }),
                None => json!({ "ts": r.ts, "classes": r.classes }),
            })
            .collect();
        json!({
            "seq": self.seq,
            "state": { "first": self.first, "dropped": self.dropped, "left": self.left, "who": who }
        })
    }
}

#[cfg(test)]
#[path = "export_witness_tests.rs"]
mod tests;
