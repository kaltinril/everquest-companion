/**
 * linux-smoke.mts: start the PACKAGED Linux app and check that it works, not only that it was built
 * (Linux and Mac plan, phase 1, "packaged smoke test"). Linux only, under a display (xvfb-run in CI).
 *
 *   node --import tsx scripts/community/linux-smoke.mts <app executable> [--shots <folder>]
 *
 * <app executable> is the program inside an extracted AppImage (squashfs-root/AppRun or the binary).
 * It runs as a player's copy does, not in the e2e test mode, on a throwaway home folder that holds a
 * Wine prefix with a staged log, so it also proves: the game folder is found inside the prefix, the
 * packaged engine reads the log, the overlays go away while the game is closed and come back when an
 * `eqgame.exe` process appears (asked of the X server with `xwininfo`, package x11-utils). `--shots` keeps `xwd` pictures of the display at each step.
 */
import { spawn, spawnSync, type ChildProcess } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { _electron as electron, type Page } from 'playwright-core'

const ROOT = resolve(import.meta.dirname, '..', '..')
const GAME = 'drive_c/users/Public/Daybreak Game Company/Installed Games/EverQuest Legends'
const [exe, flag, shots] = process.argv.slice(2)
if (process.platform !== 'linux' || !exe) {
  console.error('usage (on Linux): node --import tsx scripts/community/linux-smoke.mts <app executable> [--shots <folder>]')
  process.exit(2)
}

let failed = 0
function check(name: string, ok: boolean, detail = ''): void {
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? `: ${detail}` : ''}`)
  if (!ok) failed += 1
}

async function until(ask: () => boolean | Promise<boolean>, ms: number): Promise<boolean> {
  const end = Date.now() + ms
  while (Date.now() < end) {
    if (await ask()) return true
    await new Promise((r) => setTimeout(r, 200))
  }
  return false
}

function shoot(name: string): void {
  if (flag !== '--shots' || !shots) return
  mkdirSync(shots, { recursive: true })
  spawnSync('xwd', ['-root', '-silent', '-out', join(shots, `${name}.xwd`)])
}

/** The widths the X server draws of the app's overlay windows: what a player sees, not what the app says. */
function overlayWidths(): number[] {
  const ask = (args: string[]): string => spawnSync('xwininfo', args, { encoding: 'utf8' }).stdout ?? ''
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

const app = await electron.launch({ executablePath: resolve(exe), args: ['--ozone-platform=x11', '--mute-audio'], cwd: home, env, timeout: 60_000 })
let said = ''
const child = app.process()
child.stdout?.on('data', (d: Buffer) => (said += d.toString()))
child.stderr?.on('data', (d: Buffer) => (said += d.toString()))
let game: ChildProcess | null = null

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

  await main.evaluate(() => (window as unknown as { eq: { toggleOverlay: (k: string) => Promise<unknown> } }).eq.toggleOverlay('fight'))
  check('an overlay is open but not drawn while the game is closed', await until(notDrawn, 20_000), overlayWidths().join(', '))
  shoot('1-game-closed')
  // A process that looks like the game to `/proc`: its command line names eqgame.exe.
  game = spawn('bash', ['-c', "exec -a 'C:\\users\\Public\\Daybreak Game Company\\Installed Games\\EverQuest Legends\\eqgame.exe' sleep 300"], { stdio: 'ignore' })
  check('it is drawn when the game starts', await until(drawn, 20_000), overlayWidths().join(', '))
  await new Promise((r) => setTimeout(r, 1_000))
  shoot('2-game-running')
  game.kill()
  check('and goes away again when it closes', await until(notDrawn, 20_000), overlayWidths().join(', '))
  await new Promise((r) => setTimeout(r, 1_000))
  shoot('3-game-closed-again')
} catch (err) {
  check('no step threw', false, String(err))
} finally {
  game?.kill()
  await Promise.race([app.close().catch(() => undefined), new Promise((r) => setTimeout(r, 15_000))])
  child.kill('SIGKILL')
}
check('quitting takes the engine with it', await until(() => spawnSync('pgrep', ['-x', 'engined']).status !== 0, 10_000))
if (failed > 0) console.log(`\n--- what the app said (last lines)\n${said.split('\n').slice(-60).join('\n')}`)
rmSync(home, { recursive: true, force: true })
console.log(failed === 0 ? '\nlinux smoke: GREEN' : `\nlinux smoke: ${String(failed)} FAILED`)
process.exit(failed === 0 ? 0 : 1)
