// NO WHOLE-WINDOW SHAPE OUTLIVES THE POINTER WHILE LOCKED (issue #62; src/main/overlayMouseHold.ts, overlayHover.ts).
//
// Measured on KWin 6.8.4 with Xwayland 24.1.15: when the pointer leaves for the bare desktop or a Wayland window, the X server
// goes on naming the last place inside our own window, and the page may get no `mouseleave`. So here the pointer FREEZES and
// the page says NOTHING unless a test makes it. The real watcher, hover publisher, hold and shaper run against a stand-in X server.

import { test, beforeEach, afterEach, mock } from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { registerHooks } from 'node:module'
import type { BrowserWindow, Rectangle } from 'electron'
import type { OverlayKind } from '../src/shared/types'
import type { HoverZone } from '../src/main/presenceProtocol'
import type { X11Client } from '../src/main/x11Client'
import { PIXEL, Server, settle } from './xShapeServer.mjs'

interface Desk {
  kind: OverlayKind
  window: BrowserWindow | null
  locked: boolean
  parked: boolean
  /** The mouse mode main last asked of Electron. */
  ignore: boolean
  setIgnore: (kind: OverlayKind, ignore: boolean) => void
  zones: (key: string, zones: HoverZone[]) => void
  hear: (t: { key: string; inside: boolean }) => void
  connect: () => Promise<X11Client | null>
}
const nothing = (): void => undefined
const desk: Desk = { kind: 'fight', window: null, locked: true, parked: false, ignore: true, setIgnore: nothing, zones: nothing, hear: nothing, connect: () => Promise.resolve(null) }
;(globalThis as { __eqcDesk?: Desk }).__eqcDesk = desk

const D = 'const desk = globalThis.__eqcDesk;'
const STUBS: Record<string, string> = {
  electron: 'module.exports = {}',
  './errorLog': 'module.exports = { logError: (_w, e) => { throw e }, logInfo: () => {} }',
  './presence': `${D} module.exports = { clearHoverZones: () => {}, setHoverZones: (k, z) => desk.zones(k, z), subscribeHoverTransitions: (cb) => { desk.hear = cb; return () => {} } }`,
  './screenPixels': 'module.exports = { dipToPhysical: (r) => r }',
  './store': `${D} module.exports = { getOverlayConfig: () => ({ locked: desk.locked }) }`,
  './storeOverlayTextSize': 'module.exports = { getOverlayTextSize: () => ({ shared: 1, independent: false }) }',
  './x11Client': `${D} module.exports = { connectX11: () => desk.connect() }`,
  './windows': `${D} module.exports = {
    getOverlayWindow: (k) => (k === desk.kind ? desk.window : null), overlayHasMouse: (k) => (k === desk.kind ? !(desk.ignore || desk.parked) : null),
    overlaysParked: () => desk.parked, overlayStripIdle: () => false, setOverlayIgnoreMouse: (k, i) => desk.setIgnore(k, i) }`
}
registerHooks({
  resolve: (spec, ctx, next) => (spec in STUBS ? { url: `eqc-stub:${spec}`, format: 'commonjs', shortCircuit: true } : next(spec, ctx)),
  load: (url, ctx, next) =>
    url.startsWith('eqc-stub:') ? { format: 'commonjs', shortCircuit: true, source: STUBS[url.slice('eqc-stub:'.length)] } : next(url, ctx)
})

const real = process.platform
Object.defineProperty(process, 'platform', { value: 'linux' })
process.argv = [...process.argv, '--ozone-platform=x11']
process.once('exit', () => Object.defineProperty(process, 'platform', { value: real }))

const { initOverlayHover, refreshOverlayHover, refreshOverlayInput, setOverlayMouseHold } = await import('../src/main/overlayHover')
const { SHAPE_RETRY_MS, overlayInput } = await import('../src/main/overlayInputShape')
const { overlayHotZones, overlayHotZonesBesideLock, overlayLockZone, without } = await import('../src/main/overlayHotZone')
const { linuxPresence } = await import('../src/main/presenceLinux')
const { encodeHoverZones } = await import('../src/main/presenceProtocol')
const { HOLD_AGAIN_MS, HOLD_QUIET_MS } = await import('../src/shared/overlayMouseHold')
const { IPC } = await import('../src/shared/ipc')

const WINDOW: Rectangle = { x: 1000, y: 300, width: 380, height: 240 }
const BOX = { x: 347, y: 4, width: 28, height: 28 }
const WHOLE = { x: 0, y: 0, width: 380, height: 240 }
const TITLE = { x: 1100, y: 310 }
const LOCK = { x: 1360, y: 315 }
const BODY = { x: 1100, y: 450 }

let nextId = 100
/** One locked overlay on such a desktop. */
class Scene {
  readonly server = new Server()
  readonly id = nextId++
  /** What main sent the page. */
  readonly sent: string[] = []
  clock = 0
  private readonly watcher = linuxPresence(
    { eqRootWithSep: '/eq/', runningPollMs: 1e9, tickMs: 1, foregroundEveryTicks: 1, watchCursor: false },
    {
      say: (line) => {
        const [what, key, inside] = line.split('|')
        if (what === 'V') desk.hear({ key, inside: inside === '1' })
      },
      connect: this.server.connect,
      gameRunning: () => Promise.resolve(false),
      cmdline: () => Promise.resolve(''),
      now: () => this.clock
    }
  )

  constructor(kind: OverlayKind = 'fight') {
    const handle = Buffer.alloc(4)
    handle.writeUInt32LE(this.id)
    const w = Object.assign(new EventEmitter(), {
      isDestroyed: () => false,
      isVisible: () => true,
      getBounds: () => WINDOW,
      getNativeWindowHandle: () => handle,
      webContents: { getZoomFactor: () => 1, send: (channel: string, arg: { inside?: boolean }) => this.sent.push(channel === IPC.onOverlayPointerExit ? 'gone' : `hover ${String(arg.inside)}`) }
    })
    Object.assign(desk, {
      kind,
      window: w,
      locked: true,
      parked: false,
      ignore: true,
      connect: this.server.connect,
      zones: (key: string, zones: HoverZone[]) => void this.watcher.receive(encodeHoverZones(key, zones)),
      // windows.ts `setOverlayIgnoreMouse`: Electron's own shape, then the two refreshes.
      setIgnore: (k: OverlayKind, ignore: boolean) => {
        if (k !== kind) return
        desk.ignore = ignore
        this.server.put(this.id, ignore || desk.parked ? PIXEL : 'whole')
        refreshOverlayInput(k)
        refreshOverlayHover()
      }
    })
    this.server.pointer = { x: 10, y: 10 }
  }

  get shape(): unknown {
    return this.server.shapes.get(this.id)
  }

  async start(): Promise<this> {
    initOverlayHover()
    desk.setIgnore(desk.kind, true)
    await settle()
    await this.pass(60)
    return this
  }

  /** The pointer moves there, over X11 windows all the way. */
  async move(to: { x: number; y: number }): Promise<void> {
    this.server.pointer = { ...to }
    await this.pass(30)
  }

  /** Time goes by, with the watcher looking; the pointer's place stays as it is. */
  async pass(ms: number): Promise<void> {
    for (let left = ms; left > 0; left -= 30) {
      this.clock += 30
      mock.timers.tick(30)
      await this.watcher.tick()
      await settle()
    }
  }

  end(): void {
    desk.window = null
    overlayInput.forget(this.id)
    this.watcher.stop()
    this.server.drop()
  }
}

let scene: Scene
beforeEach(() => mock.timers.enable({ apis: ['setTimeout'] }))
afterEach(async () => {
  scene.end()
  // The singleton asks for its connection again only after its wait.
  mock.timers.tick(SHAPE_RETRY_MS)
  await settle()
  mock.timers.reset()
})

test('the pointer frozen on the lock, our own window under it: the shape never is more than the lock', async () => {
  scene = await new Scene().start()
  assert.deepEqual(scene.shape, BOX)
  scene.server.ours = 0
  for (let i = 0; i < 30; i++) {
    await scene.move({ x: LOCK.x + (i % 8), y: LOCK.y })
    assert.deepEqual(scene.shape, BOX)
  }
  await scene.pass(3_000)
  assert.deepEqual(scene.shape, BOX)
  assert.equal(scene.server.ours, 0, 'nothing was even set')
  assert.deepEqual(scene.sent.filter((s) => s === 'hover true'), [])
})

test('over an X11 window the title bar opens the overlay, and a pointer that is seen to leave closes it at once', async () => {
  scene = await new Scene().start()
  await scene.move(TITLE)
  assert.deepEqual(scene.shape, WHOLE)
  assert.equal(desk.ignore, true, 'by the shape alone')
  await scene.move(BODY)
  assert.deepEqual(scene.shape, BOX)
  await scene.move(TITLE)
  assert.deepEqual(scene.shape, WHOLE)
  await scene.move(LOCK)
  assert.deepEqual(scene.shape, BOX, 'on the lock the lock is enough')
  assert.deepEqual(scene.sent.slice(-4), ['hover true', 'hover false', 'hover true', 'hover false'])
})

test('no mouseleave and a frozen pointer: the open overlay closes by itself, stays closed, and a movement opens it again', async () => {
  scene = await new Scene().start()
  await scene.move(TITLE)
  await scene.pass(HOLD_QUIET_MS.mouse - 60)
  assert.deepEqual(scene.shape, WHOLE)
  await scene.pass(90)
  assert.deepEqual(scene.shape, BOX)
  assert.equal(scene.sent.at(-1), 'gone', 'the page puts its lock and menu away')
  await scene.pass(20_000)
  assert.deepEqual(scene.shape, BOX)
  await scene.move({ x: TITLE.x + 1, y: TITLE.y })
  assert.deepEqual(scene.shape, WHOLE)
  assert.equal(scene.sent.at(-1), 'hover true')
})

test('it stays open while the pointer moves in it, or while the page has mouse events', async () => {
  scene = await new Scene().start()
  for (let i = 0; i < 200; i++) await scene.move({ x: TITLE.x + (i % 50), y: TITLE.y })
  assert.deepEqual(scene.shape, WHOLE)
  for (let i = 0; i < 20; i++) {
    await scene.pass(300)
    setOverlayMouseHold('fight', 'mouse')
  }
  assert.deepEqual(scene.shape, WHOLE)
  await scene.pass(HOLD_QUIET_MS.mouse + 30)
  assert.deepEqual(scene.shape, BOX)
  assert.ok(HOLD_AGAIN_MS < HOLD_QUIET_MS.mouse)
})

test('the page is told "inside: false" and never answers: main has closed it already', async () => {
  scene = await new Scene().start()
  await scene.move(TITLE)
  setOverlayMouseHold('fight', 'mouse') // the page holds it, and will not let go
  await scene.move({ x: 10, y: 10 })
  assert.equal(scene.sent.at(-1), 'hover false')
  assert.deepEqual(scene.shape, BOX)
  setOverlayMouseHold('fight', 'mouse') // late, or stuck
  setOverlayMouseHold('fight', 'menu')
  await settle()
  assert.deepEqual(scene.shape, BOX, 'the page alone opens nothing')
})

test('an open menu may be read below the title bar; it too ends by itself', async () => {
  scene = await new Scene().start()
  await scene.move(TITLE)
  setOverlayMouseHold('fight', 'menu')
  await scene.move(BODY)
  assert.deepEqual(scene.shape, WHOLE)
  await scene.pass(HOLD_QUIET_MS.menu - 90)
  assert.deepEqual(scene.shape, WHOLE)
  await scene.pass(120)
  assert.deepEqual(scene.shape, BOX)
  assert.equal(scene.sent.at(-1), 'gone')

  await scene.move(TITLE)
  setOverlayMouseHold('fight', 'menu')
  setOverlayMouseHold('fight', 'none') // a choice was made
  await settle()
  assert.deepEqual(scene.shape, BOX)
})

test('the alert banner never opens past its two buttons, and its page is told of no hover that could stay', async () => {
  scene = await new Scene('alertBanner').start()
  const [column] = overlayHotZones('alertBanner', { ...WINDOW, x: 0, y: 0 })
  assert.deepEqual(scene.shape, column)
  await scene.move({ x: WINDOW.x + column.x + 20, y: WINDOW.y + 30 })
  await scene.pass(HOLD_QUIET_MS.mouse + 60)
  assert.deepEqual(scene.shape, column)
  assert.deepEqual(scene.sent, [])
})

test('the alert banner with no shapes: a hover gives it the mouse and main does not take it back from the page', async () => {
  scene = await new Scene('alertBanner').start()
  scene.server.drop()
  await settle()
  desk.setIgnore('alertBanner', true)
  desk.hear({ key: 'alertBanner', inside: true })
  await settle()
  assert.equal(desk.ignore, false)
  assert.equal(scene.sent.at(-1), 'hover true')
})

test('interact mode opens without the pointer and ends without it', async () => {
  scene = await new Scene('zoneLoot').start()
  setOverlayMouseHold('zoneLoot', 'interact')
  await settle()
  assert.deepEqual(scene.shape, WHOLE)
  await scene.pass(HOLD_QUIET_MS.interact + 30)
  assert.deepEqual(scene.shape, BOX)
})

test('unlocked it is whole for good; locked, parked and shown again it starts at the lock', async () => {
  scene = await new Scene().start()
  await scene.move(TITLE)
  desk.locked = false
  desk.setIgnore('fight', false)
  await scene.pass(20_000)
  assert.equal(scene.shape, 'whole')
  desk.locked = true
  desk.setIgnore('fight', true)
  await settle()
  assert.deepEqual(scene.shape, BOX)
  await scene.move({ x: TITLE.x + 5, y: TITLE.y })
  assert.deepEqual(scene.shape, WHOLE)
  desk.parked = true
  desk.setIgnore('fight', desk.ignore)
  setOverlayMouseHold('fight', 'interact')
  await settle()
  assert.equal(scene.shape, 'nowhere')
  desk.parked = false
  desk.setIgnore('fight', desk.ignore)
  await scene.pass(90)
  assert.deepEqual(scene.shape, BOX, 'the pointer has not moved')
})

test('Electron asked for the whole window while locked, by whatever route: it is taken back', async () => {
  scene = await new Scene().start()
  desk.setIgnore('fight', false)
  await settle()
  assert.equal(desk.ignore, true)
  assert.deepEqual(scene.shape, BOX)
})

test('while open, a foreign shape is answered like at the lock', async () => {
  scene = await new Scene().start()
  await scene.move(TITLE)
  scene.server.put(scene.id, PIXEL)
  await settle()
  assert.deepEqual(scene.shape, WHOLE)
})

test('the connection is lost while open: click-through at once. Without it a hover still opens, and still ends by itself', async () => {
  scene = await new Scene().start()
  await scene.move(TITLE)
  const { up } = scene.server
  scene.server.drop()
  scene.server.up = up // the watcher's own connection lives
  await settle()
  assert.deepEqual(scene.shape, PIXEL)
  desk.hear({ key: 'fight', inside: true })
  assert.equal(scene.shape, 'whole')
  mock.timers.tick(HOLD_QUIET_MS.mouse)
  assert.deepEqual(scene.shape, PIXEL)
  assert.equal(desk.ignore, true)
  // Open again when the shapes come back: they start at the lock.
  desk.hear({ key: 'fight', inside: true })
  mock.timers.tick(SHAPE_RETRY_MS - HOLD_QUIET_MS.mouse - 1_000)
  desk.hear({ key: 'fight', inside: true })
  mock.timers.tick(1_000)
  await settle()
  assert.deepEqual(scene.shape, BOX)
})

test('the watched zones leave the lock out, whole and without overlap; the stat line has none', () => {
  const lock = overlayLockZone('fight', WINDOW)
  assert.ok(lock)
  const inside = (r: { x: number; y: number; width: number; height: number }, x: number, y: number): boolean => x >= r.x && x < r.x + r.width && y >= r.y && y < r.y + r.height
  for (const kind of ['fight', 'events'] as const) {
    const [all, beside, hole] = [overlayHotZones(kind, WINDOW), overlayHotZonesBesideLock(kind, WINDOW), overlayLockZone(kind, WINDOW)]
    assert.ok(hole)
    for (let x = WINDOW.x; x < WINDOW.x + WINDOW.width; x += 1) {
      for (let y = WINDOW.y; y < WINDOW.y + 60; y += 1) {
        const want = all.some((z) => inside(z, x, y)) && !inside(hole, x, y) ? 1 : 0
        assert.equal(beside.filter((z) => inside(z, x, y)).length, want, `${kind} ${String(x)},${String(y)}`)
      }
    }
  }
  assert.deepEqual(overlayHotZonesBesideLock('statLine', { ...WINDOW, height: 30 }), [])
  assert.deepEqual(without(WINDOW, { x: 0, y: 0, width: 5, height: 5 }), [WINDOW])
})
