/**
 * A BOW IS RANKED WITH ITS ARROW, AND STILL SHOWS ITS OWN STATS (Malkil, 2026-12-27; tests/bisBowArrow.test.mts has the
 * figures): the step bis-sheet.e2e.mts runs on a ranger's default board. What only a window can prove: the RANGE card draws
 * the bow's own damage, delay and ratio and the ratio with the arrow the AMMO card holds, and the next five are in the order
 * of the ratio each row shows. The classes and the board are put back.
 */
import type { Page } from 'playwright-core'
import { check, countOf, settle } from './appHarness.mjs'
import { putBack, withClasses } from './bisManaSteps.mjs'

const RANGE = '[data-testid="bis-cell"][data-cell="RANGE"]'
const ALONE = `${RANGE} [data-testid="bis-bow-alone"]`
const RATIO = `${RANGE} [data-testid="bis-next-ratio"]`
const SAID = /^Bow alone: DMG \d+, delay \d+, ratio ([\d.]+)With (.+): ratio ([\d.]+)$/

const textOf = (page: Page, sel: string): Promise<string> => page.evaluate((s) => document.querySelector(s)?.textContent ?? '', sel)

const AMP = '[data-testid="bis-amplify"]'

/**
 * EACH ITEM NAMES ITS BEST AMPLIFICATION EXALTATION (Malkil, 2027-01-01; which one is tests/bisAmplify.test.mts): every card but
 * Ammo's with an item has the line, the ranger's bow names another item's, each Next best row has one, and the card's hover says
 * what it changes. RANGE is open.
 */
async function stepAmplify(page: Page, shoot: (page: Page, name: string) => Promise<void>): Promise<void> {
  const bare = await page.evaluate(
    (sel) => [...document.querySelectorAll('[data-testid="bis-cell"]')].filter((c) => c.querySelector('[data-testid="bis-cell-item"]') !== null && c.querySelector(sel) === null).map((c) => c.getAttribute('data-cell') ?? ''),
    AMP
  )
  check('every item on the sheet names its best Amplification exaltation, Ammo apart', bare.join() === 'AMMO', bare.join())
  const line = await textOf(page, `${RANGE} ${AMP}`)
  check("the ranger's bow names another item's, and what it is worth", /^\+11 Amplification: (?!its own).+, (\+[\d.]+ over its own|ratio counts [\d.]+, [\d.]+ with its own) \(advice, score unchanged\)$/.test(line), line)
  const [lines, rows] = [await countOf(page, `${RANGE} [data-testid="bis-next-row"] ${AMP}`), await countOf(page, `${RANGE} [data-testid="bis-next-row"]`)]
  check('and so does each Next best row', rows > 0 && lines === rows, `${String(lines)} of ${String(rows)}`)
  await page.locator(RANGE).hover({ position: { x: 12, y: 8 } })
  const hover = await settle(() => textOf(page, '[data-testid="bis-compare-amplify"]'), (t) => t !== '', { timeoutMs: 10_000 })
  check('its hover says what that changes against its own, and where the item comes from', /^\+11 Amplification: .+, against its own [+−]\d+ .+\. .+: .+/.test(hover), hover)
  await shoot(page, '0-amplification')
  await page.mouse.move(2, 2)
  await settle(() => countOf(page, '[data-testid="bis-compare"]'), (n) => n === 0, { timeoutMs: 10_000 })
}

export async function stepBow(page: Page, shoot: (page: Page, name: string) => Promise<void>, open: (page: Page) => Promise<boolean>): Promise<void> {
  const was = await withClasses(page, ['RNG', 'WIZ', 'MAG'], open)
  await page.click('[data-testid="bis-reset"]', { timeout: 15_000 })
  const said = await settle(() => textOf(page, ALONE), (t) => SAID.test(t), { timeoutMs: 30_000 })
  const m = SAID.exec(said)
  check("a ranger's RANGE card shows the bow's own stats and its ratio with the arrow", m !== null && Number(m[3]) > Number(m[1]), said)
  const ammo = await textOf(page, '[data-testid="bis-cell"][data-cell="AMMO"] [data-testid="bis-cell-item"]')
  check('…and names the arrow the AMMO card holds', m !== null && ammo.includes(m[2]), `${m?.[2] ?? ''} / ${ammo}`)

  // With every card closed, the line under the totals names the item with a counted mod that came closest.
  const mods = await textOf(page, '[data-testid="bis-totals-mods"]')
  check('the closed page names the best placed item with a skill mod', /^Skill mods in the scores: best .+, worn .+\./.test(mods) && /[A-Z][a-z]+ \d+% = \+[\d.]+/.test(mods), mods)
  await page.locator('[data-testid="bis-totals-mods"]').scrollIntoViewIfNeeded()
  await shoot(page, '0-mods-line')

  await page.locator(RANGE).scrollIntoViewIfNeeded()
  await page.locator(RANGE).click({ position: { x: 12, y: 8 } })
  await settle(() => countOf(page, RATIO), (n) => n > 0, { timeoutMs: 10_000 })
  const rows = await page.evaluate((s) => [...document.querySelectorAll(s)].map((e) => e.textContent ?? ''), RATIO)
  const ratios = [Number(m?.[3]), ...rows.map((t) => Number(/^ratio ([\d.]+)/.exec(t)?.[1]))]
  check('the next bows stand in the order of the ratio shown, their own beside it', rows.some((t) => t.includes('(bow alone ')) && ratios.every((r, i) => i === 0 || r <= ratios[i - 1]), rows.join(' | '))
  await shoot(page, '0-bow-and-arrow')
  await stepAmplify(page, shoot)
  await page.locator(RANGE).click({ position: { x: 12, y: 8 } })
  check('back on the trio after the bow', await putBack(page, was, open))
}
