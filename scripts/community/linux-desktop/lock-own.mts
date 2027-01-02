// lock-own.mts <unpacked app> [x11|wayland] - does a locked overlay's own lock button answer the mouse (issue #62)?
// Opened locked, and opened unlocked then locked; over each ground; resting still on it, and moving a little on it.
// Every step is stamped on one clock: the mouse, the app's hover answers, its setIgnoreMouseEvents calls, the window's input shape.

import { FREE, clock, Desk, GROUNDS, makeHome, pause, run, say, shot, Standin, startCompanion, startGame, stopAll, type ElectronApp, type Ground, type Point } from './lib.mjs'
import { AWAY, isLocked, lockDrawn, lockPoint, METER, onlyMeter, reopen, setLocked } from './overlay.mjs'

const dir = process.argv[2]
const platform = process.argv[3] === 'wayland' ? 'wayland' : 'x11'
const TRIES = Number(process.env.TRIES ?? 4)
const desk = new Desk()
startGame()
const app = await startCompanion(dir, makeHome('own'), platform)
await onlyMeter(app)

/** Write down each hover answer and each change of the mouse mode, with the time. */
const spy = (a: ElectronApp): Promise<void> =>
  a.main(`const w = electron.BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('kind=fight')); globalThis.__spy = []; if (w.__spied) return; w.__spied = true
    const at = () => Number(process.hrtime.bigint()) / 1e6, ignore = w.setIgnoreMouseEvents.bind(w), send = w.webContents.send.bind(w.webContents)
    w.setIgnoreMouseEvents = (v, o) => { globalThis.__spy.push([at(), 'ignore ' + v]); return ignore(v, o) }
    w.webContents.send = (c, ...r) => { if (/hover|pointer/i.test(c)) globalThis.__spy.push([at(), c + ' ' + JSON.stringify(r)]); return send(c, ...r) }`)

interface Way {
  name: string
  /** What the mouse does between arriving on the lock and pressing it. */
  then: (at: Point) => Promise<void>
}
const WAYS: Way[] = [
  { name: 'rests 1.2 s, presses', then: () => pause(1_200) },
  { name: 'rests 1.2 s, moves 3 px, presses', then: async (at) => { await pause(1_200); await desk.move(at[0] + 3, at[1] + 1); await pause(150) } },
  { name: 'wiggles 1.2 s, presses', then: async (at) => { for (let i = 0; i < 24; i++) { await desk.move(at[0] + (i % 5) - 2, at[1] + (i % 3) - 1); await pause(50) } } },
  { name: 'presses at once', then: () => pause(20) }
]

async function once(under: Standin, id: string, way: Way, picture: string): Promise<{ drawn: boolean; unlocked: boolean; through: number; text: string }> {
  if (!(await isLocked(app))) await setLocked(app, true)
  await desk.move(...AWAY)
  await pause(700)
  await app.main('globalThis.__spy = []')
  under.clicks()
  const at = lockPoint(await app.bounds(METER))
  await desk.path(FREE, [AWAY, [at[0] - 60, at[1] + 90], at], [300, 200], 250)
  const arrived = clock()
  await way.then(at)
  const drawn = await lockDrawn(app)
  const facts = platform === 'x11' ? `QueryPointer ${await desk.ask('pointer')}, cursor ${await desk.ask('cursor')}, input shape ${await desk.ask(`shapeof ${id}`)}` : ''
  if (picture) shot(picture)
  await desk.ask('down')
  await pause(60)
  await desk.ask('up')
  await pause(700)
  const unlocked = !(await isLocked(app))
  const events = await app.main<[number, string][]>('return globalThis.__spy')
  const text = `asked ${at.join(',')}; ${facts}; ${events.map(([t, what]) => `${(t - arrived).toFixed(0)} ms ${what}`).join(', ') || 'the app did nothing'}`
  return { drawn, unlocked, through: under.clicks(), text }
}

async function series(ground: Ground, opened: 'locked' | 'unlocked'): Promise<void> {
  const under = new Standin(ground)
  await pause(2_000)
  await setLocked(app, opened === 'locked')
  await reopen(app)
  await setLocked(app, true)
  await spy(app)
  const id = platform === 'x11' ? await app.xid(METER) : '0'
  const managed = platform === 'x11' ? (run('xwininfo', ['-id', id]).includes('Override Redirect State: yes') ? 'unmanaged' : 'managed') : 'Wayland'
  for (const way of WAYS) {
    let drawn = 0, unlocked = 0, through = 0, first = ''
    for (let i = 0; i < TRIES; i++) {
      const got = await once(under, id, way, i === 0 && way === WAYS[0] ? `own-${platform}-${ground}-${opened}` : '')
      drawn += Number(got.drawn)
      unlocked += Number(got.unlocked)
      through += got.through
      if (i === 0) first = got.text
    }
    say(`${platform} over ${ground}, opened ${opened} (${managed}), ${way.name}: drawn ${String(drawn)}/${String(TRIES)}, unlocked ${String(unlocked)}/${String(TRIES)}, clicks that reached the window under it ${ground === 'desktop' ? '?' : String(through)}`)
    say(`    first: ${first}`)
  }
  under.stop()
  await pause(500)
}

/** Locked by its own button, so the X server last saw the mouse ON the lock. Does the lock still answer after the mouse left? */
async function lockThenLeave(ground: Ground, by: 'its top edge' | 'its body'): Promise<void> {
  const under = new Standin(ground)
  await pause(2_000)
  let there = 0, back = 0, idle = 0
  for (let i = 0; i < TRIES; i++) {
    await setLocked(app, false)
    const b = await app.bounds(METER)
    await desk.path(FREE, [AWAY, [b.x + 200, b.y + 120], [b.x + b.width - 41, b.y + 18]], [300, 200], 250)
    await desk.click(b.x + b.width - 41, b.y + 18)
    await pause(500)
    there += Number(await lockDrawn(app))
    const out: Point[] = by === 'its body' ? [[b.x + b.width - 41, b.y + 18], [b.x + 200, b.y + 150], AWAY] : [[b.x + b.width - 41, b.y + 18], [b.x + b.width - 41, b.y - 80], [b.x + b.width + 60, b.y - 80], [b.x + b.width + 60, 880], AWAY]
    await desk.path(FREE, out, 250, 250)
    await pause(1_500)
    idle += Number(await lockDrawn(app))
    const at = lockPoint(b)
    await desk.path(FREE, [AWAY, [at[0] - 60, at[1] + 90], at], [300, 200], 250)
    await pause(800)
    await desk.ask('down')
    await pause(60)
    await desk.ask('up')
    await pause(700)
    back += Number(!(await isLocked(app)))
  }
  say(`${platform} over ${ground}, locked by its own button, then the mouse leaves by ${by}: lock drawn right after ${String(there)}/${String(TRIES)}, still drawn 1.5 s after leaving ${String(idle)}/${String(TRIES)}, coming back one press unlocks ${String(back)}/${String(TRIES)}`)
  under.stop()
}

say(`app ${await app.main<string>('return electron.app.getVersion() + ", Electron " + process.versions.electron')}`)
if (platform === 'x11') for (const ground of GROUNDS) for (const by of ['its top edge', 'its body'] as const) await lockThenLeave(ground, by)
if (process.env.LEAVE_ONLY !== '1') for (const ground of GROUNDS) for (const opened of ['locked', 'unlocked'] as const) await series(ground, opened)
await app.quit()
stopAll()
process.exit(0)
