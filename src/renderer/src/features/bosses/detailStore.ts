// bosses/detailStore.ts — which boss the Raid Targets detail panel shows: the one under the pointer (the
// circle-i, or a Tile portrait), else the pinned one. A small store rather than BossView state, so a hover
// re-renders the panel and the i icons and never the 40-entry roster under them.
//
// THE RULES (owner-approved mockup, 2026-12-11):
//   - Hovering an i (both views) or a portrait (Tile) previews that boss.
//   - Clicking an i pins it; clicking the pinned i again, or the panel's close, unpins.
//   - LIST: the panel is an overlay that exists only while something is hovered or pinned. Leaving the i
//     closes the preview after a short grace, unless the pointer went into the panel; with a pin it falls
//     back to the pin. The overlay docks on the side away from the pointer, chosen when it opens.
//   - TILE: the panel is a fixed column, and it is sticky - it keeps the last boss hovered while nothing
//     is pinned; with a pin, leaving a portrait goes back to the pin (else a pin would last one hover).
//
// Pure (timers injected), so tests/raidBoard.test.mts drives every rule without a DOM.

/** How long a List preview outlives the pointer leaving its i (ms): time to reach the panel. */
export const PREVIEW_GRACE_MS = 300

export interface DetailState {
  /** the boss under the pointer, by target name */
  hover: string | null
  /** the pinned boss, by target name */
  pinned: string | null
  /** the List overlay's side */
  side: 'left' | 'right'
}

export interface DetailTimers {
  set: (fn: () => void, ms: number) => unknown
  clear: (handle: unknown) => void
}

export interface DetailStore {
  get: () => DetailState
  subscribe: (fn: () => void) => () => void
  /** the pointer is on this boss's i (or Tile portrait); `side` only moves an unpinned List overlay */
  enter: (name: string, side?: 'left' | 'right') => void
  /** the pointer left an i: a List preview closes after the grace, a Tile panel keeps it (`sticky`) unless pinned */
  leave: (sticky: boolean) => void
  /** the pointer is in the List overlay: keep what it shows */
  hold: () => void
  /** click on an i: pin it, or unpin it when it is the pin */
  togglePin: (name: string, side?: 'left' | 'right') => void
  /** pin it whatever was pinned (the Tile's notepad opens the note in the panel) */
  pin: (name: string) => void
  /** the panel's close: nothing pinned, nothing previewed */
  close: () => void
}

/** The boss the panel shows now: the hovered one, else the pin. */
export const shownBoss = (s: DetailState): string | null => s.hover ?? s.pinned

const browserTimers: DetailTimers = {
  set: (fn, ms) => window.setTimeout(fn, ms),
  clear: (h) => window.clearTimeout(h as number)
}

export function createDetailStore(timers: DetailTimers = browserTimers): DetailStore {
  let state: DetailState = { hover: null, pinned: null, side: 'right' }
  let pending: unknown = null
  const subs = new Set<() => void>()
  const publish = (next: DetailState): void => {
    if (next.hover === state.hover && next.pinned === state.pinned && next.side === state.side) return
    state = next
    for (const fn of [...subs]) fn()
  }
  const cancel = (): void => {
    if (pending !== null) timers.clear(pending)
    pending = null
  }
  return {
    get: () => state,
    subscribe: (fn) => {
      subs.add(fn)
      return () => {
        subs.delete(fn)
      }
    },
    enter: (name, side) => {
      cancel()
      publish({ ...state, hover: name, side: state.pinned === null && side ? side : state.side })
    },
    leave: (sticky) => {
      // Sticky only while nothing is pinned: with a pin, the Tile panel goes back to it too.
      if (sticky && state.pinned === null) return
      cancel()
      pending = timers.set(() => {
        pending = null
        publish({ ...state, hover: null })
      }, PREVIEW_GRACE_MS)
    },
    hold: cancel,
    togglePin: (name, side) => {
      cancel()
      if (state.pinned === name) publish({ ...state, pinned: null })
      else publish({ hover: name, pinned: name, side: side ?? state.side })
    },
    pin: (name) => {
      cancel()
      publish({ ...state, hover: name, pinned: name })
    },
    close: () => {
      cancel()
      publish({ ...state, hover: null, pinned: null })
    }
  }
}
