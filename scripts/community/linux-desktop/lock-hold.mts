// lock-hold.mts <unpacked app> [part ...] - a locked overlay keeps its lock box and never the mouse past it (issue #62, main/overlayMouseHold.ts).
// Parts: unlock, leave, half, still, unlocked, open, menu (the second half of open alone). Default: all. Env: TRIES (20), OVER (desktop,wayland,x11), KINDS (unlock). lock-corner.mts has the hidden states and click-through at rest.
// A second pair of eyes reads the input shape all the time, so a shape that was wrong for a moment is counted too.

import { spawn } from 'node:child_process'
import { FREE, clock, Desk, GROUNDS, makeHome, pause, run, say, shot, Standin, startCompanion, startGame, stopAll, until, type Ground, type Point, type Rect } from './lib.mjs'
import { moveAndResize } from './overlay.mjs'

const [dir, ...parts] = process.argv.slice(2)
const wanted = (part: string): boolean => parts.length === 0 || parts.includes(part)
const TRIES = Number(process.env.TRIES ?? 20)
const OVER = GROUNDS.filter((g) => (process.env.OVER ?? 'desktop,wayland,x11').split(',').includes(g))
const PLACE: Rect = { x: 1200, y: 480, width: 380, height: 240 }
const AWAY: Point = [1300, 880]
const KINDS = (process.env.KINDS ?? 'fight,events,buffs,statLine,mapPins').split(',')
const desk = new Desk(), eyes = new Desk()
startGame()
const app = await startCompanion(dir, makeHome('hold'), 'x11', (process.env.APP_ARGS ?? '').split(' ').filter((a) => a !== ''))
const page = (kind: string): string => `kind=${kind}`
const locked = (kind: string): Promise<boolean> => app.page(page(kind), 'return (await window.eqOverlay.getConfig()).locked')
const drawn = (kind: string): Promise<boolean> => app.page(page(kind), `return [...document.querySelectorAll('[aria-label^="Unlock"]')].some((e) => e.getBoundingClientRect().width > 0)`)
async function lock(kind: string, on: boolean): Promise<void> {
  await app.page(page(kind), `window.eqOverlay.setLocked(${String(on)})`)
  await until(async () => (await locked(kind)) === on, 3_000)
  await pause(700)
}
async function toggle(kind: string, there: boolean): Promise<void> {
  if ((await app.has(page(kind))) !== there) await app.page('main', `await window.eq.toggleOverlay('${kind}')`)
  await until(async () => (await app.has(page(kind))) === there, 10_000)
  await pause(there ? 2_500 : 500)
}
const shape = async (id: string): Promise<string> => (await desk.ask(`shapeof ${id}`)).trim()
/** Open one overlay locked, as a start does. */
async function open(kind: string, at: Rect = PLACE): Promise<{ id: string; rest: string; lockAt: Point }> {
  await toggle(kind, true)
  await lock(kind, false)
  await app.setBounds(page(kind), at)
  await pause(1_000)
  await lock(kind, true)
  await toggle(kind, false)
  await toggle(kind, true)
  await desk.move(...AWAY)
  await pause(1_500)
  const id = await app.xid(page(kind)), rest = await shape(id), r = await desk.rect(id)
  const m = /^1: (\d+),(\d+) (\d+)x(\d+)$/.exec(rest)
  // The lock stands at the left of its box; on the event list a camera is beside it.
  return { id, rest, lockAt: m === null ? [r.x + r.width - 19, r.y + 18] : [r.x + Number(m[1]) + 14, r.y + Number(m[2]) + Number(m[4]) / 2] }
}
async function press(): Promise<void> {
  await desk.ask('down')
  await pause(60)
  await desk.ask('up')
  await pause(500)
}
const count = (ok: number, of: number): string => `${ok === of ? 'PASS' : 'FAIL'} ${String(ok)}/${String(of)}`

/** Read the shape until told to stop; how often and how long each one stood. */
function watch(id: string): () => Promise<{ text: string; turns: number }> {
  let on = true
  const runs: [string, number][] = []
  const done = (async () => {
    let since = clock()
    while (on) {
      const s = (await eyes.ask(`shapeof ${id}`)).trim()
      const now = clock()
      const last = runs.at(-1)
      if (last?.[0] === s) last[1] += now - since
      else runs.push([s, 0])
      since = now
      await pause(4)
    }
  })()
  return async () => {
    on = false
    await done
    const sums = new Map<string, [number, number]>()
    for (const [s, ms] of runs) {
      const [n, most] = sums.get(s) ?? [0, 0]
      sums.set(s, [n + 1, Math.max(most, ms)])
    }
    return { text: [...sums].map(([s, [n, most]]) => `${s} (${String(n)}x, longest ${String(Math.round(most))} ms)`).join(', '), turns: runs.length - 1 }
  }
}

await app.page('main', 'const s = await window.eq.getOverlayState(); for (const k of Object.keys(s)) if (s[k]) await window.eq.toggleOverlay(k)')
await app.main("electron.BrowserWindow.getAllWindows().find((w) => /index\\.html/.test(w.webContents.getURL())).minimize()")
await pause(1_500)
say(`load ${run('cut', ['-d ', '-f1-3', '/proc/loadavg']).trim()}, scale ${String(await app.main<number>('return electron.screen.getPrimaryDisplay().scaleFactor'))}`)

async function unlock(ground: Ground, under: Standin): Promise<void> {
  let ok = 0, seen = 0, leaked = 0
  const shapes: string[] = []
  for (const kind of KINDS) {
    const { id, lockAt } = await open(kind)
    for (let i = 0; i < TRIES / KINDS.length; i++) {
      if (i > 0) await lock(kind, true)
      await desk.move(...AWAY)
      await pause(700)
      const stop = watch(id)
      await desk.path(FREE, [AWAY, [lockAt[0] - 70, lockAt[1] + 90], lockAt], [200, 200], 250)
      await pause(700)
      seen += Number(await drawn(kind))
      shapes.push((await stop()).text.replace(/ \(.*?\)/g, ''))
      under.clicks()
      await press()
      leaked += under.clicks()
      ok += Number(!(await locked(kind)))
    }
    await toggle(kind, false)
  }
  say(`1 unlock ${KINDS.join(', ')} over ${ground}: ${count(ok, TRIES)}, lock drawn ${String(seen)}, reached what lies under ${ground === 'desktop' ? '?' : String(leaked)}; shapes from outside to the press: ${[...new Set(shapes)].join(' | ')}`)
}

async function leave(ground: Ground): Promise<void> {
  const { id, rest, lockAt } = await open('fight')
  const ways: [string, Point, number][] = [
    ['slowly right', [lockAt[0] + 60, lockAt[1] - 10], 1_500],
    ['slowly up', [lockAt[0], lockAt[1] - 60], 1_500],
    ['fast down', AWAY, 40],
    ['fast right', [lockAt[0] + 250, lockAt[1]], 40]
  ]
  for (const [name, to, ms] of ways) {
    let ok = 0, gone = 0
    const bad: string[] = []
    for (let i = 0; i < TRIES; i++) {
      await desk.move(...AWAY)
      await pause(300)
      await desk.move(...lockAt)
      await pause(400)
      const stop = watch(id)
      await desk.path(FREE, [lockAt, to], ms, ms > 100 ? 60 : 500)
      await pause(1_000)
      const { text, turns } = await stop()
      if ((await shape(id)) === rest && (turns === 0 || ground === 'x11')) ok += 1
      else bad.push(text)
      await pause(1_300)
      gone += Number(!(await drawn('fight')))
    }
    say(`2 over ${ground}, leaves ${name}: the box ${ground === 'x11' ? 'at the end' : 'all the time'} ${count(ok, TRIES)}; 2.3 s later the lock is no longer drawn ${count(gone, TRIES)}${bad.length > 0 ? `; ${bad.slice(0, 3).join(' | ')}` : ''}`)
  }
  const stop = watch(id)
  for (let i = 0; i < 30; i++) await desk.path(FREE, i % 2 === 0 ? [[lockAt[0] - 200, lockAt[1] - 60], [lockAt[0] + 200, lockAt[1] + 60]] : [[lockAt[0] + 200, lockAt[1]], [lockAt[0] - 300, lockAt[1]]], 25, 500)
  await desk.move(...AWAY)
  const during = await stop()
  await pause(2_300)
  const end = await shape(id)
  say(`2 over ${ground}, 30 fast crossings: ends as ${end} ${end === rest ? 'PASS' : 'FAIL'}; during: ${during.text}`)
  await toggle('fight', false)
}

async function half(ground: 'desktop' | 'wayland'): Promise<void> {
  let clicks = 0
  const x = spawn('standin', ['Half X11', 'window'], { env: { ...process.env, GDK_BACKEND: 'x11' } })
  x.stdout.on('data', (d: Buffer) => (clicks += d.toString().split('click').length - 1))
  await pause(2_500)
  const xr = await desk.rect(/(0x[0-9a-f]+) "Half X11"/.exec(run('xwininfo', ['-root', '-tree']))?.[1] ?? '0')
  for (const past of [-3, 2, 20]) {
    const { id, rest } = await open('fight', { x: xr.x + xr.width + past - 380, y: xr.y + 60, width: 380, height: 240 })
    const r = await desk.rect(id)
    const title: Point = [r.x + 120, r.y + 18]
    let opened = 0, ok = 0, through = 0
    const bad: string[] = []
    for (let i = 0; i < TRIES; i++) {
      await desk.move(r.x + 100, r.y + 300)
      await pause(400)
      await desk.move(r.x + 110, r.y + 20)
      await pause(100)
      await desk.move(...title)
      await pause(500)
      opened += Number((await shape(id)) !== rest)
      const stop = watch(id)
      await desk.path(FREE, [title, [r.x + r.width + 200, title[1] + (i % 4 < 2 ? 0 : 40)]], i % 2 === 0 ? 1_200 : 60, 200)
      await pause(2_500)
      const s = await shape(id)
      const { text } = await stop()
      if (s === rest) ok += 1
      else bad.push(text)
      clicks = 0
      await desk.move(r.x + 190, r.y + 170)
      await press()
      through += Number(clicks > 0)
    }
    say(`3 half over X11 (its edge ${String(past)} px past the X11 window's), title bar to ${ground}: opened ${String(opened)}/${String(TRIES)}, the box 2.5 s later ${count(ok, TRIES)}, a press on the body goes through ${count(through, TRIES)}${bad.length > 0 ? `; ${bad.slice(0, 2).join(' | ')}` : ''}`)
    await toggle('fight', false)
  }
  x.kill('SIGKILL')
}

async function still(ground: Ground): Promise<void> {
  const { lockAt } = await open('fight')
  let hid = 0, ok = 0
  for (let i = 0; i < TRIES; i++) {
    if (!(await locked('fight'))) await lock('fight', true)
    await desk.move(...AWAY)
    await pause(300)
    await desk.move(...lockAt)
    await pause(2_600)
    hid += Number(!(await drawn('fight')))
    await press()
    ok += Number(!(await locked('fight')))
  }
  say(`4 over ${ground}, 2.6 s still on the lock, then one press: unlocks ${count(ok, TRIES)}; the lock had gone before the press ${String(hid)}/${String(TRIES)}`)
  await toggle('fight', false)
}

async function unlocked(ground: Ground): Promise<void> {
  const { id } = await open('fight')
  await lock('fight', false)
  await desk.move(...AWAY)
  await pause(500)
  const stop = watch(id)
  await pause(3_000)
  await desk.move(1390, 640)
  await pause(6_000)
  const at = await stop()
  const wrong = await moveAndResize(app, desk, id)
  say(`5 over ${ground}, unlocked and left alone 3 s, then the pointer at rest in it 6 s: ${at.text}; header drag and 8 edges ${wrong.length === 0 ? 'PASS' : `FAIL ${wrong.join('; ')}`}; shape after ${await shape(id)}`)
  await toggle('fight', false)
}

interface Entry { at: Point; text: string }

/** Open the fight list of the locked meter, read it, and pick an entry. */
async function pickFights(r: Rect): Promise<string> {
  const P = page('fight')
  const listed = (): Promise<number> => app.page<number>(P, `return document.querySelectorAll('[role="option"]').length`)
  let menus = 0, picked = 0, kept = 0
  const facts: string[] = []
  for (let i = 0; i < TRIES; i++) {
    await desk.move(...AWAY)
    await pause(400)
    await desk.path(FREE, [[r.x + 60, r.y + 20], [r.x + 80, r.y + 18]], 150, 60)
    await pause(400)
    const b = await app.page<Point | null>(P, `const e = document.querySelector('[aria-haspopup="listbox"]'); if (!e) return null; const q = e.getBoundingClientRect(); return [q.x + q.width / 2, q.y + q.height / 2]`)
    if (b === null) {
      facts.push('no selector')
      continue
    }
    await desk.click(r.x + b[0], r.y + b[1])
    await pause(300)
    const items = await app.page<Entry[]>(P, `return [...document.querySelectorAll('[role="option"]')].map((e) => { const q = e.getBoundingClientRect(); return { at: [q.x + q.width / 2, q.y + q.height / 2], text: e.textContent, seen: document.elementFromPoint(q.x + q.width / 2, q.y + q.height / 2)?.closest('[role="option"]') === e } }).filter((e) => e.seen)`)
    menus += Number(items.length > 0)
    if (i === 0) shot('hold-menu')
    if (items.length === 0) continue
    await pause(i % 2 === 0 ? 300 : 3_000)
    kept += Number((await listed()) > 0)
    const it = items[(i + 1) % items.length]
    await desk.path(FREE, [[r.x + b[0], r.y + b[1]], [r.x + it.at[0], r.y + it.at[1]]], 250, 60)
    await app.page(P, `window.__hit = null; document.addEventListener('click', (e) => { window.__hit = e.target.closest('[role="option"]')?.textContent ?? 'something else' }, { capture: true, once: true })`)
    await press()
    const hit = await app.page<string | null>(P, 'return window.__hit')
    const shut = (await listed()) === 0
    if (hit === it.text && shut) picked += 1
    else facts.push(`wanted ${it.text}, hit ${String(hit)}, list ${shut ? 'shut' : 'open'}`)
  }
  return `list opened ${count(menus, TRIES)}, still there after 0.3 or 3 s of reading ${count(kept, TRIES)}, entry picked ${count(picked, TRIES)}; ${facts.slice(0, 3).join(' | ')}`
}

async function opens(only: boolean): Promise<void> {
  const under = new Standin('x11')
  await pause(2_000)
  for (const kind of ['fight', 'events', 'buffs']) {
    const { id, rest, lockAt } = await open(kind)
    const r = await desk.rect(id)
    const spot: Point = kind === 'fight' ? [r.x + 150, r.y + 16] : [r.x + 150, r.y + 150]
    let o = 0, c = 0, again = 0, away = 0
    for (let i = 0; i < (only ? 0 : TRIES); i++) {
      await desk.move(...AWAY)
      await pause(400)
      await desk.path(FREE, [[spot[0] - 20, spot[1]], spot], 200, 60)
      await pause(400)
      o += Number((await shape(id)) !== rest)
      await pause(2_200)
      c += Number((await shape(id)) === rest)
      await desk.path(FREE, [spot, [spot[0] + 12, spot[1]]], 200, 60)
      await pause(1_100)
      again += Number((await shape(id)) !== rest)
      await desk.move(...AWAY)
      await pause(400)
      away += Number((await shape(id)) === rest)
    }
    if (!only) say(`6 over x11, ${kind}: opens ${count(o, TRIES)}, closed after 2.6 s of rest ${count(c, TRIES)}, open again on a move ${count(again, TRIES)}, closed 0.4 s after leaving ${count(away, TRIES)}`)
    // Back and forth between the lock and the title bar: does the lock go and come?
    await desk.move(...lockAt)
    await pause(500)
    await app.page(page(kind), `window.__n = 0; window.__off = []; window.__was = null; let since = performance.now(); window.__t = setInterval(() => { const d = [...document.querySelectorAll('[aria-label^="Unlock"]')].some((e) => e.getBoundingClientRect().width > 0); if (window.__was !== null && d !== window.__was) { window.__n++; const now = performance.now(); if (d) window.__off.push(Math.round(now - since)); since = now } window.__was = d }, 8)`)
    for (let i = 0; i < 10; i++) await desk.path(FREE, [lockAt, [lockAt[0] - 120, lockAt[1]], lockAt], 500, 60)
    say(`6 over x11, ${kind}: 10 times from the lock to the title bar and back, the lock went or came ${String(await app.page<number>(page(kind), 'clearInterval(window.__t); return window.__n'))} times, gone for ${(await app.page<number[]>(page(kind), 'return window.__off')).join(', ')} ms`)
    if (kind === 'fight') say(`6 over x11, fight selector: ${await pickFights(r)}`)
    await toggle(kind, false)
  }
  under.stop()
}

async function on(grounds: Ground[], what: (ground: Ground, under: Standin) => Promise<void>): Promise<void> {
  for (const ground of grounds) {
    const under = new Standin(ground)
    await pause(2_000)
    await what(ground, under)
    under.stop()
  }
}
if (wanted('half')) await on(OVER.filter((g) => g !== 'x11'), (g) => half(g as 'desktop' | 'wayland'))
if (wanted('unlock')) await on(OVER, unlock)
if (wanted('leave')) await on(OVER, leave)
if (wanted('still')) await on(OVER, still)
if (wanted('unlocked')) await on(OVER, unlocked)
if (wanted('open') || parts.includes('menu')) await opens(!wanted('open'))
say('done')
await app.quit()
stopAll()
process.exit(0)
