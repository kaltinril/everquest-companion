/**
 * spellSetsEditSteps.mts — from a suggested set to a saved one and the game (fork #64), for
 * spell-sets.e2e.mts. Runs on the staged install after `guardFolder` and the restore, so the file holds its first sets.
 *
 * Wiring only: what a change to a suggested set is, which set stays open and how a comparison's line is taken are
 * pinned by tests/spellSetDraft.test.mts, tests/spellSetStage.test.mts and tests/spellSetCompare.test.mts.
 */

import { readFileSync, renameSync } from 'node:fs'
import type { ElectronApplication, Page } from 'playwright-core'
import { check, countOf, settle } from './appHarness.mjs'
import { expectNoBrokenWords, expectShownWhole } from './layoutGuards.mjs'
import { expectNoSidewaysScroll } from './pageGuards.mjs'
import { readSlots } from './spellSetsFixture.mjs'
import { attrs, openKind, openSaved, PANEL_SPELL, reveal, shoot, sized, VIEW, WIDE } from './spellSetsSteps.mjs'

const SET = '[data-testid="spell-sets-set"]'
const SLOT = '[data-testid="spell-sets-slot"]'
const SAVE = '[data-testid="spell-suggest-save-new"]'
const NAME = '[data-testid="spell-sets-name"]'
const STATE = '[data-testid="spell-sets-state"]'
const MINE = 'Mine'
/** As long as a name can be. */
const FULL = 'WR/MK/SH:Heals1'

const textOf = (page: Page, sel: string): Promise<string> => page.$eval(sel, (el) => el.textContent ?? '').catch(() => '')
const valueOf = (page: Page, sel: string): Promise<string> => page.$eval(sel, (el) => (el as HTMLInputElement).value).catch(() => '')
const isOpen = (page: Page, name: string): Promise<boolean> => settle(() => valueOf(page, NAME), (v) => v === name, { timeoutMs: 10_000 }).then((v) => v === name)
const suggestedOpen = async (page: Page): Promise<boolean> => (await settle(() => countOf(page, '[data-testid="spell-suggest-list"]'), (n) => n === 1, { timeoutMs: 10_000 })) === 1

/** The suggested Heals, ready to save. */
async function openHeals(page: Page): Promise<boolean> {
  await openKind(page, 'heal')
  return settle(() => page.isEnabled(SAVE).catch(() => false), (on) => on, { timeoutMs: 15_000 })
}

/** The sets listed, the open one and its gems. */
async function savedNow(page: Page): Promise<{ sets: string[]; picked: string; gems: string[] }> {
  await settle(() => countOf(page, SLOT), (n) => n === 14, { timeoutMs: 15_000 })
  return { sets: await attrs(page, SET, 'data-set'), picked: (await attrs(page, `${SET}[data-selected="1"]`, 'data-set'))[0] ?? '', gems: await attrs(page, SLOT, 'data-spell') }
}

/** An edit staged on a saved set, then a changed suggestion saved: a new set, opened, as it was arranged; the staged edit still there. */
async function stepSaveOpens(app: ElectronApplication, page: Page): Promise<void> {
  await openSaved(page, 'Alpha Buffs')
  await page.fill(NAME, MINE)
  const before = (await savedNow(page)).sets
  check('5. a suggested set can be saved with an edit waiting in another', await openHeals(page))
  const GRIP = '[data-testid="spell-suggest-list"] [data-gem="0"] [data-testid="spell-set-gem-grip"]'
  const was = await attrs(page, '[data-testid="spell-suggest-gem"]', 'data-spell')
  await page.focus(GRIP)
  await page.keyboard.press('Alt+ArrowDown')
  const heals = await settle(() => attrs(page, '[data-testid="spell-suggest-gem"]', 'data-spell'), (n) => n[1] === was[0], { timeoutMs: 5_000 })
  await reveal(page, VIEW)
  await shoot(app, page, '64-1-suggested-reordered')
  await page.click(SAVE)
  check('5. Save as new set opens it', await isOpen(page, 'CL:Heal'), await valueOf(page, NAME))
  // The pointer rests where the button was: what is drawn under it takes no click until the pointer moves.
  const resting = (): Promise<string> => page.$eval('[data-testid="spell-panel-list"]', (el) => getComputedStyle(el).pointerEvents).catch(() => '')
  const still = await resting()
  await page.mouse.move(0, 0)
  const live = await settle(resting, (v) => v === 'auto', { timeoutMs: 5_000 })
  check('5. the spells wait for the pointer to move, then answer it', still === 'none' && live === 'auto', `${still}, then ${live}`)
  const first = await savedNow(page)
  check('5. …one new set, picked in the list', first.picked === 'CL:Heal' && first.sets.length === before.length + 1, `${first.picked}: ${first.sets.join('|')}`)
  const held = first.gems.filter((g) => g !== '')
  check('5. …holding the spells in the order the player put them', held.length > 1 && held.join('|') === heals.filter((h) => held.includes(h)).join('|'), held.join(', '))
  check('5. …and the edit staged before is still there', first.sets.includes(MINE), first.sets.join('|'))
  const state = await textOf(page, STATE)
  check('5. the set says it is new and not in the game yet', state === 'new, not in the game yet', state)
  check('5. …and which classes it is for', (await textOf(page, '[data-testid="spell-sets-for"]')) === 'for CLR', await textOf(page, '[data-testid="spell-sets-for"]'))
  check('5. …with one Send to game over it', (await countOf(page, '[data-testid="spell-set-edit-send"]')) === 1)
  await shoot(app, page, '64-2-saved-opened')
  await page.click('[data-testid="spell-sets-undo"]')
  check('5. Undo of the save goes back to the suggested set', await suggestedOpen(page))
  await page.click('[data-testid="spell-suggest-draft-undo"]')
  const back = await settle(() => attrs(page, '[data-testid="spell-suggest-gem"]', 'data-spell'), (n) => n[1] === was[0], { timeoutMs: 5_000 })
  check('5. …where its Undo brings the order back that was saved', back[1] === was[0], back.slice(0, 2).join(', '))
  await page.click('[data-testid="spell-suggest-reset"]')
}

/** The saved set's line: a full name fits at every width, it opens in view from far down the suggested set, Undo steps back through it. */
async function stepSavedLine(app: ElectronApplication, page: Page): Promise<void> {
  await openHeals(page)
  await page.click(SAVE)
  await isOpen(page, 'CL:Heal')
  await page.fill(NAME, FULL)
  for (const width of [1280, 900]) {
    await sized(app, page, { width, height: 1000 })
    await reveal(page, VIEW)
    const fits = await page.$eval(NAME, (el) => el.scrollWidth <= el.clientWidth).catch(() => false)
    check(`5. a full name fits its box at ${String(width)} px`, fits)
    await expectShownWhole(page, `[data-testid="spell-sets-duplicate"], [data-testid="spell-sets-delete"], [data-testid="spell-set-edit-send"], ${STATE}`, `a set just saved at ${String(width)} px`)
    await expectNoBrokenWords(page, VIEW, `a set just saved at ${String(width)} px`)
    await expectNoSidewaysScroll(page, [VIEW], `a set just saved at ${String(width)} px`)
    await shoot(app, page, `64-3-saved-${String(width)}`)
  }
  // From far down the suggested set the left list's button is scrolled away with it; a set opened then starts at its top.
  await sized(app, page, { width: 900, height: 600 })
  await openKind(page, 'heal')
  await page.evaluate(() => document.querySelector('[data-testid="spell-suggest"]')?.scrollIntoView({ block: 'end' }))
  await openSaved(page, FULL)
  const at = await page.evaluate(() => ({
    bar: document.querySelector('[data-testid="spell-sets-bar"]')?.getBoundingClientRect().bottom ?? 0,
    name: document.querySelector('[data-testid="spell-sets-name"]')?.getBoundingClientRect() ?? null
  }))
  check('5. a saved set opens with its name in view, clear of the bar', at.name !== null && at.name.top >= at.bar && at.name.bottom < 600, `bar to ${String(at.bar)}, name at ${String(at.name?.top)}`)
  await shoot(app, page, '64-4-saved-opened-900')
  await sized(app, page, WIDE)
  await page.click('[data-testid="spell-sets-undo"]')
  check('5. Undo takes the rename back, the set still open', await isOpen(page, 'CL:Heal'), await valueOf(page, NAME))
}

/** Undo all takes the save away; an Overwrite opens that set, changed; a send ends it. */
async function stepOverwriteAndSend(app: ElectronApplication, page: Page, path: string): Promise<void> {
  await page.click('[data-testid="spell-sets-undo-all"]')
  check('5. Undo all drops the save, and the suggested set is open again', await suggestedOpen(page))
  await openHeals(page)
  await page.click('[data-testid="spell-suggest-overwrite"]')
  await page.click('[data-testid="spell-suggest-overwrite-item"][data-set^="Gamma Heals"]')
  check('5. an Overwrite opens that set', await isOpen(page, 'Gamma Heals'), await valueOf(page, NAME))
  const state = await textOf(page, STATE)
  check('5. …and it says it is changed and not in the game yet', state === 'changed, not in the game yet', state)
  await page.click('[data-testid="spell-set-edit-send"]')
  await settle(() => countOf(page, '[data-testid="spell-set-edit-send-dialog"]'), (n) => n === 1, { timeoutMs: 5_000 })
  await page.click('[data-testid="spell-set-edit-send-confirm"]')
  const answer = await settle(() => page.evaluate(() => ['spell-sets-written', 'spell-set-edit-result'].map((t) => document.querySelector(`[data-testid="${t}"]`)?.textContent ?? '').join('')), (t) => t !== '', { timeoutMs: 30_000 })
  check('5. Send to game is done (not refused)', answer.startsWith('Sent.'), answer)
  const gone = await settle(() => countOf(page, STATE), (n) => n === 0, { timeoutMs: 10_000 })
  check('5. …and the set is no longer marked: it is in the game file', gone === 0)
  const slots = readSlots(readFileSync(path, 'latin1'))
  const at = [...slots.names.entries()].find(([, n]) => n === 'Gamma Heals')?.[0]
  const gems = at === undefined ? [] : (slots.gems.get(at) ?? [])
  check('5. …with new gems under its old name', gems.length > 0 && gems[0] !== 301, gems.join(','))
  const kept = await page.evaluate(() => localStorage.getItem('eq.spells.setClasses') ?? '')
  check('5. …and its classes kept by the app under that name (fork #44)', kept.includes('"gamma heals":["CLR"]'), kept)
  await shoot(app, page, '64-5-after-send')
}

/** A saved set against the suggested set of its classes: Use makes one change, Keep mine puts a line away, both with a way back. */
async function stepSavedCompare(app: ElectronApplication, page: Page): Promise<void> {
  await openSaved(page, 'Alpha Buffs')
  const FOLD = '[data-testid="spell-suggest-fold-changes"]'
  const label = await settle(() => textOf(page, FOLD), (t) => t !== '', { timeoutMs: 10_000 })
  check('5. a saved set is laid against the suggested set it is closest to', /^Compare with Suggested Buffs \(\d+ different\)$/.test(label), label)
  await page.click(FOLD)
  const KEEP = '[data-testid="spell-sets-keep"]'
  const lines = await settle(() => countOf(page, KEEP), (n) => n > 0, { timeoutMs: 10_000 })
  await shoot(app, page, '64-6-saved-compare')
  await page.locator(KEEP).first().click()
  const fewer = await settle(() => countOf(page, KEEP), (n) => n === lines - 1, { timeoutMs: 5_000 })
  check('5. Keep mine puts the line away, says so, and the count goes down', fewer === lines - 1 && (await textOf(page, '[data-testid="spell-sets-kept"]')).startsWith('1 kept as yours') && (await textOf(page, FOLD)).includes(`(${String(lines - 1)} different)`))
  await page.click('[data-testid="spell-sets-ask-again"]')
  check('5. …Ask again brings it back', (await settle(() => countOf(page, KEEP), (n) => n === lines, { timeoutMs: 5_000 })) === lines)
  // The fixture's spell file holds the suggested Heals, not every Buff: lay it against Heals for a line that can be used.
  await page.locator('[data-testid="spell-sets-compare"] [role="combobox"]').click()
  await page.locator('[role="option"]').filter({ hasText: 'Suggested Heals' }).click()
  const USE = '[data-testid="spell-sets-use"]'
  const usable = await settle(() => countOf(page, USE), (n) => n > 0, { timeoutMs: 10_000 })
  const was = (await savedNow(page)).gems
  const line = page.locator('[data-testid="spell-suggest-swap"]', { has: page.locator(USE) }).first()
  const [out, into] = [await line.getAttribute('data-out'), await line.getAttribute('data-in')]
  check('5. a line can be used', usable > 0, `${String(usable)}: ${String(out)} -> ${String(into)}`)
  await line.locator(USE).click()
  const now = await settle(async () => (await savedNow(page)).gems, (g) => g.join('|') !== was.join('|'), { timeoutMs: 5_000 })
  const gem = out === null || out === '' ? was.indexOf('') : was.indexOf(out)
  check('5. Use puts the suggested spell in the gem of the one it is for, and no other gem moves', now[gem] === into && now.every((g, i) => i === gem || g === was[i]), now.join(', '))
  await page.click('[data-testid="spell-sets-undo"]')
  check('5. …and one Undo takes it back', (await settle(async () => (await savedNow(page)).gems.join('|'), (g) => g === was.join('|'), { timeoutMs: 5_000 })) === was.join('|'))
  if ((await countOf(page, '[data-testid="spell-sets-use-all"]')) === 1) {
    await page.click('[data-testid="spell-sets-use-all"]')
    const all = await settle(async () => (await savedNow(page)).gems, (g) => g.join('|') !== was.join('|'), { timeoutMs: 5_000 })
    check('5. Use all makes every line that can be made', (await settle(() => countOf(page, USE), (n) => n === 0, { timeoutMs: 5_000 })) === 0 && all.join('|') !== was.join('|'), all.join(', '))
    await page.click('[data-testid="spell-sets-undo"]')
  } else check('5. Use all is offered with more than one line to use', usable < 2, String(usable))
  await page.click(FOLD)
}

/** No character file in the game folder: nothing to save into. The file back, the staged save is still there. */
async function stepNoFile(page: Page, path: string): Promise<void> {
  await openHeals(page)
  await page.click(SAVE)
  const name = await settle(() => valueOf(page, NAME), (v) => v !== '', { timeoutMs: 5_000 })
  // A turn between a suggested and a saved set reads the folder again; with no file, a click on a suggested kind is the turn.
  renameSync(path, `${path}.away`)
  try {
    await openKind(page, 'heal')
    const none = await settle(() => countOf(page, '[data-testid="spell-suggest-save-none"]'), (n) => n === 1, { timeoutMs: 10_000 })
    check('5. with no character file, a suggested set says there is nothing to save into', none === 1)
    check('5. …with no save, no saved set listed and no Send', (await countOf(page, `${SAVE}, ${SET}, [data-testid="spell-set-edit-send"]`)) === 0 && (await countOf(page, '[data-testid="spell-sets-none"]')) === 1)
    check('5. …and the spells to pick from still there', (await countOf(page, PANEL_SPELL)) > 0)
  } finally {
    renameSync(`${path}.away`, path)
  }
  // The window is looked at again: the folder is read again.
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  const row = `${SET}[data-set="${name}"]`
  check('5. the file back, the staged save is still there', (await settle(() => countOf(page, row), (n) => n === 1, { timeoutMs: 10_000 })) === 1, name)
  await openSaved(page, name)
  await page.click('[data-testid="spell-sets-undo-all"]')
  await settle(() => countOf(page, row), (n) => n === 0, { timeoutMs: 5_000 })
}

/** STEP 5b: "start with recommend and then reorder or readjust from there" (fork #64, LeBigNasty). */
export async function stepEditSuggested(app: ElectronApplication, page: Page, path: string): Promise<void> {
  await stepSaveOpens(app, page)
  await stepSavedLine(app, page)
  await stepOverwriteAndSend(app, page, path)
  await stepSavedCompare(app, page)
  await stepNoFile(page, path)
}
