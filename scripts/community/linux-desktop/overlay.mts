// overlay.mts - steps on one overlay, the damage meter, by the mouse a player has.

import { FREE, HELD, pause, rectText, until, type Desk, type ElectronApp, type Point, type Rect, type Standin } from './lib.mjs'

export const METER = 'kind=fight'
export const HOME: Rect = { x: 1200, y: 480, width: 380, height: 240 }
const MAIN: Rect = { x: 20, y: 20, width: 1000, height: 700 }
/** A point over nothing but what lies under everything, reached without crossing the main window: that is an X11 window,
 *  and crossing it tells the X server where the mouse is. */
export const AWAY: Point = [1300, 880]

export const isLocked = (app: ElectronApp): Promise<boolean> => app.page(METER, 'return (await window.eqOverlay.getConfig()).locked')
/** Lock or unlock without the mouse, as the overlay's own button does it. */
export async function setLocked(app: ElectronApp, locked: boolean): Promise<void> {
  await app.page(METER, `window.eqOverlay.setLocked(${String(locked)})`)
  await until(async () => (await isLocked(app)) === locked, 3_000)
  await pause(700)
}
/** Is the lock button drawn in the page? A locked overlay draws it only once it knows the pointer is there. */
export const lockDrawn = (app: ElectronApp): Promise<boolean> =>
  app.page(METER, `return [...document.querySelectorAll('[aria-label="Unlock (interactive)"]')].some((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && getComputedStyle(e).visibility !== 'hidden' && getComputedStyle(e).opacity !== '0' })`)

/** Only the meter open, at HOME; the main window out of its way. */
export async function onlyMeter(app: ElectronApp): Promise<void> {
  await app.page('main', `const s = await window.eq.getOverlayState(); for (const k of Object.keys(s)) if (s[k] !== (k === 'fight')) await window.eq.toggleOverlay(k)`)
  await until(() => app.has(METER), 10_000)
  await pause(2_500)
  await app.setBounds('main', MAIN)
  await app.setBounds(METER, HOME)
  await pause(1_500)
}
export async function reopen(app: ElectronApp): Promise<void> {
  for (const there of [false, true]) {
    await app.page('main', "await window.eq.toggleOverlay('fight')")
    await until(async () => (await app.has(METER)) === there, 10_000)
  }
  await pause(2_500)
}

/** The lock of a LOCKED overlay. Unlocked, the close button stands there and the lock is 22 px to its left. */
export const lockPoint = (r: Rect): Point => [r.x + r.width - 19, r.y + 18]

export interface LockTry {
  drawn: boolean
  unlocked: boolean
  through: number
  query: string
  cursor: string
  asked: Point
}

/** Come from outside, rest on the lock, press it once. */
export async function pressLock(app: ElectronApp, desk: Desk, under: Standin): Promise<LockTry> {
  const asked = lockPoint(await app.bounds(METER))
  under.clicks()
  await desk.path(FREE, [AWAY, [asked[0] - 60, asked[1] + 90], asked], [300, 200], 250)
  await pause(1_200)
  const drawn = await lockDrawn(app)
  const query = await desk.ask('pointer')
  const cursor = await desk.ask('cursor')
  await desk.ask('down')
  await pause(60)
  await desk.ask('up')
  await pause(700)
  const unlocked = !(await isLocked(app))
  await desk.move(...AWAY)
  await pause(400)
  return { drawn, unlocked, through: under.clicks(), query, cursor, asked }
}

const EDGES = ['e', 's', 'w', 'n', 'se', 'nw', 'ne', 'sw']
const near = (a: number, b: number): boolean => Math.abs(a - b) <= 4

const nearRect = (a: Rect, b: Rect): boolean => near(a.x, b.x) && near(a.y, b.y) && near(a.width, b.width) && near(a.height, b.height)
/** -1 at the edge named `low`, 1 at the one named `high`, 0 between them. */
const side = (edge: string, low: string, high: string): number => (edge.includes(low) ? -1 : Number(edge.includes(high)))
/** Where along one axis an edge is taken: 2 px in from either end, or `middle`. */
const hold = (at: number, length: number, which: number, middle: number): number => at + [2, middle, length - 3][which + 1]

/** Pull one edge or corner of the meter at HOME out by 60 px. */
function edgeDrag(edge: string): { from: Point; to: Point; want: Rect } {
  const x = side(edge, 'w', 'e'), y = side(edge, 'n', 's')
  const dx = x * 60, dy = y * 60
  const from: Point = [hold(HOME.x, HOME.width, x, 190), hold(HOME.y, HOME.height, y, 120)]
  const want: Rect = { x: HOME.x + Math.min(dx, 0), y: HOME.y + Math.min(dy, 0), width: HOME.width + Math.abs(dx), height: HOME.height + Math.abs(dy) }
  return { from, to: [from[0] + dx, from[1] + dy], want }
}

/** Drag the header and every edge from 2 px in; what did not go the whole way. */
export async function moveAndResize(app: ElectronApp, desk: Desk, id: string, edges = EDGES): Promise<string[]> {
  const wrong: string[] = []
  const reset = async (): Promise<void> => {
    await app.setBounds(METER, HOME)
    await pause(400)
  }
  await reset()
  const grip: Point = [HOME.x + 14, HOME.y + 16]
  await desk.path(HELD, [grip, [grip[0] - 90, grip[1] + 70], [grip[0] - 90, grip[1] + 70]], [400, 150])
  await pause(400)
  const moved = await desk.rect(id)
  if (!near(moved.x, HOME.x - 90) || !near(moved.y, HOME.y + 70) || moved.width !== HOME.width) wrong.push(`header: ${rectText(moved)}`)
  for (const edge of edges) {
    await reset()
    const { from, to, want } = edgeDrag(edge)
    await desk.path(HELD, [from, to, to], [500, 200])
    await pause(400)
    const r = await desk.rect(id)
    if (!nearRect(r, want)) wrong.push(`${edge}: ${rectText(r)}, wanted ${rectText(want)}`)
  }
  await reset()
  return wrong
}

/** Press something in the main window with the mouse; false when it is not there. */
export async function pressInMain(app: ElectronApp, desk: Desk, selector: string): Promise<boolean> {
  const find = `const e = document.querySelector(${JSON.stringify(selector)}); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); await new Promise((r) => setTimeout(r, 200)); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]`
  let at: Point | null = null
  await until(async () => (at = await app.page<Point | null>('main', find)) !== null, 4_000)
  if (at === null) return false
  const b = await app.bounds('main')
  const zoom = await app.main<number>(`return electron.BrowserWindow.getAllWindows().find((w) => /index\\.html/.test(w.webContents.getURL())).webContents.getZoomFactor()`)
  const [x, y] = at as Point
  await desk.click(b.x + x * zoom, b.y + y * zoom)
  await pause(600)
  return true
}
