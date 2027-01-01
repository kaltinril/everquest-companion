/**
 * spellSetsEditSteps.mts — from Suggested to the Saved Set Workbench and the game (fork #64), for
 * spell-sets.e2e.mts. Runs on the staged install after `guardFolder` and the restore, so the file holds its first sets.
 *
 * Wiring only: which set "Edit this set" goes back to and when a "Saved as" line stops being true are
 * pinned by tests/spellSetStage.test.mts and tests/spellSetStageStore.test.mts.
 */

import { readFileSync, renameSync } from 'node:fs'
import type { ElectronApplication, Page } from 'playwright-core'
import { check, countOf, settle } from './appHarness.mjs'
import { resizeMainWindow } from './appWindow.mjs'
import { expectNoBrokenWords, expectShownWhole } from './layoutGuards.mjs'
import { expectNoSidewaysScroll } from './pageGuards.mjs'
import { readSlots } from './spellSetsFixture.mjs'
import { attrs, reveal, shoot } from './spellSetsSteps.mjs'

const SET = '[data-testid="spell-sets-set"]'
const SLOT = '[data-testid="spell-sets-slot"]'
const LINE = '[data-testid="spell-suggest-saved-as"]'
const EDIT = '[data-testid="spell-suggest-edit-set"]'
const MINE = 'Mine'

const textOf = (page: Page, sel: string): Promise<string> => page.$eval(sel, (el) => el.textContent ?? '').catch(() => '')
const valueOf = (page: Page, sel: string): Promise<string> => page.$eval(sel, (el) => (el as HTMLInputElement).value).catch(() => '')
const lineGone = async (page: Page): Promise<boolean> => (await settle(() => countOf(page, LINE), (n) => n === 0, { timeoutMs: 5_000 })) === 0

/** The Suggested pane on Heals, ready to save. */
async function openHeals(page: Page): Promise<boolean> {
  await page.click('[data-testid="spell-lines-pane-lines"]')
  await settle(() => countOf(page, '[data-testid="spell-suggest"]'), (n) => n === 1, { timeoutMs: 10_000 })
  if ((await countOf(page, '[data-testid="spell-suggest-list"][data-kind="heal"]')) === 0) await page.click('[data-testid="spell-suggest-heal"]')
  return settle(() => page.isEnabled(EDIT).catch(() => false), (on) => on, { timeoutMs: 15_000 })
}

/** The workbench once it shows: the sets, the picked one and its gems. */
async function workbench(page: Page): Promise<{ sets: string[]; picked: string; gems: string[] }> {
  await settle(() => countOf(page, SET), (n) => n > 0, { timeoutMs: 15_000 })
  return { sets: await attrs(page, SET, 'data-set'), picked: (await attrs(page, `${SET}[data-selected="1"]`, 'data-set'))[0] ?? '', gems: await attrs(page, SLOT, 'data-spell') }
}

/** An edit staged on the workbench, then Edit this set, twice: one new set, opened, the staged edit still there. */
async function stepOpen(app: ElectronApplication, page: Page): Promise<void> {
  await page.click(`${SET}[data-set="Alpha Buffs"]`)
  await page.fill('[data-testid="spell-sets-name"]', MINE)
  const before = (await workbench(page)).sets
  check('5. Edit this set is offered on Suggested', await openHeals(page))
  const heals = await attrs(page, '[data-testid="spell-suggest-gem"]', 'data-spell')
  check('5. …with no "Saved as" line for an edit made on the workbench', (await countOf(page, LINE)) === 0)
  await reveal(page, '[data-testid="spell-lines-view"]')
  await shoot(app, page, '64-1-edit-this-set-wide')
  await page.click(EDIT)
  // The pointer rests where the button was: a palette spell drawn under it shows no card and takes no click until it moves.
  const palette = (): Promise<string> => page.$eval('[data-testid="spell-sets-palette-list"]', (el) => getComputedStyle(el).pointerEvents).catch(() => '')
  const resting = await settle(palette, (v) => v !== '', { timeoutMs: 15_000 })
  await page.mouse.move(0, 0)
  const live = await settle(palette, (v) => v === 'auto', { timeoutMs: 5_000 })
  check('5. the palette waits for the pointer to move, then answers it', resting === 'none' && live === 'auto', `${resting}, then ${live}`)
  const first = await workbench(page)
  check('5. it opens the workbench on a new set of the suggestion, picked', first.picked === 'CL:Heal' && first.sets.length === before.length + 1, `${first.picked}: ${first.sets.join('|')}`)
  const held = first.gems.filter((g) => g !== '')
  check('5. …holding the suggested spells, in order', held.length > 0 && held.join('|') === heals.filter((h) => held.includes(h)).join('|'), held.join(', '))
  check('5. …and the edit staged before is still there', first.sets.includes(MINE), first.sets.join('|'))
  await shoot(app, page, '64-2-workbench-opened-wide')
  // Reorder: the first gem emptied, then back to Suggested and Edit this set again.
  await page.click(`${SLOT}[data-gem="0"] [data-testid="spell-sets-slot-clear"]`)
  await openHeals(page)
  await page.click(EDIT)
  const again = await workbench(page)
  check('5. pressed again it opens the same set, as the player left it', again.picked === 'CL:Heal' && again.sets.length === first.sets.length && again.gems[0] === '', `${again.sets.join('|')}; gem 1 ${again.gems[0]}`)
  await page.click('[data-testid="spell-sets-undo"]')
}

/** The line after a save: the name, Edit, one Send; true through a rename, gone with an Undo. */
async function stepLine(app: ElectronApplication, page: Page): Promise<void> {
  await openHeals(page)
  await page.click('[data-testid="spell-suggest-save-new"]')
  const said = await settle(() => textOf(page, LINE), (t) => t !== '', { timeoutMs: 5_000 })
  const named = await valueOf(page, '[data-testid="spell-suggest-saved-name"]')
  check('5. a save says "Saved as <name>, not in the game yet"', said.startsWith('Saved as') && said.includes('not in the game yet') && named === 'CL:Heal 2', `${said} (${named})`)
  check('5. …with Edit and one Send to game beside it', (await countOf(page, `${LINE} [data-testid="spell-suggest-saved-edit"]`)) === 1 && (await countOf(page, '[data-testid="spell-set-edit-send"]')) === 1)
  await page.fill('[data-testid="spell-suggest-saved-name"]', 'WR/MK/SH:Heals1')
  for (const width of [1280, 900]) {
    await resizeMainWindow(app, page, { width, height: 1000 })
    await reveal(page, '[data-testid="spell-lines-view"]')
    const fits = await page.$eval('[data-testid="spell-suggest-saved-name"]', (el) => el.scrollWidth <= el.clientWidth).catch(() => false)
    check(`5. …a full name fits its box at ${String(width)} px`, fits)
    await expectShownWhole(page, `${LINE} button, [data-testid="spell-set-edit-send"], ${EDIT}`, `the saved line at ${String(width)} px`)
    await expectNoBrokenWords(page, '[data-testid="spell-suggest"]', `the saved line at ${String(width)} px`)
    await expectNoSidewaysScroll(page, ['[data-testid="spell-suggest"]'], `the saved line at ${String(width)} px`)
    await shoot(app, page, `64-3-saved-line-${String(width)}`)
  }
  // From far down the list the bar is still on top; the workbench must open with the set in view.
  await resizeMainWindow(app, page, { width: 900, height: 600 })
  await page.evaluate(() => document.querySelector('[data-testid="spell-suggest"]')?.scrollIntoView({ block: 'end' }))
  await page.click('[data-testid="spell-suggest-saved-edit"]')
  const open = await workbench(page)
  check('5. Edit opens the saved set on the workbench, under its new name', open.picked === 'WR/MK/SH:Heals1', open.picked)
  const at = await page.evaluate(() => ({
    bar: document.querySelector('[data-testid="spell-sets-bar"]')?.getBoundingClientRect().bottom ?? 0,
    name: document.querySelector('[data-testid="spell-sets-name"]')?.getBoundingClientRect() ?? null
  }))
  check('5. …its name in view, clear of the bar', at.name !== null && at.name.top >= at.bar && at.name.bottom < 600, `bar to ${String(at.bar)}, name at ${String(at.name?.top)}`)
  await shoot(app, page, '64-4-workbench-opened-900')
  await resizeMainWindow(app, page, { width: 1280, height: 1000 })
  await openHeals(page)
  check('5. back on Suggested the line is still there, with the new name', (await valueOf(page, '[data-testid="spell-suggest-saved-name"]')) === 'WR/MK/SH:Heals1')
  await page.click('[data-testid="spell-sets-undo"]')
  await page.click('[data-testid="spell-sets-undo"]')
  const back = await settle(() => valueOf(page, '[data-testid="spell-suggest-saved-name"]'), (v) => v === 'CL:Heal', { timeoutMs: 5_000 })
  check('5. undone, the line names the save before it', back === 'CL:Heal', back)
}

/** Overwrite says the same line; Undo all takes it away; a send ends it. */
async function stepOverwriteAndSend(app: ElectronApplication, page: Page, path: string): Promise<void> {
  await page.click('[data-testid="spell-sets-undo-all"]')
  check('5. Undo all takes the line away', await lineGone(page))
  await page.click('[data-testid="spell-suggest-overwrite"]')
  await page.click('[data-testid="spell-suggest-overwrite-item"][data-set^="Gamma Heals"]')
  const named = await settle(() => valueOf(page, '[data-testid="spell-suggest-saved-name"]'), (v) => v !== '', { timeoutMs: 5_000 })
  check('5. an Overwrite says "Saved as" with that set', named === 'Gamma Heals', named)
  await page.click('[data-testid="spell-set-edit-send"]')
  await settle(() => countOf(page, '[data-testid="spell-set-edit-send-dialog"]'), (n) => n === 1, { timeoutMs: 5_000 })
  await page.click('[data-testid="spell-set-edit-send-confirm"]')
  const answer = await settle(() => page.evaluate(() => ['spell-sets-written', 'spell-set-edit-result'].map((t) => document.querySelector(`[data-testid="${t}"]`)?.textContent ?? '').join('')), (t) => t !== '', { timeoutMs: 30_000 })
  check('5. Send to game from Suggested is done (not refused)', answer.startsWith('Sent.'), answer)
  check('5. …and the line is gone: the set is in the game file', await lineGone(page))
  const slots = readSlots(readFileSync(path, 'latin1'))
  const at = [...slots.names.entries()].find(([, n]) => n === 'Gamma Heals')?.[0]
  const gems = at === undefined ? [] : (slots.gems.get(at) ?? [])
  check('5. …with new gems under its old name', gems.length > 0 && gems[0] !== 301, gems.join(','))
  await shoot(app, page, '64-5-after-send')
}

/** No character file in the game folder: nothing to save into and no line. The file back, the staged save is still there. */
async function stepNoFile(page: Page, path: string): Promise<void> {
  await openHeals(page)
  await page.click('[data-testid="spell-suggest-save-new"]')
  await settle(() => countOf(page, LINE), (n) => n === 1, { timeoutMs: 5_000 })
  const readAgain = async (): Promise<void> => {
    await page.click('[data-testid="spell-lines-pane-sets"]')
    await page.click('[data-testid="spell-lines-pane-lines"]')
  }
  renameSync(path, `${path}.away`)
  try {
    await readAgain()
    const none = await settle(() => countOf(page, '[data-testid="spell-suggest-save-none"]'), (n) => n === 1, { timeoutMs: 10_000 })
    check('5. with no character file, Suggested says there is nothing to save into', none === 1)
    check('5. …with no Edit this set, no "Saved as" line and no Send', (await countOf(page, `${EDIT}, ${LINE}, [data-testid="spell-set-edit-send"]`)) === 0)
  } finally {
    renameSync(`${path}.away`, path)
  }
  await readAgain()
  const back = await settle(() => countOf(page, LINE), (n) => n === 1, { timeoutMs: 10_000 })
  check('5. the file back, the staged save and its line are still there', back === 1)
  await page.click('[data-testid="spell-sets-undo-all"]')
  await lineGone(page)
}

/** STEP 5b: "start with recommend and then reorder or readjust from there" (fork #64, LeBigNasty). */
export async function stepEditSuggested(app: ElectronApplication, page: Page, path: string): Promise<void> {
  await stepOpen(app, page)
  await stepLine(app, page)
  await stepOverwriteAndSend(app, page, path)
  await stepNoFile(page, path)
}
