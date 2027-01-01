/**
 * spellSetsPickSteps.mts — your own spell in a suggested gem, and what to do about the set (fork #57),
 * for spell-sets.e2e.mts.
 *
 * WIRING ONLY: which spells can be picked, how a pick is laid over, how buffs contest and what the
 * advice says are pinned by tests/spellSetOverrides.test.mts and tests/spellSetAdvice.test.mts. Here:
 * the picker puts the spell in the gem, it outlives the pane, the workbench's palette holds it too, Undo
 * takes it back, and the advice opens and lists.
 */

import type { ElectronApplication, Page } from 'playwright-core'
import { check, countOf, note, settle } from './appHarness.mjs'
import { resizeMainWindow } from './appWindow.mjs'
import { chipOn } from './chips.mjs'
import { expectNoBrokenWords } from './layoutGuards.mjs'
import type { FixtureLog } from './logFixture.mjs'
import { expectNoSidewaysScroll } from './pageGuards.mjs'
import { attrs, reveal, setFold, shoot } from './spellSetsSteps.mjs'

const GEM = '[data-testid="spell-suggest-gem"]'
const names = (page: Page): Promise<string[]> => attrs(page, GEM, 'data-spell')

/** Put the first pickable spell in the first Heals gem; the names after. */
async function pickFirst(app: ElectronApplication, page: Page, was: readonly string[]): Promise<string[]> {
  await page.locator('[data-testid="spell-suggest-pick"]').first().click()
  const free = '[data-testid="spell-suggest-pick-option"]:not([aria-disabled="true"])'
  await settle(() => countOf(page, free), (n) => n > 0, { timeoutMs: 10_000 })
  await shoot(app, page, '2-pick-open')
  await page.locator(free).first().click()
  return settle(() => names(page), (n) => n.join('|') !== was.join('|'), { timeoutMs: 10_000 })
}

/** STEP 2f: a pick, on the pane, after leaving it, and in the palette; then Undo. */
async function stepPick(app: ElectronApplication, page: Page): Promise<void> {
  const was = await names(page)
  const now = await pickFirst(app, page, was)
  check('2. Swap puts the picked spell in that gem, and no other gem moves', now[0] !== was[0] && now.slice(1).join('|') === was.slice(1).join('|'), `${was[0] ?? ''} -> ${now[0] ?? ''}`)
  const chip = await page.$eval('[data-testid="spell-suggest-picked"]', (el) => el.textContent ?? '').catch(() => '')
  check('2. …with Undo where Exclude was', (await countOf(page, '[data-testid="spell-suggest-exclude"]')) === now.length - 1)
  check('2. …and the gem names the spell it stands in for', chip === `yours, not ${was[0] ?? ''}`, chip)
  await page.click('[data-testid="spell-lines-pane-sets"]')
  await settle(() => countOf(page, '[data-testid="spell-sets-palette-heal"]'), (n) => n === 1, { timeoutMs: 15_000 })
  await page.click('[data-testid="spell-sets-palette-heal"]')
  const palette = await settle(() => attrs(page, '[data-testid="spell-sets-palette-cell"]', 'data-spell'), (n) => n.join('|') === now.join('|'), { timeoutMs: 10_000 })
  check("2. …the workbench's Heals palette holds the same set", palette.join('|') === now.join('|'), palette.slice(0, 3).join(', '))
  await page.click('[data-testid="spell-sets-palette-buff"]')
  await page.click('[data-testid="spell-lines-pane-lines"]')
  const back = await settle(() => names(page), (n) => n.length > 0, { timeoutMs: 15_000 })
  check('2. …and the pick is still there after leaving the pane', back.join('|') === now.join('|'))
  await shoot(app, page, '2-pick-made')
  await page.click('[data-testid="spell-suggest-undo"]')
  const undone = await settle(() => names(page), (n) => n.join('|') === was.join('|'), { timeoutMs: 10_000 })
  check('2. Undo brings the suggested spell back', undone.join('|') === was.join('|'))
}

/** STEP 2h: Exclude (owner, 2026-12-27): the next best takes the gem here and in the palette, and Put back undoes it. */
async function stepExclude(app: ElectronApplication, page: Page): Promise<void> {
  const EXCLUDE = '[data-testid="spell-suggest-exclude"]'
  const LINE = '[data-testid="spell-suggest-excluded"]'
  const BACK = '[data-testid="spell-suggest-put-back"]'
  const was = await names(page)
  check('2. every suggested row has Exclude beside Swap', (await countOf(page, EXCLUDE)) === was.length && was.length > 1)
  check('2. …and with nothing excluded no line says so', (await countOf(page, LINE)) === 0)
  await page.focus(EXCLUDE)
  await page.keyboard.press('Enter')
  const now = await settle(() => names(page), (n) => n.length > 0 && !n.includes(was[0]), { timeoutMs: 10_000 })
  check('2. Exclude takes the spell out of the set', !now.includes(was[0]), `${was[0]} -> ${now.join(', ')}`)
  const line = await page.$eval(LINE, (el) => el.parentElement?.textContent ?? '').catch(() => '')
  check('2. …and a line over the list names it, with Put back', line === `1 excluded:${was[0]}Put back`, line)
  await shoot(app, page, '2-excluded')
  await resizeMainWindow(app, page, { width: 900, height: 1000 })
  await expectNoSidewaysScroll(page, ['[data-testid="spell-suggest"]'], 'an excluded spell at 900 px')
  await expectNoBrokenWords(page, '[data-testid="spell-suggest"]', 'an excluded spell at 900 px')
  await resizeMainWindow(app, page, { width: 1280, height: 1000 })
  await page.click('[data-testid="spell-lines-pane-sets"]')
  await settle(() => countOf(page, '[data-testid="spell-sets-palette-heal"]'), (n) => n === 1, { timeoutMs: 15_000 })
  await page.click('[data-testid="spell-sets-palette-heal"]')
  const palette = await settle(() => attrs(page, '[data-testid="spell-sets-palette-cell"]', 'data-spell'), (n) => n.join('|') === now.join('|'), { timeoutMs: 10_000 })
  check("2. …the workbench's Heals palette leaves it out too", palette.join('|') === now.join('|'), palette.join(', '))
  await page.click('[data-testid="spell-sets-palette-buff"]')
  await page.click('[data-testid="spell-lines-pane-lines"]')
  await settle(() => countOf(page, BACK), (n) => n === 1, { timeoutMs: 15_000 })
  check('2. …and it is still excluded after leaving the pane', (await names(page)).join('|') === now.join('|'))
  await page.click(EXCLUDE)
  const all = await settle(() => countOf(page, '[data-testid="spell-suggest-put-back-all"]'), (n) => n === 1, { timeoutMs: 10_000 })
  check('2. two excluded: one button puts all back', all === 1 && (await countOf(page, BACK)) === 2)
  await page.click('[data-testid="spell-suggest-put-back-all"]')
  const back = await settle(() => names(page), (n) => n.join('|') === was.join('|'), { timeoutMs: 10_000 })
  check('2. …and the set is what it was', back.join('|') === was.join('|') && (await countOf(page, LINE)) === 0, back.join(', '))
}

/** STEP 2f: a buff that does not stack says so under its row, and the long note never widens the list (2026-12-27). */
async function stepStackNote(app: ElectronApplication, page: Page): Promise<void> {
  await page.click('[data-testid="spell-suggest-buff"]')
  await settle(() => names(page), (n) => n.includes('Blessing of Temperance'), { timeoutMs: 10_000 })
  await page.locator('[data-testid="spell-suggest-pick"]').nth(1).click()
  await page.fill('[data-testid="spell-suggest-pick-input"]', 'Temperance')
  await page.click('[data-testid="spell-suggest-pick-option"][data-spell="Temperance"]')
  const said = await settle(() => page.$eval('[data-testid="spell-suggest-contest"]', (el) => el.textContent ?? '').catch(() => ''), (s) => s !== '', { timeoutMs: 10_000 })
  check('2. a picked buff that does not stack says so without a click', /(Does|May) not stack with Blessing of Temperance/.test(said), said)
  await resizeMainWindow(app, page, { width: 900, height: 1000 })
  await expectNoSidewaysScroll(page, ['[data-testid="spell-suggest"]'], 'a stacking note at 900 px')
  await resizeMainWindow(app, page, { width: 1280, height: 1000 })
  await page.click('[data-testid="spell-suggest-undo"]')
  await settle(() => countOf(page, '[data-testid="spell-suggest-contest"]'), (n) => n === 0, { timeoutMs: 10_000 })
}

/** STEP 2g: "Next motes" opens on its table and the missing spells on theirs, a row's ranks open, and it all fits a 900 px window. */
async function stepAdvice(app: ElectronApplication, page: Page): Promise<void> {
  const line = await page.$eval('[data-testid="spell-suggest-fold-advice"]', (el) => el.textContent ?? '').catch(() => '')
  check('2. a fold says what the next motes buy', line.startsWith('Next motes: '), line)
  check('2. …with its detail closed at first', (await countOf(page, '[data-testid="spell-advice-details"]')) === 0)
  await page.click('[data-testid="spell-suggest-fold-advice"]')
  const rows = await settle(() => countOf(page, '[data-testid="spell-advice-row"]'), (n) => n > 0, { timeoutMs: 10_000 })
  check('2. …opened, it lists what the next motes buy', rows > 0, `${String(rows)} rows`)
  // No spellbook is exported here: what the log has not seen is marked in the table, and nothing is called missing.
  const tags = await page.$$eval('[data-testid="spell-advice-row"]', (els) => els.map((el) => [el.getAttribute('data-spell') ?? '', el.querySelector('[data-testid="spell-suggest-unseen"]')?.textContent ?? '']))
  const best = tags.find(([, tag]) => tag === '') ?? tags[0]
  check('2. …unseen spells are marked, and the summary names a seen one first', line.includes(best[0]) && line.endsWith('(not seen)') === (best[1] !== ''), `${line} | ${tags.map((t) => t.join(' ')).join(', ')}`)
  check('2. …with no export no spell waits as missing', (await countOf(page, '[data-testid="spell-advice-later"]')) === 0)
  // A cost is said in motes, never in points (owner, 2026-12-27).
  const costs = await page.$$eval('[data-testid="spell-advice-motes"]', (els) => els.map((el) => el.textContent ?? ''))
  check('2. …each cost is said in motes or fragments, not points', costs.length > 0 && costs.every((c) => /\b(mote|fragment)s?\b/.test(c) && !/point/.test(c)), costs.join(' | '))
  check('2. …the table draws at most five rows until asked', rows <= 5, String(rows))
  // The columns drag, like every table's (owner, 2026-12-27: "columns on spell page aren't resizeable").
  const grip = '[data-testid="spell-advice-table"] [data-testid="spell-advice-resize"][data-resize-col="figure"]'
  const width = (): Promise<number> => page.$eval(grip, (g) => Math.round((g.parentElement as HTMLElement).getBoundingClientRect().width)).catch(() => -1)
  const before = await width()
  const box = await page.locator(grip).boundingBox()
  if (box !== null) {
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x + 30, y, { steps: 4 })
    await page.mouse.move(x + 60, y, { steps: 4 })
    await page.mouse.up()
  }
  const after = await settle(width, (w) => Math.abs(w - (before + 60)) <= 2, { timeoutMs: 5_000 })
  check('2. …a drag on a column edge resizes it', before > 0 && Math.abs(after - (before + 60)) <= 2, `${String(before)} to ${String(after)}`)
  // A double-click on the edge puts the column back to its fit, so the pictures below show the table as it opens.
  await page.dblclick(grip)
  const back = await settle(width, (w) => Math.abs(w - before) <= 2, { timeoutMs: 5_000 })
  check('2. …and a double-click on it puts the column back', Math.abs(back - before) <= 2, `${String(after)} to ${String(back)}`)
  await page.locator('[data-testid="spell-advice-ranks"]').first().click()
  const rungs = await settle(() => countOf(page, '[data-testid="spell-advice-rung"]'), (n) => n > 0, { timeoutMs: 5_000 })
  check("2. …and a spell's every rank left, with its cost", rungs > 0, `${String(rungs)} ranks`)
  for (const width of [900, 1280]) {
    await resizeMainWindow(app, page, { width, height: 1000 })
    await reveal(page, '[data-testid="spell-suggest-folds"]')
    await shoot(app, page, `2-advice-${String(width)}`)
  }
  await page.click('[data-testid="spell-advice-upgrades"] [role="button"]')
  const view = await settle(() => countOf(page, '[data-testid="spell-upgrades-view"]'), (n) => n === 1, { timeoutMs: 15_000 })
  check('2. …and the link opens Upgrades', view === 1)
  await shoot(app, page, '2-upgrades')
  // A spell's own page: its tier table has the grips too (owner, 2026-12-27: "columns on spell page aren't resizeable").
  await page.click('[data-testid="tab-spells"]')
  await page.locator('[data-testid="spellbook-row"] p').first().click({ timeout: 20_000 }).catch(() => undefined)
  const tiers = await settle(() => countOf(page, '[data-testid="spell-tier-table"] [data-testid="spell-tier-resize"]'), (n) => n > 0, { timeoutMs: 15_000 })
  check("2. …and a spell page's tier table has a grip on its columns", tiers > 0, `${String(tiers)} grips`)
  await reveal(page, '[data-testid="spell-tier-table"]').catch(() => undefined)
  await shoot(app, page, '2-spell-page-tiers')
  await page.click('[data-testid="spell-page-back"]').catch(() => undefined)
  await page.click('[data-testid="tab-spellLines"]')
  await settle(() => countOf(page, '[data-testid="spell-advice-details"]'), (n) => n === 1, { timeoutMs: 15_000 })
  // The panel closes at its own foot, where the player is reading (owner, 2026-12-27).
  await page.click('[data-testid="spell-suggest-close-advice"]')
  const shut = await settle(() => countOf(page, '[data-testid="spell-advice-details"]'), (n) => n === 0, { timeoutMs: 10_000 })
  check('2. …and Close at the foot of the panel shuts it', shut === 0)
  const missing = await page.$eval('[data-testid="spell-suggest-fold-missing"]', (el) => el.textContent ?? '').catch(() => '')
  if (missing === '') note('2. no missing spell in this set')
  else check('2. the missing spells open from their own fold', await setFold(page, 'spell-suggest-fold-missing', '[data-testid="spell-advice-missing"]', true), missing)
  await setFold(page, 'spell-suggest-fold-missing', '[data-testid="spell-advice-missing"]', false).catch(() => undefined)
}

/** The fold's line and the table's rows once a set's chip is pressed with "Next motes" open. */
async function openMotes(page: Page, kind: string): Promise<{ line: string; rows: string[]; gains: string[]; kinds: string[] }> {
  const shown = (): Promise<string[]> => attrs(page, '[data-testid="spell-suggest-list"]', 'data-kind')
  await settle(() => countOf(page, `[data-testid="spell-suggest-${kind}"]`), (n) => n === 1, { timeoutMs: 15_000 })
  // A press on the chip that is already on lets it go, so the set step 7 left open is not pressed again.
  if ((await settle(shown, (k) => k.length > 0, { timeoutMs: 5_000 }))[0] !== kind) await page.click(`[data-testid="spell-suggest-${kind}"]`)
  await settle(shown, (k) => k[0] === kind, { timeoutMs: 15_000 })
  await setFold(page, 'spell-suggest-fold-advice', '[data-testid="spell-advice-details"]', true)
  const rows = await settle(() => attrs(page, '[data-testid="spell-advice-row"]', 'data-spell'), (n) => n.length > 0, { timeoutMs: 10_000 })
  return {
    line: await page.$eval('[data-testid="spell-suggest-fold-advice"]', (el) => el.textContent ?? ''),
    rows,
    gains: await page.$$eval('[data-testid="spell-advice-gain"]', (els) => els.map((el) => el.textContent ?? '')),
    kinds: await attrs(page, '[data-testid="spell-advice-kind"]', 'data-kind')
  }
}

/** The cost is the last column: it is read without scrolling the table sideways. */
async function expectCostShown(page: Page, where: string): Promise<void> {
  const over = await page.$eval('[data-testid="spell-advice-table"]', (t) => {
    const box = t.parentElement?.closest('div')
    return box === null || box === undefined ? -1 : t.getBoundingClientRect().right - box.getBoundingClientRect().right
  })
  check(`8. the motes column shows whole, ${where}`, over <= 1 && over >= -2000, `${String(Math.round(over))} px past its box`)
}

/** Ranks as a player holds them: the big buffs cast at VII, the small ones never. The +1s still come after the big gains. */
async function stepMixedRanks(app: ElectronApplication, page: Page, log: FixtureLog): Promise<void> {
  for (const name of ['Talisman of Kragg', 'Infusion of Spirit', 'Strength', 'Riotous Health']) log.appendAt(new Date(), `You begin casting ${name} VII.`)
  const kragg = '[data-testid="spell-advice-row"][data-spell="Talisman of Kragg"]'
  const row = await settle(() => page.$eval(kragg, (el) => el.textContent ?? '').catch(() => ''), (t) => t.includes('VIII'), { timeoutMs: 15_000 })
  check('8. a cast at VII moves the row to its next rank', row.includes('VII to VIII'), row)
  const { line, rows, gains } = await openMotes(page, 'buff')
  const small = gains.findIndex((g) => /^[+-]1 [^,]*$/.test(g))
  check('8. mixed ranks: no gain of 1 point leads, and none stands over Talisman of Kragg', !/ [+-]1 [^,]*$/.test(line) && (small === -1 || small > rows.indexOf('Talisman of Kragg')), `${line} | ${rows.map((r, i) => `${r} ${gains[i]}`).join(', ')}`)
  await shoot(app, page, '8-next-motes-buffs-55-mixed')
}

/**
 * STEP 8: the owner's own case (2026-12-30: "Inner fire adds so little, why is it recommended for upgrade first?"), a
 * Warrior / Shaman / Monk at 55. The window is loaded again for the classes.
 */
export async function stepMotesOrder(app: ElectronApplication, page: Page, on: { pin: (classes: readonly string[]) => Promise<void>; log: FixtureLog }): Promise<void> {
  await on.pin(['WAR', 'SHM', 'MNK'])
  // The widths step 2g dragged are let go, so the table is seen as it opens.
  await page.evaluate((k) => localStorage.removeItem(k), 'eq.spells.setAdvice.widths')
  await page.reload()
  await page.waitForSelector('[data-testid="nav-overview"]', { timeout: 60_000 })
  await page.click('[data-testid="nav-spells"]')
  await page.click('[data-testid="tab-spellLines"]')
  await page.click('[data-testid="spell-lines-pane-lines"]')
  await setFold(page, 'spell-lines-change', '[data-testid="spell-lines-level"]', true)
  await page.fill('[data-testid="spell-lines-level"]', '55')
  await setFold(page, 'spell-lines-change', '[data-testid="spell-lines-level"]', false)
  const buffs = await openMotes(page, 'buff')
  check('8. Buffs at 55: Talisman of Kragg leads, its gain in HP', buffs.line.startsWith('Next motes: Talisman of Kragg +11 HP') && buffs.rows[0] === 'Talisman of Kragg', `${buffs.line} | ${buffs.rows.join(', ')}`)
  check('8. …every gain is in real numbers, never a percent, and one kind needs no heading', buffs.gains.every((g) => !g.includes('%')) && buffs.kinds.length === 0, buffs.gains.join(' | '))
  for (const width of [900, 1280]) {
    await resizeMainWindow(app, page, { width, height: 1000 })
    await expectNoSidewaysScroll(page, ['[data-testid="spell-suggest"]'], `next motes, Buffs at ${String(width)} px`)
    await expectCostShown(page, `Buffs at ${String(width)} px`)
    await shoot(app, page, `8-next-motes-buffs-55-${String(width)}`)
  }
  await stepMixedRanks(app, page, on.log)
  const combat = await openMotes(page, 'damage')
  check('8. Combat ranks each kind apart, damage first, and its line says so', combat.line.startsWith('Next motes for damage: ') && combat.kinds[0] === 'damage' && combat.kinds.length > 1, `${combat.line} | ${combat.kinds.join(', ')}`)
  for (const width of [900, 1280]) {
    await resizeMainWindow(app, page, { width, height: 1000 })
    await expectNoBrokenWords(page, '[data-testid="spell-advice-table"]', `the motes table of a Combat set at ${String(width)} px`)
    await expectCostShown(page, `Combat at ${String(width)} px`)
    await shoot(app, page, `8-next-motes-combat-55-${String(width)}`)
  }
}

/**
 * STEP 9: a set of Warrior, Shaman and Monk at 55 (owner, 2026-12-30): the pet is under Combat's "left out", not in a gem,
 * and first in the Pet set. `pin` puts the classes where the Spell sets tab reads them when it opens.
 */
export async function stepPetSummon(app: ElectronApplication, page: Page, pin: (classes: readonly string[]) => Promise<void>): Promise<void> {
  const open = async (classes: readonly string[], level: string): Promise<void> => {
    await page.click('[data-testid="nav-overview"]')
    await settle(() => countOf(page, '[data-testid="spell-lines-view"]'), (n) => n === 0, { timeoutMs: 15_000 })
    await pin(classes)
    await page.click('[data-testid="nav-spells"]')
    await page.click('[data-testid="tab-spellLines"]')
    await settle(() => countOf(page, '[data-testid="spell-suggest"]'), (n) => n === 1, { timeoutMs: 15_000 })
    await setFold(page, 'spell-lines-change', '[data-testid="spell-lines-level"]', true)
    await page.fill('[data-testid="spell-lines-level"]', level)
    await setFold(page, 'spell-lines-change', '[data-testid="spell-lines-level"]', false)
  }
  const show = async (kind: string): Promise<string[]> => {
    // A click on the kind that is on would turn it off, and the pick outlives the tab.
    const button = `[data-testid="spell-suggest-${kind}"]`
    if ((await chipOn(page, button)) !== true) await page.click(button)
    await settle(() => attrs(page, '[data-testid="spell-suggest-list"]', 'data-kind'), (k) => k[0] === kind, { timeoutMs: 15_000 })
    return names(page)
  }
  const picture = async (name: string): Promise<void> => {
    for (const width of [900, 1280]) {
      await resizeMainWindow(app, page, { width, height: 1000 })
      await expectNoSidewaysScroll(page, ['[data-testid="spell-suggest"]'], `${name} at ${String(width)} px`)
      await expectNoBrokenWords(page, '[data-testid="spell-suggest"]', `${name} at ${String(width)} px`)
      // The mouse off the rows, so no hover card covers them, and the end of the list in view.
      await page.mouse.move(2, 2)
      await page.evaluate(() => document.querySelector('[data-testid="spell-suggest"]')?.scrollIntoView({ block: 'end' }))
      await settle(() => countOf(page, '[role="tooltip"]'), (n) => n === 0, { timeoutMs: 5_000 })
      await shoot(app, page, `9-${name}-${String(width)}`)
    }
  }
  await open(['WAR', 'SHM', 'MNK'], '55')
  const combat = await show('damage')
  const row = '[data-testid="spell-suggest-left-out"] [data-testid="loadout-rejected"]'
  check('9. Combat has a "left out" list', await setFold(page, 'spell-suggest-left-out-toggle', row, true))
  const left = await attrs(page, row, 'data-spell')
  await picture('combat-left-out')
  const pet = await show('pet')
  check('9. the first spell of the Pet set is the one Combat left out', pet.length > 1 && left.includes(pet[0]) && !combat.includes(pet[0]), `${pet.join(', ')} | left out: ${left.join(', ')}`)
  check('9. …with the pet buffs\' totals and stacking line as before', (await countOf(page, '[data-testid="buff-stats"]')) === 1 && (await countOf(page, '[data-testid="spell-suggest-certainty"]')) === 1)
  await picture('pet-set')
  // A shaman at 32 has a summon and no pet buff: the chip is there, and nothing about buffs is drawn.
  await open(['SHM'], '32')
  const alone = await show('pet')
  check('9. a summon with no pet buff: the Pet set is the summon alone, with no totals or stacking line', alone.length === 1 && (await countOf(page, '[data-testid="buff-stats"]')) === 0 && (await countOf(page, '[data-testid="spell-suggest-certainty"]')) === 0, alone.join(', '))
  await picture('pet-alone')
}

/** STEP 10: a picked trio lasts while the detected loadout does, and goes back to it on a swap (fork #64). The rule is tests/loadoutPins.test.mts. */
export async function stepPickEnds(page: Page, log: FixtureLog): Promise<void> {
  const who = (): Promise<string> => page.$eval('[data-testid="spell-lines-who"]', (el) => el.textContent ?? '').catch(() => '')
  const kept = (): Promise<string> => page.evaluate(() => localStorage.getItem('eq.spells.loadout.classes.byCharacter') ?? '')
  log.append('[50 PAL/MNK/ENC] Primitive (Dark Elf)  ZONE: East Freeport (freportn)')
  const on = await settle(kept, (k) => k.includes('"full":true'), { timeoutMs: 20_000 })
  check('10. the pick stands once the log names the loadout, and keeps which one', on.includes('"PAL"') && (await who()).startsWith('SHM ·'), `${await who()} | ${on}`)
  log.append('[50 PAL/MNK/DRU] Primitive (Dark Elf)  ZONE: East Freeport (freportn)')
  const now = await settle(who, (w) => w.includes('DRU'), { timeoutMs: 20_000 })
  check('10. a class swap in the log brings the detected loadout back', ['DRU', 'MNK', 'PAL'].every((c) => now.includes(c)) && !now.includes('SHM'), now)
  const stored = await kept()
  check('10. …and the ended pick is stored as ended', stored.includes('"classes":[]'), stored)
}

/** Both, on the Heals set the caller has open. */
export async function stepPicksAndAdvice(app: ElectronApplication, page: Page): Promise<void> {
  await page.click('[data-testid="spell-suggest-heal"]')
  await settle(() => attrs(page, '[data-testid="spell-suggest-list"]', 'data-kind'), (k) => k[0] === 'heal', { timeoutMs: 15_000 })
  await stepPick(app, page)
  await stepExclude(app, page)
  await stepStackNote(app, page)
  await page.click('[data-testid="spell-suggest-heal"]')
  await settle(() => attrs(page, '[data-testid="spell-suggest-list"]', 'data-kind'), (k) => k[0] === 'heal', { timeoutMs: 15_000 })
  await stepAdvice(app, page)
}
