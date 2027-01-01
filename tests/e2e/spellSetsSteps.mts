/**
 * spellSetsSteps.mts — the Spells > Spell sets steps of spell-sets.e2e.mts (fork #13, fork #64): the one screen
 * with what to start from, the open set and the spells to pick from; the suggested sets' kinds and boxes, a saved
 * set beside one, and the character file's saved sets with their copies.
 * The edits and send, the restore and the overlay are in spellSetsWriteSteps.mts.
 *
 * WIRING ONLY (WORKFLOW.md, "What belongs in e2e"): which spells a suggestion picks, how a name
 * sorts, which slots a write uses are pinned by tests/spellSetSuggest.test.mts,
 * tests/spellSetsWrite.test.mts and tests/spellSetsEdit.test.mts. Here: the controls reach the
 * lists, the file in the game folder reaches the screen, and its buttons reach main.
 */

import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { ElectronApplication, Page } from 'playwright-core'
import { SPELL_SET_OVERLAY_RANKS_KEY } from '../../src/shared/spellSetOverlay'
import { ARTIFACTS, check, countOf, note, picturesWanted, settle } from './appHarness.mjs'
import { resizeMainWindow } from './appWindow.mjs'
import { chipOn } from './chips.mjs'
import { expectNoBrokenWords, expectShownWhole } from './layoutGuards.mjs'
import { expectNoSidewaysScroll } from './pageGuards.mjs'
import { FIXTURE_SETS } from './spellSetsFixture.mjs'

/** Where pictures go: EQ_E2E_SHOT_DIR when set, else this run's artifacts folder. */
const SHOT_DIR = process.env.EQ_E2E_SHOT_DIR ?? ARTIFACTS
export const shots: string[] = []

const NO_MOTION = '*,*::before,*::after{transition:none!important;animation:none!important}'

/**
 * A picture of a hidden window (WORKFLOW.md, "Screenshots of the hidden app"): transitions off,
 * invalidate and a thrown-away capture, then invalidate and the kept one, `stayHidden` so the
 * window never shows. Best effort: a failed capture is a note, never a check.
 */
export async function shoot(app: ElectronApplication, page: Page, name: string): Promise<void> {
  try {
    // The style stays whether or not a picture is taken, so every step after the first call runs
    // with motion off exactly as it always has.
    await page.addStyleTag({ content: NO_MOTION }).catch(() => undefined)
    // Only when asked or once the spec is failing (`picturesWanted`, audit 2026-12-14 row 9): 14 of
    // these at 750 ms each were taken on every run and no check reads them.
    if (!picturesWanted()) return
    const win = await app.browserWindow(page)
    const b64 = await win.evaluate(async (w) => {
      const b = w.getContentBounds()
      const rect = { x: 0, y: 0, width: b.width, height: b.height }
      w.webContents.invalidate()
      await new Promise((r) => setTimeout(r, 250))
      await w.webContents.capturePage(rect, { stayHidden: true }).catch(() => undefined)
      await new Promise((r) => setTimeout(r, 250))
      w.webContents.invalidate()
      await new Promise((r) => setTimeout(r, 250))
      return (await w.webContents.capturePage(rect, { stayHidden: true })).toPNG().toString('base64')
    })
    mkdirSync(SHOT_DIR, { recursive: true })
    const at = join(SHOT_DIR, `${name}.png`)
    writeFileSync(at, Buffer.from(b64, 'base64'))
    shots.push(at)
    console.log(`shot: ${at}`)
  } catch (err) {
    note(`screenshot ${name} failed: ${String(err)}`)
  }
}

/** Scroll an element to the top of its scroller, so a picture shows it. */
export async function reveal(page: Page, sel: string): Promise<void> {
  await page.evaluate((s) => document.querySelector(s)?.scrollIntoView({ block: 'start' }), sel).catch(() => undefined)
}

/** The names a list of rows carries in `data-spell` / `data-set`, in order. */
export function attrs(page: Page, sel: string, attr: string): Promise<string[]> {
  return page.$$eval(sel, (els, a) => els.map((e) => e.getAttribute(a) ?? ''), attr).catch(() => [])
}

const GEM = '[data-testid="spell-suggest-gem"]'

/** Open or shut one of the screen's folds, and wait for what it holds. */
export async function setFold(page: Page, toggle: string, holds: string, open: boolean): Promise<boolean> {
  const now = (await countOf(page, holds)) > 0
  if (now !== open) await page.click(`[data-testid="${toggle}"]`)
  return (await settle(() => countOf(page, holds), (n) => n > 0 === open, { timeoutMs: 10_000 })) > 0 === open
}

const OPTIONS = '[data-testid="spell-suggest-options-panel"]'

export const VIEW = '[data-testid="spell-lines-view"]'
export const PANEL_SPELL = '[data-testid="spell-panel-spell"]'
/** Room for the three columns. */
export const WIDE = { width: 1440, height: 1000 }

/** The window resized, and the columns with it: they follow the width a moment later. */
export async function sized(app: ElectronApplication, page: Page, size: { width: number; height: number }): Promise<boolean> {
  const ok = await resizeMainWindow(app, page, size)
  const narrow = size.width < WIDE.width ? 1 : 0
  await settle(() => countOf(page, '[data-testid="spell-sets-open-list"]'), (n) => n === narrow, { timeoutMs: 5_000 })
  return ok
}

/** The left list on screen: beside the set, or opened from its button where three columns do not fit. */
export async function openList(page: Page): Promise<void> {
  const list = '[data-testid="spell-sets-panel"]'
  await settle(async () => (await countOf(page, list)) + (await countOf(page, '[data-testid="spell-sets-open-list"]')), (n) => n > 0, { timeoutMs: 15_000 })
  if ((await countOf(page, list)) === 0) await page.click('[data-testid="spell-sets-open-list"]')
  await settle(() => countOf(page, list), (n) => n === 1, { timeoutMs: 5_000 })
}

/** Open one suggested set and wait for its list. */
export async function openKind(page: Page, kind: string): Promise<void> {
  await openList(page)
  await settle(() => countOf(page, `[data-testid="spell-suggest-${kind}"]`), (n) => n === 1, { timeoutMs: 15_000 })
  await page.click(`[data-testid="spell-suggest-${kind}"]`)
  await settle(() => attrs(page, '[data-testid="spell-suggest-list"]', 'data-kind'), (k) => k[0] === kind, { timeoutMs: 15_000 })
  await page.mouse.move(2, 2)
}

/** Open one saved set by its name and wait for its gems. */
export async function openSaved(page: Page, name: string): Promise<void> {
  await openList(page)
  const row = `[data-testid="spell-sets-set"][data-set="${name}"]`
  await settle(() => countOf(page, row), (n) => n === 1, { timeoutMs: 20_000 })
  await page.click(`${row} [data-testid="spell-sets-set-open"]`)
  await settle(() => page.$eval('[data-testid="spell-sets-name"]', (el) => (el as HTMLInputElement).value).catch(() => ''), (v) => v === name, { timeoutMs: 10_000 })
  // What opens under a resting pointer takes no click until the pointer moves, as a player's does on its way.
  await page.mouse.move(2, 2)
}

/** Pick an option of one of the panel's two lists ("Spells of", "From"), by the words it starts with. */
export async function choose(page: Page, testid: string, words: string): Promise<void> {
  await page.locator(`.MuiInputBase-root:has([data-testid="${testid}"]) [role="combobox"]`).click()
  await page.locator('[role="option"]').filter({ hasText: words }).first().click()
  await settle(() => countOf(page, '[role="listbox"]'), (n) => n === 0, { timeoutMs: 5_000 })
}

/**
 * STEP 1: Spells > Spell sets mounts as one screen (owner, 2027-01-01, in place of the tabs Suggested, Saved Set
 * Workbench and Spell Lines): what to start from, the open set, and the spell lines beside it, at one level.
 */
export async function stepLinesTab(app: ElectronApplication, page: Page): Promise<boolean> {
  await page.click('[data-testid="nav-spells"]')
  const tab = await settle(() => countOf(page, '[data-testid="tab-spellLines"]'), (n) => n === 1, { timeoutMs: 15_000 })
  check('1. the Spells area draws a Spell sets tab', tab === 1)
  if (tab !== 1) return false
  const word = await page.$eval('[data-testid="tab-spellLines"]', (el) => el.textContent ?? '').catch(() => '')
  check('1. …labelled "Spell sets" (owner, 2026-11-30)', word.trim() === 'Spell sets', word)
  await page.click('[data-testid="tab-spellLines"]')
  const view = await settle(() => countOf(page, VIEW), (n) => n === 1, { timeoutMs: 15_000 })
  check('1. the Spell sets view mounts', view === 1)
  check('1. …with no tabs inside it', (await countOf(page, `${VIEW} [role="tab"]`)) === 0)
  // Level 50, typed: the log names none, and the suggested set is shared with the panel and the overlay.
  // The classes and level are one line; Change opens their boxes (owner, 2026-12-27).
  await settle(() => countOf(page, '[data-testid="spell-lines-change"]'), (n) => n === 1, { timeoutMs: 20_000 })
  check('1. the classes and level are one line, their boxes shut', await setFold(page, 'spell-lines-change', '[data-testid="spell-lines-level"]', false))
  await setFold(page, 'spell-lines-change', '[data-testid="spell-lines-level"]', true)
  await page.fill('[data-testid="spell-lines-level"]', '20')
  const early = await settle(() => attrs(page, PANEL_SPELL, 'data-spell'), (n) => n.length > 0, { timeoutMs: 20_000 })
  await page.fill('[data-testid="spell-lines-level"]', '50')
  await setFold(page, 'spell-lines-change', '[data-testid="spell-lines-level"]', false)
  const who = await page.$eval('[data-testid="spell-lines-who"]', (el) => el.textContent ?? '').catch(() => '')
  check('1. Change sets the level, and the line says it', who === 'CLR · level 50', who)
  const parts = await settle(() => Promise.all(['spell-sets-panel', 'spell-suggest', 'spell-panel'].map((t) => countOf(page, `[data-testid="${t}"]`))), (n) => n.every((x) => x === 1), { timeoutMs: 20_000 })
  check('1. what to start from, the suggested set and the spells to pick from are on screen together', parts.every((x) => x === 1), parts.join(','))
  check('1. the first visit opens Buffs', (await attrs(page, '[data-testid="spell-suggest-list"]', 'data-kind'))[0] === 'buff')
  const picks = await settle(() => attrs(page, PANEL_SPELL, 'data-spell'), (n) => n.length > 0 && n.join('|') !== early.join('|'), { timeoutMs: 20_000 })
  check('1. the shipped spell lines are beside it for the pinned class, at the level typed', picks.length > 0 && picks.join('|') !== early.join('|'), `${String(early.length)} at 20, ${String(picks.length)} at 50`)
  const next = await page.$$eval('[data-testid="spell-lines-next"]', (els) => els.map((e) => e.textContent ?? '')).catch(() => [])
  check('1. …each with the next spell of its line and its level', next.length > 0 && next.every((t) => /next: .+ at \D*\d/.test(t)), next.slice(0, 2).join(' | '))
  await shoot(app, page, '1-one-screen')
  return picks.length > 0
}

/** Open one suggested set; the gem names, best first. */
async function suggested(page: Page, kind: 'buff' | 'heal' | 'damage'): Promise<string[]> {
  await openKind(page, kind)
  return attrs(page, GEM, 'data-spell')
}

/** STEP 2a: the sets, in order, and three of them each reach a list. Returns the Heals list (Fill puts the same in). */
async function stepChips(page: Page): Promise<string[]> {
  const chips = await page.$$eval('[data-testid="spell-suggest-kinds"] button', (els) =>
    els.map((el) => `${el.getAttribute('data-testid') ?? ''}=${(el.querySelector('p')?.textContent ?? '').trim()}`)
  )
  // Fork #15 (2026-12-02): Permanent sits after Buffs when the classes have a permanent buff of
  // their own; a cleric at 50 has Yaulp, so it shows. A cleric has no lasting pet summon and no
  // pet buff, so no Pet row (it shows for classes that have either). The `damage` kind is the Combat set (owner, 2026-11-30):
  // its id stays, its word is Combat.
  const want = ['spell-suggest-buff=Buffs', 'spell-suggest-permanent=Permanent', 'spell-suggest-heal=Heals', 'spell-suggest-damage=Combat']
  check('2. a cleric\'s Suggested set has exactly Buffs / Permanent / Heals / Combat, in that order', chips.join('|') === want.join('|'), chips.join(', '))
  check('2. …and no Pet for a cleric', (await countOf(page, '[data-testid="spell-suggest-pet"]')) === 0)
  const counts = await page.$$eval('[data-testid="spell-suggest-kinds"] button', (els) => els.map((el) => Number(/\d+$/.exec(el.textContent ?? '')?.[0])))
  const buffs = await suggested(page, 'buff')
  check('2. …each with how many spells it holds', counts.length === want.length && counts[0] === buffs.length, `${counts.join(',')}; ${String(buffs.length)} buffs`)
  check('2. Buffs reaches a list of gems', buffs.length > 0, buffs.slice(0, 3).join(', '))
  const heals = await suggested(page, 'heal')
  check('2. Heals reaches a list of gems', heals.length > 0, heals.slice(0, 3).join(', '))
  return heals
}

/** STEP 2b: the Undead filter changes Cleric 50's combat list, and is off again after. */
async function stepUndead(app: ElectronApplication, page: Page): Promise<void> {
  const plain = await suggested(page, 'damage')
  check('2. Combat reaches a list of gems', plain.length > 0, plain.join(', '))
  const box = '[data-testid="spell-suggest-undead"]'
  const on = '[data-testid="spell-suggest-on-undead"]'
  check('2. Options opens', await setFold(page, 'spell-suggest-options', OPTIONS, true))
  check('2. the Undead filter is there, off by default', (await chipOn(page, box)) === false && (await countOf(page, on)) === 0)
  await page.click(box)
  const undead = await settle(() => attrs(page, GEM, 'data-spell'), (g) => g.join('|') !== plain.join('|'), { timeoutMs: 10_000 })
  check('2. Undead on changes the Cleric 50 combat list', undead.join('|') !== plain.join('|'), `off: ${plain.join(', ')} | on: ${undead.join(', ')}`)
  await reveal(page, '[data-testid="spell-suggest"]')
  await shoot(app, page, '2-suggested-damage-undead')
  await setFold(page, 'spell-suggest-options', OPTIONS, false)
  check('2. with Options shut, a chip still says Undead is on', (await countOf(page, on)) === 1)
  // By keyboard: the chip is a real control.
  await page.focus(on)
  await page.keyboard.press('Enter')
  const back = await settle(() => attrs(page, GEM, 'data-spell'), (g) => g.join('|') === plain.join('|'), { timeoutMs: 10_000 })
  check('2. …and off again puts the plain list back', back.join('|') === plain.join('|'))
}

/** STEP 2c: Show ranks, under Options, writes the setting the overlay shares; off, a chip says so. */
async function stepShowRanks(page: Page): Promise<void> {
  check('2. Copy as text sits with the set\'s name', (await countOf(page, '[data-testid="spell-suggest-copy"]')) === 1)
  await setFold(page, 'spell-suggest-options', OPTIONS, true)
  const box = '[data-testid="spell-suggest-show-ranks"] input'
  check('2. Show ranks is on by default', await page.isChecked(box).catch(() => false))
  // Not Copy as text itself: it would write the owner's clipboard.
  await page.click(box)
  const stored = await settle(
    () => page.evaluate((k) => localStorage.getItem(k), SPELL_SET_OVERLAY_RANKS_KEY),
    (v) => v === 'off',
    { timeoutMs: 5_000 }
  )
  check('2. Show ranks off stores the shared setting (off)', stored === 'off', String(stored))
  // Hide missing (owner, 2026-12-27): no spellbook is exported here, so it hides nothing and says so.
  await page.click('[data-testid="spell-suggest-hide-missing"]')
  const waits = await settle(() => page.$eval('[data-testid="spell-suggest-hide-missing-waits"]', (el) => el.textContent ?? '').catch(() => ''), (t) => t !== '', { timeoutMs: 5_000 })
  check('2. Hide missing with no spellbook read says nothing is hidden', waits.includes('nothing is hidden') && waits.includes('/outputfile spellbook'), waits)
  await setFold(page, 'spell-suggest-options', OPTIONS, false)
  check('2. …a chip says it is on, and a press takes it off', (await countOf(page, '[data-testid="spell-suggest-on-hide-missing"]')) === 1)
  await page.click('[data-testid="spell-suggest-on-hide-missing"]')
  await settle(() => countOf(page, '[data-testid="spell-suggest-hide-missing-waits"]'), (n) => n === 0, { timeoutMs: 5_000 })
  check('2. …and a chip says the ranks are hidden', (await countOf(page, '[data-testid="spell-suggest-on-ranks"]')) === 1)
}

const SWAP = '[data-testid="spell-suggest-swap"]'

/** One swap row as the screen draws it: its kind, the spell that goes and the one that comes in. */
interface SwapSeen {
  kind: string
  out: string
  in: string
}

function swapsSeen(page: Page): Promise<SwapSeen[]> {
  return page
    .$$eval(SWAP, (els) =>
      els.map((e) => ({
        kind: e.getAttribute('data-kind') ?? '',
        out: e.getAttribute('data-out') ?? '',
        in: e.getAttribute('data-in') ?? ''
      }))
    )
    .catch(() => [])
}

/**
 * STEP 2d: the save box and the difference beside the Heals suggestion (owner, 2026-12-01: "Saved to"
 * a set; "include the DIFF from option C"). Save as new set and Overwrite are there, the name
 * prefilled; the closest saved set is Gamma Heals (Minor Healing, Light Healing, Healing: older
 * rungs of the heal line), and the difference is a list of swaps (owner, 2026-12-01: "highlight the
 * spell that's being recommended to change"): one change a row, an older rung to its newer rung
 * first, no spell on two rows. Which set is closest and how rows pair are unit-tested
 * (spellSetStage.test.mts, spellSetSuggest.test.mts, spellSetSwaps.test.mts).
 */
async function stepCompare(app: ElectronApplication, page: Page): Promise<void> {
  await suggested(page, 'heal')
  const box = await settle(() => countOf(page, '[data-testid="spell-suggest-save-new"]'), (n) => n === 1, { timeoutMs: 15_000 })
  check('2. a suggested set can be saved once the file\'s sets are read', box === 1)
  if (box !== 1) return
  const name = await page.$eval('[data-testid="spell-suggest-save-name"]', (el) => (el as HTMLInputElement).value).catch(() => '')
  check('2. …its name prefilled from the classes and kind', name === 'CL:Heal', name)
  check('2. …with Save as new set and Overwrite', (await countOf(page, '[data-testid="spell-suggest-save-new"]')) === 1 && (await countOf(page, '[data-testid="spell-suggest-overwrite"]')) === 1)
  // Owner, 2026-12-27: the name is editable before saving, in a box that shows a full default name.
  await page.fill('[data-testid="spell-suggest-save-name"]', 'WR/MK/SH:Combat')
  const fits = await page.$eval('[data-testid="spell-suggest-save-name"]', (el) => el.scrollWidth <= el.clientWidth && (el as HTMLInputElement).value === 'WR/MK/SH:Combat').catch(() => false)
  check('2. …the name can be typed, and a full 15-character one shows whole', fits)
  await page.fill('[data-testid="spell-suggest-save-name"]', 'CL:Heal')
  const label = await settle(() => page.$eval('[data-testid="spell-suggest-fold-changes"]', (el) => el.textContent ?? '').catch(() => ''), (s) => s !== '', { timeoutMs: 15_000 })
  check('2. a fold over the list counts the changes to the closest saved set', /^Compare with Gamma Heals \(\d+ different\)$/.test(label), label)
  check('2. …shut at first', (await countOf(page, '[data-testid="spell-suggest-compare"]')) === 0)
  // By keyboard, and the focus stays on the fold.
  await page.focus('[data-testid="spell-suggest-fold-changes"]')
  await page.keyboard.press('Enter')
  await settle(() => countOf(page, '[data-testid="spell-suggest-compare"]'), (n) => n === 1, { timeoutMs: 5_000 })
  const focus = await page.evaluate(() => `${document.activeElement?.getAttribute('data-testid') ?? ''} ${document.activeElement?.getAttribute('aria-expanded') ?? ''}`)
  check('2. …Enter opens it and the focus stays on it', focus === 'spell-suggest-fold-changes true', focus)
  const shown = await settle(
    () => page.$eval('[data-testid="spell-suggest-compare"] [role="combobox"]', (el) => el.textContent ?? '').catch(() => ''),
    (t) => t !== '',
    { timeoutMs: 15_000 }
  )
  check('2. the closest saved set is picked by default (Gamma Heals, on its older rungs)', shown.startsWith('Gamma Heals'), shown)
  const rows = await settle(() => swapsSeen(page), (r) => r.length > 0, { timeoutMs: 10_000 })
  const brief = rows.map((r) => `${r.kind}:${r.out}|${r.in}`).join('; ')
  check('2. the difference is a list of changes (upgrade, swap, add or drop)', rows.length > 0 && rows.every((r) => ['upgrade', 'swap', 'add', 'drop'].includes(r.kind)), brief)
  const gamma = FIXTURE_SETS[2].gems.length
  const outs = rows.map((r) => r.out).filter((s) => s !== '')
  check('2. …each of the saved set\'s spells at most once', new Set(outs).size === outs.length && outs.length <= gamma, outs.join(', '))
  const named = [...outs, ...rows.map((r) => r.in).filter((s) => s !== '')]
  check('2. …and no spell on two rows', new Set(named).size === named.length, brief)
  check('2. an older rung of the heal line is listed first, as an upgrade to its newer rung', rows[0]?.kind === 'upgrade' && rows[0].in !== '', brief)
  check('2. …and the fold counted those rows', label.endsWith(`(${String(rows.length)} different)`), label)
  // The spell that goes has its icon and its card, like the one that comes in (owner, 2026-12-27).
  const out = page.locator(`${SWAP}[data-kind="upgrade"] [data-testid="spell-suggest-swap-out"]`).first()
  await out.hover()
  const card = await settle(() => countOf(page, '[role="tooltip"]'), (n) => n > 0, { timeoutMs: 5_000 })
  check('2. …the spell that goes opens its card on hover', card > 0)
  await page.mouse.move(0, 0)
  const gain = await page.$eval(`${SWAP}[data-kind="upgrade"] [data-testid="spell-suggest-swap-gain"]`, (el) => el.textContent ?? '').catch(() => '')
  check('2. …and an upgrade says what it is for', gain !== '', gain)
  check('2. one-click "Overwrite Gamma Heals" is offered', (await page.$eval('[data-testid="spell-suggest-closest-overwrite"]', (el) => el.textContent ?? '').catch(() => '')).includes('Gamma Heals'))
  await reveal(page, '[data-testid="spell-suggest"]')
  await shoot(app, page, '2-suggested-save-diff')
  await setFold(page, 'spell-suggest-fold-changes', '[data-testid="spell-suggest-compare"]', false)
}

/**
 * STEP 2e: what the Loadout tab had, on the suggested set (owner, 2026-11-30: "loadout and spell set
 * should be combined into 1"). Buffs: the totals panel beside the list and the stacking line;
 * Combat: a gem's figures; Simulate upgrade on both. Pictures: merged-buffs, merged-combat.
 */
async function stepMerged(app: ElectronApplication, page: Page): Promise<void> {
  await suggested(page, 'buff')
  const panel = await settle(() => countOf(page, '[data-testid="buff-stats"]'), (n) => n === 1, { timeoutMs: 10_000 })
  check('2. Buffs: the "From your buffs" totals are open under the list', panel === 1, `${String(panel)} panels`)
  const rows = await countOf(page, '[data-testid="buff-stat-row"]')
  check('2. …and add up at least one stat', rows > 0, `${String(rows)} rows`)
  check('2. …on a fold that shuts and opens', (await setFold(page, 'spell-suggest-totals', '[data-testid="buff-stats"]', false)) && (await setFold(page, 'spell-suggest-totals', '[data-testid="buff-stats"]', true)))
  check('2. Buffs: the stacking line says how sure it is', (await countOf(page, '[data-testid="spell-suggest-certainty"]')) === 1)
  await setFold(page, 'spell-suggest-options', OPTIONS, true)
  check('2. Buffs: Simulate upgrade is there', (await countOf(page, '[data-testid="spell-suggest-tier"]')) === 1)
  const zero = await page.$eval('[data-testid="spell-suggest-tier-label"]', (el) => el.textContent ?? '').catch(() => '')
  check('2. …and at 0 it says "your ranks", not "base ranks"', zero === 'your ranks', zero)
  check('2. Buffs: the group strip is there', (await countOf(page, '[data-testid="loadout-party"]')) === 1)
  await setFold(page, 'spell-suggest-options', OPTIONS, false)
  await reveal(page, '[data-testid="spell-suggest"]')
  await shoot(app, page, 'merged-buffs')
  await suggested(page, 'damage')
  const figures = await settle(
    () => page.$$eval('[data-testid="spell-suggest-figures"]', (els) => els.map((e) => e.textContent ?? '')).catch(() => [] as string[]),
    (t) => t.length > 0,
    { timeoutMs: 10_000 }
  )
  check('2. Combat: a gem shows its figures (dmg · dps · mana)', figures.some((t) => /\d+ dmg · \d+ dps · \d+ mana/.test(t)), figures.slice(0, 2).join(' | '))
  const gems = await countOf(page, GEM)
  check('2. every row shows its spell level (owner, 2026-12-27)', (await countOf(page, `${GEM} [data-testid="spell-suggest-level"]`)) === gems && gems > 0, `${String(gems)} rows`)
  await page.locator('[data-testid="spell-suggest-details-toggle"]').first().click()
  const detail = await settle(() => page.$eval('[data-testid="spell-suggest-details"]', (el) => el.textContent ?? '').catch(() => ''), (s) => s !== '', { timeoutMs: 5_000 })
  check('2. a row opens on its spell line, next rank and where to get it', ['Spell line', 'Next rank', 'Where to get it'].every((w) => detail.includes(w)), detail)
  await page.locator('[data-testid="spell-suggest-details-toggle"]').first().click()
  check('2. Combat: no totals under a cast set', (await countOf(page, '[data-testid="buff-stats"]')) === 0)
  await reveal(page, '[data-testid="spell-suggest"]')
  await shoot(app, page, 'merged-combat')
  for (const width of [900, 1100, 1280]) {
    await sized(app, page, { width, height: 1000 })
    await expectNoBrokenWords(page, VIEW, `the suggested set at ${String(width)} px`)
    await expectNoSidewaysScroll(page, [VIEW, '[data-testid="spell-suggest"]', '[data-testid="spell-panel"]'], `the suggested set at ${String(width)} px`)
    await shoot(app, page, `2-suggested-${String(width)}`)
  }
  await sized(app, page, WIDE)
}

/** STEP 2: the Suggested set. Returns the Heals names for the spell table Fill will read. */
export async function stepSuggested(app: ElectronApplication, page: Page): Promise<string[]> {
  const mounted = await settle(() => countOf(page, '[data-testid="spell-suggest"]'), (n) => n === 1, { timeoutMs: 15_000 })
  check('2. the Suggested set mounts', mounted === 1)
  if (mounted !== 1) return []
  const heals = await stepChips(page)
  await reveal(page, '[data-testid="spell-lines-view"]')
  await shoot(app, page, '2-suggested-heals')
  await stepUndead(app, page)
  await stepShowRanks(page)
  await stepCompare(app, page)
  await stepMerged(app, page)
  return heals
}

const CELL = '[data-testid="spell-panel-cell"]'

/** The open spell card for one name: '' when none is open, else its note line ('-' with no note). */
function cardNote(page: Page, name: string): Promise<string> {
  return page
    .evaluate((n) => {
      const card = [...document.querySelectorAll('[data-testid="spell-hover-card"]')].find((e) => e.getAttribute('data-spell') === n)
      if (card === undefined) return ''
      return card.querySelector('[data-testid="spell-card-note"]')?.textContent ?? '-'
    }, name)
    .catch(() => '')
}

/** Hover the panel's cell at `at`; the card's note for its spell once it opens. */
async function hoverCell(page: Page, at: number, name: string): Promise<string> {
  await page.mouse.move(1, 1)
  await settle(() => countOf(page, '[data-testid="spell-hover-card"]'), (n) => n === 0, { timeoutMs: 3_000 })
  await page.locator(CELL).nth(at).hover()
  return settle(() => cardNote(page, name), (t) => t !== '', { timeoutMs: 5_000 })
}

/** The panel's spells: names in order, and which buttons are greyed (disabled). */
async function panelNow(page: Page): Promise<{ names: string[]; off: boolean[] }> {
  const names = await attrs(page, CELL, 'data-spell')
  const off = await page.$$eval(PANEL_SPELL, (els) => els.map((e) => (e as HTMLButtonElement).disabled)).catch(() => [])
  return { names, off }
}

/**
 * STEP 3, the panel's spell card (fork #13, 2026-12-05: the reporter asked for the gems' hover on the spells to
 * pick from too): a greyed spell (Buffs: not in the fixture's spell file; a disabled button, so the card
 * hangs on its wrapper) and a usable one (Heals, whose names the spec wrote into the file) each open the
 * app's spell card, no button keeps a native `title`, and a click on a filled gem's name picks
 * the gem rather than opening the spell page (`link={false}`). The panel is left on the spell lines.
 */
async function stepPanelCard(page: Page): Promise<void> {
  const buffs = await settle(() => panelNow(page), (p) => p.off.includes(true), { timeoutMs: 10_000 })
  const titles = await countOf(page, `${PANEL_SPELL}[title]`)
  check('3. no spell to pick keeps a native title (the card is the one tip)', titles === 0, `${String(titles)} with a title`)
  const grey = buffs.off.indexOf(true)
  if (grey >= 0) {
    const said = await hoverCell(page, grey, buffs.names[grey] ?? '')
    check('3. hovering a greyed spell opens the spell card, saying why', said === 'Not in your EverQuest spell file', `${buffs.names[grey] ?? ''}: ${said}`)
  } else note('3. no greyed spell to hover')
  await page.mouse.move(1, 1)
  await choose(page, 'spell-panel-source', 'Suggested Heals')
  const heals = await settle(() => panelNow(page), (p) => p.off.includes(false), { timeoutMs: 10_000 })
  const on = heals.off.indexOf(false)
  if (on >= 0) {
    const said = await hoverCell(page, on, heals.names[on] ?? '')
    check('3. …and a usable one (Heals) opens it too, with no note', said === '-', `${heals.names[on] ?? ''}: ${said}`)
  } else check('3. the suggested Heals have a usable spell to hover', false, heals.names.join(', '))
  await page.mouse.move(1, 1)
  await choose(page, 'spell-panel-source', 'Spell lines')
  await page.locator('[data-testid="spell-sets-slot"][data-gem="1"]').getByText('Center', { exact: true }).click()
  const picked = await settle(() => attrs(page, '[data-testid="spell-sets-slot"][data-selected="1"]', 'data-gem'), (g) => g[0] === '1', { timeoutMs: 5_000 })
  const spellPages = await countOf(page, '[data-testid="spell-page"]')
  check('3. a click on a filled gem\'s name picks that gem, no spell page', picked[0] === '1' && spellPages === 0, `picked ${picked.join(',')}, spell page ${String(spellPages)}`)
}

/** A narrow window with the side menu open: the set's name is readable and its buttons are there. */
async function stepSavedWidths(app: ElectronApplication, page: Page): Promise<void> {
  for (const width of [900, 1000, 1100, 1280]) {
    const fitted = await sized(app, page, { width, height: 1000 })
    const room = await page.$eval('[data-testid="spell-sets-name"]', (el) => el.clientWidth)
    check(`3. at ${String(width)} px the set name box has room for a full name`, fitted && room >= 120, `${String(room)} px`)
    await expectShownWhole(page, '[data-testid="spell-sets-name"], [data-testid="spell-sets-duplicate"], [data-testid="spell-sets-delete"]', `a saved set at ${String(width)} px`)
    await expectNoBrokenWords(page, VIEW, `a saved set at ${String(width)} px`)
    await expectNoSidewaysScroll(page, [VIEW, '[data-testid="spell-sets-slots-panel"]', '[data-testid="spell-panel"]'], `a saved set at ${String(width)} px`)
    await shoot(app, page, `3-saved-${String(width)}`)
  }
  await sized(app, page, WIDE)
}

/** STEP 3: the character file's saved sets: listed, the first one's gems, the Save Set line, Copies with Back up sets. */
export async function stepSavedSets(app: ElectronApplication, page: Page): Promise<boolean> {
  // What the sets hold is read again when a saved set is opened from a suggested one: the spec changed the spell file.
  await openSaved(page, FIXTURE_SETS[0].name)
  const want = FIXTURE_SETS.map((s) => s.name)
  const listed = await settle(() => attrs(page, '[data-testid="spell-sets-set"]', 'data-set'), (n) => n.length === want.length, { timeoutMs: 20_000 })
  check('3. the character file\'s sets are listed, in the file\'s order', listed.join('|') === want.join('|'), listed.join('|'))
  const gems = await settle(() => attrs(page, '[data-testid="spell-sets-slot"]', 'data-spell'), (g) => g.includes('Courage'), { timeoutMs: 10_000 })
  check('3. …the first set is open, its 14 gems with names from the player\'s spells_us.txt', gems.length === 14 && gems.includes('Courage'), gems.join(', '))
  check('3. there is no Edit sets step any more (owner, 2026-12-01)', (await countOf(page, '[data-testid="spell-sets-edit"]')) === 0)
  const status = await page.$eval('[data-testid="spell-sets-status"]', (el) => el.textContent ?? '').catch(() => '')
  check('3. the bar says the sets match the game file', status === 'All sets match the game file.', status)
  await choose(page, 'spell-panel-source', 'Suggested Buffs')
  const offered = await settle(() => countOf(page, PANEL_SPELL), (n) => n > 0, { timeoutMs: 20_000 })
  check('3. the panel offers the suggested Buffs for Cleric 50', offered > 0, `${String(offered)} spells`)
  if (offered > 0) await stepPanelCard(page)
  const line = await page.$eval('[data-testid="spell-sets-save-confirm"]', (el) => el.textContent ?? '').catch(() => '')
  check('3. the grey line names Options > Automations > "Save Set"', line.includes('Options > Automations > "Save Set"'), line)
  await shoot(app, page, '3-saved')
  await stepSavedWidths(app, page)
  await page.click('[data-testid="spell-sets-copies"]')
  await settle(() => countOf(page, '[data-testid="spell-sets-copies-dialog"]'), (n) => n === 1, { timeoutMs: 5_000 })
  await page.click('[data-testid="spell-sets-backup-now"]')
  const said = await settle(() => page.$eval('[data-testid="spell-sets-backup-said"]', (el) => el.textContent ?? '').catch(() => ''), (t) => t !== '', { timeoutMs: 10_000 })
  check('3. Copies: Back up sets answers', said !== '', said)
  const rows = await settle(() => countOf(page, '[data-testid="spell-sets-backup"]'), (n) => n > 0, { timeoutMs: 10_000 })
  check('3. …and the dialog lists a copy', rows > 0, `${String(rows)} rows`)
  await shoot(app, page, '3-saved-sets-copies')
  await page.click('[data-testid="spell-sets-copies-close"]')
  await settle(() => countOf(page, '[data-testid="spell-sets-copies-dialog"]'), (n) => n === 0, { timeoutMs: 5_000 })
  return listed.length === want.length
}

/**
 * STEP 7: the Buffs tab's pointer (fork #19; owner, 2026-12-04: "yes put that pointer on there to
 * redirect them"), a chip in the header row since 2026-12-05 (owner: "more obvious, maybe put it as a
 * chip"). The screen is left on a saved set, and on another kind before it, so the chip has to set both.
 */
export async function stepBuffsPointer(page: Page): Promise<void> {
  await page.click('[data-testid="nav-spells"]')
  await page.click('[data-testid="tab-spellLines"]')
  await settle(() => countOf(page, '[data-testid="spell-lines-view"]'), (n) => n === 1, { timeoutMs: 15_000 })
  await suggested(page, 'heal')
  await openSaved(page, FIXTURE_SETS[0].name)
  await page.click('[data-testid="nav-buffs"]')
  const chip = await settle(
    () =>
      page
        .$eval('[data-testid="buffs-spellsets-link"]', (el) => ({
          text: el.textContent ?? '',
          chip: el.classList.contains('MuiChip-clickable'),
          // In the header row, beside the "N active · N tracked" chip.
          header: Array.from(el.parentElement?.children ?? []).some((s) => / active · \d+ tracked$/.test(s.textContent ?? ''))
        }))
        .catch(() => ({ text: '', chip: false, header: false })),
    (c) => c.text !== '',
    { timeoutMs: 15_000 }
  )
  check('7. the Buffs tab points to the buff stacking set with a chip in its header row', chip.text === 'Best buffs for your class and level' && chip.chip && chip.header, JSON.stringify(chip))
  await page.click('[data-testid="buffs-spellsets-link"]')
  const view = await settle(() => countOf(page, '[data-testid="spell-suggest"]'), (n) => n === 1, { timeoutMs: 15_000 })
  check('7. …the chip opens Spells > Spell sets on a suggested set', view === 1 && (await countOf(page, '[data-testid="spell-lines-view"]')) === 1)
  await openList(page)
  const on = (await page.getAttribute('[data-testid="spell-suggest-buff"]', 'aria-pressed')) === 'true'
  const kinds = await settle(() => attrs(page, '[data-testid="spell-suggest-list"]', 'data-kind'), (k) => k[0] === 'buff', { timeoutMs: 15_000 })
  check('7. …with Buffs picked and its list drawn', on === true && kinds[0] === 'buff', `Buffs pressed: ${String(on)}, list: ${kinds.join(',')}`)
}
