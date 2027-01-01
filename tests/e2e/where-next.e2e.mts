/**
 * Headless Electron integration test for MAPS > WHERE TO LEVEL'S "WHERE NEXT" LIST (queue item 9 of
 * plans/BASICALLY_DONE/2026-12-22-competitor-features.md: a leveling advisor from the player's own history).
 *
 * WIRING ONLY (WORKFLOW.md, "What belongs in e2e"): the rate maths, the small-sample order and
 * the untried zones are pinned by tests/levelingAdvisor.test.mts. Here, on the e2e-leveling log (Plane
 * of Hate, dings 48 to 50):
 *   1. the list shows over the Where to level table, seeded with the character's level;
 *   2. a zone the log measured leads, with its levels per hour and S / G mark, and the wiki's untried
 *      zones follow, marked;
 *   3. a row's hover gives kills per hour and XP per kill; "Show all" opens the whole list.
 *
 * Run: `npm run test:e2e -- where-next`.
 */
import type { Page } from 'playwright-core'
import { buildIfStale, check, countOf, dumpArtifacts, failures, reportRun, settle, waitHydrated } from './appHarness.mjs'
import { mainWindow } from './appWindow.mjs'
import { expectNoBrokenWords } from './layoutGuards.mjs'
import { launchOnFixture } from './logFixture.mjs'

const id = (s: string): string => `[data-testid="${s}"]`
const until = (fn: () => Promise<boolean>, ms: number): Promise<boolean> => settle(fn, (ok) => ok, { timeoutMs: ms })

async function openAdvice(page: Page): Promise<boolean> {
  await page.waitForSelector(id('nav-maps'), { timeout: 60_000 })
  await waitHydrated(page)
  await page.click(id('nav-maps'), { timeout: 15_000 })
  await page.click(id('maps-tab-advice'), { timeout: 30_000 })
  return check('the Where next list shows on Where to level', await until(async () => (await countOf(page, id('where-next'))) === 1, 45_000))
}

async function stepList(page: Page): Promise<void> {
  const mine = await countOf(page, id('where-next-mine'))
  const untried = await countOf(page, id('where-next-untried'))
  check('a zone the log measured is listed', mine > 0, `mine=${String(mine)}`)
  check('the wiki zones not tried follow', untried > 0, `untried=${String(untried)}`)
  const first = await page.locator(`${id('where-next')} > [data-testid^="where-next-"]`).first().getAttribute('data-testid')
  check('the measured zones come first', first === 'where-next-mine', String(first))
  const text = await page.locator(id('where-next-mine')).first().innerText()
  check('a measured row reads levels per hour with its S / G mark', /\d\.\d\d lvl\/hr\s*[SG]/.test(text), text.replace(/\s+/g, ' '))
  check('the Plane of Hate is the measured zone', /Plane of Hate/.test(text), text)
  const lastUntried = await page.locator(id('where-next-untried')).first().innerText()
  check('an untried zone says so, with its range', /(wiki|mobs) \d+(-\d+|\+)\s*untried/.test(lastUntried), lastUntried.replace(/\s+/g, ' '))
  check('the first view is short (5 rows at most)', mine + untried <= 5, String(mine + untried))
}

async function stepHover(page: Page): Promise<void> {
  await page.locator(id('where-next-mine')).first().hover()
  const tipText = (): Promise<string> => page.evaluate(() => (document.querySelector('[role="tooltip"]') as HTMLElement | null)?.innerText ?? '')
  const tip = await settle(tipText, (t) => t.length > 0, { timeoutMs: 5000 })
  check('the hover gives kills per hour and XP per kill', /kills\/hr/.test(tip) && /%\/kill/.test(tip), tip.replace(/\s+/g, ' '))
  await page.mouse.move(0, 0)
  const all = await countOf(page, id('where-next-all'))
  if (all === 0) return
  const before = (await countOf(page, id('where-next-mine'))) + (await countOf(page, id('where-next-untried')))
  await page.click(id('where-next-all'))
  const after = await settle(
    async () => (await countOf(page, id('where-next-mine'))) + (await countOf(page, id('where-next-untried'))),
    (n) => n > before,
    { timeoutMs: 5000 }
  )
  check('"Show all" opens the whole list', after > before, `${String(before)} -> ${String(after)}`)
  await page.click(id('where-next-all'))
}

async function run(page: Page): Promise<void> {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(String(e)))
  if (await openAdvice(page)) {
    await stepList(page)
    await stepHover(page)
    await expectNoBrokenWords(page, id('where-next'), 'where next')
  }
  check('no renderer page errors', errors.length === 0, errors.slice(0, 3).join(' | '))
  if (failures.length) await dumpArtifacts(page, 'where-next-FAIL')
}

async function main(): Promise<void> {
  buildIfStale()
  console.log('launch: hidden Electron (EQ_E2E=1) against tests/fixtures/e2e-leveling.log…')
  const { app, close } = await launchOnFixture('e2e-leveling.log')
  try {
    await run(await mainWindow(app))
  } finally {
    await close()
  }
  reportRun()
}

main().catch((err: unknown) => {
  console.error('e2e: harness error —', err)
  process.exitCode = 1
})
