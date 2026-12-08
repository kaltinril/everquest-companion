// collections/useCollections.ts — the Collections tab's three sources, joined:
//   - the book, from main (`collectionsCatalogue`: the install's Resources/Collection*.txt);
//   - where the character in play holds each item, from the Gear tab's ownership read of their
//     newest `/outputfile inventory` dump, re-asked when main picks up a rewritten dump;
//   - which chapters are done, from the achievements dump (`Collections: <chapter>`), re-asked by
//     useAchievementBook when that dump is re-read, OR from the log's completion of that achievement
//     (the `achievementLog` module, which also files the client's `You have completed the collection
//     chapter <chapter>.`), so a chapter finished after the export reads done (`chapterDoneOf`).
// The tab is keyed by character (App.tsx), so a character switch remounts it and asks again.

import { useEffect, useMemo, useState } from 'react'
import type { CollectionsPayload } from '@shared/collections/catalogue'
import { EMPTY_CATALOGUE } from '@shared/collections/catalogue'
import { heldByItemFromEntries, type HeldCopy } from '@shared/collections/held'
import { chapterDoneOf, pageDoneOf, withCollected } from '@shared/collections/view'
import { ACHIEVEMENT_LOG_MODULE, type AchievementLogSnap } from '@shared/achievementLog'
import type { OwnershipPayload } from '@shared/planner/ownership'
import { useAchievementBook } from '../achievements/useAchievementBook'
import { useModule } from '../../lib/useModule'

export interface CollectionsData {
  /** the first catalogue read has settled */
  ready: boolean
  payload: CollectionsPayload
  /** itemId -> copies; empty without a dump */
  held: ReadonlyMap<number, readonly HeldCopy[]>
  /** the inventory dump's own time, or null when there is none */
  dumpedAt: number | null
  /** chapterId -> done (true/false), the dump OR the log; absent when neither says */
  chapterDone: ReadonlyMap<number, boolean>
  achievementsReadAt: number | null
}

const NO_PAYLOAD: CollectionsPayload = { catalogue: EMPTY_CATALOGUE, dir: null, writtenAt: null, missing: [] }

function useCatalogue(): { ready: boolean; payload: CollectionsPayload } {
  const [state, setState] = useState<{ ready: boolean; payload: CollectionsPayload }>({ ready: false, payload: NO_PAYLOAD })
  useEffect(() => {
    let alive = true
    window.eq.collectionsCatalogue().then(
      (payload) => {
        if (alive) setState({ ready: true, payload })
      },
      () => {
        if (alive) setState({ ready: true, payload: NO_PAYLOAD })
      }
    )
    return () => {
      alive = false
    }
  }, [])
  return state
}

function useOwnership(): OwnershipPayload | null {
  const [own, setOwn] = useState<OwnershipPayload | null>(null)
  useEffect(() => {
    let alive = true
    const read = (): void => {
      window.eq.gearOwnership().then(
        (p) => {
          if (alive) setOwn(p)
        },
        () => {
          /* keep what was shown; the next dump push asks again */
        }
      )
    }
    read()
    const off = window.eq.onInventoryReload(read)
    return () => {
      alive = false
      off()
    }
  }, [])
  return own
}

export function useCollections(): CollectionsData {
  const { ready, payload } = useCatalogue()
  const own = useOwnership()
  const { book, readAt } = useAchievementBook()
  const logged = useModule<AchievementLogSnap>(ACHIEVEMENT_LOG_MODULE)
  // A done page's pieces left the bags and bank for the book: they read "In collection" (pageDoneOf).
  const held = useMemo(() => {
    const dumped = own && own.path !== null ? heldByItemFromEntries(payload.catalogue, own.entries) : new Map<number, HeldCopy[]>()
    return withCollected(payload.catalogue, dumped, pageDoneOf(payload.catalogue.pages, book, logged))
  }, [own, payload, book, logged])
  const chapterDone = useMemo(() => chapterDoneOf(payload.catalogue.chapters, book, logged), [book, logged, payload])
  const dumped = own?.loadedAt ? Date.parse(own.loadedAt) : NaN
  return { ready, payload, held, dumpedAt: Number.isFinite(dumped) ? dumped : null, chapterDone, achievementsReadAt: readAt }
}
