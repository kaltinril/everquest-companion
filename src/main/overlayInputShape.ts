// overlayInputShape.ts - the lock of a LOCKED overlay takes the mouse by itself on Linux under X11 (issue #62).
//
// A locked overlay lets the mouse through, and its lock used to answer only once the presence watcher had seen the
// pointer over it. On a Wayland desktop the X server knows the pointer only while it is over an X11 window, so over the
// bare desktop or a Wayland window the lock never answered. X can cut the part of a window that takes the mouse to a
// shape. Electron only knows "all of it" and one pixel (`setIgnoreMouseEvents`), so the X server is asked itself
// (x11Client.ts): a locked overlay takes the mouse over its lock and nowhere else, and one that is not seen takes none.
//
// WHO ELSE SETS THE SHAPE. Electron puts its own back at every `setIgnoreMouseEvents`, size and opacity change, and at
// times nobody named. So the X server also tells us of every change, and one that is not what we want is set again. Our
// own change is told too: it is what we want, so it ends there.
//
// IT MUST NOT BECOME A FIGHT. Somebody who answers our change with another would keep both busy for ever. After
// `SHAPE_ANSWERS` answers in a second the lock is given up for `SHAPE_PAUSE_MS`: the window takes the mouse nowhere, said
// again at most every `SHAPE_CALM_MS`, and then the lock is tried again.
//
// EVERY FAILURE LEAVES ELECTRON'S OWN SHAPE, one pixel: the lock is dead there, as before, and the game keeps its clicks.
//
// A LOCKED OVERLAY IS OPENED BY THIS SHAPE TOO, for the title bar or a list the watcher saw the pointer in, and only for as long
// as something is heard of the mouse (overlayMouseHold.ts). `setIgnoreMouseEvents` stays at "ignore" meanwhile: on its way it
// would leave the one pixel for a moment, and the pointer would leave the lock and come back.

import { hotZoneStyle } from './overlayHotZone'
import { runsOnX11 } from './overlayWindowType'
import { connectX11, type X11Client, type XRect, type XShape } from './x11Client'
import { logInfo } from './errorLog'
import type { OverlayKind } from '../shared/types'

/** What a window should take the mouse in: all of it (Electron's own way too), a part in its own physical pixels, or nothing. */
export type MousePart = 'whole' | 'nowhere' | XRect

/** How long after a lost or refused connection the X server is asked again. */
export const SHAPE_RETRY_MS = 5_000
/** How often in one second a foreign shape on one window is answered. Electron alone needs one or two. */
export const SHAPE_ANSWERS = 20
/** How long a window whose shape is fought over goes without its lock, and how often it is made click-through meanwhile. */
export const SHAPE_PAUSE_MS = 5_000
export const SHAPE_CALM_MS = 250

/** Does this kind's lock take the mouse by itself, or the alert banner's two buttons? Not the toast and the con card: they have nothing to reach. */
export function lockTakesMouse(kind: OverlayKind, platform: string = process.platform, onX11 = runsOnX11()): boolean {
  const style = hotZoneStyle(kind)
  return platform === 'linux' && onX11 && style !== 'none'
}

const sameBox = (a: XRect, b: XRect): boolean => a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height

/** Is the shape the server tells of (`null`: the whole window) the one wanted? */
function isWanted(want: XRect | 'nowhere', box: XRect | null): boolean {
  if (box === null) return false
  return want === 'nowhere' ? box.width === 0 || box.height === 0 : sameBox(want, box)
}

/** The answers given for one window since `since`; `calm` runs while its lock is given up. */
interface Answers {
  since: number
  count: number
  pausedUntil: number | null
  calm: NodeJS.Timeout | null
}

export class InputShaper {
  private readonly answers = new Map<number, Answers>()
  private toldOfFight = false
  private readonly wants = new Map<number, MousePart>()
  private shape: XShape | null = null
  private opening = false
  private unable = false
  private retry: NodeJS.Timeout | null = null
  /** Told when `live` changed. */
  onLive: (() => void) | null = null

  constructor(
    private readonly connect: () => Promise<X11Client | null>,
    private readonly say: (text: string) => void,
    private readonly now: () => number = () => performance.now()
  ) {}

  /** Say what a window should take the mouse in. Sent each time, also when nothing changed: Electron may just have set its own. */
  set(window: number, want: MousePart): void {
    const had = this.wants.get(window)
    // A window we never shaped, or gave back, is Electron's.
    if (want === 'whole' && (had === undefined || had === 'whole')) return
    this.wants.set(window, want)
    if (this.shape === null) {
      void this.open()
      return
    }
    if (had === undefined) this.shape.watch(window)
    this.apply(this.shape, window, want)
  }

  /** The window is gone. */
  forget(window: number): void {
    this.wants.delete(window)
    const calm = this.answers.get(window)?.calm
    if (calm != null) clearTimeout(calm)
    this.answers.delete(window)
  }

  /** Is the X server doing what is said here? Without it the shape is Electron's. */
  live(): boolean {
    return this.shape !== null
  }

  private apply(shape: XShape, window: number, want: MousePart): void {
    if (want === 'whole') shape.takeMouse(window)
    else shape.takeMouseIn(window, this.paused(window) ? 'nowhere' : want)
  }

  private paused(window: number): boolean {
    return this.answers.get(window)?.pausedUntil != null
  }

  /** One more answer to a foreign shape: false when there were too many, and the lock is given up for a while. */
  private mayAnswer(window: number): boolean {
    const now = this.now()
    const had = this.answers.get(window)
    if (had === undefined || now - had.since >= 1_000) {
      this.answers.set(window, { since: now, count: 1, pausedUntil: null, calm: null })
      return true
    }
    had.count += 1
    if (had.count <= SHAPE_ANSWERS) return true
    had.pausedUntil = now + SHAPE_PAUSE_MS
    if (!this.toldOfFight) this.say('overlay locks: something keeps changing which part of an overlay takes the mouse, so its lock rests for a while')
    this.toldOfFight = true
    this.calmDown(window, had)
    return false
  }

  /** While the lock is given up: click-through now and at every step, whatever was set between, then the lock again. */
  private calmDown(window: number, a: Answers): void {
    const over = a.pausedUntil === null || this.now() >= a.pausedUntil
    if (over) this.answers.delete(window)
    else {
      a.calm = setTimeout(() => this.calmDown(window, a), SHAPE_CALM_MS)
      a.calm.unref?.()
    }
    const want = this.wants.get(window)
    if (this.shape !== null && want !== undefined && want !== 'whole') this.apply(this.shape, window, want)
  }

  private readonly changed = (window: number, box: XRect | null): void => {
    const want = this.wants.get(window)
    if (this.shape === null || want === undefined || want === 'whole') return
    // Given up for now, it is `calmDown` that answers.
    if (this.paused(window) || isWanted(want, box) || !this.mayAnswer(window)) return
    this.apply(this.shape, window, want)
  }

  private readonly ended = (): void => {
    if (this.shape !== null) this.say('overlay locks: the X server connection was lost')
    const was = this.shape !== null
    this.shape = null
    this.later()
    if (was) this.onLive?.()
  }

  private later(): void {
    if (this.retry !== null || this.unable) return
    this.retry = setTimeout(() => {
      this.retry = null
      if (this.wants.size > 0) void this.open()
    }, SHAPE_RETRY_MS)
    this.retry.unref?.()
  }

  private async open(): Promise<void> {
    if (this.opening || this.unable || this.retry !== null) return
    this.opening = true
    const x = await this.connect().catch(() => null)
    const shape = x === null ? null : await x.shape({ changed: this.changed, ended: this.ended })
    this.opening = false
    if (x?.alive() !== true) {
      this.later()
      return
    }
    if (shape === null) {
      this.unable = true
      this.say('overlay locks: the X server cannot shape input, so a lock answers over X11 windows only')
      x.close()
      return
    }
    this.shape = shape
    this.say('overlay locks: take the mouse by themselves')
    for (const [window, want] of this.wants) {
      shape.watch(window)
      if (want !== 'whole') this.apply(shape, window, want)
    }
    this.onLive?.()
  }
}

export const overlayInput = new InputShaper(
  () => connectX11(process.env),
  (text) => logInfo('[everquest-companion]', text)
)
