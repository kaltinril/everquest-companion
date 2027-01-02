// resizeSync.test.mts - the resize counter is gone before a window is first shown, and never keeps a window away (issue #62).
// What DeleteProperty looks like on the wire is x11Client.test.mts's.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { ResizeSync, SHOW_WAIT_MS, dropsResizeSync, whyKept } from '../src/main/resizeSync'
import type { X11Client } from '../src/main/x11Client'

const WINDOW = 0x2a00001
const COUNTER = 77
const wait = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))
/** Until this many things were done; a busy PC may take its time. */
const until = async (x: Fake, count: number): Promise<void> => {
  for (let i = 0; i < 500 && x.did.length < count; i++) await wait(10)
}

/** An X server that knows a window's counter, and writes down what was done in which order. */
class Fake {
  readonly did: string[] = []
  readonly said: string[] = []
  xwayland: boolean | null = true
  /** How many looks pass before the window has reached the server. */
  late = 0
  up = true
  silent = false
  connects = 0
  closed = 0
  private readonly gone = new Set<number>()

  readonly sync = new ResizeSync(
    () => this.connect(),
    (text) => void this.said.push(text)
  )
  show = (): void => void this.did.push('show')

  private connect(): Promise<X11Client | null> {
    this.connects += 1
    if (this.silent) return new Promise(() => undefined)
    if (!this.up) return Promise.resolve(null)
    const none = (): Promise<null> => Promise.resolve(null)
    return Promise.resolve({
      root: 1,
      alive: () => this.up,
      atom: (name) => Promise.resolve(name === '_NET_WM_SYNC_REQUEST_COUNTER' ? COUNTER : 0),
      hasExtension: (name) => Promise.resolve(name === 'XWAYLAND' ? this.xwayland : false),
      property: (window, atom) => {
        const there = atom === COUNTER && !this.gone.has(window) && this.late-- <= 0
        return Promise.resolve(there ? { format: 32, value: Buffer.alloc(4, 1) } : null)
      },
      deleteProperty: async (window, atom) => {
        assert.equal(atom, COUNTER)
        this.did.push('asked')
        await wait(5)
        this.gone.add(window)
        this.did.push('deleted')
      },
      bounds: none,
      pointer: none,
      cursorDrawn: none,
      focus: () => Promise.resolve(),
      addState: () => Promise.resolve(),
      shape: none,
      close: () => (this.closed += 1)
    })
  }
}

test('a window is shown only after the server has deleted its counter', async () => {
  const x = new Fake()
  x.sync.drop(WINDOW)
  x.sync.beforeShow(WINDOW, x.show)
  assert.deepEqual(x.did, [])
  await until(x, 3)
  assert.deepEqual(x.did, ['asked', 'deleted', 'show'])
  assert.equal(x.said.length, 1)
  assert.match(x.said[0], /on \(XWayland\)/)
})

test('a window that reaches the server late is looked for again', async () => {
  const x = new Fake()
  x.late = 3
  x.sync.drop(WINDOW)
  x.sync.beforeShow(WINDOW, x.show)
  await until(x, 3)
  assert.deepEqual(x.did, ['asked', 'deleted', 'show'])
})

test('once it is done, a showing is not put off, and a second window uses the same connection', async () => {
  const x = new Fake()
  x.sync.drop(WINDOW)
  await until(x, 2)
  await wait(20)
  x.sync.beforeShow(WINDOW, x.show)
  assert.deepEqual(x.did, ['asked', 'deleted', 'show'])
  x.sync.drop(WINDOW + 1)
  await until(x, 5)
  assert.equal(x.did.filter((d) => d === 'deleted').length, 2)
  assert.equal(x.connects, 1)
  assert.equal(x.said.length, 1, 'said once')
})

test('a server that never answers holds a window back for a moment only, and every showing runs in order', async () => {
  const x = new Fake()
  x.silent = true
  x.sync.drop(WINDOW)
  x.sync.beforeShow(WINDOW, x.show)
  x.sync.beforeShow(WINDOW, () => void x.did.push('second'))
  await wait(SHOW_WAIT_MS / 3)
  assert.deepEqual(x.did, [])
  await wait(SHOW_WAIT_MS)
  assert.deepEqual(x.did, ['show', 'second'])
  assert.match(x.said[0], /too long/)
})

test('a window shown without waiting for its counter keeps it', async () => {
  const x = new Fake()
  x.late = 1_000
  x.sync.drop(WINDOW)
  x.sync.beforeShow(WINDOW, x.show)
  await wait(SHOW_WAIT_MS + 50)
  x.late = 0
  await wait(60)
  assert.deepEqual(x.did, ['show'])
})

test('no X server: shown at once, and asked again for the next window', async () => {
  const x = new Fake()
  x.up = false
  x.sync.drop(WINDOW)
  x.sync.beforeShow(WINDOW, x.show)
  await wait(20)
  assert.deepEqual(x.did, ['show'])
  x.up = true
  x.sync.drop(WINDOW + 1)
  await until(x, 3)
  assert.deepEqual(x.did, ['show', 'asked', 'deleted'])
})

test('a plain X11 server is left alone, and asked only once', async () => {
  const x = new Fake()
  x.xwayland = false
  x.sync.drop(WINDOW)
  x.sync.beforeShow(WINDOW, x.show)
  await wait(20)
  assert.deepEqual(x.did, ['show'])
  assert.equal(x.closed, 1)
  x.sync.drop(WINDOW + 1)
  x.sync.beforeShow(WINDOW + 1, x.show)
  assert.deepEqual(x.did, ['show', 'show'])
  assert.equal(x.connects, 1)
  assert.deepEqual(x.said, [])
})

test('only on Linux, only on X11, and not with the off switch', () => {
  const kde = { XDG_CURRENT_DESKTOP: 'KDE' }
  assert.equal(dropsResizeSync('linux', true, kde), true)
  assert.equal(dropsResizeSync('linux', true, { ...kde, EQ_KEEP_RESIZE_SYNC: '0' }), true)
  assert.equal(dropsResizeSync('linux', true, { ...kde, EQ_KEEP_RESIZE_SYNC: '1' }), false)
  assert.match(whyKept({ ...kde, EQ_KEEP_RESIZE_SYNC: '1' }) ?? '', /EQ_KEEP_RESIZE_SYNC/)
  assert.equal(dropsResizeSync('linux', false, kde), false, 'native Wayland')
  assert.equal(dropsResizeSync('win32', true, kde), false)
  assert.equal(dropsResizeSync('darwin', true, kde), false)
})

test('only on KDE, by either of the variables its session sets', () => {
  const on = (env: Record<string, string>): boolean => dropsResizeSync('linux', true, env)
  for (const list of ['KDE', 'kde', 'Bazzite:KDE', 'KDE:Plasma']) assert.equal(on({ XDG_CURRENT_DESKTOP: list }), true, list)
  for (const list of ['ubuntu:GNOME', 'XFCE', 'NOTKDE', '']) assert.equal(on({ XDG_CURRENT_DESKTOP: list }), false, list)
  assert.equal(on({}), false, 'unset')
  assert.equal(on({ KDE_FULL_SESSION: 'true' }), true)
  assert.equal(on({ KDE_FULL_SESSION: 'false' }), false)
  assert.match(whyKept({ XDG_CURRENT_DESKTOP: 'ubuntu:GNOME' }) ?? '', /not KDE/)
})

test('every call that shows the main window or an overlay goes through the wait', () => {
  const src = (name: string): string => readFileSync(new URL(`../src/main/${name}`, import.meta.url), 'utf8').replace(/^\s*(\/\/|\*).*$/gm, '')
  const shows = (text: string): number => (text.match(/\.(show|showInactive)\(\)/g) ?? []).length
  const waits = (text: string): number => (text.match(/beforeFirstShow\([\w]+, \(\) =>/g) ?? []).length
  // windows.ts: the cursor ring's show does not wait.
  assert.equal(shows(src('windows.ts')), waits(src('windows.ts')) + 1)
  // tray.ts: the notice cannot be resized.
  assert.equal(shows(src('tray.ts')), waits(src('tray.ts')) + 1)
  for (const name of ['index.ts', 'ipc/windowControls.ts', 'overlayReset.ts']) assert.equal(shows(src(name)), waits(src(name)), name)
})
