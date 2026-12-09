// shared/collectionLog.ts — THE `collectionLog` MODULE'S SHAPE, and the key its readers join on.
//
// The engine folds it (`collection_log.rs`): each `You looted a <item> from <source> and stored it in your
// collections` line of this character's log (the Loot window's Auto-collect, game 2026-12-08), one row per
// base name (` +N` stripped, case folded), the latest filing kept, oldest first.
//
// THE RULE: a piece the log says went into the book is In collection at once, without waiting for its
// page's achievement (`collections/view.ts collectedItems`, read by shared/owned.ts and the Collections
// tab). A copy in the inventory export still means it was taken back out (owner, 2026-12-08: pieces come
// out at will). The `Added N items to your collections.` line is not read (owner ruling). Pure, relative
// imports.

import { ownershipKey } from './planner/ownership'

export const COLLECTION_LOG_MODULE = 'collectionLog'

/** One filing: when the log said it, the base name as the line spelled it, and the ` +N` it stated. */
export interface CollectionLogRow {
  ts: number
  item: string
  tier?: number
}

/** The `collectionLog` module's published state, oldest filing first. */
export type CollectionLogSnap = CollectionLogRow[]

const NONE: ReadonlySet<string> = new Set()

/** The pieces the log filed in the book, by `ownershipKey` (the key the catalogue's names join on). */
export function loggedCollected(snap: readonly CollectionLogRow[] | null | undefined): ReadonlySet<string> {
  if (snap === null || snap === undefined || snap.length === 0) return NONE
  return new Set(snap.map((r) => ownershipKey(r.item)))
}
