/**
 * spellSetsPoisonSteps.mts — a Rogue's poisons on the Spell sets screen (fork #64), for spell-sets.e2e.mts.
 *
 * LeBigNasty: "They are abilities, not spells. They have hotkeys and do go on spell effects, but not spell gems."
 * Which poisons are named, and that no set gives one a gem, is pinned by tests/procBuffs.test.mts. Here: they stand under
 * the Permanent gems with Exclude, and the spells to pick from list them, say why, and put none in a gem.
 */

import type { ElectronApplication, Page } from 'playwright-core'
import { check, countOf, settle } from './appHarness.mjs'
import { resizeMainWindow } from './appWindow.mjs'
import { expectNoBrokenWords } from './layoutGuards.mjs'
import { expectNoSidewaysScroll } from './pageGuards.mjs'
import { FIXTURE_SETS } from './spellSetsFixture.mjs'
import { openFor, type PinClasses } from './spellSetsPickSteps.mjs'
import { attrs, choose, openKind, openSaved, PANEL_SPELL, shoot, sized, VIEW, WIDE } from './spellSetsSteps.mjs'

const POISON = '[data-testid="spell-suggest-poison"]'
const SEARCH = '[data-testid="spell-panel-search"]'
const NEVER = '[data-testid="spell-panel-never"]'

const textOf = (page: Page, sel: string): Promise<string> => page.$eval(sel, (el) => el.textContent ?? '').catch(() => '')

/** One poison in the panel: listed, saying why, and neither a click nor a drop on gem 1 puts it there. `rows`: the open set's gems. */
async function expectNotPlaced(page: Page, where: string, rows: string): Promise<void> {
  const was = (await attrs(page, rows, 'data-spell')).join('|')
  await page.fill(SEARCH, 'cobra venom')
  const row = `${PANEL_SPELL}[data-spell="Cobra Venom"]`
  await settle(() => countOf(page, row), (n) => n === 1, { timeoutMs: 10_000 })
  const said = await textOf(page, `${row} ${NEVER}`)
  check(`11. ${where}: a poison is listed to read about, and says it goes in no gem`, said.includes('not in a gem'), said)
  // The click where the row is, as a player's: its button is off. Then a drop made by hand, which no drag of the row starts.
  await page.locator('[data-testid="spell-panel-cell"][data-spell="Cobra Venom"]').click()
  await page.evaluate((sel) => {
    const dataTransfer = new DataTransfer()
    dataTransfer.setData('application/x-eq-spell-set', JSON.stringify({ name: 'Cobra Venom', id: 1 }))
    document.querySelector(sel)?.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer }))
  }, rows)
  await page.click('[data-testid="spell-panel-search-clear"]')
  await settle(() => countOf(page, PANEL_SPELL), (n) => n > 1, { timeoutMs: 10_000 })
  const now = (await attrs(page, rows, 'data-spell')).join('|')
  check(`11. ${where}: …and neither a click nor a drop puts it in one`, now === was, now)
}

/** STEP 11: the Permanent set of a Rogue, Paladin and Shaman at 50. */
export async function stepPoisons(app: ElectronApplication, page: Page, pin: PinClasses): Promise<void> {
  const gems = '[data-testid="spell-suggest-list"] [data-gem]'
  const poisons = (): Promise<string[]> => attrs(page, POISON, 'data-spell')
  await openFor(page, pin, ['ROG', 'PAL', 'SHM'], '50')
  await choose(page, 'spell-panel-scope', 'Yours')
  await choose(page, 'spell-panel-source', 'Spell lines: all')
  await openKind(page, 'permanent')
  const held = await attrs(page, gems, 'data-spell')
  const on = await settle(poisons, (p) => p.length > 0, { timeoutMs: 10_000 })
  check('11. Permanent names the poisons to have on, none of them in a gem', on.length === 4 && held.some((n) => n !== '') && on.every((n) => !held.includes(n)), `${on.join(', ')} | ${held.join(', ')}`)
  for (const width of [900, 1400]) {
    await resizeMainWindow(app, page, { width, height: 1000 })
    await settle(() => countOf(page, '[data-testid="spell-sets-open-list"]'), (n) => n === (width === 900 ? 1 : 0), { timeoutMs: 5_000 })
    await expectNoSidewaysScroll(page, [VIEW, '[data-testid="spell-suggest"]'], `poisons at ${String(width)} px`)
    await expectNoBrokenWords(page, '[data-testid="spell-suggest"]', `poisons at ${String(width)} px`)
    await page.mouse.move(2, 2)
    await shoot(app, page, `11-poisons-${String(width)}`)
    await page.evaluate(() => document.querySelector('[data-testid="spell-suggest-on-weapon"]')?.scrollIntoView({ block: 'center' }))
    await shoot(app, page, `11-poisons-under-${String(width)}`)
  }
  await sized(app, page, WIDE)
  const out = on.find((n) => n.endsWith('Poison')) ?? ''
  await page.click(`${POISON}[data-spell="${out}"] [data-testid="spell-suggest-exclude"]`)
  const next = await settle(poisons, (p) => !p.includes(out), { timeoutMs: 10_000 })
  check('11. Exclude on a poison brings the next one', next.length === on.length && !next.includes(out), next.join(', '))
  await page.click('[data-testid="spell-suggest-put-back"]')
  const back = await settle(poisons, (p) => p.includes(out), { timeoutMs: 10_000 })
  check('11. …and Put back undoes it', back.join('|') === on.join('|'), back.join(', '))
  await expectNotPlaced(page, 'a suggested set', gems)
  await page.fill(SEARCH, 'poison')
  await settle(() => countOf(page, NEVER), (n) => n > 0, { timeoutMs: 10_000 })
  await shoot(app, page, '11-poisons-panel')
  await page.click('[data-testid="spell-panel-search-clear"]')
  await openSaved(page, FIXTURE_SETS[0].name)
  await choose(page, 'spell-panel-scope', 'Yours')
  await expectNotPlaced(page, 'a saved set', '[data-testid="spell-sets-slot"]')
  // The next step finds the screen on a suggested set, as this one did.
  await openKind(page, 'permanent')
}
