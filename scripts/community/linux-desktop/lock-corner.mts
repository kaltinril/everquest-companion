// lock-corner.mts <unpacked app> [part ...] - the lock of a locked overlay that takes the mouse by itself (issue #62, main/overlayInputShape.ts).
// Parts: unlock, rest, through, hidden, leave, still, pointer. Default: all. Env: TRIES (unlocks per kind, ground and way of opening), KINDS.
// Each PASS stands beside a control: the stand-in for the game counts the presses that reach it, and the X server says the shape.

import { FREE, Desk, GROUNDS, makeHome, pause, say, Standin, startCompanion, startGame, stopAll, until, type Ground, type Point, type Rect } from './lib.mjs'

const [dir, ...parts] = process.argv.slice(2)
const wanted = (part: string): boolean => parts.length === 0 || parts.includes(part)
const TRIES = Number(process.env.TRIES ?? 2)
const KINDS = (process.env.KINDS ?? 'fight,events,buffs,statLine,mapPins').split(',')
const PLACE: Rect = { x: 1200, y: 480, width: 380, height: 240 }
const AWAY: Point = [1300, 880]
const desk = new Desk()
let game = startGame()
const app = await startCompanion(dir, makeHome('corner'), 'x11', (process.env.APP_ARGS ?? '').split(' ').filter((a) => a !== ''))
/** Physical pixels to one of the app's own, as Electron has it. */
const SCALE = await app.main<number>('return electron.screen.getPrimaryDisplay().scaleFactor')
const page = (kind: string): string => `kind=${kind}`
const locked = (kind: string): Promise<boolean> => app.page(page(kind), 'return (await window.eqOverlay.getConfig()).locked')
async function lock(kind: string, on: boolean): Promise<void> {
  await app.page(page(kind), `window.eqOverlay.setLocked(${String(on)})`)
  await until(async () => (await locked(kind)) === on, 3_000)
  await pause(700)
}
const toggle = async (kind: string, there: boolean): Promise<void> => {
  if ((await app.has(page(kind))) !== there) await app.page('main', `await window.eq.toggleOverlay('${kind}')`)
  await until(async () => (await app.has(page(kind))) === there, 10_000)
  await pause(there ? 2_500 : 500)
}
const shape = async (kind: string): Promise<string> => desk.ask(`shapeof ${await app.xid(page(kind))}`)
/** Where the lock is drawn, on the page: read while the pointer is on it. */
const drawn = (kind: string): Promise<Point | null> =>
  app.page(page(kind), `for (const e of document.querySelectorAll('[aria-label^="Unlock"]')) { const r = e.getBoundingClientRect(); if (r.width > 0) return [r.x + r.width / 2, r.y + r.height / 2] } return null`)
/** The middle of the shape: where the window says it takes the mouse. */
async function boxMiddle(kind: string): Promise<Point | null> {
  const m = /^1: (-?\d+),(-?\d+) (\d+)x(\d+)$/.exec((await shape(kind)).trim())
  const r = await desk.rect(await app.xid(page(kind)))
  return m === null || Number(m[3]) < 2 ? null : [r.x + Number(m[1]) + Number(m[3]) / 2, r.y + Number(m[2]) + Number(m[4]) / 2]
}
const jump = async (p: Point): Promise<void> => void (await desk.move(Math.round(p[0]), Math.round(p[1])))
async function press(): Promise<void> {
  await desk.ask('down')
  await pause(60)
  await desk.ask('up')
  await pause(600)
}
const count = (ok: number, of: number): string => `${ok === of ? 'PASS' : 'FAIL'} ${String(ok)}/${String(of)}`

await app.page('main', 'const s = await window.eq.getOverlayState(); for (const k of Object.keys(s)) if (s[k]) await window.eq.toggleOverlay(k)')
await app.main("electron.BrowserWindow.getAllWindows().find((w) => /index\\.html/.test(w.webContents.getURL())).minimize()")
await pause(2_000)
say(`app ${await app.main<string>('return electron.app.getVersion()')}, scale ${String(SCALE)}, XWAYLAND extension: ${await desk.ask('ext XWAYLAND')}`)

/** Open one overlay as a start does, locked, or unlocked and locked later. */
async function open(kind: string, opened: 'locked' | 'unlocked'): Promise<void> {
  await toggle(kind, true)
  await lock(kind, false)
  await app.setBounds(page(kind), PLACE)
  await pause(1_200)
  await lock(kind, opened === 'locked')
  await toggle(kind, false)
  await toggle(kind, true)
  await lock(kind, true)
}

async function unlocks(kind: string, ground: Ground, opened: 'locked' | 'unlocked', under: Standin): Promise<string> {
  await open(kind, opened)
  let ok = 0, seen = 0, leaked = 0
  let why = ''
  for (let i = 0; i < TRIES; i++) {
    await lock(kind, true)
    await jump(AWAY)
    await pause(500)
    const mid = await boxMiddle(kind)
    if (mid === null) {
      why = `shape at rest ${await shape(kind)}`
      continue
    }
    await desk.path(FREE, [AWAY, [mid[0] - 70, mid[1] + 90], mid], [200, 200], 250)
    await pause(500)
    const at = await drawn(kind)
    if (at !== null) {
      seen += 1
      const r = await desk.rect(await app.xid(page(kind)))
      await jump([r.x + at[0] * SCALE, r.y + at[1] * SCALE])
      await pause(150)
    }
    under.clicks()
    await press()
    leaked += under.clicks()
    ok += Number(!(await locked(kind)))
  }
  await toggle(kind, false)
  return `${count(ok, TRIES)} (drawn ${String(seen)}, leaked ${ground === 'desktop' ? '?' : String(leaked)}${why === '' ? '' : `, ${why}`})`
}

if (wanted('unlock')) {
  for (const ground of GROUNDS) {
    const under = new Standin(ground)
    await pause(2_000)
    for (const [kind, opened] of KINDS.flatMap((k) => [[k, 'locked'], [k, 'unlocked']] as [string, 'locked' | 'unlocked'][])) say(`1 unlock over ${ground}, ${kind}, opened ${opened}: ${await unlocks(kind, ground, opened, under)}`)
    under.stop()
  }
}

if (wanted('rest')) {
  for (const kind of KINDS) {
    await open(kind, 'locked')
    await jump(AWAY)
    await pause(1_000)
    const seen = [`at rest ${await shape(kind)}`]
    await pause(10_000)
    seen.push(`after 10 s ${await shape(kind)}`)
    await lock(kind, false)
    seen.push(`unlocked ${await shape(kind)}`)
    await lock(kind, true)
    seen.push(`locked again ${await shape(kind)}`)
    await app.setBounds(page(kind), { ...PLACE, width: 460, height: 260 })
    await pause(1_000)
    seen.push(`460 wide ${await shape(kind)}`)
    await app.page('main', 'await window.eq.recoverOverlays()')
    await pause(1_500)
    seen.push(`after Recover ${await shape(kind)}`)
    await app.page('main', `await window.eq.setOverlayTextSize({ shared: 1.6 })`)
    await pause(1_000)
    seen.push(`text 160% ${await shape(kind)}`)
    await app.page('main', `await window.eq.setOverlayTextSize({ shared: 1 })`)
    say(`2 ${kind}: ${seen.join('; ')}`)
    await toggle(kind, false)
  }
}

/** Four presses at a spot of a locked overlay, half of them after a rest there; how many reached what is under it. */
async function through4(at: Point, ground: Ground, under: Standin): Promise<number> {
  let through = 0
  for (let i = 0; i < 4; i++) {
    await jump(AWAY)
    await pause(300)
    await jump(at)
    await pause(ground === 'x11' && i % 2 === 1 ? 500 : 20)
    under.clicks()
    await press()
    through += under.clicks()
  }
  return through
}

async function spotsThrough(spots: [string, Point][], ground: Ground, under: Standin): Promise<string[]> {
  const said: string[] = []
  for (const [name, at] of spots) said.push(`${name} ${count(await through4(at, ground, under), 4)}`)
  return said
}

if (wanted('through')) {
  for (const ground of ['wayland', 'x11'] as const) {
    const under = new Standin(ground)
    await pause(2_000)
    for (const kind of KINDS) {
      await open(kind, 'locked')
      const r = await desk.rect(await app.xid(page(kind)))
      const mid = (await boxMiddle(kind)) ?? [r.x + r.width - 19, r.y + 18]
      const spots: [string, Point][] = [['body', [r.x + r.width / 2, r.y + r.height * 0.7]], ['title bar, 40 px left of the lock', [mid[0] - 50, mid[1]]], ['pixel 0,0', [r.x, r.y]]]
      const said = await spotsThrough(spots, ground, under)
      say(`3 click-through over ${ground}, ${kind}: ${said.join(', ')}`)
      await toggle(kind, false)
    }
    under.stop()
  }
}

if (wanted('hidden')) {
  const under = new Standin('wayland')
  await pause(2_000)
  /** Hide it, press where its lock was, show it again. */
  const check = async (kind: string, name: string, hide: () => Promise<void>, show: () => Promise<void>): Promise<void> => {
    let empty = 0, through = 0, back = 0
    const shapes = new Set<string>()
    for (let i = 0; i < 3; i++) {
      await jump(AWAY)
      await pause(500)
      const before = (await shape(kind)).trim()
      const mid = await boxMiddle(kind)
      await hide()
      const now = (await shape(kind)).trim()
      shapes.add(`hidden ${now}`)
      empty += Number(now.startsWith('0:') || /^1: .* (0x\d+|\d+x0)$/.test(now))
      if (mid !== null) {
        await jump(mid)
        await pause(200)
        under.clicks()
        await press()
        through += under.clicks()
        await jump(AWAY)
      }
      await show()
      const after = (await shape(kind)).trim()
      shapes.add(`before ${before}, shown ${after}`)
      back += Number(after === before && mid !== null)
    }
    say(`4 ${kind}, ${name}: no shape ${count(empty, 3)}, a press where the lock was goes through ${count(through, 3)}, the lock box is back ${count(back, 3)}; ${[...shapes].join('; ')}`)
  }
  for (const kind of KINDS) {
    await open(kind, 'locked')
    await check(kind, 'the game closed', async () => { game.kill('SIGKILL'); await pause(9_000) }, async () => { game = startGame(); await pause(9_000) })
    // Shift+F10, the app's own key: it is a global one, taken from the X server, so an X11 window must have the keyboard.
    const keys = async (): Promise<void> => {
      const x11 = new Standin('x11', 'big')
      await pause(1_500)
      await desk.click(300, 900)
      for (const k of ['42 1', '68 1', '68 0', '42 0']) await desk.ask(`key ${k}`)
      await pause(1_000)
      x11.stop()
      await pause(800)
    }
    await check(kind, 'the hide-all key', keys, keys)
    if (kind === 'mapPins') await check(kind, 'its page says hidden', async () => { await app.page(page(kind), 'window.eqOverlay.setMarkZones([], true)'); await pause(800) }, async () => { await app.page(page(kind), 'window.eqOverlay.setMarkZones([], false)'); await pause(800) })
    await toggle(kind, false)
  }
  under.stop()
}

/** Five times from the lock by one way out: the lock box is back and the lock no longer drawn. */
async function leaves(mid: Point, rest: string, go: () => Promise<void>): Promise<number> {
  let ok = 0
  for (let i = 0; i < 5; i++) {
    await jump(AWAY)
    await pause(300)
    await jump(mid)
    await pause(500)
    await go()
    // The page puts the lock away 2 s after the last it heard of the mouse, when no leave reached it.
    await pause(2_300)
    ok += Number((await shape('fight')).trim() === rest && (await drawn('fight')) === null)
  }
  return ok
}

if (wanted('leave')) {
  for (const ground of GROUNDS) {
    const under = new Standin(ground)
    await pause(2_000)
    await open('fight', 'locked')
    const rest = (await shape('fight')).trim()
    const mid = (await boxMiddle('fight')) ?? [1561, 498]
    const ways: [string, () => Promise<void>][] = [
      ['slowly', async () => void (await desk.path(FREE, [mid, [mid[0] + 60, mid[1] - 10]], 1_500, 60))],
      ['fast', async () => void (await desk.path(FREE, [mid, AWAY], 40, 500))],
      ['by a jump', async () => jump(AWAY)],
      ['down over the body', async () => void (await desk.path(FREE, [mid, [mid[0] - 60, mid[1] + 120], AWAY], 200, 250))]
    ]
    for (const [name, go] of ways) {
      const ok = await leaves(mid, rest, go)
      say(`5 over ${ground}, leaves ${name}: the shape is the lock box again and the lock is gone ${count(ok, 5)}`)
      await jump(AWAY)
      await pause(500)
    }
    for (let i = 0; i < 30; i++) await desk.path(FREE, i % 2 === 0 ? [[mid[0] - 200, mid[1] - 60], [mid[0] + 200, mid[1] + 60]] : [[mid[0] + 200, mid[1]], [mid[0] - 300, mid[1]]], 25, 500)
    await jump(AWAY)
    await pause(1_500)
    say(`5 over ${ground}, 30 fast crossings: shape ${await shape('fight')} (at rest ${rest})`)
    await toggle('fight', false)
    under.stop()
  }
}

if (wanted('still')) {
  for (const ground of GROUNDS) {
    const under = new Standin(ground)
    await pause(2_000)
    await open('fight', 'locked')
    const mid = (await boxMiddle('fight')) ?? [1561, 498]
    /** How often the lock was drawn, looking every 50 ms or so. */
    const watch = async (at: Point, ms: number): Promise<{ on: number; off: number; turns: number }> => {
      await jump(AWAY)
      await pause(500)
      await jump(at)
      await pause(600)
      let on = 0, off = 0, turns = 0, last: boolean | null = null
      const end = performance.now() + ms
      while (performance.now() < end) {
        const is = (await drawn('fight')) !== null
        if (last !== null && last !== is) turns += 1
        last = is
        if (is) on += 1
        else off += 1
        await pause(40)
      }
      return { on, off, turns }
    }
    const still = await watch(mid, 7_000)
    await press()
    say(`7 over ${ground}, resting 7 s on the lock: ${still.off === 0 ? 'PASS' : 'FAIL'} drawn in ${String(still.on)} of ${String(still.on + still.off)} looks, changed ${String(still.turns)} times; a press then unlocks: ${(await locked('fight')) ? 'FAIL' : 'PASS'}`)
    await lock('fight', true)
    const left = await watch([mid[0] - 60, mid[1]], 5_000)
    say(`7 over ${ground}, resting 60 px left of it: ${left.turns === 0 ? 'PASS' : 'FAIL'} changed ${String(left.turns)} times, drawn in ${String(left.on)} of ${String(left.on + left.off)} looks`)
    await toggle('fight', false)
    under.stop()
  }
}

if (wanted('pointer')) {
  for (const ground of GROUNDS) {
    const under = new Standin(ground)
    await pause(2_000)
    await open('fight', 'locked')
    const mid = (await boxMiddle('fight')) ?? [1561, 498]
    const says = async (where: string, at: Point): Promise<string> => {
      const got: string[] = []
      for (let i = 0; i < 5; i++) {
        await jump(mid)
        await pause(300)
        await desk.path(FREE, [mid, at], 200, 250)
        await pause(700)
        got.push(((await desk.ask('pointer')).split(' ')[2] ?? '') === '0x0' ? 'none' : 'a window')
      }
      return `${where}: ${[...new Set(got)].map((g) => `${g} ${String(got.filter((x) => x === g).length)}/5`).join(', ')}`
    }
    say(`6 over ${ground}, QueryPointer's window: ${await says('on the lock', mid)}; ${await says('left to the ground', AWAY)}; ${await says('over the overlay body', [mid[0] - 100, mid[1] + 100])}`)
    await toggle('fight', false)
    under.stop()
  }
}
await app.quit()
stopAll()
process.exit(0)
