//! Prices for a stack in trade chat, for [`super::bazaar_parse`]. A stack's price is never one's
//! price: a stated size divides it ("500p per stack of 20" is 25 each), and with no size the offer
//! is listed and not counted (owner, 2026-10-13: a wrong count is worse than a missing one).

use super::{bare_at, price_at, Parser, Tok, AFTER_BARE_PRICE, SEPARATORS};

/// The stack a price is for, read from the words right after the price.
pub struct Lot {
    /// How many it holds, when the line says.
    pub size: Option<u32>,
    /// The tokens the words span.
    pub used: usize,
}

fn word(t: &[Tok], i: usize) -> &str {
    t.get(i).map_or("", |x| x.n.as_str())
}

/// A bare count over one: `20`, `100`, not `+5` or `20k`.
fn count(t: &[Tok], i: usize) -> Option<u32> {
    let x = t.get(i)?;
    let digits = x.raw.starts_with(|c: char| c.is_ascii_digit());
    x.n.parse().ok().filter(|n| digits && *n > 1)
}

pub fn is_stack(t: &[Tok], i: usize) -> bool {
    matches!(word(t, i), "stack" | "stacks")
}

/// `of 20`, or a `20` nothing follows ("per stack 20"), at `i`.
fn size_after(t: &[Tok], i: usize) -> Option<(u32, usize)> {
    if word(t, i) == "of" {
        return count(t, i + 1).map(|n| (n, 2));
    }
    count(t, i).filter(|_| ends(t, i)).map(|n| (n, 1))
}

/// Does the offer end with the token at `i`: the message, a separator or a closing word comes next?
fn ends(t: &[Tok], i: usize) -> bool {
    t[i].raw.ends_with('.')
        || t.get(i + 1).is_none_or(|x| {
            SEPARATORS.contains(&x.raw.as_str()) || AFTER_BARE_PRICE.contains(&x.n.as_str())
        })
}

/// The lot a price is for, `i` being the token just past the price: "a stack", "per stack of 20",
/// "/stack", "per 100 stack", "per 100". None when the words open something else: the next item
/// ("500p stack of 20 Bone Chips"), or the stack's own price after the price of one ("200p each
/// stack of 10 1800p").
pub fn lot_after(t: &[Tok], i: usize) -> Option<Lot> {
    let per = word(t, i) == "per";
    let article =
        per || matches!(word(t, i), "a" | "each" | "ea") || t.get(i).is_some_and(|x| x.raw == "/");
    let mut at = i + usize::from(article);
    let before = count(t, at).filter(|_| article);
    at += usize::from(before.is_some());
    let mut size = before;
    if is_stack(t, at) {
        let after = size_after(t, at + 1);
        if !article && !ends(t, at + after.map_or(0, |(_, n)| n)) {
            return None;
        }
        at += 1 + after.map_or(0, |(_, n)| n);
        size = match (before, after) {
            // "per 2 stacks of 20": not worth a guess.
            (Some(_), Some(_)) => None,
            (b, a) => b.or(a.map(|(n, _)| n)),
        };
    } else if !per || before.is_none() {
        return None;
    }
    if price_at(t, at).is_some_and(|(_, n)| !bare_at(t, at, n)) {
        return None;
    }
    Some(Lot { size, used: at - i })
}

/// "stack", "stack of 20" before any price, at `i`: the size when stated, and the tokens it spans.
pub fn stack_at(t: &[Tok], i: usize) -> Option<(Option<u32>, usize)> {
    if !is_stack(t, i) {
        return None;
    }
    let of = word(t, i + 1) == "of";
    let size = count(t, i + 2).filter(|_| of);
    Some((size, if size.is_some() { 3 } else { 1 }))
}

/// A price with the words after it read.
pub struct Stated {
    /// Platinum, for one when the words state a stack's size.
    pub pp: f64,
    /// A guess: no unit, or a stack of no stated size.
    pub bare: bool,
    /// `each` follows or `paying` stands before, so it prices every unpriced item before it.
    pub each: bool,
    /// It is a price for a stack.
    pub lot: bool,
    /// The token just past it and its words.
    pub end: usize,
}

impl Parser<'_> {
    /// The price `pp` starting at `at`.
    pub(super) fn stated(&self, pp: f64, at: usize) -> Stated {
        let (_, used) = price_at(&self.t, at).unwrap_or((pp, 1));
        let past = at + used;
        let each = matches!(word(&self.t, past), "each" | "ea" | "per")
            || (at > 0 && matches!(word(&self.t, at - 1), "paying" | "offering"));
        let no_unit = bare_at(&self.t, at, used);
        let Some(lot) = lot_after(&self.t, past) else {
            return Stated {
                pp,
                bare: no_unit,
                each,
                lot: false,
                end: past,
            };
        };
        Stated {
            pp: lot.size.map_or(pp, |n| pp / f64::from(n)),
            bare: no_unit || lot.size.is_none(),
            each,
            lot: true,
            end: past + lot.used,
        }
    }

    /// "Bone Chips stack of 100 for 5k", "Bone Chips stack 500p": the unpriced item before it is
    /// sold by the stack, its count the size when stated.
    pub(super) fn try_stack(&mut self, i: usize) -> Option<usize> {
        let last = self.last.filter(|k| self.out[*k].price_pp.is_none())?;
        let (size, used) = stack_at(&self.t, i)?;
        self.stacks.push((last, size.is_some()));
        if size.is_some() {
            self.out[last].qty = size;
        }
        self.fresh = true;
        Some(i + used)
    }

    /// A stack's price counts only as a total over its stated size: "stack 500p" and "stack of 20,
    /// 2k per" say what a stack costs, or what one does.
    pub(super) fn mark_stacks(&mut self) {
        for (k, sized) in &self.stacks {
            let o = &mut self.out[*k];
            if o.price_pp.is_some() && (!sized || o.each) {
                o.sure = false;
            }
        }
    }
}

#[cfg(test)]
#[path = "bazaar_stacks_tests.rs"]
mod tests;
