/**
 * mac-smoke.mts: start the PACKAGED Mac app and check that it works, not only that it was built. The Mac half of
 * linux-smoke.mts, run by .github/workflows/community-mac.yml. First green on 2026-12-29, Apple Silicon.
 *
 *   node --import tsx scripts/community/mac-smoke.mts "<...>/EQ Legends Companion CE.app" [--shots <folder>] [--arch x64]
 *
 * `--arch x64`: the Intel app on an Apple Silicon Mac, translated by Rosetta. The same checks, and two more: the app and
 * its engine really run as Intel programs. Every wait may take five times as long: the first start is translated as it
 * runs, and took over two minutes (2026-12-29). That is not a real Intel Mac.
 *
 * It runs as a player's copy does, on a throwaway home folder that holds a CrossOver bottle with a staged log. macOS may
 * still hand the app the real settings folder whatever HOME says, so it starts only on a build machine (CI=true).
 *
 * It cannot show: a real game window, a full-screen game, what a downloaded copy is told by Gatekeeper, or the menu bar
 * icon's look. Those are the check list in docs/community/plans/2026-12-22-linux-mac.md.
 */
import { spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { _electron as electron, type Page } from 'playwright-core'

const ROOT = resolve(import.meta.dirname, '..', '..')
const GAME = 'drive_c/users/Public/Daybreak Game Company/Installed Games/EverQuest Legends'
const args = process.argv.slice(2)
const bundle = args[0]
const shots = args.includes('--shots') ? args[args.indexOf('--shots') + 1] : undefined
const underRosetta = args.includes('--arch') && args[args.indexOf('--arch') + 1] === 'x64'
const patience = underRosetta ? 5 : 1
if (process.platform !== 'darwin' || !bundle || process.env.CI !== 'true') {
  console.error('usage (on a Mac build machine, CI=true): node --import tsx scripts/community/mac-smoke.mts <the .app> [--shots <folder>]')
  process.exit(2)
}

let failed = 0
function check(name: string, ok: boolean, detail = ''): void {
  console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? `: ${detail}` : ''}`)
  if (!ok) failed += 1
}

async function until(ask: () => boolean | Promise<boolean>, ms: number): Promise<boolean> {
  const end = performance.now() + ms * patience
  while (performance.now() < end) {
    if (await ask()) return true
    await new Promise((r) => setTimeout(r, 200))
  }
  return false
}

const engineRuns = (): boolean => spawnSync('pgrep', ['-x', 'engined']).status === 0

/** Is this process an Intel program that Rosetta translates? The kernel's own flag for it (P_TRANSLATED, sys/proc.h). */
function translated(pid: number): boolean {
  const flags = spawnSync('ps', ['-o', 'flags=', '-p', String(pid)], { encoding: 'utf8' }).stdout.trim()
  return (parseInt(flags, 16) & 0x20000) !== 0
}

/** A picture of the screen, for a person to look at; no check rests on it. */
function shoot(name: string): void {
  if (!shots) return
  mkdirSync(shots, { recursive: true })
  spawnSync('screencapture', ['-x', join(shots, `${name}.png`)])
}

const home = mkdtempSync(join(tmpdir(), 'eqc-smoke-'))
const logs = join(home, 'Library/Application Support/CrossOver/Bottles/EverQuest Legends', GAME, 'Logs')
mkdirSync(logs, { recursive: true })
copyFileSync(join(ROOT, 'tests/fixtures/e2e-combat.log'), join(logs, 'eqlog_Primitive_freeport.txt'))

const DROPPED = new Set(['EQ_E2E', 'EQ_INSTALL_DIR', 'EQ_LOG_PATH', 'EQ_ENGINE_BIN', 'ELECTRON_RUN_AS_NODE', 'WINEPREFIX'])
const env: Record<string, string> = {}
for (const [k, v] of Object.entries(process.env)) if (v !== undefined && !DROPPED.has(k)) env[k] = v
env.HOME = home

const programs = join(resolve(bundle), 'Contents', 'MacOS')
const launchedAt = performance.now()
const app = await electron.launch({ executablePath: join(programs, readdirSync(programs)[0]), args: ['--mute-audio'], cwd: home, env, timeout: 120_000 * patience }).catch((err: unknown) => {
  shoot('0-did-not-start')
  throw err
})
console.log(`  the app answered after ${String(Math.round((performance.now() - launchedAt) / 1000))} s`)
let said = ''
const child = app.process()
child.stdout?.on('data', (d: Buffer) => (said += d.toString()))
child.stderr?.on('data', (d: Buffer) => (said += d.toString()))

async function mainPage(): Promise<Page | null> {
  for (const w of app.windows()) {
    if (await w.evaluate(() => 'eq' in window).catch(() => false)) return w
  }
  return null
}

interface Bridge {
  toggleOverlay: (kind: string) => Promise<unknown>
  getUpdateStatus: () => Promise<{ disabled?: boolean; disabledWhy?: string }>
}

try {
  const facts = await app.evaluate(({ app, Menu }) => ({
    packaged: app.isPackaged,
    arch: process.arch,
    rosetta: app.runningUnderARM64Translation,
    version: app.getVersion(),
    data: app.getPath('userData'),
    menus: Menu.getApplicationMenu()?.items.map((i) => i.label) ?? []
  }))
  check('it is the packaged app', facts.packaged, `${facts.version}, ${facts.arch}, settings in ${facts.data}`)
  let page: Page | null = null
  await until(async () => (page = await mainPage()) !== null, 60_000)
  check('the main window opens', page !== null)
  if (page === null) throw new Error('no main window')
  const main: Page = page
  const text = (): Promise<string> => main.evaluate(() => document.body.innerText).catch(() => '')
  check('the log inside the CrossOver bottle is found and shown', await until(async () => (await text()).includes('Primitive'), 60_000))
  check('the packaged engine is running', engineRuns())
  if (underRosetta) {
    check('the app runs as an Intel program under Rosetta', facts.arch === 'x64' && facts.rosetta && translated(child.pid ?? 0), `process.arch ${facts.arch}, translated ${String(facts.rosetta)}`)
    const engine = Number(spawnSync('pgrep', ['-x', 'engined'], { encoding: 'utf8' }).stdout.trim().split('\n')[0])
    // This script's own Node is an Apple Silicon program: the flag must be off for it, or it says nothing.
    check('so does the engine', translated(engine) && !translated(process.pid), `pid ${String(engine)}; this script, for comparison: ${process.arch}, translated ${String(translated(process.pid))}`)
  }
  check('the app has its own menu', facts.menus.includes('Window'), facts.menus.join(', '))
  const errors = join(facts.data, 'errors.log')
  check('the menu bar icon loads', !existsSync(errors) || !readFileSync(errors, 'utf8').includes('[main:tray]'))
  const update = await main.evaluate(() => (window as unknown as { eq: Bridge }).eq.getUpdateStatus())
  check('no update is offered', update.disabled === true && update.disabledWhy === 'mac', JSON.stringify(update))
  shoot('1-main-window')

  await main.evaluate(() => (window as unknown as { eq: Bridge }).eq.toggleOverlay('fight'))
  const overlaySeen = (): Promise<boolean> =>
    app.evaluate(({ BrowserWindow }) => {
      const w = BrowserWindow.getAllWindows().find((x) => x.webContents.getURL().includes('kind=fight'))
      return w !== undefined && w.isVisible() && w.isAlwaysOnTop()
    })
  check('an overlay opens, visible and on top', await until(overlaySeen, 20_000))
  shoot('2-overlay')

  // Asked again once the app has been left alone: the first pictures of 2026-12-29 showed "No EverQuest logs found yet"
  // seconds after the checks above had passed. A slow screen is behind the page; an app that loses its log is a fault.
  await new Promise((r) => setTimeout(r, 15_000))
  const later = await text()
  check('the log is still shown 15 s later', later.includes('Primitive') && !later.includes('No EverQuest logs found yet'), later.replaceAll('\n', ' | ').slice(0, 300))
  shoot('3-settled')
} catch (err) {
  check('no step threw', false, String(err))
} finally {
  await Promise.race([app.close().catch(() => undefined), new Promise((r) => setTimeout(r, 15_000 * patience))])
  child.kill('SIGKILL')
}
check('quitting takes the engine with it', await until(() => !engineRuns(), 10_000))
if (failed > 0) console.log(`\n--- what the app said (last lines)\n${said.split('\n').slice(-60).join('\n')}`)
rmSync(home, { recursive: true, force: true })
console.log(failed === 0 ? '\nmac smoke: GREEN' : `\nmac smoke: ${String(failed)} FAILED`)
process.exit(failed === 0 ? 0 : 1)
