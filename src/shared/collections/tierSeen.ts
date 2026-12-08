// shared/collections/tierSeen.ts — THE +N OF A PIECE IN THE COLLECTION BOOK. The inventory export never names a
// piece in the book, so its +N is the one the newest older export that still named it stated (coordinator's
// ruling for the owner, 2026-12-08, plan Q6: "use the +N from the newest older inventory export that still
// named the piece; if none did, show it as unknown. Say in the hover which export it came from").
//
// Older exports are not kept (the game rewrites one file), so the app remembers, per export file, each catalogue
// item's highest +N in every export it reads, with that export's time. Pure: the renderer keeps the record.

import type { CollectionCatalogue } from './catalogue'
import { heldByItemFromEntries } from './held'
import type { OwnershipEntry } from '../planner/ownership'

/** One remembered piece: the highest +N the export stated (0 for a name with none), and the export's own time. */
export interface TierSeenEntry {
  tier: number
  at: string
}

/** itemId (as a string key) -> what the newest export naming it said. */
export type TierSeen = Readonly<Record<string, TierSeenEntry>>

/** `prev` with every catalogue item this export (`entries`, written `at`) names, at its highest +N. The same
 *  object back when nothing moved, so a caller can skip the write. An older export never overwrites a newer. */
export function noteTiersSeen(prev: TierSeen, catalogue: CollectionCatalogue, entries: readonly OwnershipEntry[], at: string): TierSeen {
  const atMs = Date.parse(at)
  if (!Number.isFinite(atMs)) return prev
  let next: Record<string, TierSeenEntry> | null = null
  for (const [id, copies] of heldByItemFromEntries(catalogue, entries)) {
    const fromDump = copies.filter((c) => c.place !== 'collection')
    if (fromDump.length === 0) continue
    const tier = Math.max(...fromDump.map((c) => c.tier ?? 0))
    const key = String(id)
    const had = prev[key]
    if (had !== undefined && (Date.parse(had.at) > atMs || (had.at === at && had.tier === tier))) continue
    next ??= { ...prev }
    next[key] = { tier, at }
  }
  return next ?? prev
}

/** The export a remembered +N came from, in words for a hover: "your inventory export of 2026-12-08 10:33". */
export function seenExportWords(at: string): string {
  const d = new Date(at)
  if (Number.isNaN(d.getTime())) return 'an older inventory export'
  const two = (n: number): string => String(n).padStart(2, '0')
  return `your inventory export of ${String(d.getFullYear())}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}`
}

/** The record's key for an export: its file name, lowercased; null for no export. */
export function seenFileKey(path: string | null): string | null {
  const file = (path ?? '').split(/[\\/]/).pop()?.toLowerCase() ?? ''
  return file === '' ? null : file
}
