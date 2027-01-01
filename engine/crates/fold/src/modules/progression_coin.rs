//! `progression`'s coin columns past their cap.
//!
//! Nothing is deleted. Past the cap the OLDEST coin lines are merged, as few as make room: one row
//! for the coin of one short stretch of time. A row never spans a zone line, a level, a login, an
//! ability purchase (a reincarnation is one) or a change of the experience line's kind (`stops`), so
//! a reader that files coin by zone, session, run, level or party files it where the lines were.
//!
//! * A MERCHANT SALE is never merged: each one pays for one loot of its item (`coinAttribution.ts`).
//! * A merged row stands one millisecond after its first line. The log stamps whole seconds, so it
//!   is never taken for the price of the item that was sold on loot in that second
//!   (`levelingGuideCoin.ts instantSales`). Those prices are kept beside it (`mergedSale*`).

use super::progression::TRIM_BATCH;
use serde::Serialize;
use std::collections::HashMap;
use std::mem::take;

/// Coin lines run ~480 a day on the owner's log, so six weeks stay as the log printed them.
const COIN_CAP: usize = 20_000;
/// What a merge brings the column down to, when its rows allow.
const COIN_ROOM: usize = COIN_CAP - 2 * TRIM_BATCH;
/// The newest lines, never merged: a week or more.
const COIN_RECENT: usize = 4_096;
/// The minutes one row may stand for, tried in order. All divide an hour, so an hour's or a local
/// day's edge never falls inside one (a time zone off the whole hour: not past the first).
const WIDTHS_MIN: [i64; 5] = [1, 2, 5, 15, 60];

/// A price one item sold for on loot, and how many merged lines paid it.
#[derive(Debug, Clone, Default, Serialize, serde::Deserialize)]
struct Price {
    item: String,
    /// Copper for one: the line's coin over the stack's count.
    each: f64,
    merged: i64,
}

/// `floors` as `shared/progressionFloors.ts` reads it: the coin column is whole from the start.
#[derive(Debug, Clone, Serialize, serde::Deserialize)]
struct Floors {
    coin: i64,
}

/// The coin columns, flattened into `ProgressionSnap`.
#[derive(Debug, Clone, Default, Serialize, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Coin {
    coin_ts: Vec<i64>,
    /// The whole amount in copper (10 copper = 1 silver = 1/10 gold = 1/100 platinum).
    coin_copper: Vec<i64>,
    /// The item a merchant paid for, as the line named it without its `(s)`; '' for other coin.
    coin_sold: Vec<String>,
    /// Said once the column reaches the cap, where a reader would take its length for a cut.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    floors: Option<Floors>,
    /// The prices of the merged sales on loot: item, copper for one, how many lines. Index-aligned.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    merged_sale_item: Vec<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    merged_sale_each: Vec<f64>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    merged_sale_lines: Vec<i64>,
    /// Per coin row, 1 + its index in `prices` when it alone is a sale on loot in its second, else 0.
    #[serde(skip_serializing_if = "crate::persist::output_only", default)]
    coin_price: Vec<u32>,
    #[serde(skip_serializing_if = "crate::persist::output_only", default)]
    prices: Vec<Price>,
    /// Each item's rows of `prices`.
    #[serde(skip_serializing_if = "crate::persist::output_only", default)]
    price_at: HashMap<String, Vec<u32>>,
    /// The second of the latest sale on loot: a second one in it makes both prices ambiguous.
    #[serde(skip_serializing_if = "crate::persist::output_only", default)]
    sale_ts: i64,
    /// The ability purchases' times, for `stops`.
    #[serde(skip_serializing_if = "crate::persist::output_only", default)]
    bought_ts: Vec<i64>,
    /// The length the next merge waits for, when the last one could not make full room.
    #[serde(skip_serializing_if = "crate::persist::output_only", default)]
    merge_at: usize,
}

impl Coin {
    pub fn push(&mut self, ts: i64, copper: i64, sold: String) {
        self.coin_ts.push(ts);
        self.coin_copper.push(copper);
        self.coin_sold.push(sold);
        self.coin_price.push(0);
    }

    /// A loot sold on the spot: its coin (0 when it sold for free) and its price for one.
    pub fn push_sale(&mut self, ts: i64, copper: i64, sale: (&str, i64)) {
        let alone = self.sale_ts != ts;
        self.sale_ts = ts;
        if !alone {
            let same = self.coin_ts.iter().rev().take_while(|&&t| t == ts);
            let n = self.coin_price.len() - same.count();
            self.coin_price[n..].fill(0);
        }
        if copper <= 0 {
            return;
        }
        self.push(ts, copper, String::new());
        if alone {
            let (item, count) = sale;
            let at = self.price_row(item, copper as f64 / count as f64);
            if let Some(p) = self.coin_price.last_mut() {
                *p = at + 1;
            }
        }
    }

    pub fn bought(&mut self, ts: i64) {
        self.bought_ts.push(ts);
    }

    /// The row of `prices` for an item at a price, added on first sight.
    fn price_row(&mut self, item: &str, each: f64) -> u32 {
        if let Some(rows) = self.price_at.get(item) {
            if let Some(&i) = rows.iter().find(|&&i| self.prices[i as usize].each == each) {
                return i;
            }
        }
        let i = self.prices.len() as u32;
        self.prices.push(Price {
            item: item.to_string(),
            each,
            merged: 0,
        });
        self.price_at.entry(item.to_string()).or_default().push(i);
        i
    }

    /// The column is long enough to merge. Also says, from the cap on, that it is whole.
    pub fn is_full(&mut self) -> bool {
        let n = self.coin_ts.len();
        if n >= COIN_CAP && self.floors.is_none() {
            self.floors = Some(Floors { coin: 0 });
        }
        n >= self.merge_at.max(COIN_CAP + TRIM_BATCH)
    }

    /// Merge the oldest lines until the column is down to `COIN_ROOM`. `stops`: the instants no row
    /// may span; the ability purchases are added here.
    pub fn merge_oldest(&mut self, mut stops: Vec<i64>) {
        stops.extend_from_slice(&self.bought_ts);
        stops.sort_unstable();
        for minutes in WIDTHS_MIN {
            let over = self.coin_ts.len().saturating_sub(COIN_ROOM);
            if over == 0 {
                break;
            }
            self.merge_pass(minutes * 60_000, &stops, over);
        }
        self.merge_at = self.coin_ts.len() + TRIM_BATCH;
        let merged = || self.prices.iter().filter(|p| p.merged > 0);
        let item = merged().map(|p| p.item.clone()).collect();
        let each = merged().map(|p| p.each).collect();
        let lines = merged().map(|p| p.merged).collect();
        self.merged_sale_item = item;
        self.merged_sale_each = each;
        self.merged_sale_lines = lines;
    }

    /// One pass from the oldest row at one width, until `over` rows are gone or the recent lines begin.
    fn merge_pass(&mut self, width: i64, stops: &[i64], over: usize) {
        let n = self.coin_ts.len();
        let last = n.saturating_sub(COIN_RECENT);
        let (mut at, mut kept) = (0, 0);
        while at < last && at - kept < over {
            let ts = self.coin_ts[at];
            let slot = ts.div_euclid(width);
            let stop = stops.partition_point(|&s| s <= ts);
            let next = stops.get(stop).copied().unwrap_or(i64::MAX);
            let run = self.coin_ts[at..]
                .iter()
                .take_while(|&&t| t >= ts && t < next && t.div_euclid(width) == slot)
                .count();
            kept = self.merge_run(at, at + run, kept);
            at += run;
        }
        self.coin_ts.drain(kept..at);
        self.coin_copper.drain(kept..at);
        self.coin_sold.drain(kept..at);
        self.coin_price.drain(kept..at);
    }

    /// Rows `from..to` written at `kept` on, their plain coin as one row. Returns the next free row.
    fn merge_run(&mut self, from: usize, to: usize, mut kept: usize) -> usize {
        let plain = |c: &Self, i: usize| c.coin_sold[i].is_empty();
        let Some(first) = (from..to).find(|&i| plain(self, i)) else {
            return self.move_rows(from..to, kept);
        };
        let lines: Vec<usize> = (first..to).filter(|&i| plain(self, i)).collect();
        if lines.len() < 2 {
            return self.move_rows(from..to, kept);
        }
        let copper = lines.iter().map(|&i| self.coin_copper[i]).sum();
        self.keep_prices(&lines);
        // Off the whole second (see the header); a row merged before already is.
        let second = self.coin_ts[first];
        let ts = second | 1;
        // Two lines or more became one, so the merged row never lands on a row not yet read.
        let mut placed = false;
        for i in from..to {
            if !placed && i > first && self.coin_ts[i] > second {
                kept = self.put(kept, ts, copper);
                placed = true;
            }
            if !plain(self, i) {
                kept = self.move_rows(i..i + 1, kept);
            }
        }
        if placed {
            kept
        } else {
            self.put(kept, ts, copper)
        }
    }

    /// Count the prices of `lines` that are alone in their second.
    fn keep_prices(&mut self, lines: &[usize]) {
        for (k, &i) in lines.iter().enumerate() {
            let same = |j: Option<&usize>| j.is_some_and(|&j| self.coin_ts[j] == self.coin_ts[i]);
            let alone = !same(lines.get(k + 1)) && !(k > 0 && same(lines.get(k - 1)));
            if self.coin_price[i] > 0 && alone {
                self.prices[self.coin_price[i] as usize - 1].merged += 1;
            }
        }
    }

    fn put(&mut self, at: usize, ts: i64, copper: i64) -> usize {
        self.coin_ts[at] = ts;
        self.coin_copper[at] = copper;
        self.coin_sold[at] = String::new();
        self.coin_price[at] = 0;
        at + 1
    }

    /// Move rows down to `to`, which is never past the first of them.
    fn move_rows(&mut self, rows: std::ops::Range<usize>, mut to: usize) -> usize {
        for i in rows {
            if i != to {
                self.coin_ts[to] = self.coin_ts[i];
                self.coin_copper[to] = self.coin_copper[i];
                self.coin_sold[to] = take(&mut self.coin_sold[i]);
                self.coin_price[to] = self.coin_price[i];
            }
            to += 1;
        }
        to
    }
}
