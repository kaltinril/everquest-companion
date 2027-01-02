/**
 * Headless Electron spec for the DUNGEON CRAWL KILL TRACKER (owner, 2026-12-04: "Build out a kill
 * tracker for DC (Dungeon Crawls) that shows how many kills out of how many required").
 *
 * WIRING ONLY. Which kills count and the count a crawl needs are pinned in the engine's
 * crawl_kills tests (a real run: 35 yours + 2 guards = 37) and tests/crawlKills.test.mts. This
 * proves what only the real app can: the engine's crawlKills module reaches the Dungeon Crawl
 * overlay and the Overview's zone strip, a crawl started live moves both, and the past-runs dialog
 * opens on the finished run. What a run gave (owner, 2026-12-29) is pinned in crawl_kills_tests.rs and
 * tests/crawlGains.test.mts; here it reaches the dialog's summary, "Best for motes" and the overlay.
 *
 * Run: `npm run test:e2e -- dungeon-crawl` (or node --import tsx this file).
 */
import type { Page } from 'playwright-core'
import { buildIfStale, check, countOf, dumpArtifacts, failures, reportRun, settle } from './appHarness.mjs'
import { mainWindow, overlayWindow } from './appWindow.mjs'
import { expectNoBrokenWords } from './layoutGuards.mjs'
import { launchOnFixture, stageFixture } from './logFixture.mjs'
import { expectNoSidewaysScroll } from './pageGuards.mjs'
import { shootWindow } from './windowShot.mjs'

interface Bridge {
  toggleOverlay: (k: string) => Promise<boolean>
}

const DIALOG = '[role="dialog"]'

const textOf = (p: Page, sel: string): Promise<string> => p.$eval(sel, (el) => el.textContent ?? '').catch(() => '')

async function stepRuns(page: Page): Promise<void> {
  await page.click('[data-testid="nav-overview"]', { timeout: 15_000 })
  const button = await settle(() => countOf(page, '[data-testid="crawl-strip-runs"]'), (n) => n === 1, { timeoutMs: 60_000 })
  check('outside a crawl, the zone strip offers the finished runs', button === 1)
  if (button !== 1) return
  await page.click('[data-testid="crawl-strip-runs"]')
  const rows = await settle(() => countOf(page, '[data-testid="crawl-runs-row"]'), (n) => n === 1, { timeoutMs: 10_000 })
  check('the runs dialog lists the fixture run', rows === 1)
  check('its columns sort', (await countOf(page, '[data-testid="crawl-runs-sort-kills"]')) === 1)
  check("the zone and tier's best run is marked", (await textOf(page, '[data-testid="crawl-runs-best"]')) === '7:14 (best)')
  await page.keyboard.press('Escape')
  await settle(() => countOf(page, '[data-testid="crawl-runs-table"]'), (n) => n === 0, { timeoutMs: 10_000 })
}

async function stepOverlay(page: Page, app: Parameters<typeof overlayWindow>[0]): Promise<Page | null> {
  await page.evaluate(() => (window as unknown as { eq: Bridge }).eq.toggleOverlay('crawl'))
  const overlay = await overlayWindow(app, 'crawl')
  check('the Overlay menu opens a ?kind=crawl window', overlay !== null)
  if (!overlay) return null
  const done = await settle(() => textOf(overlay, '[data-testid="crawl-overlay-count"]'), (t) => t.startsWith('37 / 37'), { timeoutMs: 30_000 })
  check('engine data reaches the overlay: the finished run reads 37 / 37', done.startsWith('37 / 37'), done)
  const first = await textOf(overlay, '[data-testid="crawl-overlay-best"]')
  check('the only finished run is the first best', first === 'First finish here: your best so far', first)
  return overlay
}

/** Motes show by kind while the run goes, and a drop moves nothing under them (fork #67). */
async function stepLiveMotes(overlay: Page, app: Parameters<typeof overlayWindow>[0], log: ReturnType<typeof stageFixture>): Promise<void> {
  const none = await textOf(overlay, '[data-testid="crawl-overlay-motes"]')
  check('a run with no mote yet has its line already', none === '0 motes', none)
  await shootWindow(app, overlay, 'crawl-overlay-no-motes')
  const raresTop = (): Promise<number> => overlay.$eval('[data-testid="crawl-overlay-rares"]', (el) => el.getBoundingClientRect().top)
  const before = await raresTop()
  log.append(
    "You looted a Mote of Major Potential from a spiderling's corpse and stored it in your currency",
    "You looted a Mote of Lesser Potential from a spiderling's corpse and stored it in your currency"
  )
  const said = await settle(() => textOf(overlay, '[data-testid="crawl-overlay-motes"]'), (t) => t.startsWith('2 motes'), { timeoutMs: 30_000 })
  check('a mote reaches the overlay during the run, by kind', said.includes('Lesser') && said.includes('Major'), said)
  check('the run is still going', (await countOf(overlay, '[data-testid="crawl-overlay-gains"]')) === 0)
  const after = await raresTop()
  check('the rares under it stay where they were', after === before, `${String(before)} -> ${String(after)}`)
  await shootWindow(app, overlay, 'crawl-overlay-live')
}

async function stepLive(page: Page, overlay: Page | null, app: Parameters<typeof overlayWindow>[0], log: ReturnType<typeof stageFixture>): Promise<void> {
  const wrote = log.append(
    'Player Primitive creating instance New Sebilis Expedition 9999.',
    'You have entered New Sebilis Expedition 4 (Refined).',
    'You have slain a spiderling!',
    'A decaying skeleton has been slain by Trooper Axyl!',
    'You have slain a spiderling pet!'
  )
  check('the append driver wrote the new crawl', wrote === 5)
  if (overlay) {
    const live = await settle(() => textOf(overlay, '[data-testid="crawl-overlay-count"]'), (t) => t.startsWith('2 / 37'), { timeoutMs: 30_000 })
    check('a crawl started live moves the overlay', live.startsWith('2 / 37'), live)
  }
  const strip = await settle(() => textOf(page, '[data-testid="crawl-strip"]'), (t) => t.includes('2 / 37'), { timeoutMs: 30_000 })
  check('inside the crawl, the zone strip says the count', strip.startsWith('Dungeon Crawl: 2 / 37 kills'), strip)
  check('a crawl still going shows its clock on the strip', /kills, \d+:\d\d,/.test(strip), strip)
  if (overlay) {
    const where = await settle(() => textOf(overlay, '[data-testid="crawl-overlay-where"]'), (t) => /^In progress \d+:\d\d$/.test(t), { timeoutMs: 10_000 })
    check('the overlay shows the running clock', /^In progress \d+:\d\d$/.test(where), where)
    const best = await textOf(overlay, '[data-testid="crawl-overlay-best"]')
    check("the overlay names this zone and tier's best", best === 'Best 7:14 (37 kills)', best)
    await stepLiveMotes(overlay, app, log)
  }
}

/** The live crawl finishes: the overlay says what it gave, and the dialog leads with it. */
async function stepGains(page: Page, overlay: Page | null, app: Parameters<typeof overlayWindow>[0], log: ReturnType<typeof stageFixture>): Promise<void> {
  log.append(
    'You have completed the Dungeon Crawl and earned reward loot!',
    'You have slain Abomination of Ro!',
    'You looted 4 Fragment of Major Potential from Reward Chest and stored it in your currency'
  )
  if (overlay) {
    const said = await settle(() => textOf(overlay, '[data-testid="crawl-overlay-fragments"]'), (t) => t.includes('4 Major'), { timeoutMs: 30_000 })
    check("the finished crawl's fragments reach the overlay by kind", said.includes('4 Major'), said)
    const motes = await textOf(overlay, '[data-testid="crawl-overlay-motes"]')
    check('its motes are still there', motes.startsWith('2 motes'), motes)
    check('the overlay says what else the finished crawl gave', (await textOf(overlay, '[data-testid="crawl-overlay-gains"]')).includes('XP'))
    await expectNoBrokenWords(overlay, '[data-testid="crawl-overlay"]', 'the crawl overlay')
    await shootWindow(app, overlay, 'crawl-overlay')
    // The smallest an overlay goes (OVERLAY_MIN_SIZE), made taller so the picture holds the lines.
    const win = await app.browserWindow(overlay)
    await win.evaluate((w) => w.setBounds({ ...w.getBounds(), width: 140, height: 300 }))
    await settle(() => overlay.evaluate(() => window.innerWidth), (w) => w <= 140, { timeoutMs: 10_000 })
    await expectNoBrokenWords(overlay, '[data-testid="crawl-overlay"]', 'the crawl overlay at 140 px')
    await shootWindow(app, overlay, 'crawl-overlay-narrow')
  }
  await page.click('[data-testid="crawl-strip"]')
  const last = await settle(() => textOf(page, '[data-testid="crawl-last-fragments"]'), (t) => t.includes('4 Major'), { timeoutMs: 10_000 })
  check('the dialog leads with the crawl just finished', last.includes('4 Major'), last)
  check('it lists both runs', (await countOf(page, '[data-testid="crawl-runs-row"]')) === 2)
  await shootWindow(app, page, 'crawl-runs')
  await page.click('[data-testid="crawl-view-motes"]')
  const rows = await settle(() => countOf(page, '[data-testid="crawl-motes-row"]'), (n) => n === 1, { timeoutMs: 10_000 })
  check('Best for motes lists the zone and tier', rows === 1, String(rows))
  check('a place with too few runs is marked', (await countOf(page, '[data-testid="crawl-motes-row"][data-few="true"]')) === 1)
  check('its columns sort', (await countOf(page, '[data-testid="crawl-motes-sort-motesPerHour"]')) === 1)
  await page.click('[data-testid="crawl-motes-grade"] [role="combobox"]')
  await page.click('[role="option"]:has-text("Major")')
  // The fixture run gave 2 plain motes and no Major one, the live run 1 Major. The live run counts only when it lasted a
  // second: the log has whole seconds, and on a fast PC it starts and ends in the same one. So 0 over 1 run, or 1 over 2.
  const leftOut = (t: string): boolean => /Refined(10\.0|20\.5)/.test(t)
  const major = await settle(() => textOf(page, '[data-testid="crawl-motes-row"]'), leftOut, { timeoutMs: 10_000 })
  check('picking Major leaves out the plain motes of the fixture run', leftOut(major), major)
  await page.click('[data-testid="crawl-motes-grade"] [role="combobox"]')
  await page.click('[role="option"]:has-text("All grades")')
  await expectNoBrokenWords(page, DIALOG, 'Best for motes')
  await shootWindow(app, page, 'crawl-motes')
  await page.setViewportSize({ width: 900, height: 600 })
  await expectNoBrokenWords(page, DIALOG, 'Best for motes at 900 px')
  await expectNoSidewaysScroll(page, [`${DIALOG} .MuiDialogContent-root`], 'Best for motes at 900 px')
}

async function main(): Promise<void> {
  buildIfStale()
  const log = stageFixture('dc-sebilis-guard-kills.log')
  const { app, close } = await launchOnFixture(log)
  const page = await mainWindow(app)
  const consoleErrors: string[] = []
  page.on('console', (m) => {
    if (m.type() === 'error') consoleErrors.push(m.text())
  })
  try {
    await stepRuns(page)
    const overlay = await stepOverlay(page, app)
    overlay?.on('console', (m) => {
      if (m.type() === 'error') consoleErrors.push(`crawl overlay: ${m.text()}`)
    })
    await stepLive(page, overlay, app, log)
    await stepGains(page, overlay, app, log)
    check('no renderer console errors in either window', consoleErrors.length === 0, consoleErrors.slice(0, 3).join(' | '))
  } catch (err) {
    check('the spec ran to completion', false, String(err))
  } finally {
    if (failures.length > 0) await dumpArtifacts(page, 'dungeon-crawl')
    await close()
    await log.dispose()
  }
  reportRun()
}

void main()
