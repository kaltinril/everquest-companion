/**
 * linux-smoke.mts: start the PACKAGED Linux app and check that it works, not only that it was built
 * (Linux and Mac plan, phase 1, "packaged smoke test"). Linux only, under a display (xvfb-run in CI).
 *
 *   node --import tsx scripts/community/linux-smoke.mts <app executable> [--kwin] [--shots <folder>]
 *
 * <app executable> is the program inside an extracted AppImage (squashfs-root/AppRun or the binary).
 * It runs as a player's copy does, not in the e2e test mode, on a throwaway home folder that holds a
 * Wine prefix with a staged log, so it also proves: the game folder is found inside the prefix, the
 * packaged engine reads the log, the overlays go away while the game is closed and come back when an
 * `eqgame.exe` process appears (asked of the X server with `xwininfo`, package x11-utils). `--shots` keeps `xwd` pictures of the display at each step.
 *
 * `--kwin` does all of it under KDE's window manager, and then drags an overlay by its edges with a real mouse (packages kwin-x11,
 * xdotool, dbus). Without a window manager no window resizes by its border, and most of them allow what KDE refuses, so
 * only KDE's shows whether issue #49 is back: on a 'toolbar' window the outer 5 px did nothing.
 */
import { spawn, spawnSync, type ChildProcess } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { _electron as electron, type Page } from 'playwright-core'

const ROOT = resolve(import.meta.dirname, '..', '..')
const GAME = 'drive_c/users/Public/Daybreak Game Company/Installed Games/EverQuest Legends'
const args = process.argv.slice(2)
const exe = args[0]
const withKwin = args.includes('--kwin')
const shots = args.includes('--shots') ? args[args.indexOf('--shots') + 1] : undefined
if (process.platform !== 'linux' || !exe) {
  console.error('usage (on Linux): node --import tsx scripts/community/linux-smoke.mts <app executable> [--kwin] [--shots <folder>]')
  process.exit(2)
}

let failed = 0
function check(name: string, ok: boolean, detail = ''): void {
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? `: ${detail}` : ''}`)
  if (!ok) failed += 1
}

async function until(ask: () => boolean | Promise<boolean>, ms: number): Promise<boolean> {
  // Not the wall clock: WSL sets that forward by many seconds at a time, which ended a wait early.
  const end = performance.now() + ms
  while (performance.now() < end) {
    if (await ask()) return true
    await new Promise((r) => setTimeout(r, 200))
  }
  return false
}

function shoot(name: string): void {
  if (!shots) return
  mkdirSync(shots, { recursive: true })
  spawnSync('xwd', ['-root', '-silent', '-out', join(shots, `${name}.xwd`)])
}

const run = (cmd: string, cmdArgs: string[]): string => spawnSync(cmd, cmdArgs, { encoding: 'utf8' }).stdout ?? ''
const ask = (cmdArgs: string[]): string => run('xwininfo', cmdArgs)

/** The widths the X server draws of the app's overlay windows: what a player sees, not what the app says. */
function overlayWidths(): number[] {
  const ids = [...ask(['-root', '-tree']).matchAll(/^\s*(0x[0-9a-f]+) "DPS Overlay"/gm)].map((m) => m[1])
  return ids.map((id) => {
    const facts = ask(['-id', id, '-shape', '-stats'])
    const cut = /Window shape extents:\s+(\d+)x/.exec(facts)
    return Number((cut ?? /Width: (\d+)/.exec(facts))?.[1] ?? 0)
  })
}
/** The main window carries an icon: a desktop shows its stand-in for a window with none (fork issue #53). */
function windowHasIcon(): boolean {
  const tree = spawnSync('xwininfo', ['-root', '-tree'], { encoding: 'utf8' }).stdout ?? ''
  const ids = [...tree.matchAll(/^\s*(0x[0-9a-f]+) "EQ Legends Companion CE"/gm)].map((m) => m[1])
  return ids.some((id) => (spawnSync('xprop', ['-id', id, '_NET_WM_ICON'], { encoding: 'utf8' }).stdout ?? '').includes('_NET_WM_ICON(CARDINAL)'))
}
const pause = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))
const drawn = (): boolean => overlayWidths().length > 0 && overlayWidths().every((w) => w > 100)
const notDrawn = (): boolean => overlayWidths().length > 0 && overlayWidths().every((w) => w <= 1)

const home = mkdtempSync(join(tmpdir(), 'eqc-smoke-'))
const logs = join(home, '.wine', GAME, 'Logs')
mkdirSync(logs, { recursive: true })
copyFileSync(join(ROOT, 'tests/fixtures/e2e-combat.log'), join(logs, 'eqlog_Primitive_freeport.txt'))

// The test mode's switches and this machine's own game settings must not reach the app.
const DROPPED = new Set(['EQ_E2E', 'EQ_INSTALL_DIR', 'EQ_LOG_PATH', 'EQ_ENGINE_BIN', 'ELECTRON_RUN_AS_NODE', 'WINEPREFIX', 'WAYLAND_DISPLAY'])
const env: Record<string, string> = {}
for (const [k, v] of Object.entries(process.env)) if (v !== undefined && !DROPPED.has(k)) env[k] = v
Object.assign(env, { HOME: home, XDG_CONFIG_HOME: join(home, '.config'), XDG_DATA_HOME: join(home, '.local/share') })

/** Started here, stopped at the end whatever happened. */
const helpers: ChildProcess[] = []
if (withKwin) {
  // Before the app, as on a desktop: a window manager that comes later does not know the overlays stay on top.
  helpers.push(spawn('dbus-run-session', ['--', 'kwin_x11'], { stdio: 'ignore', env: { ...env, QT_QPA_PLATFORM: 'xcb', KWIN_COMPOSE: 'N' } }))
  check("KDE's window manager starts", await until(() => run('xprop', ['-root', '_NET_SUPPORTING_WM_CHECK']).includes('window id'), 30_000))
}

const app = await electron.launch({ executablePath: resolve(exe), args: ['--ozone-platform=x11', '--mute-audio'], cwd: home, env, timeout: 60_000 })
let said = ''
const child = app.process()
child.stdout?.on('data', (d: Buffer) => (said += d.toString()))
child.stderr?.on('data', (d: Buffer) => (said += d.toString()))
let game: ChildProcess | null = null

/** A process that looks like the game to `/proc`: its command line names eqgame.exe. */
function startGame(): ChildProcess {
  return spawn('bash', ['-c', "exec -a 'C:\\users\\Public\\Daybreak Game Company\\Installed Games\\EverQuest Legends\\eqgame.exe' sleep 300"], { stdio: 'ignore' })
}

interface Rect {
  x: number
  y: number
  width: number
  height: number
}

/** The damage meter's X window, or null. Every overlay page has one title, and the pop-up strips are open too. */
async function meterId(): Promise<string | null> {
  const id = await app.evaluate(({ BrowserWindow }) => {
    const w = BrowserWindow.getAllWindows().find((x) => x.webContents.getURL().includes('kind=fight'))
    return w?.getNativeWindowHandle().readUInt32LE(0) ?? null
  })
  return id === null ? null : `0x${id.toString(16)}`
}

/** Where the X server has a window. */
function windowRect(id: string): Rect {
  const facts = ask(['-id', id, '-stats'])
  const n = (what: string): number => Number(new RegExp(`${what}:\\s+(-?\\d+)`).exec(facts)?.[1] ?? Number.NaN)
  return { x: n('Absolute upper-left X'), y: n('Absolute upper-left Y'), width: n('Width'), height: n('Height') }
}

const show = (r: Rect): string => `${String(r.x)},${String(r.y)} ${String(r.width)}x${String(r.height)}`
const same = (a: Rect, b: Rect): boolean =>
  ([a.x - b.x, a.y - b.y, a.width - b.width, a.height - b.height] as const).every((d) => Math.abs(d) <= 2)

/** Did the edges the mouse took follow it, and the others stay? The window manager takes over a little after the mouse
 *  starts to move, so an edge may stop short of the whole way. */
function resizedBy(from: Rect, to: Rect, dx: number, dy: number): boolean {
  const followed = (went: number, asked: number): boolean => (asked === 0 ? Math.abs(went) <= 2 : went * Math.sign(asked) >= 15 && Math.abs(went) <= Math.abs(asked) + 2)
  const right = to.x + to.width - from.x - from.width
  const bottom = to.y + to.height - from.y - from.height
  return followed(to.x - from.x, Math.min(dx, 0)) && followed(right, Math.max(dx, 0)) && followed(to.y - from.y, Math.min(dy, 0)) && followed(bottom, Math.max(dy, 0))
}

/** Press the mouse at one point of the screen, move it by (dx, dy), let go. */
async function dragMouse(x: number, y: number, dx: number, dy: number): Promise<void> {
  const to = (px: number, py: number): string => run('xdotool', ['mousemove', String(Math.round(px)), String(Math.round(py))])
  to(x, y)
  await pause(200)
  run('xdotool', ['mousedown', '1'])
  await pause(200)
  for (let i = 1; i <= 6; i++) {
    to(x + (dx * i) / 6, y + (dy * i) / 6)
    await pause(80)
  }
  run('xdotool', ['mouseup', '1'])
}

/** Below the pop-up strips at the top of the screen: their first-run card takes the mouse while it is up. */
const START: Rect = { x: 300, y: 440, width: 380, height: 240 }
const BY = 60

const toggleMeter = (main: Page): Promise<unknown> =>
  main.evaluate(() => (window as unknown as { eq: { toggleOverlay: (k: string) => Promise<unknown> } }).eq.toggleOverlay('fight'))

/** Close the meter and open it again; its new window, or null. */
async function reopenMeter(main: Page): Promise<string | null> {
  await toggleMeter(main)
  check('it closes', await until(async () => (await meterId()) === null, 10_000))
  await toggleMeter(main)
  let again: string | null = null
  await until(async () => (again = await meterId()) !== null, 10_000)
  return again
}

/** Drag every kind of edge from each of these pixels in. The first 5 are the window manager's to resize, the next the
 *  page's own (ResizeEdges.tsx); on an overlay opened locked all of them are the page's. */
async function dragEdges(meter: string, pixels: number[]): Promise<void> {
  const place = async (): Promise<boolean> => {
    await app.evaluate(({ BrowserWindow }, to) => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('kind=fight'))?.setBounds(to), START)
    return until(() => same(windowRect(meter), START), 5_000)
  }
  const right = START.x + START.width - 1
  const bottom = START.y + START.height - 1
  const midX = START.x + START.width / 2
  const midY = START.y + START.height / 2
  const drags = pixels.flatMap((px) => [
    { what: `the right edge, ${String(px)} px in`, x: right - px, y: midY, dx: BY, dy: 0 },
    { what: `the bottom edge, ${String(px)} px in`, x: midX, y: bottom - px, dx: 0, dy: BY },
    { what: `the left edge, ${String(px)} px in`, x: START.x + px, y: midY, dx: -BY, dy: 0 },
    { what: `the bottom right corner, ${String(px)} px in`, x: right - px, y: bottom - px, dx: BY, dy: BY },
    { what: `the top left corner, ${String(px)} px in`, x: START.x + px, y: START.y + px, dx: -BY, dy: -BY }
  ])
  for (const d of drags) {
    let took = false
    // Twice: on a loaded machine the mouse can be let go before the window manager takes over. A dead edge fails both.
    for (let i = 0; i < 2 && !took; i++) {
      if (!(await place())) check('the overlay can be put back between drags', false, show(windowRect(meter)))
      await dragMouse(d.x, d.y, d.dx, d.dy)
      took = await until(() => resizedBy(START, windowRect(meter), d.dx, d.dy), 3_000)
    }
    check(`dragging ${d.what} resizes it`, took, `${show(START)} -> ${show(windowRect(meter))}`)
  }
}

/** Move the meter by its header and let its place be saved; where it was left. */
async function dragHeader(meter: string): Promise<Rect> {
  await pause(500)
  const sized = windowRect(meter)
  await dragMouse(sized.x + 14, sized.y + 16, 40, 30)
  await pause(1_500) // the save waits for a still window (overlayBounds.ts)
  const left = windowRect(meter)
  const moved = left.x - sized.x >= 15 && left.y - sized.y >= 10
  check('dragging its header moves it, at the size it was dragged to', moved && left.width === sized.width && left.height === sized.height, `${show(sized)} -> ${show(left)}`)
  return left
}

/** Issue #49: under KDE's window manager an overlay resizes by every pixel of its edge, and keeps what it was given. */
async function kwinSteps(main: Page): Promise<void> {
  helpers.push(startGame())
  check('the overlay is drawn under it', await until(drawn, 20_000), overlayWidths().join(', '))
  const meter = await meterId()
  if (meter === null) {
    check('the damage meter is open', false)
    return
  }
  const type = run('xprop', ['-id', meter, '_NET_WM_WINDOW_TYPE'])
  check('it is not a toolbar window, which KDE never resizes', type.includes('_NET_WM_WINDOW_TYPE_') && !type.includes('TOOLBAR'), type.trim())
  await dragEdges(meter, [0, 2, 4, 5])
  shoot('4-resized-under-kwin')
  const left = await dragHeader(meter)
  const again = await reopenMeter(main)
  const at = (): Rect => windowRect(again ?? '0')
  check('opened again, it has the size and place it was left with', await until(() => same(at(), left), 10_000), `${show(left)} -> ${show(at())}`)
  await lockedSteps(main)
}

async function setLocked(locked: boolean): Promise<void> {
  const page = app.windows().find((w) => w.url().includes('kind=fight'))
  await page?.evaluate((l) => (window as unknown as { eqOverlay: { setLocked: (v: boolean) => void } }).eqOverlay.setLocked(l), locked)
  await pause(1_000)
}

/** In an unlocked overlay opened locked, a text box takes the keyboard when clicked, and the game when it is. The meter
 *  has no text box, so it is given one. */
async function typingSteps(at: Rect, game: number): Promise<void> {
  const page = app.windows().find((w) => w.url().includes('kind=fight'))
  await page?.evaluate(() => {
    const box = document.body.appendChild(document.createElement('input'))
    box.id = 'smoke-box'
    box.style.cssText = 'position:fixed;left:40px;top:80px;width:150px;height:30px;z-index:9999'
  })
  const typeInto = async (x: number, y: number, text: string): Promise<string | undefined> => {
    await dragMouse(x, y, 0, 0)
    await pause(500)
    run('xdotool', ['type', text])
    await pause(500)
    return page?.evaluate(() => (document.getElementById('smoke-box') as HTMLInputElement).value)
  }
  const first = await typeInto(at.x + 100, at.y + 95, 'abc')
  check('unlocked, a text box in it can be typed in', first === 'abc', first)
  const then = await typeInto(at.x + at.width + 60, at.y + 95, 'xyz')
  const holder = Number(run('xdotool', ['getwindowfocus']))
  check('a click on the game gives the game the keyboard back', then === first && holder === game, `${then ?? ''}, ${String(holder)} of ${String(game)}`)
  await page?.evaluate(() => document.getElementById('smoke-box')?.remove())
}

/** An overlay opened LOCKED is a window no window manager manages. Unlocked, it must move and resize like any other, and
 *  stay above a full-screen game that keeps the keyboard. */
async function lockedSteps(main: Page): Promise<void> {
  await setLocked(true)
  const meter = await reopenMeter(main)
  if (meter === null) {
    check('the damage meter opens locked', false)
    return
  }
  const game = await app.evaluate(({ BrowserWindow }) => {
    const w = new BrowserWindow({ frame: false, fullscreen: true, backgroundColor: '#402020', title: 'A full-screen game' })
    w.show()
    return w.getNativeWindowHandle().readUInt32LE(0)
  })
  const inFront = (): boolean => Number(/0x[0-9a-f]+/.exec(run('xprop', ['-root', '_NET_ACTIVE_WINDOW']))?.[0]) === game
  // Top window first.
  const above = (): boolean => {
    const tree = ask(['-root', '-tree'])
    return tree.includes(`${meter} "`) && tree.indexOf(`${meter} "`) < tree.indexOf(`0x${game.toString(16)} "`)
  }
  const kept = async (when: string): Promise<void> => {
    check(`${when}: above the full-screen game, which keeps the keyboard`, await until(() => above() && inFront(), 5_000), `above ${String(above())}, in front ${String(inFront())}`)
  }
  await kept('opened locked')
  await pause(1_000)
  const was = windowRect(meter)
  await dragMouse(was.x + 14, was.y + 16, 40, 30)
  await dragMouse(was.x + was.width - 3, was.y + was.height / 2, BY, 0)
  check('locked, the mouse goes through it', same(windowRect(meter), was), `${show(was)} -> ${show(windowRect(meter))}`)
  await setLocked(false)
  await kept('unlocked')
  await dragEdges(meter, [0, 5])
  const left = await dragHeader(meter)
  await kept('moved and resized')
  shoot('5-unlocked-over-a-full-screen-game')
  await typingSteps(left, game)
  await setLocked(true)
  await dragMouse(left.x + 14, left.y + 16, 40, 30)
  check('locked again, it stays where it was left', same(windowRect(meter), left), `${show(left)} -> ${show(windowRect(meter))}`)
  await kept('locked again')
  const again = await reopenMeter(main)
  check('opened again, it has the size and place it was given unlocked', await until(() => again !== null && same(windowRect(again), left), 10_000), `${show(left)} -> ${show(windowRect(again ?? '0'))}`)
}

async function mainPage(): Promise<Page | null> {
  for (const w of app.windows()) {
    if (await w.evaluate(() => 'eq' in window).catch(() => false)) return w
  }
  return null
}

try {
  const facts = await app.evaluate(({ app }) => ({ packaged: app.isPackaged, version: app.getVersion(), data: app.getPath('userData') }))
  check('it is the packaged app', facts.packaged, facts.version)
  let page: Page | null = null
  await until(async () => (page = await mainPage()) !== null, 60_000)
  check('the main window opens', page !== null)
  if (page === null) throw new Error('no main window')
  const main: Page = page
  const text = (): Promise<string> => main.evaluate(() => document.body.innerText).catch(() => '')
  check('the log inside the Wine prefix is found and shown', await until(async () => (await text()).includes('Primitive'), 60_000))
  check('the packaged engine is running', spawnSync('pgrep', ['-x', 'engined']).status === 0)

  check('the main window has its icon', await until(windowHasIcon, 10_000))
  const errors = join(facts.data, 'errors.log')
  check('the tray icon loads', !existsSync(errors) || !readFileSync(errors, 'utf8').includes('[main:tray]'))

  await toggleMeter(main)
  check('an overlay is open but not drawn while the game is closed', await until(async () => (await meterId()) !== null && notDrawn(), 20_000), overlayWidths().join(', '))
  shoot('1-game-closed')
  game = startGame()
  check('it is drawn when the game starts', await until(drawn, 20_000), overlayWidths().join(', '))
  await pause(1_000)
  shoot('2-game-running')
  game.kill()
  check('and goes away again when it closes', await until(notDrawn, 20_000), overlayWidths().join(', '))
  await pause(1_000)
  shoot('3-game-closed-again')
  if (withKwin) await kwinSteps(main)
} catch (err) {
  check('no step threw', false, String(err))
} finally {
  game?.kill()
  for (const p of helpers) p.kill()
  await Promise.race([app.close().catch(() => undefined), new Promise((r) => setTimeout(r, 15_000))])
  child.kill('SIGKILL')
}
check('quitting takes the engine with it', await until(() => spawnSync('pgrep', ['-x', 'engined']).status !== 0, 10_000))
if (failed > 0) console.log(`\n--- what the app said (last lines)\n${said.split('\n').slice(-60).join('\n')}`)
rmSync(home, { recursive: true, force: true })
console.log(failed === 0 ? '\nlinux smoke: GREEN' : `\nlinux smoke: ${String(failed)} FAILED`)
process.exit(failed === 0 ? 0 : 1)
