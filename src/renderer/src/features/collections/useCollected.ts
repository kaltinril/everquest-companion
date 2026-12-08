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
import type { OwnershipPayload } from '@shared/planner/ownership'
import { noteTiersSeen, seenFileKey, type TierSeen } from '@shared/collections/tierSeen'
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

const SEEN_KEY = 'eq.collections.tierSeen'

/** The remembered +N per export file (shared/collections/tierSeen.ts), in localStorage; storage off: none. */
function loadSeen(file: string): TierSeen {
  try {
    const all = JSON.parse(localStorage.getItem(SEEN_KEY) ?? '{}') as Record<string, TierSeen | undefined>
    const mine = all[file]
    return mine !== null && typeof mine === 'object' ? mine : {}
  } catch {
    return {}
  }
}

function saveSeen(file: string, seen: TierSeen): void {
  try {
    const all = JSON.parse(localStorage.getItem(SEEN_KEY) ?? '{}') as Record<string, TierSeen>
    all[file] = seen
    localStorage.setItem(SEEN_KEY, JSON.stringify(all))
  } catch {
    /* storage off: the +N reads unknown next session */
  }
}

/** The +N each catalogue item had in the newest export that named it, this export noted in. */
function useTierSeen(own: OwnershipPayload, payload: CollectionsPayload): TierSeen {
  const file = seenFileKey(own.path)
  const seen = useMemo(() => {
    if (file === null) return {}
    const prev = loadSeen(file)
    return own.loadedAt === null ? prev : noteTiersSeen(prev, payload.catalogue, own.entries, own.loadedAt)
  }, [file, own, payload])
  useEffect(() => {
    if (file !== null && Object.keys(seen).length > 0) saveSeen(file, seen)
  }, [file, seen])
  return seen
}

/** The pieces in the book, given the export's own payload (before any collection row), each with the +N the
 *  newest older export that named it stated (plan Q6), or none: unknown. */
export function useCollectedItems(own: OwnershipPayload): CollectedItem[] {
  const { payload } = useCollectionsCatalogue()
  const { book } = useAchievementBook()
  const logged = useModule<AchievementLogSnap>(ACHIEVEMENT_LOG_MODULE)
  const seen = useTierSeen(own, payload)
  const pageDone = useMemo(() => pageDoneOf(payload.catalogue.pages, book, logged), [payload, book, logged])
  return useMemo(() => collectedItems(payload.catalogue, heldByItemFromEntries(payload.catalogue, own.entries), pageDone, seen), [payload, own, pageDone, seen])
}
