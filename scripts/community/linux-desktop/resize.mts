// resize.mts <unpacked app | bare:<electron folder>> [main|meter-open|meter-locked] - do dragged edges stop (issue #62)?
// Each drag is held at its end and the mouse then moved a little for up to 14 s, so a stop is told from a late catch-up:
//   whole   the edge is where the mouse is, 400 ms after the mouse stopped
//   behind  it was not, and it caught up with the next small move
//   STUCK   it ignored the mouse for over 1 s; how long is measured
// Env: APP_ARGS (more switches for the program), TRIES, LOG_MB (a made-up log that big), HZ (moves a second), SPEEDS, EDGES, NOSYNC=1 (take the window's sync counter off first),
// BUSY (the page works that many ms in every 100), WAITS (the "again" speed: how long after letting go the edge is grabbed again).
// FREEZE=4: the control. The program's drawing process is stopped for 4 s in mid-drag, so the stop must be seen.
// The speed "again" is a fast drag let go in mid-move, then a slow one: a player's second try.

import { appendFileSync } from 'node:fs'
import { join } from 'node:path'
import { clock, Desk, ElectronApp, makeHome, OUT, pause, run, say, shot, start, startCompanion, startGame, stopAll, until, type Point, type Rect, type Sample } from './lib.mjs'
import { METER, onlyMeter, reopen, setLocked } from './overlay.mjs'

const [target, what = 'main'] = process.argv.slice(2)
const env = (name: string, or: string): string => process.env[name] ?? or
const TRIES = Number(env('TRIES', '10'))
const APP_ARGS = env('APP_ARGS', '').split(' ').filter((a) => a !== '')
const HZ = Number(env('HZ', '500'))
const SPEEDS: Record<string, number[]> = { slow: [1_600], fast: [90], 'back-and-forth': [60, 60, 60, 60, 60, 60, 60, 60], again: [900] }
const WAITS = env('WAITS', '30,150,500').split(',').map(Number)
const desk = new Desk()

async function open(): Promise<ElectronApp> {
  if (!target.startsWith('bare:')) {
    startGame()
    const app = await startCompanion(target, makeHome('resize', Number(env('LOG_MB', '0'))), 'x11', APP_ARGS)
    await onlyMeter(app)
    if (what === 'main') await app.page('main', "await window.eq.toggleOverlay('fight')")
    if (what === 'meter-locked') {
      await setLocked(app, true)
      await reopen(app)
      await setLocked(app, false)
    }
    return app
  }
  const app = new ElectronApp(join(target.slice(5), 'electron'), ['--ozone-platform=x11', '--user-data-dir=/tmp/bare', ...APP_ARGS, join(import.meta.dirname, 'bare/main.cjs')], process.env)
  await app.connect()
  await until(() => app.has('main'), 20_000)
  return app
}

const app = await open()
const page = what === 'main' ? 'main' : METER
const START: Rect = what === 'main' ? { x: 420, y: 120, width: 1000, height: 700 } : { x: 700, y: 400, width: 500, height: 360 }
await pause(3_000)
const id = await app.xid(page)
if (env('NOSYNC', '') === '1') {
  // KWin reads the counter when a window is shown, so it is hidden, taken off, and shown again.
  const its = `electron.BrowserWindow.getAllWindows().find((w) => w.getNativeWindowHandle().readUInt32LE(0) === ${String(Number(id))})`
  await app.main(`${its}.hide()`)
  await pause(700)
  await desk.ask(`nosync ${id}`)
  await app.main(`${its}.show()`)
  await pause(1_500)
  say(`the sync counter after hide, remove, show: ${run('xprop', ['-id', id, '_NET_WM_SYNC_REQUEST_COUNTER']).trim()}`)
  await pause(1_000)
}
if (env('BUSY', '') !== '') await app.page(page, `setInterval(() => { const end = performance.now() + ${env('BUSY', '')}; while (performance.now() < end); document.body.style.opacity = document.body.style.opacity === '1' ? '0.99' : '1' }, 100)`)
await app.watchLag()
say(`${target}, ${what}: ${await app.main<string>("return 'Electron ' + process.versions.electron + ', Chromium ' + process.versions.chrome + ', drawing ' + electron.app.getGPUFeatureStatus().gpu_compositing")}, ${String(HZ)} moves a second`)

/** The main window's grips lie outside what is drawn of it; an overlay's inside. */
const OFF = what === 'main' ? 4 : -2
const BY = 180
function grip(edge: string): Point {
  const midX = START.x + START.width / 2, midY = START.y + START.height / 2
  if (edge === 'right') return [START.x + START.width - 1 + OFF, midY]
  if (edge === 'left') return [START.x - OFF, midY]
  return edge === 'top' ? [midX, START.y - OFF] : [midX, START.y + START.height - 1 + OFF]
}
const outward = (edge: string, by: number): Point => (edge === 'right' ? [by, 0] : edge === 'left' ? [-by, 0] : edge === 'top' ? [0, -by] : [0, by])
const grown = (r: Rect, edge: string, from: Rect): number => (edge === 'left' || edge === 'right' ? r.width - from.width : r.height - from.height)
const add = (a: Point, b: Point): Point => [a[0] + b[0], a[1] + b[1]]
const all: string[] = []
const keep = (name: string, got: Sample[]): void => {
  for (const s of got) all.push([name, s.t.toFixed(1), ...s.asked, ...s.query, s.rect.x, s.rect.y, s.rect.width, s.rect.height, s.configures, s.allow, s.counter].join(' '))
}

interface Got { kind: 'whole' | 'behind' | 'STUCK'; ms: number; reached: number; facts: string }

/** Go on moving a little until the edge answers; how long that took from `since`, or 14 s. */
async function waitForEdge(end: Point, edge: string, from: Rect, { since, name }: { since: number; name: string }): Promise<{ ms: number; facts: string }> {
  let facts = ''
  const before = grown(await desk.rect(id), edge, from)
  while (clock() - since < 14_000) {
    const near = add(end, outward(edge, 3))
    const got = await desk.path([id, false], [end, near, end, near, end], 60)
    keep(name, got)
    const hit = got.find((s) => Math.abs(grown(s.rect, edge, from) - before) > 2)
    const last = got.at(-1)
    if (facts === '' && last) facts = `allow_commits ${String(last.allow)}, counter ${String(last.counter)}, ConfigureNotify in these 250 ms ${String(last.configures)}`
    if (hit) return { ms: hit.t - since, facts }
  }
  return { ms: 14_000, facts }
}

/** The grip where the window is now, for a second drag. */
async function gripNow(edge: string): Promise<Point> {
  const b = await app.bounds(page)
  const at = grip(edge)
  const move: Point = edge === 'right' ? [b.x + b.width - START.x - START.width, 0] : edge === 'left' ? [b.x - START.x, 0] : edge === 'top' ? [0, b.y - START.y] : [0, b.y + b.height - START.y - START.height]
  return add(at, move)
}

async function drag(edge: string, legs: number[], name: string, first?: number): Promise<Got> {
  await app.setBounds(page, START)
  await pause(500)
  let at = grip(edge)
  if (first !== undefined) {
    keep(`${name}-first`, await desk.path([id, true], [at, add(at, outward(edge, 70))], [60], HZ))
    await pause(first)
    at = await gripNow(edge)
  }
  const from = await desk.rect(id)
  const points: Point[] = [at, ...legs.map((_, i) => (i === legs.length - 1 || i % 2 === 0 ? add(at, outward(edge, BY)) : add(at, outward(edge, 20))))]
  await desk.move(...at)
  await pause(250)
  await desk.ask('down')
  await pause(120)
  const freeze = env('FREEZE', '')
  if (freeze !== '') start('bash', ['-c', `sleep 0.05; pkill -STOP -f '[t]ype=gpu-process'; sleep ${freeze}; pkill -CONT -f '[t]ype=gpu-process'`])
  const got = await desk.path([id, false], [...points, points[points.length - 1]], [...legs, 400], HZ)
  keep(name, got)
  const end = points[points.length - 1]
  if (env('PICTURE', '') === '1') shot('drag')
  const reached = grown(got.at(-1)?.rect ?? from, edge, from)
  if (Math.abs(reached - BY) <= 6) return { kind: 'whole', ms: 0, reached, facts: '' }
  // Since when has the edge stood still?
  const still = got.findIndex((s) => grown(s.rect, edge, from) === reached)
  const since = got[Math.max(still, 0)].t
  const { ms, facts } = await waitForEdge(end, edge, from, { since, name: `${name}+` })
  const kind = clock() - (got.at(-1)?.t ?? 0) < 1_000 ? 'behind' : 'STUCK'
  return { kind, ms, reached, facts }
}

const letGo = async (): Promise<void> => {
  await desk.ask('up')
  await pause(300)
}

async function series(edge: string, speed: string): Promise<void> {
  const n = { whole: 0, behind: 0, STUCK: 0 }
  const stuck: string[] = []
  for (let i = 0; i < TRIES; i++) {
    const got = await drag(edge, SPEEDS[speed], `${edge}/${speed}/${String(i)}`, speed === 'again' ? WAITS[i % WAITS.length] : undefined)
    await letGo()
    n[got.kind] += 1
    if (got.kind !== 'STUCK') continue
    stuck.push(`${(got.ms / 1000).toFixed(1)} s at ${String(got.reached)} px (${got.facts})`)
    await pause(1_000)
  }
  const lag = await app.lag()
  say(`${edge}, ${speed}: whole ${String(n.whole)}, behind ${String(n.behind)}, STUCK ${String(n.STUCK)} of ${String(TRIES)}; worst main-process delay ${String(Math.max(0, ...lag.map((l) => l[1])))} ms`)
  for (const s of stuck) say(`    ${s}`)
}

for (const edge of env('EDGES', 'right,left').split(',')) {
  for (const speed of env('SPEEDS', Object.keys(SPEEDS).join(',')).split(',')) await series(edge, speed)
}

appendFileSync(join(OUT, 'samples.txt'), `${all.join('\n')}\n`)
await app.quit()
stopAll()
process.exit(0)
