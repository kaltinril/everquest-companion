// resist/live.ts — the wiring of the live resist ledger: who is asked, and who hears what moved.
//
// `liveLedger.ts` takes the rows and `liveSync.ts` decides when; both are pure. This file hands them
// the engine, the archive's word on a log moved this run, and the two kinds of card.

import { logError } from '../errorLog'
import { serveResistChanges } from '../dataServer/serveShim'
import { resolveMobIdentity } from '../mobAliases'
import { withSpellings } from './liveLedger'
import { createLiveSync } from './liveSync'
import { loadedResistLedger, loadResistLedger } from './store'

/** Told which creatures' numbers moved, under every spelling of each (`withSpellings`). */
export type ResistsMovedListener = (mobKeys: readonly string[]) => void

const listeners = new Set<ResistsMovedListener>()

/** Hear about resist numbers that moved while playing. Registered once at start-up, never dropped. */
export function onResistsMoved(listener: ResistsMovedListener): void {
  listeners.add(listener)
}

const sync = createLiveSync({
  ledger: loadedResistLedger,
  ask: (since) => serveResistChanges(since),
  moved: (keys) => {
    const all = withSpellings(keys, (key) => resolveMobIdentity(key).keys)
    for (const listener of listeners) {
      try {
        listener(all)
      } catch (err) {
        logError('main:resistsMoved', err)
      }
    }
  },
  later: (fn, ms) => {
    setTimeout(fn, ms).unref()
  }
})

/** The resist module's cursor moved: the engine read a line. */
export const noteResistCursor = (): void => {
  sync.noteMoved()
}

/** The ledger read and level with the engine, or as level as the engine can make it. Never rejects:
 *  a card is drawn from what is held. */
export async function freshResists(): Promise<void> {
  try {
    await loadResistLedger()
    await sync.pull()
  } catch (err) {
    logError('main:freshResists', err)
  }
}
