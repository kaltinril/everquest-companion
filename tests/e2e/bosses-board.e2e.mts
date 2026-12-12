/**
 * Headless Electron integration test for the RAID TARGETS BOARD's List view, detail panel and notepad
 * (owner-approved redesign, 2026-12-11). The rules themselves are unit-tested (tests/raidBoard.test.mts:
 * the hover / pin store; tests/raidNotes.test.mts: the notes' normalizer); what needs a real app is the
 * WIRING:
 *
 *   1. The List toggle draws rows, and a click on a row's circle-i opens the detail panel for THAT boss
 *      without routing to the mob page; the panel's close, a second click on the i, and Escape each
 *      take it away.
 *   2. A note typed in the notepad's popover is saved (the icon fills) and SURVIVES A RESTART: two
 *      launches, one userData dir, through a real process exit. The note is per install (settings
 *      store), so it is the same one the second launch reads.
 *
 * Staged on the committed telemetry fixture, as bosses-hide is: the roster needs no kills for this.
 * Run: `node --import tsx tests/e2e/run-all.mts bosses` (or node --import tsx this file).
 */
import type { Page } from 'playwright-core'
import { buildIfStale, check, countOf, dumpArtifacts, failures, reportRun, settle, settleGone, sleep } from './appHarness.mjs'
import { mainWindow, makeUserData, removeUserData } from './appWindow.mjs'
import { launchOnFixture, stageFixture, type FixtureLog } from './logFixture.mjs'

const NAV_OVERVIEW = '[data-testid="nav-overview"]'
const NAV_BOSSES = '[data-testid="nav-bosses"]'
const MODE = '[data-testid="boss-mode"]'
const LIST = '[data-testid="boss-layout-list"]'
const ROW = '[data-testid="boss-row"]'
const INFO = '[data-testid="boss-info"]'
const PANEL = '[data-testid="boss-detail-panel"]'
const DETAIL = '[data-testid="boss-detail"]'
const CLOSE = '[data-testid="boss-detail-close"]'
const NOTE = '[data-testid="boss-note"]'
const NOTE_TEXT = '[data-testid="boss-note-text"]'
const NOTE_POPOVER = '[data-testid="boss-note-popover"]'
const NOTE_LINE = 'E2E note: bring fire resist'

async function openBosses(page: Page): Promise<boolean> {
  await page.click(NAV_BOSSES, { timeout: 30_000 })
  return page.waitForSelector(MODE, { timeout: 60_000 }).then(
    () => true,
    () => false
  )
}

/** The first row's boss name (its title reads `<name> - drops, quests, your kills`). */
async function firstRowName(page: Page): Promise<string> {
  const title = (await page.getAttribute(`${ROW} >> nth=0`, 'title')) ?? ''
  return title.split(' - ')[0]
}

/** Move the pointer off every control, so a preview that only lives under the pointer ends. */
async function pointerAway(page: Page): Promise<void> {
  await page.mouse.move(4, 4)
  await sleep(600)
}

async function stepPanel(page: Page): Promise<void> {
  await page.click(LIST, { timeout: 15_000 })
  const rows = await settle(() => countOf(page, ROW), (n) => n > 0, { timeoutMs: 30_000 })
  if (!check('the List toggle draws rows', rows > 0, `${String(rows)} rows`)) return
  const name = await firstRowName(page)
  check('…and no panel until an i is hovered or clicked', (await countOf(page, PANEL)) === 0)

  await page.click(`${ROW} >> nth=0 >> ${INFO}`, { timeout: 15_000 })
  await pointerAway(page)
  const shown = await settle(() => page.getAttribute(DETAIL, 'data-boss').catch(() => null), (v) => v !== null, { timeoutMs: 8_000 })
  check('A CLICK ON THE i PINS THE PANEL, for that boss', shown === name, `${String(shown)} vs ${name}`)
  check('…without routing to the mob page (the toolbar is still here)', (await countOf(page, MODE)) === 1)

  await page.click(CLOSE, { timeout: 8_000 })
  check('the panel close takes it away', await settleGone(page, PANEL, { timeoutMs: 8_000 }))

  await page.click(`${ROW} >> nth=0 >> ${INFO}`, { timeout: 15_000 })
  await settle(() => countOf(page, PANEL), (n) => n === 1, { timeoutMs: 8_000 })
  await page.click(`${ROW} >> nth=0 >> ${INFO}`, { timeout: 15_000 })
  await pointerAway(page)
  check('a second click on the i unpins it', await settleGone(page, PANEL, { timeoutMs: 8_000 }))

  await page.click(`${ROW} >> nth=0 >> ${INFO}`, { timeout: 15_000 })
  await pointerAway(page)
  await settle(() => countOf(page, PANEL), (n) => n === 1, { timeoutMs: 8_000 })
  await page.keyboard.press('Escape')
  check('Escape closes the pinned panel', await settleGone(page, PANEL, { timeoutMs: 8_000 }))
}

async function stepNote(page: Page): Promise<string | null> {
  const name = await firstRowName(page)
  await page.click(`${ROW} >> nth=0 >> ${NOTE}`, { timeout: 15_000 })
  if (!check('the notepad opens its popover', (await settle(() => countOf(page, NOTE_POPOVER), (n) => n === 1, { timeoutMs: 8_000 })) === 1)) return null
  check('…without routing to the mob page', (await countOf(page, MODE)) === 1)
  await page.waitForSelector(`${NOTE_TEXT}:not([disabled])`, { timeout: 10_000 })
  await page.fill(NOTE_TEXT, `${NOTE_LINE}\nsecond line`)
  await sleep(1200)
  await page.keyboard.press('Escape')
  await settleGone(page, NOTE_POPOVER, { timeoutMs: 8_000 })
  const has = await settle(() => page.getAttribute(`${ROW} >> nth=0 >> ${NOTE}`, 'data-has-note'), (v) => v === 'true', { timeoutMs: 8_000 })
  check('the icon fills once the boss has a note', has === 'true')
  return name
}

async function launchTwo(log: FixtureLog, userData: string, name: string): Promise<void> {
  console.log('launch 2: the SAME userData dir, a new process — the note survives…')
  const second = await launchOnFixture(log, { userData })
  let page: Page | null = null
  try {
    page = await mainWindow(second.app)
    await page.waitForSelector(NAV_OVERVIEW, { timeout: 60_000 })
    if (check('the Bosses tab opens again', await openBosses(page))) {
      await settle(() => countOf(page as Page, ROW), (n) => n > 0, { timeoutMs: 30_000 })
      check('…on the List the player chose (remembered)', (await countOf(page, ROW)) > 0)
      const title = await settle(
        () => page?.getAttribute(`${ROW}[title^="${name} - "] ${NOTE}`, 'title') ?? Promise.resolve(null),
        (v) => v?.includes(NOTE_LINE) === true,
        { timeoutMs: 10_000 }
      )
      check('THE NOTE SURVIVED THE RESTART, its first line on the icon', title?.includes(NOTE_LINE) === true, String(title))
    }
    if (failures.length) await dumpArtifacts(page, 'bosses-board-restart-FAIL')
  } finally {
    await second.close()
  }
}

async function main(): Promise<void> {
  await buildIfStale()
  const userData = makeUserData()
  const log = stageFixture('e2e-telemetry.log')
  try {
    console.log('launch 1: the List view, the detail panel, a note…')
    const first = await launchOnFixture(log, { userData })
    let page: Page | null = null
    let noted: string | null = null
    try {
      page = await mainWindow(first.app)
      await page.waitForSelector(NAV_OVERVIEW, { timeout: 60_000 })
      if (!check('the Bosses tab opens', await openBosses(page))) throw new Error('never reached the Bosses tab')
      await stepPanel(page)
      noted = await stepNote(page)
      if (failures.length) await dumpArtifacts(page, 'bosses-board-FAIL')
    } finally {
      await first.close()
    }
    if (noted !== null) await launchTwo(log, userData, noted)
  } finally {
    await log.dispose()
    await removeUserData(userData)
  }
  reportRun()
}

main().catch((err: unknown) => {
  console.error('e2e: harness error -', err)
  process.exitCode = 1
})
