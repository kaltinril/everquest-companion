//! How many summoned pets one owner holds at once, read off each line's own time (Kunark readiness
//! plan item 17; requirements/pet-rules.md, 2026-12-02).
//!
//! Before Rulers of Kunark a player has one summoned pet, and a new summon despawns the old one
//! without a line: the successor's claim is the only evidence (world-model law 4). From launch
//! certain loadouts hold several at once, so a claim retires nothing until the owner would hold one
//! too many. The switch is the line's own epoch ms against `epoch::KUNARK_LAUNCH_MS` (2026-12-08
//! 14:00 UTC, the launch downtime's start), the way `gaps_players::player_level_cap` reads the level
//! cap, so an old log keeps reading the old way and no wall clock is consulted.
//!
//! Built before any multi-pet line was seen (owner, relayed 2026-12-02: "make your best guess.
//! We'll fix it on go-live day."). The plan's item 17 lists what to check against the first log.

use crate::epoch::kunark_live_at;

/// Summoned pets per owner before Rulers of Kunark.
pub const SUMMONED_PET_CAP: usize = 1;

/// Summoned pets per owner from Rulers of Kunark (2026-12-08). Source, the Artes page
/// (everquestlegends.com news, 2026-11-24, in docs/community/plans/2026-11-28-kunark/sources.md):
/// "Summoner Arte: 3 pet classes (Nec, Mag, Enc, Bst) -> one pet each; only one charm at a time"
/// and "Bifurcation Invocation: 2+ pet classes -> two summoned pets"; "Only one Arte active", and an
/// active Arte "suppresses your stance or invocation", so the stated most is three. The client's
/// limit line (`You cannot have more pets: you have %1, and the Summoner Arte allows %2.`) carries
/// the number as a blank: once YOUR line states it, `%2` is your cap instead of this guess
/// (`world/succession.rs`); a group mate's pets keep this one.
pub const KUNARK_SUMMONED_PET_CAP: usize = 3;

/// The cap the line's date puts in force.
pub fn summoned_cap(several: bool) -> usize {
    if several {
        KUNARK_SUMMONED_PET_CAP
    } else {
        SUMMONED_PET_CAP
    }
}

/// True when a line stamped `ts` (its epoch ms, read through the PC's zone) was written at or after
/// Rulers of Kunark's launch instant. A line with no readable stamp (`ts` 0, a test's JSON event)
/// keeps today's one-pet rule: the doubtful case leaves a pet's later swings on an "owner unknown"
/// row rather than crediting a name nobody vouched for.
#[must_use]
pub fn several_pets(ts: i64) -> bool {
    kunark_live_at(ts)
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A stamp read through `zone`, the way the parser reads a line before the fold sees it.
    fn at(zone: &str, stamp: &str) -> i64 {
        eqlog::Clock::new(eqlog::Tz::get(zone).unwrap()).parse_eq_timestamp(stamp)
    }

    #[test]
    fn one_pet_up_to_the_launch_instant_and_three_from_it_in_any_zone() {
        // 2026-12-08 14:00Z: 06:00 in Los Angeles, 09:00 in New York.
        for (zone, before, launch) in [
            (
                "America/Los_Angeles",
                "Tue Dec 08 05:59:59 2026",
                "Tue Dec 08 06:00:00 2026",
            ),
            (
                "America/New_York",
                "Tue Dec 08 08:59:59 2026",
                "Tue Dec 08 09:00:00 2026",
            ),
        ] {
            assert!(!several_pets(at(zone, before)), "{zone} {before}");
            assert!(several_pets(at(zone, launch)), "{zone} {launch}");
            assert!(
                !several_pets(at(zone, "Tue Dec 08 00:00:00 2026")),
                "{zone}: local midnight is no longer the switch"
            );
        }
        let la = "America/Los_Angeles";
        assert!(several_pets(at(la, "Fri Jan 01 09:00:00 2027")));
        assert!(!several_pets(at(la, "Sat Oct 10 18:13:30 2026")));
        assert_eq!(summoned_cap(false), 1);
        assert_eq!(summoned_cap(true), 3);
    }

    #[test]
    fn a_line_with_no_readable_stamp_keeps_one_pet() {
        assert!(!several_pets(0));
    }
}
