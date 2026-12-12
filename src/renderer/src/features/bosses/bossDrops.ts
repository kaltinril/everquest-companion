// bosses/bossDrops.ts — ONE answer to "which of this boss's drops does the board show", for every reader
// (the List row's drops, the star, the gold i, "Needed for", the loot table, the Tile summary), so a row
// can never show a drop the panel hides (review, 2026-12-11).
//
// The list is main's mob lookup when it resolves the same page: its drops carry the item pages' era
// evidence (`MobDrop.eraTag` / `eraZones`, main/mobDropEra.ts), which a revamp needs - Cazic Thule's
// Fear-revamp table is "Plane of Fear" by zone and out of era by its pages. Until it answers (or when it
// resolves another page) the catalog's own list stands, with the catalog's zones as its only evidence.
// Either way the split is the mob page's (mobs/dropEra.ts splitDropsByEra), so the two never disagree.
// One lookup per page per window: the records are committed data plus your loot, cheap to keep.

import { useEffect, useMemo, useSyncExternalStore } from 'react'
import type { MobDrop } from '@shared/types'
import { splitDropsByEra } from '../mobs/dropEra'

/** page → the era-annotated drops, or null when the lookup gave nothing usable for that page */
const DROPS = new Map<string, MobDrop[] | null>()
const ASKED = new Set<string>()
const subs = new Set<() => void>()
let queued = false

/**
 * A landed lookup is stored at once and ANNOUNCED once a frame: ~40 answers arriving together make one
 * notification, and each reader's snapshot is its OWN page's entry, so only the entries whose page
 * answered re-render (never the whole board per answer).
 */
function settle(page: string, drops: MobDrop[] | null): void {
  DROPS.set(page, drops)
  if (queued) return
  queued = true
  window.requestAnimationFrame(() => {
    queued = false
    for (const fn of [...subs]) fn()
  })
}

function ask(page: string): void {
  if (ASKED.has(page)) return
  ASKED.add(page)
  window.eq
    .lookupMob(page)
    .then((k) => settle(page, k.page === page && k.dropsWiki?.length ? k.dropsWiki : null))
    .catch(() => settle(page, null))
}

function subscribe(fn: () => void): () => void {
  subs.add(fn)
  return () => {
    subs.delete(fn)
  }
}

/** The drops the board shows and the ones it leaves out as out of era, both in page order. */
export interface ShownDrops {
  shown: string[]
  out: string[]
}

const NONE: readonly string[] = []

export function useBossDrops(page: string | undefined, catalog: readonly string[] = NONE): ShownDrops {
  // this page's own entry: undefined while asked, then the drops or null (both stable identities)
  const got = useSyncExternalStore(subscribe, () => (page === undefined ? undefined : DROPS.get(page)))
  useEffect(() => {
    if (page !== undefined) ask(page)
  }, [page])
  return useMemo(() => {
    const split = splitDropsByEra(got ?? catalog.map((item) => ({ item })))
    return { shown: split.shown.map((d) => d.item), out: split.out.map((d) => d.item) }
  }, [got, catalog])
}
