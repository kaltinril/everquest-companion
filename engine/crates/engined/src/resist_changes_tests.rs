//! The cursor and the paging. The crossing of the wire is `tests/state.rs`.

use fold::modules::resist::ledger::ResistLedgerStore;
use fold::modules::resist::ledger_file::{seed_store, LedgerSource, UserLedgerFile};

use super::{page, Page};

fn ledger(keys: &[(&str, usize)]) -> Vec<LedgerSource> {
    let sources: Vec<String> = keys
        .iter()
        .map(|(key, mobs)| {
            let rows: Vec<String> = (0..*mobs)
                .map(|n| {
                    format!(
                        r#"{{"mobKey":"mob {n}","spellKey":"malosi","family":"cast","casterKind":"self","casterLevel":51,"mobLevel":20,"debuffs":"","rank":0,"overchannel":false,"week":"2026-W34","resist":1,"land":2,"dmg":{{}},"firstTs":1,"lastTs":2}}"#
                    )
                })
                .collect();
            format!(r#"{{"key":"{key}","rows":[{}]}}"#, rows.join(","))
        })
        .collect();
    let text = format!(r#"{{"version":3,"sources":[{}]}}"#, sources.join(","));
    serde_json::from_str::<UserLedgerFile>(&text)
        .expect("a ledger")
        .sources
}

const ME: &str = "primitive_freeport";

/// A ledger with `mobs` rows in this character's bucket, and another character's beside it.
fn holding(mobs: usize) -> ResistLedgerStore {
    let mut store = ResistLedgerStore::new();
    seed_store(&mut store, ledger(&[(ME, mobs), ("someone_bertox", 3)]));
    store
}

fn ask(store: &ResistLedgerStore, since: Option<&str>, limit: usize) -> Page {
    page(store, ME, 7, since, limit).expect("a bucket")
}

fn mobs(page: &Page) -> Vec<&str> {
    page.rows.iter().map(|r| r.mob_key.as_str()).collect()
}

#[test]
fn the_first_read_is_the_whole_bucket_in_pages_and_the_next_is_empty() {
    let store = holding(5);
    let first = ask(&store, None, 2);
    assert!(first.reset && first.more);
    assert_eq!(first.source, ME);
    assert_eq!(mobs(&first), ["mob 0", "mob 1"]);
    let second = ask(&store, Some(&first.cursor), 2);
    assert!(!second.reset && second.more);
    let third = ask(&store, Some(&second.cursor), 2);
    assert_eq!(mobs(&third), ["mob 4"]);
    assert!(!third.more, "and nobody else's rows are in it");
    let quiet = ask(&store, Some(&third.cursor), 2);
    assert!(quiet.rows.is_empty() && !quiet.reset && !quiet.more);
}

#[test]
fn a_row_that_moves_between_two_pages_is_in_the_next_read() {
    let mut store = holding(4);
    let first = ask(&store, None, 2);
    // `mob 0` was on the page already taken.
    store.bucket_mut(ME).row_at(0, 9).land += 1;
    let second = ask(&store, Some(&first.cursor), 2);
    assert_eq!(mobs(&second), ["mob 2", "mob 3"]);
    let next = ask(&store, Some(&second.cursor), 2);
    assert_eq!(mobs(&next), ["mob 0"]);
    assert_eq!(next.rows[0].land, 3, "its whole value, not what was added");
    assert!(!next.reset);
}

#[test]
fn a_cursor_from_another_fold_or_a_replaced_bucket_starts_over() {
    let mut store = holding(2);
    let done = ask(&store, None, 10);
    let other = page(&store, ME, 8, Some(&done.cursor), 10).expect("a bucket");
    assert!(other.reset);
    assert_eq!(other.rows.len(), 2);
    assert!(ask(&store, Some("junk"), 10).reset);
    store.begin_source(ME);
    let replaced = ask(&store, Some(&done.cursor), 10);
    assert!(replaced.reset && replaced.rows.is_empty());
}
