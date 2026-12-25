/**
 * Headless Electron spec for fork issue #52: "after conning a mob even resetting the settings it refuses
 * to show a window for conned mobs".
 *
 * Every step is a way a con really drew no card, and then the thing a player does about it:
 *
 *   1. The card was closed with its x: the same mob stays silent for a minute (the owner's rule), the
 *      setting says so, and a reset or switching the card off and on ends it.
 *   2. The card was off, and a reset leaves an overlay off: the reset's popup says so and can turn it on.
 *   3. A one-word name the app does not know counts as a player: the setting says that too.
 *   4. A frozen overlay page, a frozen app: the card comes late, never not at all.
 *   5. The card's page died twice: the card is on again at the next start.
 *
 * Run: `npm run test:e2e -- con-card-recover`.
 */
import type { ElectronApplication, Page } from 'playwright-core'
import { buildIfStale, check, dumpArtifacts, failures, note, reportRun, settle, settleStable } from './appHarness.mjs'
import { mainWindow, makeUserData, removeUserData } from './appWindow.mjs'
import { launchOnFixture, stageFixture, type FixtureLog } from './logFixture.mjs'
import { shootWindow } from './windowShot.mjs'

const LICH = 'A loathling lich'
const KNIGHT = 'A wan ghoul knight'
const con = (mob: string): string =>
  `${mob} scowls at you, ready to attack -- what would you like your tombstone to say? (Lvl: 51)`
const NAME = '[data-testid="con-card-name"]'
const LAST = '[data-testid="pref-con-card-last"]'
const ENABLED = '[data-testid="pref-con-card-enabled"] input'
/** How long a machine under load may take, and how long a card that must not come is watched for. */
const LATE_MS = 60_000
const FREEZE_MS = 5_000

interface Bridge {
  setConCardConfig: (patch: { conCard: { autoHideMs: number } }) => Promise<unknown>
  getOverlayState: () => Promise<Record<string, boolean>>
}

/** Ask the con card's own page, through main: Playwright loses a page whose process died. */
function inCard(app: ElectronApplication, js: string): Promise<string | null> {
  return app
    .evaluate(async ({ BrowserWindow }, code) => {
      const w = BrowserWindow.getAllWindows().find((x) => x.webContents.getURL().includes('kind=conCard'))
      return w ? ((await w.webContents.executeJavaScript(code)) as string) : null
    }, js)
    .catch(() => null)
}
const cardName = (app: ElectronApplication): Promise<string | null> =>
  inCard(app, `document.querySelector('${NAME}')?.innerText.trim() ?? ''`)
const isOpen = (page: Page): Promise<boolean> =>
  page.evaluate(async () => (await (window as unknown as { eq: Bridge }).eq.getOverlayState()).conCard)
const textOf = (page: Page, sel: string): Promise<string> =>
  page.evaluate((s) => (document.querySelector(s) as HTMLElement | null)?.innerText.trim() ?? '', sel)

interface Run {
  app: ElectronApplication
  page: Page
  log: FixtureLog
}

async function conDraws(r: Run, mob: string, what: string): Promise<void> {
  r.log.append(con(mob))
  const name = await settle(() => cardName(r.app), (n) => n === mob, { timeoutMs: LATE_MS })
  check(what, name === mob, String(name))
}

/** The x, then the same mob again: silent, and the setting says why. */
async function stepCloseSilences(r: Run): Promise<void> {
  await inCard(r.app, `document.querySelector('[data-testid="con-card-close"]')?.click(), ''`)
  await settle(() => cardName(r.app), (n) => n === '', { timeoutMs: 15_000 })
  r.log.append(con(LICH))
  const line = await settle(() => textOf(r.page, LAST), (t) => t.includes('you closed its card'), { timeoutMs: 20_000 })
  check('a con inside a minute of the x draws nothing, and the setting says why', line.startsWith(`Last con: ${LICH}. No card: you closed its card`), line)
  check('…and no card is up', (await cardName(r.app)) === '')
  await shootWindow(r.app, r.page, 'con-card-last')
}

async function openOverlayPrefs(page: Page): Promise<void> {
  await page.click('[data-testid="nav-preferences"]', { timeout: 60_000 })
  await page.click('[data-testid="prefs-rail-overlays"]', { timeout: 20_000 })
  await page.waitForSelector('[data-testid="pref-con-card"]', { timeout: 15_000 })
}

/** The reset the reporter pressed: its row's button, then the popup. */
async function stepResetEndsIt(r: Run): Promise<void> {
  await r.page.click('[data-testid="pref-overlay-list-reset-conCard"]')
  await r.page.waitForSelector('[data-testid="overlay-reset-dialog"]', { timeout: 10_000 })
  const off = await settleStable(() => textOf(r.page, '[data-testid="overlay-reset-off"]'), { timeoutMs: 3_000, stable: 4, pollMs: 100 })
  check('the popup of an overlay that is on offers nothing extra', off === '', off)
  await r.page.click('[data-testid="overlay-reset-confirm"]')
  await reopened(r)
  await conDraws(r, LICH, 'after Reset, the mob whose card was closed gets its card again')
}

/** The window is up and its page answers (a reset and a switch both build a new one). */
async function reopened(r: Run): Promise<void> {
  const name = await settle(() => cardName(r.app), (n) => n === '', { timeoutMs: 30_000 })
  check('the con card window is up and empty', name === '', String(name))
}

async function stepSwitchEndsIt(r: Run): Promise<void> {
  await stepCloseSilences(r)
  await r.page.click(ENABLED)
  await settle(() => isOpen(r.page), (o) => !o, { timeoutMs: 15_000 })
  await r.page.click(ENABLED)
  await reopened(r)
  await conDraws(r, LICH, 'after switching the card off and on, the mob whose card was closed gets its card again')
}

/** Off, then Reset: it stays off unless the popup's own button turns it on. */
async function stepResetOfAnOffCard(r: Run): Promise<void> {
  await r.page.click(ENABLED)
  await settle(() => isOpen(r.page), (o) => !o, { timeoutMs: 15_000 })
  await r.page.click('[data-testid="pref-overlay-list-reset-conCard"]')
  const said = await settle(() => textOf(r.page, '[data-testid="overlay-reset-off"]'), (t) => t !== '', { timeoutMs: 10_000 })
  check('resetting a card that is off says it is off', said.startsWith('It is off now'), said)
  await shootWindow(r.app, r.page, 'overlay-reset-off')
  await r.page.click('[data-testid="overlay-reset-turn-on"]')
  await reopened(r)
  await conDraws(r, KNIGHT, 'Reset and turn on: the next con draws a card')
}

async function stepPlayerIsNamed(r: Run): Promise<void> {
  r.log.append(con('Zzyrkhal'))
  const line = await settle(() => textOf(r.page, LAST), (t) => t.includes('Zzyrkhal'), { timeoutMs: 30_000 })
  check('a one-word name the app does not know draws no card, and the setting says so', line.includes('counts as a player'), line)
}

/** Late is fine, never is not: a con read while a side of the app is frozen still draws. */
async function stepSlowMachine(r: Run): Promise<void> {
  const freeze = `(() => { const t = Date.now(); while (Date.now() - t < ${String(FREEZE_MS)}); return '' })()`
  const page = inCard(r.app, freeze)
  await conDraws(r, LICH, 'a con while the card page is frozen draws its card once it thaws')
  await page
  const main = r.app.evaluate((_e, ms) => { const t = Date.now(); while (Date.now() - t < ms); }, FREEZE_MS)
  await conDraws(r, KNIGHT, 'a con while the app itself is frozen draws its card once it thaws')
  await main
}

function crashCard(app: ElectronApplication): Promise<void> {
  return app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows().find((x) => x.webContents.getURL().includes('kind=conCard'))?.webContents.forcefullyCrashRenderer()
  })
}

async function stepCardPageDies(r: Run): Promise<void> {
  await crashCard(r.app)
  await reopened(r)
  await conDraws(r, LICH, 'the card page died once: it is loaded again, and the next con draws')
  await crashCard(r.app)
  check('a second death soon after closes the window', !(await settle(() => isOpen(r.page), (o) => !o, { timeoutMs: 20_000 })))
}

async function main(): Promise<void> {
  buildIfStale()
  const log = stageFixture('e2e-overlay.log')
  const userData = makeUserData()
  const first = await launchOnFixture(log, { userData })
  let page: Page | null = null
  try {
    page = await mainWindow(first.app)
    const r: Run = { app: first.app, page, log }
    await openOverlayPrefs(page)
    await reopened(r)
    // "Until I close it", through the setting's own door: a loaded machine must not outlast the hold.
    await page.evaluate(() => (window as unknown as { eq: Bridge }).eq.setConCardConfig({ conCard: { autoHideMs: 0 } }))
    await conDraws(r, LICH, 'a con draws a card')
    const shown = await settle(() => textOf(r.page, LAST), (t) => t.includes(LICH), { timeoutMs: 15_000 })
    check('the setting names the last con and says its card was shown', shown === `Last con: ${LICH}. Its card was shown.`, shown)
    await stepCloseSilences(r)
    await stepResetEndsIt(r)
    await stepSwitchEndsIt(r)
    await stepResetOfAnOffCard(r)
    await stepPlayerIsNamed(r)
    await stepSlowMachine(r)
    await stepCardPageDies(r)
    if (failures.length) await dumpArtifacts(page, 'con-card-recover-FAIL')
  } finally {
    await first.close()
  }

  note('relaunching on the same settings')
  const again = await launchOnFixture(log, { userData })
  try {
    const r: Run = { app: again.app, page: await mainWindow(again.app), log }
    await settle(() => isOpen(r.page), (o) => o, { timeoutMs: 30_000 })
    await reopened(r)
    await conDraws(r, KNIGHT, 'at the next start the con card is on again, and a con draws')
  } finally {
    await again.close()
  }
  await removeUserData(userData)
  await log.dispose()
  reportRun()
}

main().catch((err: unknown) => {
  console.error('e2e: harness error —', err)
  process.exitCode = 1
})
