// shared/owned.ts — ITEMS IN THE COLLECTION STILL COUNT AS OWNED (plans/2026-12-08-collections-owned-items.md,
// requirements/owned-items.md). The one seam every "you own X, use it" reader goes through.
//
// The owner, 2026-12-08: collected items "can be take out and put back in at will", so a piece on a completed
// collection page is owned and usable; recommendations should say, in effect, "you have this item, we know
// because of the achievement, go ahead and use it on you or your pet as it's better than what you got".
// Taking a piece out un-completes the page in game, but the achievement stays.
//
// The inventory export never names a piece that is in the book, so the collected pieces (`collectedItems`
// in shared/collections/view.ts: a done page's pieces the export names nowhere) are added here as rows:
//   - `withCollection(payload, collected)`: the ownership payload (Gear, BiS, Plan, Effects, Gaps,
//     Collections) with one `collection` row per piece;
//   - `collectionCarryRows(entries)`: those rows as carry rows in a `collection` lane (Pets).
// And the words, so every screen says it the same way (RULES.md rule 21): `ownedNote`. No `+N`: the export never sees the piece (plan Q6).

import type { CarryRow } from './carryAll'
import type { CollectedItem } from './collections/view'
import { ownershipKey, type OwnershipEntry, type OwnershipPayload, type OwnershipRow } from './planner/ownership'

/** The place's name on every screen. */
export const IN_COLLECTION = 'In collection'
/** What to do before using the piece. */
export const TAKE_OUT_OF_COLLECTION = 'take it out of the collection window'
/** The lane a collected piece rides in carry rows. */
export const COLLECTION_LANE = 'collection'
/** A collected piece's row section: no export table names it. */
export const COLLECTION_SECTION = 'Collection'

/** What a screen says about a piece from a place that needs words of its own (only the collection, today). */
export interface OwnedNote {
  /** the From / where words: "In collection" */
  source: string
  /** the step before using it: "take it out of the collection window" */
  action: string
  /** the hover sentence: why the app says you own it, and what to do */
  why: string
}

const COLLECTION_NOTE: OwnedNote = {
  source: IN_COLLECTION,
  action: TAKE_OUT_OF_COLLECTION,
  why: `You completed this collection page (its achievement says so), so you own this piece even though your inventory export does not list it. Pieces come out and go back in at will: ${TAKE_OUT_OF_COLLECTION} to use it on you or your pet.`
}

/** The words for a place (an `OwnershipPlace` or a carry lane); null for the export's own places, which say
 *  where they are already. Every screen that recommends an owned piece reads this, so they all say the same. */
export function ownedNote(place: string): OwnedNote | null {
  return place === 'collection' || place === COLLECTION_LANE ? COLLECTION_NOTE : null
}

/** The action as a sentence start: "Take it out of the collection window". */
export function actionSentence(note: OwnedNote): string {
  return note.action.charAt(0).toUpperCase() + note.action.slice(1)
}

/** One `collection` ownership row for a collected piece. */
export function collectionRow(c: CollectedItem): OwnershipRow {
  return {
    key: ownershipKey(c.name),
    name: c.name,
    rawName: c.name,
    place: 'collection',
    location: `${COLLECTION_SECTION}: ${c.pageTitle}`,
    count: 1,
    section: COLLECTION_SECTION,
    exaltation: false,
    containment: 'top',
    itemId: c.itemId,
    line: 0
  }
}

/** The payload with one `collection` row per collected piece, filed under its key beside the export's rows.
 *  The same payload object back when there is nothing to add, so a reader memoized on it does not move. */
export function withCollection(payload: OwnershipPayload, collected: readonly CollectedItem[]): OwnershipPayload {
  if (collected.length === 0) return payload
  const byKey = new Map<string, OwnershipRow[]>(payload.entries.map(([k, rows]) => [k, [...rows]]))
  for (const c of collected) {
    const row = collectionRow(c)
    const rows = byKey.get(row.key)
    if (rows) rows.push(row)
    else byKey.set(row.key, [row])
  }
  const entries: OwnershipEntry[] = [...byKey]
  return { ...payload, entries }
}

/** The payload's `collection` rows (`withCollection`) as carry rows in the `collection` lane, for readers that
 *  walk carry rows (Pets). Lines count down from -1 so none meets an export line. */
export function collectionCarryRows(entries: readonly OwnershipEntry[]): CarryRow[] {
  const out: CarryRow[] = []
  for (const [, rows] of entries) {
    for (const r of rows) {
      if (r.place !== 'collection') continue
      out.push({ name: r.name, searchKey: r.name.toLowerCase(), location: r.location, count: r.count, lane: COLLECTION_LANE, line: -(out.length + 1) })
    }
  }
  return out
}
