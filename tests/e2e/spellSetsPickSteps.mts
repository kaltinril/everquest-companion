/**
 * spellSetsPickSteps.mts — your own spell in a suggested gem, and what to do about the set (fork #57, fork #64),
 * for spell-sets.e2e.mts.
 *
 * WIRING ONLY: how a change is laid over, which spells can be picked, how buffs contest and what the
 * advice says are pinned by tests/spellSetDraft.test.mts, tests/spellSetOverrides.test.mts and
 * tests/spellSetAdvice.test.mts. Here: a spell of the panel lands in the gem, for this set only until "Always
 * suggest it"; it outlives a look at a saved set; Undo takes it back, and the advice opens and lists.
 */

import type { ElectronApplication, Page } from 'playwright-core'
import { SPELL_SET_OVERLAY_KEY } from '../../src/shared/spellSetOverlay'
import { check, countOf, note, settle } from './appHarness.mjs'
import { chipOn } from './chips.mjs'
import { expectNoBrokenWords } from './layoutGuards.mjs'
import type { FixtureLog } from './logFixture.mjs'
import { expectNoSidewaysScroll } from './pageGuards.mjs'
import { FIXTURE_SETS } from './spellSetsFixture.mjs'
import { attrs, choose, openKind, openList, openSaved, PANEL_SPELL, reveal, setFold, shoot, sized, VIEW, WIDE } from './spellSetsSteps.mjs'

const GEM = '[data-testid="spell-suggest-gem"]'
const names = (page: Page): Promise<string[]> => attrs(page, GEM, 'data-spell')

const grip = (gem: number): string => `[data-testid="spell-suggest-list"] [data-gem="${String(gem)}"] [data-testid="spell-set-gem-grip"]`
const overlaySet = (page: Page): Promise<string> => page.evaluate((k) => localStorage.getItem(k) ?? '', SPELL_SET_OVERLAY_KEY)
const textOf = (page: Page, sel: string): Promise<string> => page.$eval(sel, (el) => el.textContent ?? '').catch(() => '')

/** The first gem clicked, then a spell of the panel the set does not hold; the names after, and where the click was to land. */
async function pickFirst(page: Page, was: readonly string[]): Promise<{ now: string[]; into: string; group: string }> {
  await page.click(grip(0))
  const into = await settle(() => textOf(page, '[data-testid="spell-panel-into"]'), (t) => t.endsWith('gem 1'), { timeoutMs: 5_000 })
  const group = (await attrs(page, '[data-testid="spell-lines-group"]', 'data-role'))[0] ?? ''
  await page.locator(`${PANEL_SPELL}[data-has="0"]`).first().click()
  return { now: await settle(() => names(page), (n) => n.join('|') !== was.join('|'), { timeoutMs: 10_000 }), into, group }
}

/** STEP 2f: a spell in a gem for this set only, after a look at a saved set; then as a standing pick; Undo of both. */
async function stepPick(app: ElectronApplication, page: Page): Promise<void> {
  const was = await names(page)
  const first = await pickFirst(page, was)
  const { now } = first
  check('2. click a gem, then a spell: it lands in that gem, and no other gem moves', now[0] !== was[0] && now.slice(1).join('|') === was.slice(1).join('|'), `${was[0] ?? ''} -> ${now[0] ?? ''}`)
  check('2. …the panel said which gem it fills, and listed the job of the spell in it first', first.into === 'A click fills gem 1' && first.group === 'heal', `${first.into}; ${first.group}`)
  const chip = await textOf(page, '[data-testid="spell-suggest-picked"]')
  check('2. …with Undo where Exclude was', (await countOf(page, '[data-testid="spell-suggest-exclude"]')) === now.length - 1)
  check('2. …and the gem names the spell it stands in for', chip === `yours, not ${was[0] ?? ''}`, chip)
  const state = await textOf(page, '[data-testid="spell-suggest-state"]')
  check('2. the set says it is changed and not saved', state === 'changed by you, not saved', state)
  await openList(page)
  check('2. …and so does its row in the list', (await textOf(page, '[data-testid="spell-suggest-heal"]')).includes('changed'))
  await shoot(app, page, '2-pick-made')
  await openSaved(page, FIXTURE_SETS[0].name)
  await openKind(page, 'heal')
  check('2. …and the change is still there after a saved set was open', (await names(page)).join('|') === now.join('|'))
  await page.click('[data-testid="spell-suggest-undo"]')
  const undone = await settle(() => names(page), (n) => n.join('|') === was.join('|'), { timeoutMs: 10_000 })
  check('2. Undo brings the suggested spell back', undone.join('|') === was.join('|') && (await textOf(page, '[data-testid="spell-suggest-state"]')) === 'suggested')

  await pickFirst(page, was)
  await page.click('[data-testid="spell-suggest-always"]')
  const always = await settle(() => countOf(page, '[data-testid="spell-suggest-always-on"]'), (n) => n === 1, { timeoutMs: 10_000 })
  const standing = await names(page)
  check('2. "Always suggest it" makes it the suggested spell: the set is as suggested again, and says whose pick it is', always === 1 && standing[0] === now[0] && (await textOf(page, '[data-testid="spell-suggest-state"]')) === 'suggested', standing.slice(0, 2).join(', '))
  await choose(page, 'spell-panel-source', 'Suggested Heals')
  const offered = await settle(() => attrs(page, PANEL_SPELL, 'data-spell'), (n) => n.join('|') === standing.join('|'), { timeoutMs: 10_000 })
  check('2. …and the suggested Heals in the panel hold it', offered.join('|') === standing.join('|'), offered.slice(0, 3).join(', '))
  await choose(page, 'spell-panel-source', 'Spell lines')
  await page.click('[data-testid="spell-suggest-undo"]')
  const gone = await settle(() => names(page), (n) => n.join('|') === was.join('|'), { timeoutMs: 10_000 })
  check('2. Undo takes the standing pick away', gone.join('|') === was.join('|'))

  // A standing pick above the level typed: kept, said, and removable from that line.
  await pickFirst(page, was)
  await page.click('[data-testid="spell-suggest-always"]')
  await settle(() => countOf(page, '[data-testid="spell-suggest-always-on"]'), (n) => n === 1, { timeoutMs: 10_000 })
  await setLevel(page, '40')
  const said = await settle(() => textOf(page, '[data-testid="spell-suggest-ignored"]'), (t) => t !== '', { timeoutMs: 10_000 })
  check('2. a pick that cannot stand at this level is named with why', said.includes(`Your pick ${now[0] ?? '-'} (for ${was[0] ?? '-'}) is not used`), said)
  await page.click('[data-testid="spell-suggest-ignored-remove"]')
  check('2. …and Remove takes it away', (await settle(() => countOf(page, '[data-testid="spell-suggest-ignored"]'), (n) => n === 0, { timeoutMs: 10_000 })) === 0)
  await setLevel(page, '50')
  const back = await settle(() => names(page), (n) => n.join('|') === was.join('|'), { timeoutMs: 10_000 })
  check('2. …for good: the old level shows the suggested spell', back.join('|') === was.join('|'))
}

async function setLevel(page: Page, level: string): Promise<void> {
  await setFold(page, 'spell-lines-change', '[data-testid="spell-lines-level"]', true)
  await page.fill('[data-testid="spell-lines-level"]', level)
  await setFold(page, 'spell-lines-change', '[data-testid="spell-lines-level"]', false)
}

/** STEP 6, with the overlay open: what it is told. A change for one set only is not told; a standing pick is. */
export async function stepOverlayTold(page: Page): Promise<void> {
  await openKind(page, 'heal')
  await choose(page, 'spell-panel-source', 'Spell lines')
  const was = await names(page)
  const shown = await settle(() => overlaySet(page), (t) => t.includes(was[0] ?? '-'), { timeoutMs: 10_000 })
  const { now } = await pickFirst(page, was)
  await new Promise((r) => setTimeout(r, 500))
  check("6. a change for this set only leaves the overlay's set as suggested", now[0] !== was[0] && shown.includes(was[0] ?? '-') && (await overlaySet(page)) === shown)
  await page.click('[data-testid="spell-suggest-always"]')
  const told = await settle(() => overlaySet(page), (t) => t !== shown, { timeoutMs: 10_000 })
  check('6. …and "Always suggest it" reaches the overlay', told !== shown && told.includes(now[0] ?? '-'))
  await page.click('[data-testid="spell-suggest-undo"]')
  await settle(() => overlaySet(page), (t) => t === shown, { timeoutMs: 10_000 })
}

/** STEP 2i: the gems rearranged by keyboard and by drag, one emptied, each with a way back. */
async function stepArrange(page: Page): Promise<void> {
  const was = await names(page)
  const order = async (): Promise<string> => (await names(page)).join('|')
  await page.focus(grip(0))
  await page.keyboard.press('Alt+ArrowDown')
  const moved = await settle(() => names(page), (n) => n[1] === was[0], { timeoutMs: 5_000 })
  check('2. Alt and the arrow moves a spell one gem down', moved[0] === was[1] && moved[1] === was[0], moved.slice(0, 3).join(', '))
  await page.click('[data-testid="spell-suggest-draft-undo"]')
  check('2. …and Undo takes the move back', (await settle(order, (o) => o === was.join('|'), { timeoutMs: 5_000 })) === was.join('|'))
  await page.focus(grip(0))
  await page.keyboard.press('Delete')
  const less = await settle(() => names(page), (n) => n.length === was.length - 1, { timeoutMs: 5_000 })
  check('2. Delete empties the gem, and the others keep theirs', !less.includes(was[0]) && (await attrs(page, '[data-testid="spell-suggest-list"] [data-gem="0"]', 'data-spell'))[0] === '', less.slice(0, 2).join(', '))
  await page.click('[data-testid="spell-suggest-reset"]')
  check('2. Back to suggested puts the set back', (await settle(order, (o) => o === was.join('|'), { timeoutMs: 5_000 })) === was.join('|'))
  await drag(page, 0, 2, 0.5)
  const swapped = await settle(() => names(page), (n) => n[0] === was[2], { timeoutMs: 5_000 })
  check('2. a gem dragged onto another trades places with it', swapped[0] === was[2] && swapped[2] === was[0] && swapped[1] === was[1], swapped.slice(0, 4).join(', '))
  await page.click('[data-testid="spell-suggest-reset"]')
  await settle(order, (o) => o === was.join('|'), { timeoutMs: 5_000 })
  await drag(page, 0, 2, 0.95)
  const between = await settle(() => names(page), (n) => n[2] === was[0], { timeoutMs: 5_000 })
  check('2. …and dropped between two it moves there', between.slice(0, 3).join('|') === [was[1], was[2], was[0]].join('|'), between.slice(0, 4).join(', '))
  await page.click('[data-testid="spell-suggest-reset"]')
  await settle(order, (o) => o === was.join('|'), { timeoutMs: 5_000 })
}

/** One gem's drag onto another, as the browser sends it: the events and one DataTransfer. `at`: how far down the row it is let go. */
async function drag(page: Page, from: number, to: number, at: number): Promise<void> {
  await page.evaluate(
    ([f, t, y]) => {
      const [a, b] = [f, t].map((g) => document.querySelector(`[data-testid="spell-suggest-list"] [data-gem="${String(g)}"]`))
      if (a === null || b === null) return
      const box = b.getBoundingClientRect()
      const dataTransfer = new DataTransfer()
      // No named function in here: the loader would wrap it in a helper the page does not have.
      for (const [el, type] of [[a, 'dragstart'], [b, 'dragover'], [b, 'drop'], [a, 'dragend']] as const) {
        el.dispatchEvent(new DragEvent(type, { bubbles: true, cancelable: true, dataTransfer, clientX: box.left + 30, clientY: box.top + box.height * y }))
      }
    },
    [from, to, at] as const
  )
}

/** STEP 2h: Exclude (owner, 2026-12-27): the next best takes the gem here and in the panel, and Put back undoes it. */
async function stepExclude(app: ElectronApplication, page: Page): Promise<void> {
  const EXCLUDE = '[data-testid="spell-suggest-exclude"]'
  const LINE = '[data-testid="spell-suggest-excluded"]'
  const BACK = '[data-testid="spell-suggest-put-back"]'
  const was = await names(page)
  check('2. every suggested row has Exclude', (await countOf(page, EXCLUDE)) === was.length && was.length > 1)
  check('2. …and with nothing excluded no line says so', (await countOf(page, LINE)) === 0)
  await page.focus(EXCLUDE)
  await page.keyboard.press('Enter')
  const now = await settle(() => names(page), (n) => n.length > 0 && !n.includes(was[0]), { timeoutMs: 10_000 })
  check('2. Exclude takes the spell out of the set', !now.includes(was[0]), `${was[0]} -> ${now.join(', ')}`)
  const line = await page.$eval(LINE, (el) => el.parentElement?.textContent ?? '').catch(() => '')
  check('2. …and a line over the list names it, with Put back', line === `1 excluded:${was[0]}Put back`, line)
  await shoot(app, page, '2-excluded')
  await sized(app, page, { width: 900, height: 1000 })
  await expectNoSidewaysScroll(page, [VIEW, '[data-testid="spell-suggest"]'], 'an excluded spell at 900 px')
  await expectNoBrokenWords(page, '[data-testid="spell-suggest"]', 'an excluded spell at 900 px')
  await sized(app, page, WIDE)
  await choose(page, 'spell-panel-source', 'Suggested Heals')
  const offered = await settle(() => attrs(page, PANEL_SPELL, 'data-spell'), (n) => n.join('|') === now.join('|'), { timeoutMs: 10_000 })
  check('2. …the suggested Heals in the panel leave it out too', offered.join('|') === now.join('|'), offered.join(', '))
  await choose(page, 'spell-panel-source', 'Spell lines')
  await openSaved(page, FIXTURE_SETS[0].name)
  await openKind(page, 'heal')
  await settle(() => countOf(page, BACK), (n) => n === 1, { timeoutMs: 15_000 })
  check('2. …and it is still excluded after a saved set was open', (await names(page)).join('|') === now.join('|'))
  await page.click(EXCLUDE)
  const all = await settle(() => countOf(page, '[data-testid="spell-suggest-put-back-all"]'), (n) => n === 1, { timeoutMs: 10_000 })
  check('2. two excluded: one button puts all back', all === 1 && (await countOf(page, BACK)) === 2)
  await page.click('[data-testid="spell-suggest-put-back-all"]')
  const back = await settle(() => names(page), (n) => n.join('|') === was.join('|'), { timeoutMs: 10_000 })
  check('2. …and the set is what it was', back.join('|') === was.join('|') && (await countOf(page, LINE)) === 0, back.join(', '))
}

/** STEP 2f: a buff that does not stack says so under its row, and the long note never widens the list (2026-12-27). */
async function stepStackNote(app: ElectronApplication, page: Page): Promise<void> {
  await openKind(page, 'buff')
  await settle(() => names(page), (n) => n.includes('Blessing of Temperance'), { timeoutMs: 10_000 })
  await page.click(grip(1))
  // An older spell of a line is found by its chip and the search: Swap's list offered it too until fork #64.
  const temperance = `${PANEL_SPELL}[data-spell="Temperance"]`
  await page.fill('[data-testid="spell-panel-search"]', 'temperance')
  await settle(() => countOf(page, PANEL_SPELL), (n) => n > 0 && n < 20, { timeoutMs: 5_000 })
  const plain = await countOf(page, temperance)
  await page.click('[data-testid="spell-panel-older"]')
  const older = await settle(() => countOf(page, temperance), (n) => n === 1, { timeoutMs: 5_000 })
  check('2. "Older spells too" lists an older spell of a line the newest stands for', plain === 0 && older === 1, `${String(plain)} then ${String(older)}`)
  await page.click(temperance)
  await page.click('[data-testid="spell-panel-search-clear"]')
  await page.click('[data-testid="spell-panel-older"]')
  const said = await settle(() => page.$eval('[data-testid="spell-suggest-contest"]', (el) => el.textContent ?? '').catch(() => ''), (s) => s !== '', { timeoutMs: 10_000 })
  check('2. a picked buff that does not stack says so without a click', /(Does|May) not stack with Blessing of Temperance/.test(said), said)
  await sized(app, page, { width: 900, height: 1000 })
  await expectNoSidewaysScroll(page, [VIEW, '[data-testid="spell-suggest"]'], 'a stacking note at 900 px')
  await sized(app, page, WIDE)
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
    await sized(app, page, { width, height: 1000 })
    await reveal(page, '[data-testid="spell-suggest-folds"]')
    await shoot(app, page, `2-advice-${String(width)}`)
  }
  await sized(app, page, WIDE)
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
  check('2. …and back on Spell sets the same set is open', (await settle(() => attrs(page, '[data-testid="spell-suggest-list"]', 'data-kind'), (k) => k.length > 0, { timeoutMs: 15_000 }))[0] === 'heal')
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

/** The fold's line and the table's rows once a set is opened with "Next motes" open. */
async function openMotes(page: Page, kind: string): Promise<{ line: string; rows: string[]; gains: string[]; kinds: string[] }> {
  await openKind(page, kind)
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
  // What the three tabs stored until 0.1.93 (fork #64): the saved sets' tab open, its palette on a suggested set, an option on.
  await page.evaluate((k) => localStorage.setItem(k, JSON.stringify({ pane: 'sets', kind: 'damage', tier: 2, moteDown: false, hideMissing: false, compare: '', leftOut: false, advice: false, changes: false, missing: false, sameOpen: false, file: null, linesOnly: true, palette: 'heal' })), 'eq.spells.setsView')
  await page.reload()
  await page.waitForSelector('[data-testid="nav-overview"]', { timeout: 60_000 })
  await page.click('[data-testid="nav-spells"]')
  await page.click('[data-testid="tab-spellLines"]')
  const slots = await settle(() => countOf(page, '[data-testid="spell-sets-slot"]'), (n) => n === 14, { timeoutMs: 20_000 })
  const source = await page.$eval('[data-testid="spell-panel-source"]', (el) => (el as HTMLInputElement).value).catch(() => '')
  check('8. picks stored by the three tabs still open: a saved set, the panel on the palette it was left on, the option on', slots === 14 && source === 'heal' && (await countOf(page, '[data-testid="spell-suggest-on-tier"]')) === 1, `${String(slots)} gems, ${source}`)
  await openKind(page, 'damage')
  await page.click('[data-testid="spell-suggest-on-tier"]')
  await choose(page, 'spell-panel-source', 'Spell lines')
  check('8. …and the lines\' chip as it was', (await chipOn(page, '[data-testid="spell-lines-only-lines"]')) === true)
  await page.click('[data-testid="spell-lines-only-lines"]')
  await setFold(page, 'spell-lines-change', '[data-testid="spell-lines-level"]', true)
  await page.fill('[data-testid="spell-lines-level"]', '55')
  await setFold(page, 'spell-lines-change', '[data-testid="spell-lines-level"]', false)
  const buffs = await openMotes(page, 'buff')
  check('8. Buffs at 55: Talisman of Kragg leads, its gain in HP', buffs.line.startsWith('Next motes: Talisman of Kragg +11 HP') && buffs.rows[0] === 'Talisman of Kragg', `${buffs.line} | ${buffs.rows.join(', ')}`)
  check('8. …every gain is in real numbers, never a percent, and one kind needs no heading', buffs.gains.every((g) => !g.includes('%')) && buffs.kinds.length === 0, buffs.gains.join(' | '))
  for (const width of [900, 1280]) {
    await sized(app, page, { width, height: 1000 })
    await expectNoSidewaysScroll(page, [VIEW, '[data-testid="spell-suggest"]'], `next motes, Buffs at ${String(width)} px`)
    await expectCostShown(page, `Buffs at ${String(width)} px`)
    await shoot(app, page, `8-next-motes-buffs-55-${String(width)}`)
  }
  await sized(app, page, { width: 900, height: 1000 })
  const under = (): Promise<boolean> => page.evaluate(() => (document.querySelector('[data-testid="spell-panel"]')?.getBoundingClientRect().top ?? 0) > (document.querySelector('[data-testid="spell-suggest"]')?.getBoundingClientRect().bottom ?? 0))
  // The columns follow the window's new width a moment later.
  const open = await settle(under, (u) => u, { timeoutMs: 5_000 })
  await page.click('[data-testid="spell-suggest-close-advice"]')
  const shut = await settle(under, (u) => !u, { timeoutMs: 5_000 })
  check('8. at 900 px the spells to pick from are under the set while that table is open, and beside it again once it is shut', open && !shut)
  await page.click('[data-testid="spell-suggest-fold-advice"]')
  await sized(app, page, { width: 1280, height: 1000 })
  await stepMixedRanks(app, page, on.log)
  const combat = await openMotes(page, 'damage')
  check('8. Combat ranks each kind apart, damage first, and its line says so', combat.line.startsWith('Next motes for damage: ') && combat.kinds[0] === 'damage' && combat.kinds.length > 1, `${combat.line} | ${combat.kinds.join(', ')}`)
  for (const width of [900, 1280]) {
    await sized(app, page, { width, height: 1000 })
    await expectNoBrokenWords(page, '[data-testid="spell-advice-table"]', `the motes table of a Combat set at ${String(width)} px`)
    await expectCostShown(page, `Combat at ${String(width)} px`)
    await shoot(app, page, `8-next-motes-combat-55-${String(width)}`)
  }
  await sized(app, page, WIDE)
}

/** Puts the classes where the Spell sets tab reads them when it opens. */
export type PinClasses = (classes: readonly string[]) => Promise<void>

/** The Spell sets screen opened for these classes at this level. */
export async function openFor(page: Page, pin: PinClasses, classes: readonly string[], level: string): Promise<void> {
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

/**
 * STEP 9: a set of Warrior, Shaman and Monk at 55 (owner, 2026-12-30): the pet is under Combat's "left out", not in a gem,
 * and first in the Pet set. `pin` puts the classes where the Spell sets tab reads them when it opens.
 */
export async function stepPetSummon(app: ElectronApplication, page: Page, pin: PinClasses): Promise<void> {
  const open = (classes: readonly string[], level: string): Promise<void> => openFor(page, pin, classes, level)
  const show = async (kind: string): Promise<string[]> => {
    await openKind(page, kind)
    return names(page)
  }
  const picture = async (name: string): Promise<void> => {
    for (const width of [900, 1280]) {
      await sized(app, page, { width, height: 1000 })
      await expectNoSidewaysScroll(page, [VIEW, '[data-testid="spell-suggest"]'], `${name} at ${String(width)} px`)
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

/** STEPS 2f to 2i, on the Heals and Buffs sets. */
export async function stepPicksAndAdvice(app: ElectronApplication, page: Page): Promise<void> {
  await openKind(page, 'heal')
  await stepPick(app, page)
  await stepArrange(page)
  await stepExclude(app, page)
  await stepStackNote(app, page)
  await openKind(page, 'heal')
  await stepAdvice(app, page)
}
