// lockedMouse - what the page of a LOCKED overlay makes of its real mouse events on Linux under X11 (issue #62). There main
// lets the window take the mouse over its lock and nowhere else (main/overlayInputShape.ts), so the page sees the pointer on
// its lock by itself. It cannot trust that it will see it leave: on a Wayland desktop `mouseleave` may never come. So what
// it draws for the pointer goes after a quiet time, and a press on the lock's place counts though no lock is drawn there.
//
// The alert banner has no lock. There this is the quiet clock alone, which lets go of a line held under the pointer.
//
// No DOM and no React here: useLockedMouse.ts feeds it, tests/lockedMouse.test.mts drives it.

import { inLockBox, overlayHasLock, overlayLockBox, overlayLockSpot } from '../../../shared/overlayLockBox'
import { HOLD_QUIET_MS, HOLD_TELL_MS, type MouseHold } from '../../../shared/overlayMouseHold'
import type { OverlayKind } from '../../../shared/types'
import type { CaptureReason } from './useOverlayChrome'

/** The reasons that count on such a page. Main's word ('sensor') stands for the title bar, the lists and the grip: a hover
 *  the page saw itself could wait for ever for its leave. */
const COUNTED: ReadonlySet<CaptureReason> = new Set<CaptureReason>(['sensor', 'lock', 'popup', 'interact'])

export function countsWhileLocked(reason: CaptureReason): boolean {
  return COUNTED.has(reason)
}

/** What main should hold the whole window for. Not for the lock: that has the mouse already. */
export function holdFor(reasons: ReadonlySet<CaptureReason>): MouseHold {
  if (reasons.has('interact')) return 'interact'
  if (reasons.has('popup')) return 'menu'
  return reasons.has('sensor') ? 'mouse' : 'none'
}

export interface Point {
  x: number
  y: number
}

export interface LockedMouseDeps {
  kind: OverlayKind
  width: () => number
  /** the pointer is (not) over the lock */
  over: (inside: boolean) => void
  /** nothing was heard of the mouse for the hold's quiet time: it counts as gone */
  quiet: () => void
  unlock: () => void
  /** tell main what the whole window is held for */
  say: (hold: MouseHold) => void
  now: () => number
}

export class LockedMouse {
  private last: Point | null = null
  private hold: MouseHold = 'none'
  private told = -Infinity
  private armed = false
  private timer: ReturnType<typeof setTimeout> | null = null

  constructor(private readonly deps: LockedMouseDeps) {}

  /** The browser sends a move of its own at the old place when the page changes under it: that is no sign of a mouse. */
  moved(at: Point): void {
    if (this.last?.x === at.x && this.last.y === at.y) {
      this.crossed()
      return
    }
    this.last = at
    if (overlayHasLock(this.deps.kind)) this.deps.over(inLockBox(overlayLockBox(this.deps.kind), at, this.deps.width()))
    this.active()
  }

  /**
   * Something else lies under the pointer now (`mouseover`). When it came up by itself the browser sends this and NO
   * `mousemove`. An alert line that comes up where a pointer long gone was last seen is held by it, so the clock must run.
   */
  crossed(): void {
    if (this.timer === null && !overlayHasLock(this.deps.kind)) this.restart()
  }

  /** It was seen to leave, so it may come back at the very same place. */
  left(): void {
    this.last = null
    this.armed = false
  }

  /** `onButton`: the press lands on a drawn button, which answers for itself. */
  pressed(at: Point, onButton: boolean): void {
    this.armed = !onButton && this.onLock(at)
    this.active()
  }

  released(at: Point): void {
    const unlock = this.armed && this.onLock(at)
    this.armed = false
    if (unlock) this.deps.unlock()
    else this.active()
  }

  /** Any real sign of the mouse. */
  active(): void {
    this.restart()
    if (this.hold !== 'none' && this.deps.now() - this.told >= HOLD_TELL_MS) this.tell()
  }

  setHold(hold: MouseHold): void {
    if (hold === this.hold) return
    this.hold = hold
    this.tell()
    if (hold !== 'none') this.restart()
  }

  stop(): void {
    if (this.timer !== null) clearTimeout(this.timer)
    this.timer = null
  }

  private onLock(at: Point): boolean {
    return overlayHasLock(this.deps.kind) && inLockBox(overlayLockSpot(this.deps.kind), at, this.deps.width())
  }

  private tell(): void {
    this.told = this.deps.now()
    this.deps.say(this.hold)
  }

  private restart(): void {
    this.stop()
    this.timer = setTimeout(() => {
      this.timer = null
      this.armed = false
      this.deps.quiet()
    }, HOLD_QUIET_MS[this.hold])
  }
}
