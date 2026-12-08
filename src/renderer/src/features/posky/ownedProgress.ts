// posky/ownedProgress.ts — THE HELD COUNTS WITH THE COLLECTION BOOK IN THEM (plans/2026-12-08-collections-owned-items.md,
// S3, path B). The progress main keeps holds what the inventory export saw; a piece on a completed collection page is
// named nowhere in it, yet it is owned (owner, 2026-12-08: collected items "can be take out and put back in at will").
// Every reader of held counts (the Plane of Sky counts and its reward inference, the Quests evidence and loot warning,
// the World map's "you have it", planner progress, the "where" hovers) reads `useOwnedProgress` instead of
// `useHeldProgress`: the same progress with the pieces added to `inventory` and as an `inCollection` storage
// (shared/owned.ts `withCollectionHeld`), from the one collected list `useGearOwnership` builds. Read-only: the setter
// is the store's, and a write takes main's reply, never this merged copy.

import type { ProgressState } from '@shared/types'
import { withCollectionHeld } from '@shared/owned'
import { useGearOwnership } from '../gear/gearData'
import { type Kept, kept } from '../../lib/kept'
import { useHeldProgress } from './progressStore'

/** One merged copy per (progress, pieces): every reader shares it, so nothing downstream moves for nothing. */
const OWNED: Kept<ProgressState | null> = { last: null }

export function useOwnedProgress(): [ProgressState | null, (p: ProgressState) => void] {
  const [progress, set] = useHeldProgress()
  const { collected } = useGearOwnership()
  const key = collected.map((c) => `${String(c.itemId)}:${String(c.tier ?? '')}`).join(',')
  const owned = kept(OWNED, [progress, key], () => (progress === null ? null : withCollectionHeld(progress, collected)))
  return [owned, set]
}
