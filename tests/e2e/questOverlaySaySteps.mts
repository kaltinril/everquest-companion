// Steps of tests/e2e/quest-overlay.e2e.mts for a step with several lines to say (owner, 2026-12-16, at Reyia Beslin with
// Monk Sash Quests in the plan: "this overlay is all messed up", and of the same row in a wide window "ugly"). Her ten
// `/say` chips stood side by side at the row's end and left the words a column one letter wide. Now each line has its
// own row under the words, its chip first. Reyia only says what to bring, so her talk is left out since 2026-12-24
// (scripts/sources/questTalks.ts); the Shaman Epic's greater spirit, whose eight lines end in the Opaque Gem, stands in.

import type { ElectronApplication, Page } from 'playwright-core'
import { check, countOf, note, settle } from './appHarness.mjs'
import { mainClipboard } from './questOverlayWaySteps.mjs'
import type { FixtureLog } from './logFixture.mjs'
import type { Shoot } from './questOverlayTreeSteps.mjs'

const QUEST = 'Shaman Epic Quest'
const EPICS = '[data-testid="quests-chip-epic"]'
const ROW_PLAN = `[data-testid="quests-row"][data-page="${QUEST}"] [data-testid="quests-row-plan"]`
// the step is keyed by what it gives
const ROW = '[data-testid="quest-overlay-row"]:has([data-testid="quest-overlay-say-list"][data-key="i:opaque gem"])'
const CARD = '[data-testid="quest-overlay-card"]'
const LINE = `${ROW} [data-testid="quest-overlay-say-line"]`

/** The overlay window at a size; its size before. */
const sized = (app: ElectronApplication, to: { width: number; height: number }): Promise<{ width: number; height: number }> =>
  app.evaluate(({ BrowserWindow }, size) => {
    const w = BrowserWindow.getAllWindows().find((x) => x.webContents.getURL().includes('kind=quests'))
    const [width, height] = w?.getContentSize() ?? [0, 0]
    w?.setContentSize(size.width, size.height)
    return { width, height }
  }, to)

interface Laid {
  words: number
  row: number
  lines: number
  /** lines whose text starts right of its chip, on the same line */
  beside: number
  /** what sticks out of the row on the right */
  out: number
}

const laid = (overlay: Page): Promise<Laid> =>
  overlay.evaluate((sel) => {
    const row = document.querySelector(sel)
    const box = row?.getBoundingClientRect()
    const lines = Array.from(row?.querySelectorAll('[data-testid="quest-overlay-say-line"]') ?? [])
    return {
      words: Math.round(row?.querySelector('[data-testid="quest-overlay-verb"]')?.getBoundingClientRect().width ?? 0),
      row: Math.round(box?.width ?? 0),
      lines: lines.length,
      beside: lines.filter((l) => (l.children[0]?.getBoundingClientRect().right ?? 0) <= (l.children[1]?.getBoundingClientRect().left ?? 0)).length,
      out: Math.max(0, ...Array.from(row?.querySelectorAll('button, span') ?? []).map((el) => Math.round(el.getBoundingClientRect().right - (box?.right ?? 0))))
    }
  }, ROW)

async function atWidth(app: ElectronApplication, overlay: Page, width: number, shoot: Shoot): Promise<void> {
  await sized(app, { width, height: 320 })
  await overlay.$eval(ROW, (el) => el.scrollIntoView({ block: 'center' }))
  await overlay.mouse.move(2, 2)
  const at = await settle(() => laid(overlay), (l) => Math.abs(l.row - width) < 60 && l.lines > 0, { timeoutMs: 10_000 })
  check(`${String(width)} px: the step's words keep most of the row, and nothing sticks out of it`, at.words > at.row * 0.6 && at.out === 0, JSON.stringify(at))
  check('…each line to say has its chip before it', at.lines === 4 && at.beside === 4, JSON.stringify(at))
  await shoot(overlay, `say-lines-${String(width)}`)
}

/** The list's Epic quests chip on or off: an epic is listed under it only. */
async function setEpics(page: Page, on: boolean): Promise<void> {
  await page.waitForSelector(EPICS, { timeout: 15_000 })
  if ((await page.getAttribute(EPICS, 'aria-pressed')) !== String(on)) await page.click(EPICS)
}

/** Add the epic to the plan, read its long talk at two widths, copy a line, and take it off again. */
export async function stepSayLines({ app, page, overlay, log, shoot }: { app: ElectronApplication; page: Page; overlay: Page; log: FixtureLog; shoot: Shoot }): Promise<void> {
  await page.click('[data-testid="nav-quests"]')
  if (await page.$('[data-testid="quests-to-list"]')) await page.click('[data-testid="quests-to-list"]')
  await setEpics(page, true)
  await page.fill('input[data-testid="quests-search"]', QUEST)
  await page.waitForSelector(ROW_PLAN, { timeout: 15_000 })
  await page.click(ROW_PLAN)
  log.append('You have entered North Freeport.')
  await overlay.click('[data-testid="quest-overlay-here"]')
  const there = await settle(() => countOf(overlay, ROW), (n) => n > 0, { timeoutMs: 20_000 })
  if (check('the talk with a greater spirit is on the overlay', there > 0)) {
    const was = await sized(app, { width: 300, height: 320 })
    await atWidth(app, overlay, 300, shoot)
    await atWidth(app, overlay, 720, shoot)
    await overlay.hover(`${ROW} [data-testid="quest-overlay-verb"]`)
    const open = await settle(() => countOf(overlay, CARD), (n) => n === 1, { timeoutMs: 5_000 })
    await overlay.hover(`${LINE}:nth-child(2)`)
    const gone = await settle(() => countOf(overlay, CARD), (n) => n === 0, { timeoutMs: 5_000 })
    check('the hover card opens on the words and goes when the mouse is on the lines to say', open === 1 && gone === 0, `${String(open)} then ${String(gone)}`)
    // The spec's OWN write has to read back first (questOverlayWaySteps.mts, copy.e2e.mts): on a
    // locked workstation the OS clipboard reads back empty, which is a note about the machine.
    const user = await mainClipboard(app)
    const sentinel = `e2e-nothing-was-copied-${String(Date.now())}`
    const usable = (await mainClipboard(app, sentinel)) === sentinel
    await overlay.click(`${LINE}:nth-child(2) button`)
    if (usable) {
      const copied = await settle(() => mainClipboard(app), (t) => t === '/say I follow justice.', { timeoutMs: 5_000 })
      check('a chip copies its own line', copied === '/say I follow justice.', copied)
    } else note('the OS clipboard does not hold this spec’s own write (a locked workstation?): the say chip’s copy is not asserted this run')
    if (user !== '') await mainClipboard(app, user)
    await overlay.click(`${ROW} [data-testid="quest-overlay-say-more"]`)
    const all = await settle(() => countOf(overlay, LINE), (n) => n > 4, { timeoutMs: 5_000 })
    check('"4 more" shows the whole talk', all === 8, String(all))
    await sized(app, was)
  }
  await overlay.click('[data-testid="quest-overlay-here"]')
  await page.click(ROW_PLAN)
  await setEpics(page, false)
}
