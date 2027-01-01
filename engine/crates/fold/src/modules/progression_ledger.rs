//! `progression`'s coin and death columns.
//!
//! Coin is what the log says ARRIVED: every `coin` line whatever its source (corpse, a destroyed
//! item's payout, a merchant sale), plus the price auto-sold loot carried. The parser keeps no field
//! for that price, so it is read off the raw line. Deaths are counted as printed; a `slain by` a
//! groupmate is a charm, and is counted all the same.
//!
//! A merchant sale also keeps the item it was for (`coinSold`, '' for every other coin), so the
//! app can credit the sale to the zone the item was looted in (owner ask, 2026-10-13: loot carried
//! out of a zone and sold elsewhere is still that zone's income). Past its cap the coin column is
//! merged, never cut: `progression_coin`.

use super::progression::cap_drop;
use super::progression_coin::Coin;
use crate::event::{Event, Kind};
use crate::message_overlay::message_text_of;
use serde::Serialize;

const DEATH_CAP: usize = 4_000;

/// The coin and death columns, flattened into `ProgressionSnap`.
#[derive(Debug, Clone, Default, Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Ledger {
    #[serde(flatten)]
    pub(super) coin: Coin,
    death_ts: Vec<i64>,
    /// The killer as the line named it; '' for the bare `You died.` shape.
    death_killer: Vec<String>,
    #[serde(skip_serializing_if = "crate::persist::output_only", default)]
    dropped_death: bool,
}

/// Σ of every `<n> <denomination>` pair in `text`, in copper. `None` when it states none.
fn copper_in(text: &str) -> Option<i64> {
    let words: Vec<&str> = text.split_whitespace().collect();
    let mut total = None;
    for pair in words.windows(2) {
        let per = match pair[1].trim_end_matches([',', '.']) {
            "platinum" => 1000,
            "gold" => 100,
            "silver" => 10,
            "copper" => 1,
            _ => continue,
        };
        if let Ok(n) = pair[0].replace(',', "").parse::<i64>() {
            total = Some(total.unwrap_or(0) + n * per);
        }
    }
    total
}

/// The copper a coin line, or a loot line that sold its item on the spot, brought in.
pub(super) fn copper_of(ev: &Event) -> Option<i64> {
    match ev.kind_of() {
        // Only the clause before `from`: a merchant's name or the item sold follows it.
        Kind::Coin => copper_in(
            message_text_of(ev.raw())
                .split(" from ")
                .next()
                .unwrap_or_default(),
        ),
        Kind::Loot if is_loot_sale(ev) => ev
            .raw()
            .split_once(" sold it for ")
            .and_then(|(_, price)| copper_in(price)),
        _ => None,
    }
}

/// A loot the game sold on the spot.
fn is_loot_sale(ev: &Event) -> bool {
    ev.kind_of() == Kind::Loot && ev.str("disposition") == Some("sold")
}

/// Its item, and how many of it.
fn sale_of<'a>(ev: &'a Event) -> (&'a str, i64) {
    (
        ev.str("item").unwrap_or_default(),
        ev.int("count").unwrap_or(1),
    )
}

/// The item a merchant sale was for: `... from Klok Nylsi for the Brownie Brain(s).` -> `Brownie Brain`.
fn sold_item(ev: &Event) -> String {
    if ev.str("source") != Some("vendor") {
        return String::new();
    }
    ev.raw()
        .rsplit_once(" for the ")
        .map(|(_, item)| {
            item.trim_end_matches('.')
                .trim_end_matches("(s)")
                .trim()
                .to_string()
        })
        .unwrap_or_default()
}

impl Ledger {
    /// Folds one event. True when a column moved.
    pub fn fold(&mut self, ev: &Event) -> bool {
        match ev.kind_of() {
            Kind::PlayerDeath => self.push_death(ev.ts(), ev.str("killer").unwrap_or_default()),
            Kind::AaSpend => {
                self.coin.bought(ev.ts());
                false
            }
            Kind::Coin | Kind::Loot => self.push_coin(ev),
            _ => false,
        }
    }

    fn push_coin(&mut self, ev: &Event) -> bool {
        let copper = copper_of(ev).unwrap_or(0);
        if is_loot_sale(ev) {
            self.coin.push_sale(ev.ts(), copper, sale_of(ev));
        } else if copper > 0 {
            self.coin.push(ev.ts(), copper, sold_item(ev));
        }
        copper > 0
    }

    fn push_death(&mut self, ts: i64, killer: &str) -> bool {
        // A bare `You died.` within a second of a `slain by` line is the same death told twice.
        if killer.is_empty() && self.death_ts.last().is_some_and(|&t| ts - t <= 1000) {
            return false;
        }
        self.death_ts.push(ts);
        self.death_killer.push(killer.to_string());
        true
    }

    /// Enforce the death cap. Returns how many entries went.
    pub fn trim(&mut self) -> i64 {
        let d = cap_drop(DEATH_CAP, self.death_ts.len());
        self.death_ts.drain(0..d);
        self.death_killer.drain(0..d);
        self.dropped_death |= d > 0;
        d as i64
    }

    /// The oldest instant the deaths are still complete from, once any has dropped.
    pub fn floor(&self) -> Option<i64> {
        self.death_ts
            .first()
            .filter(|_| self.dropped_death)
            .copied()
    }
}
