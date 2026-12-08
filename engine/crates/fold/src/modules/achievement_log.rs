//! `achievementLog`: every achievement the log says this character completed, first sighting each.
//!
//! - THE LINE. `[Sun Dec 06 23:31:39 2026] You have completed achievement: Race Unlock - Gnome`. It
//!   parses as nothing (an unknown line), except `Primary Class Unlock - <Class>`, which the parser
//!   reads as a `classUnlock` event (`who.rs`); both are read here off the line's own text, so the
//!   name is the game's, verbatim. Anchored at the message: a chat line quoting the sentence starts
//!   with its speaker, and `<Name> has completed achievement: …` is another player's.
//! - WHY. The achievements dump (`/outputfile achievements`) is a snapshot; an achievement completed
//!   after it was written stays `I` there until the next export (owner's screenshot, 2026-12-07: Race
//!   Unlock - Gnome listed "to earn" with all three factions at 2000/2000; the log had completed it
//!   seven hours after the dump). A completed achievement never un-completes, so the readers take
//!   the dump's `C` OR this ledger (`src/shared/achievementLog.ts`): the Factions tab's race unlocks
//!   and the Achievements tab.
//! - One row per achievement, case-folded, the first instant kept (the measured logs print a few
//!   hundred distinct names, so nothing is capped). A rebirth clears them.

use crate::event::{Event, Kind};
use crate::message_overlay::message_text_of;
use crate::EqModule;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::HashSet;

/// What the game prints before the achievement's name.
const COMPLETED_PREFIX: &str = "You have completed achievement: ";

/// The achievement a line (the message, its `[stamp] ` already off) says this character completed.
/// The one reader of the sentence: the quest log and the chains read it here too.
pub fn achievement_of(text: &str) -> Option<&str> {
    text.strip_prefix(COMPLETED_PREFIX)
}

#[derive(Debug, Clone, Serialize, Deserialize)]
struct AchievementRow {
    ts: i64,
    name: String,
}

#[derive(Default, Serialize, Deserialize)]
pub struct AchievementLogModule {
    /// Oldest first.
    rows: Vec<AchievementRow>,
    seen: HashSet<String>,
    seq: i64,
    announce: crate::announce::Announce,
}

impl AchievementLogModule {
    pub fn new() -> Self {
        Self::default()
    }

    /// A line naming a completed achievement files it, once. True when a row was filed.
    fn line(&mut self, ev: &Event) -> bool {
        let Some(name) = achievement_of(message_text_of(ev.raw())).map(str::trim) else {
            return false;
        };
        if name.is_empty() || !self.seen.insert(name.to_lowercase()) {
            return false;
        }
        self.rows.push(AchievementRow {
            ts: ev.ts(),
            name: name.to_string(),
        });
        true
    }
}

impl EqModule for AchievementLogModule {
    fn id(&self) -> &'static str {
        "achievementLog"
    }

    crate::persist_state!(keep: [], shared: []);

    fn reset(&mut self) {
        self.rows.clear();
        self.seen.clear();
        self.seq = 0;
        self.announce.reset();
    }

    fn on_event(&mut self, ev: &Event, _live: bool) {
        self.seq = ev.seq();
        let changed = match ev.kind_of() {
            Kind::Epoch => {
                self.rows.clear();
                self.seen.clear();
                true
            }
            Kind::Unknown | Kind::ClassUnlock => self.line(ev),
            _ => false,
        };
        if changed {
            self.announce.changed(self.seq);
        }
    }

    /// Moves on an achievement not seen before, or a rebirth. See [`crate::announce`].
    fn published_seq(&self) -> Option<i64> {
        Some(self.announce.cursor())
    }

    /// `[{ ts, name }]`, oldest first.
    fn snapshot(&self) -> Value {
        json!({ "seq": self.seq, "state": self.rows })
    }
}

#[cfg(test)]
#[path = "achievement_log_tests.rs"]
mod tests;
