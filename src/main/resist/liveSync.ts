// resist/liveSync.ts — WHEN the app's resist ledger is brought level with the engine's.
//
// Two moments. Before a card is drawn (`pull`), so a con always opens on what the log has said so
// far. And while lines are coming in (`noteMoved`), at most once every `EVERY_MS`, so a card that is
// already open follows the fight. With no lines there is no timer and nothing is asked.
//
// Pure: the asking, the ledger and the timer are handed in, so the rules are a unit test.

import type { LiveResistLedger, ResistPage } from './liveLedger'

/** How often the ledger is brought level while lines come in. */
export const EVERY_MS = 2_000
/** One more look this long after the last line: a landing may be filed up to 3 s late
 *  (`resist/mod.rs LAND_DEFER_MS`), on the engine's own clock and with no line to announce it. */
export const SETTLE_MS = 4_000
/** A whole bucket is a handful of pages; this only ends a conversation that never would. */
const MAX_PAGES = 500

export interface LiveSyncDeps {
  /** The ledger, or null while the file has not been read: then there is nothing to bring level. */
  readonly ledger: () => LiveResistLedger | null
  /** One page after `since`, or null when the engine cannot answer now. */
  readonly ask: (since: string | undefined) => Promise<ResistPage | null>
  /** The creatures whose numbers moved. Never called with none. */
  readonly moved: (mobKeys: ReadonlySet<string>) => void
  /** Run `fn` after `ms`. */
  readonly later: (fn: () => void, ms: number) => void
}

export interface LiveSync {
  /** Bring the ledger level now. Callers that overlap share one conversation. Never rejects. */
  readonly pull: () => Promise<void>
  /** The engine read a line. */
  readonly noteMoved: () => void
}

export function createLiveSync(deps: LiveSyncDeps): LiveSync {
  let pulling: Promise<void> | null = null
  let waiting: 'soon' | 'settle' | null = null
  let turn = 0

  async function run(): Promise<void> {
    const ledger = deps.ledger()
    if (ledger === null) return
    const moved = new Set<string>()
    for (let n = 0; n < MAX_PAGES; n++) {
      const page = await deps.ask(ledger.cursor)
      if (page === null) break
      for (const key of ledger.take(page)) moved.add(key)
      if (!page.more) break
    }
    if (moved.size > 0) deps.moved(moved)
  }

  function pull(): Promise<void> {
    pulling ??= run()
      // The ledger stays as it was; the next line asks again.
      .catch(() => undefined)
      .finally(() => {
        pulling = null
      })
    return pulling
  }

  /** `soon` while lines come in, `settle` after them. A later turn takes an earlier one's place. */
  function arm(kind: 'soon' | 'settle', ms: number): void {
    waiting = kind
    const mine = ++turn
    deps.later(() => {
      if (mine !== turn) return
      waiting = null
      void pull().then(() => {
        if (waiting === null && kind === 'soon') arm('settle', SETTLE_MS)
      })
    }, ms)
  }

  return {
    pull,
    noteMoved: () => {
      if (waiting !== 'soon') arm('soon', EVERY_MS)
    }
  }
}
