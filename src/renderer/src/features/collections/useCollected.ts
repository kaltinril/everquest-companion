// collections/useCollected.ts — THE PIECES IN THE COLLECTION BOOK, for every screen that says "you own it"
// (plans/2026-12-08-collections-owned-items.md, shared/owned.ts). The export never names a piece in the book,
// so this joins the three sources that say it is there:
//   - the book, from main (`collectionsCatalogue`: the install's Resources/Collection*.txt), asked once per
//     window and kept (main re-reads the files only when one moved, so a remount repaints at once);
//   - which pages are done, from the achievements export OR the log (`pageDoneOf`);
//   - the export's own rows, so a piece taken back out (it shows in the export again) is not in the book.
// `useGearOwnership` reads it and adds the pieces as `collection` rows (`withCollection`), so Gear, BiS, Plan,
// Effects, Gaps and Collections all see them; Pets adds them as a carry lane (`collectionCarryRows`).

import { useEffect, useMemo, useState } from 'react'
import { EMPTY_CATALOGUE, type CollectionsPayload } from '@shared/collections/catalogue'
import { heldByItemFromEntries } from '@shared/collections/held'
import { collectedItems, pageDoneOf, type CollectedItem } from '@shared/collections/view'
import { ACHIEVEMENT_LOG_MODULE, type AchievementLogSnap } from '@shared/achievementLog'
import type { OwnershipEntry } from '@shared/planner/ownership'
import { useAchievementBook } from '../achievements/useAchievementBook'
import { useModule } from '../../lib/useModule'

const NO_PAYLOAD: CollectionsPayload = { catalogue: EMPTY_CATALOGUE, dir: null, writtenAt: null, missing: [] }

/** The last catalogue this window read: a remount paints with it while it asks again. */
let lastCatalogue: CollectionsPayload | null = null

/** The collections book from the install; `ready` once the first read settled (a failed read is an empty book). */
export function useCollectionsCatalogue(): { ready: boolean; payload: CollectionsPayload } {
  const [state, setState] = useState<{ ready: boolean; payload: CollectionsPayload }>(() =>
    lastCatalogue === null ? { ready: false, payload: NO_PAYLOAD } : { ready: true, payload: lastCatalogue }
  )
  useEffect(() => {
    let alive = true
    window.eq.collectionsCatalogue().then(
      (payload) => {
        lastCatalogue = payload
        if (alive) setState((prev) => (prev.ready && prev.payload === payload ? prev : { ready: true, payload }))
      },
      () => {
        if (alive) setState((prev) => (prev.ready ? prev : { ready: true, payload: NO_PAYLOAD }))
      }
    )
    return () => {
      alive = false
    }
  }, [])
  return state
}

/** The pieces in the book, given the export's own rows (`OwnershipPayload.entries`, before any collection row). */
export function useCollectedItems(entries: readonly OwnershipEntry[]): CollectedItem[] {
  const { payload } = useCollectionsCatalogue()
  const { book } = useAchievementBook()
  const logged = useModule<AchievementLogSnap>(ACHIEVEMENT_LOG_MODULE)
  const pageDone = useMemo(() => pageDoneOf(payload.catalogue.pages, book, logged), [payload, book, logged])
  return useMemo(() => collectedItems(payload.catalogue, heldByItemFromEntries(payload.catalogue, entries), pageDone), [payload, entries, pageDone])
}
