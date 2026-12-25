// WHERE THE USER LEFT AN OVERLAY IS SAVED, AND ONLY THAT (main/overlayBounds.ts; issue #49, 2026-12-24).
//
// The con card's and the stat line's height follows what they draw, so the app resizes them while a drag is still going
// on or still waiting to be saved. That took the user's new width for the app's own and it was never written down: on
// Linux whenever the card was drawn again within the 600 ms wait, on Windows when it was before the mouse was let go.
//
// The real module runs here against a window that keeps a rectangle and sends the events each platform sends: 'move' /
// 'resize' for every change everywhere, 'moved' / 'resized' at the end of a USER's drag on Windows only. Windows also
// has Electron's own habit (45.5 `native_window_views_win.cc`, WM_EXITSIZEMOVE; seen on a real window): the last
// rectangle the app set during a drag is set once more when the mouse is let go.

import { test, mock, beforeEach, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { registerHooks } from 'node:module'
import type { BrowserWindow, Rectangle } from 'electron'
import type { OverlayKind } from '../src/shared/types'

interface Config {
  bounds?: Rectangle
  grow?: 'up'
}
interface Desk {
  displays: { bounds: Rectangle; workArea: Rectangle }[]
  config: Partial<Record<OverlayKind, Config>>
  writes: { kind: OverlayKind; bounds: Rectangle }[]
  textScale: number
}
const LAPTOP: Rectangle = { x: 0, y: 0, width: 1920, height: 1040 }
const SECOND: Rectangle = { x: 1920, y: 0, width: 1920, height: 1040 }
const display = (r: Rectangle): Desk['displays'][number] => ({ bounds: r, workArea: r })

const desk: Desk = { displays: [], config: {}, writes: [], textScale: 1 }
;(globalThis as { __eqcDesk?: Desk }).__eqcDesk = desk

const STUBS: Record<string, string> = {
  electron: `const area = (r, d) => Math.max(0, Math.min(r.x + r.width, d.x + d.width) - Math.max(r.x, d.x)) * Math.max(0, Math.min(r.y + r.height, d.y + d.height) - Math.max(r.y, d.y))
    const desk = globalThis.__eqcDesk
    module.exports = { screen: {
      getAllDisplays: () => desk.displays,
      getPrimaryDisplay: () => desk.displays[0],
      getDisplayMatching: (r) => [...desk.displays].sort((a, b) => area(r, b.bounds) - area(r, a.bounds))[0]
    } }`,
  './store': `const desk = globalThis.__eqcDesk
    module.exports = {
      getOverlayConfig: (kind) => ({ ...desk.config[kind] }),
      setOverlayConfig: (kind, patch) => {
        desk.config[kind] = { ...desk.config[kind], ...patch }
        if (patch.bounds) desk.writes.push({ kind, bounds: patch.bounds })
      }
    }`,
  './storeOverlayTextSize': `module.exports = { getOverlayTextSize: () => ({ shared: globalThis.__eqcDesk.textScale, independent: false }) }`
}
registerHooks({
  resolve: (spec, ctx, next) => (spec in STUBS ? { url: `eqc-stub:${spec}`, format: 'commonjs', shortCircuit: true } : next(spec, ctx)),
  load: (url, ctx, next) =>
    url.startsWith('eqc-stub:') ? { format: 'commonjs', shortCircuit: true, source: STUBS[url.slice('eqc-stub:'.length)] } : next(url, ctx)
})

const { applyOverlayBounds, fitOverlayHeight, installOverlayBounds, markAppliedBounds, overlayAppliedBounds, refitStripsForTextScale, replaceOverlay } =
  await import('../src/main/overlayBounds')

const PLATFORMS = ['win32', 'linux'] as const
/** Longer than the app waits for a Linux window to stand still. */
const STILL_MS = 1000

class FakeWindow extends EventEmitter {
  #gone = false
  #dragging = false
  #pending: Rectangle | null = null
  readonly late: (() => void)[] = []
  constructor(private rect: Rectangle) {
    super()
  }
  isDestroyed = (): boolean => this.#gone
  getBounds = (): Rectangle => ({ ...this.rect })
  /** The app's own change. */
  setBounds = (to: Rectangle): void => {
    if (this.#dragging && process.platform !== 'linux') this.#pending = { ...to }
    this.#change(to)
  }
  /** One step of the user's drag. */
  drag = (to: Partial<Rectangle>): void => {
    this.#dragging = true
    this.#change({ ...this.rect, ...to })
    this.hear()
  }
  /** The desktop's own change: no drag, so no event of its own. */
  shove = (to: Partial<Rectangle>): void => {
    this.#change({ ...this.rect, ...to })
    this.hear()
  }
  /** X11 reports a change a moment later, Windows at once. */
  #change(to: Rectangle): void {
    const from = this.rect
    this.rect = { ...to }
    const tell = (): void => {
      if (from.x !== to.x || from.y !== to.y) this.emit('move')
      if (from.width !== to.width || from.height !== to.height) this.emit('resize')
    }
    if (process.platform === 'linux') this.late.push(tell)
    else tell()
  }
  /** The late events arrive. */
  hear = (): void => {
    for (const tell of this.late.splice(0)) tell()
  }
  /** The mouse is let go: Electron says so on Windows, and nothing on Linux. */
  release = (event: 'moved' | 'resized'): void => {
    this.hear()
    if (process.platform !== 'linux') this.emit(event)
    this.#dragging = false
    if (this.#pending) this.setBounds(this.#pending)
    this.#pending = null
  }
  close = (): void => {
    this.emit('close')
    this.#gone = true
    this.emit('closed')
  }
}

const windows = new Map<OverlayKind, FakeWindow>()

/** Open a kind where the app would (windows.ts `overlayPlacement`). */
function open(kind: OverlayKind): FakeWindow {
  const at = overlayAppliedBounds(kind)
  assert.ok(at)
  markAppliedBounds(kind, at)
  const w = new FakeWindow(at)
  installOverlayBounds(kind, w as unknown as BrowserWindow)
  windows.set(kind, w)
  return w
}

/** Long enough for every wait to end, and for what that sets off. */
function still(): void {
  for (let i = 0; i < 3; i++) {
    for (const w of windows.values()) w.hear()
    mock.timers.tick(STILL_MS)
  }
}

const stored = (kind: OverlayKind): Rectangle => {
  const b = desk.config[kind]?.bounds
  assert.ok(b)
  return b
}

const realPlatform = process.platform
beforeEach(() => {
  for (const w of windows.values()) if (!w.isDestroyed()) w.close()
  windows.clear()
  Object.assign(desk, { displays: [display(LAPTOP)], config: {}, writes: [], textScale: 1 } satisfies Desk)
})

/** One test per platform path. */
function onEach(name: string, body: () => void, platforms: readonly NodeJS.Platform[] = PLATFORMS): void {
  for (const platform of platforms) {
    test(`${platform}: ${name}`, (t: TestContext) => {
      Object.defineProperty(process, 'platform', { value: platform })
      mock.timers.enable({ apis: ['setTimeout'] })
      t.after(() => {
        mock.timers.reset()
        Object.defineProperty(process, 'platform', { value: realPlatform })
      })
      body()
    })
  }
}

// 220 is the height every stored con card carries: a placeholder (overlayLayout.ts).
const CARD: Rectangle = { x: 600, y: 100, width: 530, height: 220 }
const LINE: Rectangle = { x: 300, y: 400, width: 400, height: 60 }

// ---- the user's own drag is saved ---------------------------------------------------------------

onEach('a width dragged on a fit-height kind is saved, though its card is drawn again before the save', () => {
  for (const [kind, at] of [['conCard', CARD], ['statLine', LINE]] as const) {
    desk.config[kind] = { bounds: at }
    const w = open(kind)
    fitOverlayHeight(kind, 135)
    still()
    w.drag({ width: 680 })
    fitOverlayHeight(kind, 205)
    w.release('resized')
    still()
    assert.equal(stored(kind).width, 680, kind)
    assert.deepEqual(w.getBounds(), { ...at, width: 680, height: 205 }, 'and the window has both: their width, its height')
  }
})

onEach('…and the next drag too, once the last one is saved', () => {
  desk.config.conCard = { bounds: CARD }
  const w = open('conCard')
  for (const [width, height] of [[680, 205], [600, 240], [640, 150]]) {
    w.drag({ width })
    fitOverlayHeight('conCard', height)
    w.release('resized')
    still()
    assert.equal(stored('conCard').width, width)
  }
})

onEach('the window stays where it was let go, not where its card was fitted on the way', () => {
  desk.config.conCard = { bounds: CARD }
  const w = open('conCard')
  fitOverlayHeight('conCard', 220)
  still()
  w.drag({ width: 680 })
  fitOverlayHeight('conCard', 150)
  // Back over the wrap: the system's drag loop keeps its own height, so this one is no change to the window.
  w.drag({ width: 600, height: 220 })
  fitOverlayHeight('conCard', 220)
  w.release('resized')
  still()
  assert.deepEqual(w.getBounds(), { ...CARD, width: 600 })
  assert.equal(stored('conCard').width, 600)
  // And all the way back to where it started, with a new card on the way: nothing to save, still the right window.
  w.drag({ x: 900 })
  fitOverlayHeight('conCard', 150)
  w.drag({ x: 600 })
  w.release('moved')
  still()
  assert.deepEqual(w.getBounds(), { ...CARD, width: 600, height: 150 })
  // A card that comes up as the drag begins, before the window has moved.
  w.drag({ x: 601 })
  fitOverlayHeight('conCard', 205)
  w.drag({ x: 900 })
  w.release('moved')
  still()
  assert.deepEqual(w.getBounds(), { ...CARD, x: 900, width: 600, height: 205 })
  assert.equal(stored('conCard').x, 900)
})

onEach('a card moved while another one comes up is saved where it was dropped, growing down or up', () => {
  for (const grow of [undefined, 'up'] as const) {
    desk.config.conCard = { bounds: CARD, grow }
    const w = open('conCard')
    fitOverlayHeight('conCard', 135)
    still()
    const from = w.getBounds()
    w.drag({ x: 900, y: 500 })
    fitOverlayHeight('conCard', 205)
    w.release('moved')
    still()
    const b = stored('conCard')
    assert.equal(b.x, 900)
    if (grow === 'up') assert.equal(b.y + b.height, 500 + from.height, 'the bottom edge is the one that stays')
    else assert.equal(b.y, 500)
  }
})

onEach('a drag back onto a spot the app once put the window on is saved', () => {
  desk.config.fight = { bounds: { x: 100, y: 100, width: 400, height: 300 } }
  const w = open('fight')
  for (const x of [500, 100]) {
    w.drag({ x })
    w.release('moved')
    still()
    assert.equal(stored('fight').x, x)
  }
})

onEach(
  'a new text size within the wait keeps the drag, written down at the size it was made at',
  () => {
    desk.textScale = 1.5
    desk.config.alertBanner = { bounds: { x: 600, y: 300, width: 600, height: 200 } }
    const w = open('alertBanner')
    w.drag({ width: 1200 })
    desk.textScale = 1
    refitStripsForTextScale()
    assert.equal(stored('alertBanner').width, 800, '1200 px at 150%')
    assert.equal(w.getBounds().width, 800)
    still()
    assert.equal(stored('alertBanner').width, 800)
  },
  ['linux']
)

onEach(
  'an overlay closed within the wait has its drag saved',
  () => {
    desk.config.fight = { bounds: { x: 100, y: 100, width: 400, height: 300 } }
    const w = open('fight')
    w.drag({ width: 500, height: 350 })
    w.close()
    assert.deepEqual(stored('fight'), { x: 100, y: 100, width: 500, height: 350 })
  },
  ['linux']
)

// ---- the app's own placements are not -----------------------------------------------------------

onEach('nothing the app does to a window by itself is ever written down', () => {
  desk.config.conCard = { bounds: CARD }
  const w = open('conCard')
  for (const height of [135, 205, 150]) {
    fitOverlayHeight('conCard', height)
    still()
    assert.equal(w.getBounds().height, height)
  }
  for (const scale of [1.5, 2, 1]) {
    desk.textScale = scale
    refitStripsForTextScale()
    // The card is drawn again at the new size before the window's own events are in.
    fitOverlayHeight('conCard', Math.round(150 * scale))
    still()
    assert.equal(w.getBounds().width, 530 * scale)
  }
  assert.deepEqual(desk.writes, [])
})

onEach('…nor after a drag of theirs was saved: that is written once, and its height is not the card\'s', () => {
  desk.config.conCard = { bounds: CARD }
  const w = open('conCard')
  w.drag({ width: 680 })
  w.release('resized')
  still()
  for (const height of [135, 205, 150]) {
    fitOverlayHeight('conCard', height)
    still()
  }
  assert.equal(desk.writes.length, 1)
  assert.deepEqual(stored('conCard'), { ...CARD, width: 680 }, 'the placeholder height, not the height of a card')
})

onEach('a drag of a fit kind\'s bottom edge does not stick, and leaves its place alone', () => {
  desk.config.conCard = { bounds: CARD }
  const w = open('conCard')
  fitOverlayHeight('conCard', 135)
  still()
  w.drag({ height: 400 })
  w.release('resized')
  still()
  assert.deepEqual(w.getBounds(), { ...CARD, height: 135 })
  assert.deepEqual(stored('conCard'), CARD)
})

onEach('a drag writes once, at its end, however many pixels it crosses', () => {
  desk.config.conCard = { bounds: CARD }
  const w = open('conCard')
  for (let i = 1; i <= 60; i++) {
    w.drag({ width: 530 + 2 * i })
    if (i % 20 === 0) fitOverlayHeight('conCard', 135 + i)
    mock.timers.tick(16)
  }
  assert.equal(desk.writes.length, 0, 'nothing while it moves')
  w.release('resized')
  still()
  assert.equal(desk.writes.length, 1)
  assert.equal(stored('conCard').width, 650)
})

onEach('a docking round trip gives the layout back, whatever cards were drawn on the laptop', () => {
  desk.displays = [display(LAPTOP), display(SECOND)]
  desk.config.conCard = { bounds: { ...CARD, x: 2600 } }
  const w = open('conCard')
  fitOverlayHeight('conCard', 135)
  still()
  desk.displays = [display(LAPTOP)]
  // The desktop moves the window off the dead screen, a card is drawn there, then the app puts it where it fits.
  w.shove({ x: 680 })
  fitOverlayHeight('conCard', 205)
  replaceOverlay('conCard')
  fitOverlayHeight('conCard', 150)
  still()
  assert.ok(w.getBounds().x + w.getBounds().width <= LAPTOP.width)

  desk.displays = [display(LAPTOP), display(SECOND)]
  replaceOverlay('conCard')
  still()
  assert.deepEqual(desk.writes, [])
  assert.deepEqual(w.getBounds(), { ...CARD, x: 2600, height: 150 })
})

onEach('…and so does a smaller screen the desktop had already moved the window onto, to the spot the app wants', () => {
  const corner: Rectangle = { x: 1520, y: 740, width: 400, height: 300 }
  desk.config.fight = { bounds: corner }
  const w = open('fight')
  desk.displays = [display({ ...LAPTOP, width: 1600 })]
  w.shove({ x: 1200 })
  replaceOverlay('fight')
  still()
  assert.deepEqual(w.getBounds(), { ...corner, x: 1200 })
  desk.displays = [display(LAPTOP)]
  replaceOverlay('fight')
  still()
  assert.deepEqual(desk.writes, [])
  assert.deepEqual(w.getBounds(), corner)
})

onEach('a window dragged off the screen is put back, and the spot it was put on is the one saved', () => {
  desk.config.fight = { bounds: { x: 100, y: 100, width: 400, height: 300 } }
  const w = open('fight')
  w.drag({ y: -200 })
  w.release('moved')
  still()
  assert.deepEqual(w.getBounds(), { x: 100, y: 0, width: 400, height: 300 })
  assert.deepEqual(stored('fight'), w.getBounds())
  assert.equal(desk.writes.length, 1)
  applyOverlayBounds('fight', w.getBounds())
  still()
  assert.equal(desk.writes.length, 1)
})

// ---- the alert banner stays where it was moved to (owner, 2026-12-24) -------------------------------------------
//
// "Permanently" and "lock it in place": the spot the drag left it at is the spot of every later open, whatever the text
// size, at every place a drag may leave a window (over the taskbar, a little past an edge, across two screens).

const BANNER: Rectangle = { x: 600, y: 347, width: 720, height: 260 }
/** 1920 x 1080 with a 40 px taskbar. */
const TASKBAR: Desk['displays'][number] = { bounds: { x: 0, y: 0, width: 1920, height: 1080 }, workArea: LAPTOP }

/** Drag the open banner by its frame, and answer where it came to rest. */
function moveTo(w: FakeWindow, to: Partial<Rectangle>): Rectangle {
  w.drag(to)
  w.release('moved')
  still()
  return w.getBounds()
}

/** Every kind of place a drag may leave it, by the width it has at that text size. */
const SPOTS: Record<string, (width: number) => Partial<Rectangle>> = {
  'the top of the screen': () => ({ y: 0 }),
  'the top left corner': () => ({ x: 0, y: 0 }),
  'the top right corner': (width) => ({ x: 1920 - width, y: 0 }),
  'a little past the left edge': () => ({ x: -30 }),
  'the bottom, over the taskbar': () => ({ y: 800 }),
  'across two screens': () => ({ x: 1700, y: 20 })
}

for (const textScale of [1, 0.8, 1.5, 2]) {
  for (const [place, to] of Object.entries(SPOTS)) {
    onEach(`the alert banner moved to ${place} at ${String(textScale * 100)}% text opens there again`, () => {
      desk.displays = [TASKBAR, display(SECOND)]
      desk.textScale = textScale
      desk.config.alertBanner = { bounds: BANNER }
      const w = open('alertBanner')
      const left = moveTo(w, to(w.getBounds().width))
      w.close()
      assert.deepEqual(open('alertBanner').getBounds(), left)
    })
  }
}

onEach('a new text size keeps the moved banner by its top and its middle, and going back puts it back', () => {
  desk.displays = [TASKBAR, display(SECOND)]
  desk.config.alertBanner = { bounds: BANNER }
  const w = open('alertBanner')
  const left = moveTo(w, { x: 500, y: 0 })
  const writes = desk.writes.length
  const resize = (textScale: number): Rectangle => {
    desk.textScale = textScale
    refitStripsForTextScale()
    still()
    return w.getBounds()
  }
  assert.deepEqual(resize(2), { x: 140, y: 0, width: 1440, height: 520 })
  assert.deepEqual(resize(0.8), { x: 572, y: 0, width: 576, height: 208 })
  assert.deepEqual(resize(1), left)
  assert.equal(desk.writes.length, writes, 'the app moved it, so nothing is written down')
})
