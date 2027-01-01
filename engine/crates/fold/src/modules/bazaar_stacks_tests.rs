//! Prices for a stack, and a decimal comma: shapes from the owner's archived log.

use super::super::rules_tests::{short, NAMES};
use super::super::{parse_trade, ItemIndex};
use crate::modules::bazaar_words::ITEM_TIER_CAP;

/// [`read`], with `?` on an offer that is listed and not counted.
fn read_sure(msg: &str) -> Vec<String> {
    let ix = ItemIndex::new(NAMES.iter().map(|s| s.to_string()));
    parse_trade(msg, &ix, ITEM_TIER_CAP)
        .iter()
        .map(|o| short(o) + if o.sure { "" } else { " ?" })
        .collect()
}

/// A price for a stack is no price for one. Shapes from the owner's log: the size is stated and
/// divides the price, or it is not and the offer is listed without one.
#[test]
fn a_stack_price_is_divided_by_its_size_or_not_counted() {
    for (msg, want) in [
        ("WTB Bone chips, 500p per 100 stack", "buy Bone Chips 5pp"),
        (
            "wts Bone Chips 500p per stack of 20",
            "sell Bone Chips 25pp",
        ),
        ("wts Bone Chips 500p per stack 20", "sell Bone Chips 25pp"),
        (
            "wts Bone Chips 500p a stack of 20, pst",
            "sell Bone Chips 25pp",
        ),
        ("wts Bone Chips 500p/stack of 20", "sell Bone Chips 25pp"),
        ("wts Bone Chips 500p per 20", "sell Bone Chips 25pp"),
        (
            "WTS Bone Chips stack of 100 for 5k",
            "sell Bone Chips x100 50pp",
        ),
        ("wts Bone Chips 500p a stack", "sell Bone Chips 500pp ?"),
        (
            "wts Bone Chips 6k a stack.  4 available.",
            "sell Bone Chips 6000pp ?",
        ),
        ("wts Bone Chips 500p stack", "sell Bone Chips 500pp ?"),
        ("wts Bone Chips stack 500p", "sell Bone Chips 500pp ?"),
        (
            "wts Bone Chips x5 stacks for 500p",
            "sell Bone Chips x5 100pp ?",
        ),
        // The price for one is stated first; the stack has a price of its own.
        (
            "WTS Bone Chips 200p each (quick) stack of 10 1800p pst",
            "sell Bone Chips 200pp",
        ),
        (
            "WTS Bone Chips 200p each stack of 10 1800p pst",
            "sell Bone Chips 200pp",
        ),
    ] {
        assert_eq!(read_sure(msg), [want], "{msg}");
    }
    assert_eq!(
        read_sure("WTS Bone Chips and Deepwater Ink 2k per stack"),
        ["sell Bone Chips 2000pp ?", "sell Deepwater Ink 2000pp ?"]
    );
    assert_eq!(
        read_sure("WTS Bone Chips stack of 20, Deepwater Ink 10 stack 2k per"),
        [
            "sell Bone Chips x20 2000pp ?",
            "sell Deepwater Ink 2000pp ?"
        ]
    );
    assert_eq!(
        read_sure("WTS 500p per stack of 20: Bone Chips | Gears"),
        ["sell Bone Chips 25pp", "sell Gears 25pp"]
    );
    // "stack of 20" here opens the next item.
    assert_eq!(
        read_sure("WTS Rain Caller 500p stack of 20 Bone Chips for 1k"),
        ["sell Rain Caller 500pp", "sell Bone Chips x20 50pp"]
    );
}

/// `1,5k` was read as a 1 and a price of 5k. It is 1.5k to many players, which is still a guess.
#[test]
fn a_decimal_comma_is_listed_and_not_counted() {
    assert_eq!(
        read_sure("WTS Rain Caller 1,5k"),
        ["sell Rain Caller 1500pp ?"]
    );
    assert_eq!(
        read_sure("WTS Rain Caller 12,25k obo"),
        ["sell Rain Caller 12250pp ?"]
    );
    assert_eq!(
        read_sure("WTS Rain Caller +4,5k"),
        ["sell Rain Caller +4 5000pp"]
    );
    assert_eq!(
        read_sure("WTS Rain Caller 1,500pp"),
        ["sell Rain Caller 1500pp"]
    );
    assert_eq!(
        read_sure("buying ssoy 4, 1k"),
        ["buy Short Sword of the Ykesha 1000pp"]
    );
}
