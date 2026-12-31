// resize-after.mts <unpacked app> - is a window right once an edge is let go in a fast drag (issue #62, main/resizeSync.ts)? The main window and
// an unlocked overlay: size, page and picture; then hidden, minimised and maximised in between; then an overlay's move and lock.
// Env: TRIES (15), ONLY=main (the main window's drags alone). EQ_KEEP_RESIZE_SYNC=1 is the control: the app without its fix.

import { join } from 'node:path'
import { Desk, HELD, makeHome, OUT, pause, rectText, run, say, shot, Standin, startCompanion, startGame, stopAll, until, type Point, type Rect } from './lib.mjs'
import { isLocked, METER, moveAndResize, onlyMeter, pressLock, reopen, setLocked } from './overlay.mjs'

const dir = process.argv[2]
const TRIES = Number(process.env.TRIES ?? 15)
const desk = new Desk()
startGame()
const app = await startCompanion(dir, makeHome('after'))
await onlyMeter(app)
// Opened unlocked, so that the desktop manages it. The home may be kept from a run before.
await setLocked(app, false)
await reopen(app)

type Edge = 'right' | 'bottom'
interface Target { page: string; start: Rect; off: number }
const MAIN: Target = { page: 'main', start: { x: 420, y: 120, width: 1000, height: 700 }, off: 4 }
const OVERLAY: Target = { page: METER, start: { x: 700, y: 400, width: 500, height: 360 }, off: -2 }
const BY = 180
const count = (ok: number, of: number): string => `${ok === of ? 'PASS' : 'FAIL'} ${String(ok)}/${String(of)}`
const counter = async (page: string): Promise<string> => run('xprop', ['-id', await app.xid(page), '_NET_WM_SYNC_REQUEST_COUNTER']).trim().replace('_NET_WM_SYNC_REQUEST_COUNTER', '')
const near = (a: number, b: number): boolean => Math.abs(a - b) <= 4
const nearRect = (a: Rect, b: Rect): boolean => near(a.x, b.x) && near(a.y, b.y) && near(a.width, b.width) && near(a.height, b.height)

/** A frame in the page's own edge pixels, to see in a picture whether the page fills its window. */
const FRAME = `if (!document.getElementById('edge-frame')) { const e = document.createElement('div'); e.id = 'edge-frame'; e.style.cssText = 'position:fixed;inset:0;border:6px solid #f0f;pointer-events:none;z-index:2147483647'; document.body.append(e) }`
/** How far the drawn frame lies inside the window at the left, right, top and bottom; -1: not there. */
const LOOK = `import sys
from PIL import Image
im = Image.open(sys.argv[1]).convert('RGB'); x, y, w, h = map(int, sys.argv[2:6])
pink = lambda p: p[0] > 200 and p[1] < 60 and p[2] > 200
def first(points): return next((i for i, p in enumerate(points) if 0 <= p[0] < im.width and 0 <= p[1] < im.height and pink(im.getpixel(p))), -1)
mx, my = x + w // 2, y + h // 2
print(first([(x + i, my) for i in range(w)]), first([(x + w - 1 - i, my) for i in range(w)]), first([(mx, y + i) for i in range(h)]), first([(mx, y + h - 1 - i) for i in range(h)]))`

/** The frame's places before any drag, by page. The main window's own scroll bar keeps the frame 12 px off at the right. */
const atRest = new Map<string, string>()

/** The picture against the window: '' when the page fills it to every edge. */
async function picture(t: Target, name: string): Promise<string> {
  const b = await app.bounds(t.page)
  const inner = await app.page<Point>(t.page, 'return [innerWidth, innerHeight]')
  shot(name)
  const seen = run('python3', ['-c', LOOK, join(OUT, `${name}.png`), ...[b.x, b.y, b.width, b.height].map(String)]).trim()
  const fills = inner[0] === b.width && inner[1] === b.height
  if (!atRest.has(t.page)) atRest.set(t.page, seen)
  return fills && seen === atRest.get(t.page) ? '' : `window ${rectText(b)}, page ${inner.join('x')}, frame off by ${seen}`
}

/** One fast drag, let go in full move; '' when the edge is where the pointer was, and when the picture fills the window. */
async function fast(t: Target, edge: Edge, name: string): Promise<{ size: string; look: string }> {
  await app.page(t.page, FRAME)
  await app.setBounds(t.page, t.start)
  await pause(600)
  const s = await app.bounds(t.page)
  const right = edge === 'right'
  const from: Point = right ? [s.x + s.width - 1 + t.off, s.y + s.height / 2] : [s.x + s.width / 2, s.y + s.height - 1 + t.off]
  const to: Point = right ? [from[0] + BY, from[1]] : [from[0], from[1] + BY]
  await desk.move(...from)
  await pause(250)
  await desk.path(HELD, [from, to], [90])
  await pause(700)
  // Off the edge: the pointer is in the picture too.
  await desk.move(200, 950)
  await pause(200)
  const b = await app.bounds(t.page)
  const want: Rect = right ? { ...s, width: s.width + BY } : { ...s, height: s.height + BY }
  return { size: nearRect(b, want) ? '' : `${rectText(b)}, wanted ${rectText(want)}`, look: await picture(t, name) }
}

const some = (wrong: string[]): string => (wrong.length > 0 ? ` (${wrong.slice(0, 3).join(' | ')})` : '')

async function series(what: string, t: Target): Promise<void> {
  await app.page(t.page, FRAME)
  await pause(500)
  const now = await picture(t, 'after-rest')
  say(`  ${what} before any drag: frame off by ${atRest.get(t.page) ?? '?'} (left, right, top, bottom)${now === '' ? '' : ` ${now}`}`)
  for (const edge of ['right', 'bottom'] as const) {
    const sizes: string[] = [], looks: string[] = []
    for (let i = 0; i < TRIES; i++) {
      const { size, look } = await fast(t, edge, `after-${what.replaceAll(' ', '-')}-${edge}`)
      if (size !== '') sizes.push(size)
      if (look !== '') looks.push(look)
    }
    say(`2 ${what}, ${edge} edge: ends where the pointer let go ${count(TRIES - sizes.length, TRIES)}${some(sizes)}`)
    say(`3 ${what}, ${edge} edge: the picture fills the window 0.9 s after letting go ${count(TRIES - looks.length, TRIES)}${some(looks)}`)
  }
}

const MAIN_WINDOW = `electron.BrowserWindow.getAllWindows().find((w) => /index\\.html/.test(w.webContents.getURL()) && !w.webContents.getURL().includes('kind='))`
const visible = (): Promise<boolean> => app.main(`const w = ${MAIN_WINDOW}; return w.isVisible() && !w.isMinimized()`)

/** The main window after `what`: is it there, still without the counter, and does a fast drag still work, three times each edge? */
async function afterwards(what: string, there: () => Promise<boolean>): Promise<void> {
  const back = await until(there, 5_000)
  await pause(1_000)
  const wrong: string[] = []
  for (const edge of ['right', 'bottom', 'right', 'bottom', 'right', 'bottom'] as const) {
    const { size, look } = await fast(MAIN, edge, 'after-again')
    if (size !== '' || look !== '') wrong.push(`${edge}: ${size} ${look}`)
  }
  say(`4 main window, ${what}: there again ${String(back)}, counter${await counter('main')}; fast drags after it ${count(6 - wrong.length, 6)}${some(wrong)}`)
}

/** The companion's icon in Plasma's tray, and its button in the task bar (after three pinned programs). */
const TRAY: Point = [1748, 1049], TASK: Point = [193, 1049]
async function hideAndShow(): Promise<void> {
  await app.main(`${MAIN_WINDOW}.hide()`)
  await pause(1_000)
  shot('after-tray')
  await desk.click(...TRAY)
  await afterwards('hidden, then its tray icon', visible)
  await app.main(`${MAIN_WINDOW}.minimize()`)
  await pause(1_000)
  await desk.click(...TASK)
  await afterwards('minimised, then its task bar button', visible)
  await app.main(`${MAIN_WINDOW}.maximize()`)
  await pause(1_200)
  const full = await picture(MAIN, 'after-maximised')
  await app.main(`${MAIN_WINDOW}.unmaximize()`)
  await afterwards(`maximised (${full === '' ? 'picture right' : full}) and back`, async () => !(await app.main<boolean>(`return ${MAIN_WINDOW}.isMaximized()`)))
}

async function moveAndLock(): Promise<void> {
  const under = new Standin('desktop')
  const id = await app.xid(METER)
  for (let i = 1; i <= 3; i++) {
    const wrong = await moveAndResize(app, desk, id)
    say(`5 overlay, header drag and 8 edges at a usual speed, round ${String(i)}: ${wrong.length === 0 ? 'PASS' : `FAIL ${wrong.join('; ')}`}`)
  }
  let unlocks = 0, locks = 0
  for (let i = 0; i < 5; i++) {
    await setLocked(app, true)
    unlocks += Number((await pressLock(app, desk, under)).unlocked)
    await setLocked(app, false)
    const b = await app.bounds(METER)
    await desk.click(b.x + b.width - 41, b.y + 18)
    await pause(600)
    locks += Number(await isLocked(app))
  }
  say(`5 overlay over the desktop: its own button unlocks ${count(unlocks, 5)}, and locks ${count(locks, 5)}`)
}

say(`1 main window, counter${await counter('main')}; overlay ${(await isLocked(app)) ? 'locked' : 'unlocked'}, counter${await counter(METER)}`)
await app.page('main', "await window.eq.toggleOverlay('fight')")
await pause(500)
await series('main window', MAIN)
if (process.env.ONLY !== 'main') {
  await hideAndShow()
  await app.main(`${MAIN_WINDOW}.minimize()`)
  await app.page('main', "await window.eq.toggleOverlay('fight')")
  await until(() => app.has(METER), 10_000)
  await pause(2_500)
  say(`1 overlay opened again: ${(await isLocked(app)) ? 'locked' : 'unlocked'}, counter${await counter(METER)}`)
  await series('unlocked overlay', OVERLAY)
  await moveAndLock()
}
await app.quit()
stopAll()
process.exit(0)
