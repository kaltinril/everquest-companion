/**
 * spellSetsPanelSteps.mts — the spells to pick from and the list of saved sets (fork #44, fork #64), for
 * spell-sets.e2e.mts. Runs on the saved sets as the fixture wrote them, and leaves nothing staged.
 *
 * Wiring only: what each list holds is pinned by tests/spellPanel.test.mts, the kept classes by
 * tests/spellSetClasses.test.mts. Here: whose spells reaches the list and the set, the search finds a spell the
 * lines do not hold, the keyboard works through it, and a spell's page comes back to where it was left.
 */

import type { ElectronApplication, Page } from 'playwright-core'
import { check, countOf, settle } from './appHarness.mjs'
import { expectNoSidewaysScroll } from './pageGuards.mjs'
import { FIXTURE_SETS } from './spellSetsFixture.mjs'
import { attrs, choose, openKind, openList, openSaved, PANEL_SPELL, shoot, sized, VIEW, WIDE } from './spellSetsSteps.mjs'

const SEARCH = '[data-testid="spell-panel-search"]'
const SLOT = '[data-testid="spell-sets-slot"]'
const SET = '[data-testid="spell-sets-set"]'

const textOf = (page: Page, sel: string): Promise<string> => page.$eval(sel, (el) => el.textContent ?? '').catch(() => '')
const spells = (page: Page): Promise<string[]> => attrs(page, PANEL_SPELL, 'data-spell')
const focused = (page: Page): Promise<string> => page.evaluate(() => `${document.activeElement?.getAttribute('data-testid') ?? ''} ${document.activeElement?.getAttribute('data-spell') ?? ''}`.trim())

/** STEP 3b: your classes, the set's own (kept by the app, up to three), or every class with its levels (fork #44). */
async function stepScopes(app: ElectronApplication, page: Page): Promise<void> {
  await openSaved(page, FIXTURE_SETS[0].name)
  const mine = await settle(() => spells(page), (n) => n.length > 0, { timeoutMs: 10_000 })
  await choose(page, 'spell-panel-scope', 'All classes')
  const asks = await textOf(page, '[data-testid="spell-panel-empty"]')
  check('3. All classes asks for a part of a name first', asks.startsWith('Type a part of a name'), asks)
  await page.fill(SEARCH, 'spirit of wolf')
  const wolf = `[data-testid="spell-panel-cell"][data-spell="Spirit of Wolf"] [data-testid="spell-lines-line"]`
  const who = await settle(() => textOf(page, wolf), (t) => t !== '', { timeoutMs: 10_000 })
  check('3. …and lists a spell of another class with its classes and levels', /SHM \d+/.test(who) && /DRU \d+/.test(who), who)
  await shoot(app, page, '3-panel-all-classes')
  await page.click('[data-testid="spell-panel-search-clear"]')
  await choose(page, 'spell-panel-scope', 'This set')
  await page.click('[data-testid="spell-panel-set-classes-change"]')
  await page.locator('[data-testid="spell-panel-set-classes"] input, input[data-testid="spell-panel-set-classes"]').first().fill('Shaman')
  await page.locator('[role="option"]').filter({ hasText: 'Shaman' }).first().click()
  const tag = await settle(() => textOf(page, '[data-testid="spell-sets-for"]'), (t) => t !== '', { timeoutMs: 5_000 })
  const theirs = await settle(() => spells(page), (n) => n.length > 0 && n.join('|') !== mine.join('|'), { timeoutMs: 10_000 })
  check('3. a saved set can have its own classes, and the spells are then theirs', tag === 'for SHM' && theirs.join('|') !== mine.join('|'), `${tag}; ${String(mine.length)} then ${String(theirs.length)} spells`)
  check('3. …the top line keeps yours', (await textOf(page, '[data-testid="spell-lines-who"]')) === 'CLR · level 50')
  await page.keyboard.press('Escape')
  await page.click('[data-testid="spell-panel-set-classes-change"]')
  await shoot(app, page, '3-panel-set-classes')
  await openSaved(page, FIXTURE_SETS[1].name)
  check('3. …another set has none of them', (await countOf(page, '[data-testid="spell-sets-for"]')) === 0)
  const kept = await page.evaluate(() => localStorage.getItem('eq.spells.setClasses') ?? '')
  check('3. …and they are kept with that set', kept.includes('"alpha buffs":["SHM"]'), kept)
  await choose(page, 'spell-panel-scope', 'Yours')
  await openSaved(page, FIXTURE_SETS[0].name)
  const yours = await settle(() => spells(page), (n) => n.join('|') === mine.join('|'), { timeoutMs: 10_000 })
  check('3. Yours lists your own classes\' spells beside that set', yours.join('|') === mine.join('|'))
  await choose(page, 'spell-panel-scope', 'This set')
}

/** STEP 3c: by keyboard alone: pick a gem, search, place, Undo; the search finds what only the spell file has. */
async function stepKeyboard(page: Page): Promise<void> {
  await openSaved(page, FIXTURE_SETS[1].name)
  await page.focus(`${SLOT}[data-gem="1"] [data-testid="spell-set-gem-grip"]`)
  await page.keyboard.press('ArrowDown')
  const down = await settle(() => page.evaluate(() => document.activeElement?.closest('[data-gem]')?.getAttribute('data-gem') ?? ''), (g) => g === '2', { timeoutMs: 5_000 })
  check('3. the arrows step from gem to gem', down === '2', down)
  await page.keyboard.press('Enter')
  check('3. Enter on a gem picks it and goes to the search', (await focused(page)) === 'spell-panel-search' && (await attrs(page, `${SLOT}[data-selected="1"]`, 'data-gem'))[0] === '2', await focused(page))
  await page.keyboard.type('furor')
  const found = await settle(() => spells(page), (n) => n.includes('Furor'), { timeoutMs: 10_000 })
  check('3. the search finds an older spell in the spell file', found.includes('Furor'), found.join(', '))
  await page.fill(SEARCH, 'yaulp')
  await settle(() => countOf(page, `${PANEL_SPELL}[data-spell="Yaulp"]:not(:disabled)`), (n) => n === 1, { timeoutMs: 10_000 })
  await page.keyboard.press('ArrowDown')
  for (let i = 0; i < 10 && (await focused(page)) !== 'spell-panel-spell Yaulp'; i++) await page.keyboard.press('ArrowDown')
  check('3. the down arrow goes from the search into the spells', (await focused(page)) === 'spell-panel-spell Yaulp', await focused(page))
  await page.keyboard.press('Enter')
  const gems = await settle(() => attrs(page, SLOT, 'data-spell'), (g) => g[2] === 'Yaulp', { timeoutMs: 5_000 })
  check('3. Enter places it in the gem that was picked', gems[2] === 'Yaulp', gems.slice(0, 4).join(', '))
  await page.click('[data-testid="spell-sets-undo"]')
  await settle(() => attrs(page, SLOT, 'data-spell'), (g) => g[2] === 'Smite', { timeoutMs: 5_000 })
  await page.click('[data-testid="spell-panel-search-clear"]')
}

/** STEP 3d: a click places a spell, so its page is a button; Back returns to the same set and the same search. */
async function stepPageAndBack(page: Page): Promise<void> {
  await page.fill(SEARCH, 'heal')
  const shown = await settle(() => spells(page), (n) => n.length > 0 && n.every((s) => /heal/i.test(s)), { timeoutMs: 10_000 })
  await page.locator('[data-testid="spell-panel-page"]').first().click()
  const on = await settle(() => countOf(page, '[data-testid="spell-page"]'), (n) => n === 1, { timeoutMs: 15_000 })
  check('3. the button beside a spell opens its page', on === 1)
  await page.click('[data-testid="spell-page-back"]')
  const back = await settle(() => page.$eval(SEARCH, (el) => (el as HTMLInputElement).value).catch(() => ''), (v) => v !== '', { timeoutMs: 15_000 })
  const name = await page.$eval('[data-testid="spell-sets-name"]', (el) => (el as HTMLInputElement).value).catch(() => '')
  check('3. …and Back returns to the same set and search', back === 'heal' && name === FIXTURE_SETS[1].name && (await spells(page)).length === shown.length, `${back}; ${name}`)
  await page.click('[data-testid="spell-panel-search-clear"]')
}

/** STEP 3e: several sets ticked at once, found by name, duplicated, copied in; nothing stays staged. */
async function stepList(page: Page): Promise<void> {
  await openList(page)
  const all = await attrs(page, SET, 'data-set')
  await page.fill('[data-testid="spell-sets-find"]', 'heals')
  const found = await settle(() => attrs(page, SET, 'data-set'), (n) => n.length === 1, { timeoutMs: 5_000 })
  check('3. Find a set narrows the list by name', found.join('|') === 'Gamma Heals', found.join('|'))
  await page.click('[data-testid="spell-sets-find-clear"]')
  await page.click('[data-testid="spell-sets-tick-all"]')
  const word = await settle(() => textOf(page, '[data-testid="spell-sets-delete-checked"]'), (t) => t !== '', { timeoutMs: 5_000 })
  check('3. one box ticks every set', word === `Delete ${String(all.length)} sets`, word)
  await page.click('[data-testid="spell-sets-delete-checked"]')
  check('3. …and they go together', (await settle(() => countOf(page, SET), (n) => n === 0, { timeoutMs: 5_000 })) === 0)
  await page.click('[data-testid="spell-sets-undo"]')
  check('3. …one Undo brings them back', (await settle(() => countOf(page, SET), (n) => n === all.length, { timeoutMs: 5_000 })) === all.length)
  await openSaved(page, FIXTURE_SETS[1].name)
  await page.click('[data-testid="spell-sets-duplicate"]')
  const twin = await settle(() => textOf(page, '[data-testid="spell-sets-like"]'), (t) => t !== '', { timeoutMs: 5_000 })
  const made = (await attrs(page, `${SET}[data-selected="1"]`, 'data-set'))[0]
  check('3. Duplicate opens the copy, and says which set it is the same as', made === 'Beta Damage 2' && twin === 'Same spells as Beta Damage', `${String(made)}: ${twin}`)
  await page.click('[data-testid="spell-sets-undo"]')
  await settle(() => countOf(page, SET), (n) => n === all.length, { timeoutMs: 5_000 })
  await page.click('[data-testid="spell-sets-new"]')
  const blank = await settle(() => attrs(page, SET, 'data-set'), (n) => n.length === all.length + 1, { timeoutMs: 5_000 })
  check('3. + New adds an empty set and opens it', blank.length === all.length + 1 && (await attrs(page, `${SET}[data-selected="1"]`, 'data-set'))[0] === blank.at(-1), blank.join('|'))
  await page.click('[data-testid="spell-sets-undo"]')
  await settle(() => countOf(page, SET), (n) => n === all.length, { timeoutMs: 5_000 })
  await page.click('[data-testid="spell-sets-copy-in"]')
  await page.locator('[data-testid="spell-sets-copy-in-item"]').first().click()
  const copied = await settle(() => attrs(page, SET, 'data-set'), (n) => n.length === all.length + 1, { timeoutMs: 5_000 })
  check('3. Copy in adds a set and opens it', copied.length === all.length + 1 && (await attrs(page, `${SET}[data-selected="1"]`, 'data-set'))[0] === copied.at(-1), copied.join('|'))
  check('3. …with the classes kept with it', (await textOf(page, '[data-testid="spell-sets-for"]')) === 'for SHM')
  await page.click('[data-testid="spell-sets-undo"]')
  await settle(() => countOf(page, SET), (n) => n === all.length, { timeoutMs: 5_000 })
}

/** STEP 3f: 900 px: the left list opens from its button, closes on a pick, and nothing scrolls sideways. */
async function stepNarrow(app: ElectronApplication, page: Page): Promise<void> {
  await openKind(page, 'buff')
  await sized(app, page, { width: 900, height: 600 })
  const button = '[data-testid="spell-sets-open-list"]'
  const word = await settle(() => textOf(page, button), (t) => t !== '', { timeoutMs: 5_000 })
  check('3. at 900 px the sets open from a button that names the open one', word.startsWith('Sets: Buffs'), word)
  await openList(page)
  await shoot(app, page, '3-list-900')
  await openSaved(page, FIXTURE_SETS[2].name)
  check('3. …and close once one is opened', (await settle(() => countOf(page, '[data-testid="spell-sets-panel"]'), (n) => n === 0, { timeoutMs: 5_000 })) === 0 && (await textOf(page, button)).includes(FIXTURE_SETS[2].name))
  await expectNoSidewaysScroll(page, [VIEW, '[data-testid="spell-panel"]'], 'a saved set at 900 by 600')
  await sized(app, page, WIDE)
  // The first set keeps its own classes for step 4, which renames it; the spells there are yours.
  await choose(page, 'spell-panel-scope', 'Yours')
}

export async function stepPanel(app: ElectronApplication, page: Page): Promise<void> {
  await stepScopes(app, page)
  await stepKeyboard(page)
  await stepPageAndBack(page)
  await stepList(page)
  await stepNarrow(app, page)
}
