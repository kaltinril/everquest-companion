/**
 * CLEAR ALL SPELL SETS (fork #64): the button over the list of saved sets, its two questions, the files on disk
 * after, and a copy put back from Copies. Four character files of three characters in a staged, throwaway install.
 *
 *   1. Nothing is ticked to begin with; Enter on a question is Cancel; the wrong words do nothing; Enter in the box does nothing.
 *   2. One character: its name is asked for, and only its file is cleared.
 *   3. All characters: the phrase is asked for; every file is emptied, the other sections as they were.
 *   4. Copies > Restore this copy puts a cleared file back byte for byte.
 *   5. A file with unsent changes cannot be ticked.
 *
 * The refusals and failures are tests/spellSetsClear.test.mts. The "is the game running" check is real: with EverQuest
 * open on this PC the clear is refused and steps 2 to 4 fail (spell-sets.e2e.mts says the same).
 *
 * Run: `npm run test:e2e -- spell-sets-clear`. Pictures: EQ_E2E_SHOT_DIR.
 */
import { readFileSync } from 'node:fs'
import type { ElectronApplication, Page } from 'playwright-core'
import { buildIfStale, check, countOf, dumpArtifacts, failures, note, reportRun, settle } from './appHarness.mjs'
import { mainWindow, resizeMainWindow } from './appWindow.mjs'
import { expectNoBrokenWords } from './layoutGuards.mjs'
import { launchOnFixture, stageFixture } from './logFixture.mjs'
import { expectNoSidewaysScroll } from './pageGuards.mjs'
import { AFTER_SECTION, BEFORE_SECTION, CHAR_FILE, readSlots, writeCharacterFile, writeSpellTable } from './spellSetsFixture.mjs'
import { attrs, choose, openList, openSaved, shoot, shots } from './spellSetsSteps.mjs'
import { guardFolder } from './spellSetsWriteSteps.mjs'

const ALDOR = 'Aldor_freeport_LO1.ini'
const BRINA = 'Brinathewanderer_freeport_LO1.ini'
const SECOND = 'Primitive_freeport_LO2.ini'
/** In the picker's order. */
const FILES = [ALDOR, BRINA, CHAR_FILE, SECOND]

const id = (name: string): string => `[data-testid="spell-sets-clear-${name}"]`

type Staged = ReadonlyMap<string, { path: string; bytes: Buffer }>

const textOf = (staged: Staged, file: string): string => readFileSync(staged.get(file)?.path ?? '', 'latin1')
const untouched = (staged: Staged, files: readonly string[]): boolean => files.every((f) => textOf(staged, f) === staged.get(f)?.bytes.toString('latin1'))

function emptied(staged: Staged, file: string): boolean {
  const text = textOf(staged, file)
  const slots = readSlots(text)
  return slots.inuse.size === 60 && [...slots.inuse.values()].every((v) => v === '0') && slots.names.size === 0 && text.startsWith(`${BEFORE_SECTION}[SpellLoadouts]`) && text.endsWith(AFTER_SECTION)
}

const step = (page: Page): Promise<string> => page.$eval(id('dialog'), (el) => el.getAttribute('data-step') ?? '').catch(() => 'shut')
const toStep = async (page: Page, want: string): Promise<boolean> => (await settle(() => step(page), (s) => s === want, { timeoutMs: 15_000 })) === want
const focused = (page: Page): Promise<string> => page.evaluate(() => document.activeElement?.getAttribute('data-testid') ?? '')
const text = (page: Page, sel: string): Promise<string> => page.$eval(sel, (el) => el.textContent ?? '').catch(() => '')

async function open(page: Page): Promise<void> {
  await openList(page)
  await page.click(id('open'))
  await toStep(page, 'pick')
}

/** STEP 1. */
async function stepCareful(app: ElectronApplication, page: Page, staged: Staged): Promise<void> {
  await open(page)
  const ticked = await page.$$eval(`${id('dialog')} input:checked`, (els) => els.length)
  check('1. nothing is ticked to begin with, and Next waits for a tick', ticked === 0 && !(await page.isEnabled(id('next'))), String(ticked))
  check('1. every character is listed', (await attrs(page, id('character'), 'data-character')).join('|') === 'Aldor|Brinathewanderer|Primitive')
  await shoot(app, page, 'clear-1-pick')
  await page.click(id('all'))
  await page.click(id('next'))
  check('1. Next asks the first question', await toStep(page, 'review'))
  const named = await attrs(page, id('review'), 'data-file')
  check('1. …naming every file', named.join('|') === FILES.join('|'), named.join('|'))
  const first = await settle(() => focused(page), (f) => f === 'spell-sets-clear-cancel', { timeoutMs: 5_000 })
  check('1. …with Cancel focused', first === 'spell-sets-clear-cancel', first)
  await shoot(app, page, 'clear-2-first-question')
  await page.keyboard.press('Enter')
  check('1. Enter there is Cancel', await toStep(page, 'shut'))

  await open(page)
  await page.click(id('all'))
  await page.click(id('next'))
  await toStep(page, 'review')
  await page.click(id('continue'))
  check('1. Continue asks the second question', await toStep(page, 'type'))
  const second = await settle(() => focused(page), (f) => f === 'spell-sets-clear-cancel', { timeoutMs: 5_000 })
  check('1. …with Cancel focused again', second === 'spell-sets-clear-cancel', second)
  check('1. …and its button off until the words are typed', !(await page.isEnabled(id('confirm'))))
  await page.fill(id('typed'), 'clear')
  check('1. part of the words is not enough', !(await page.isEnabled(id('confirm'))))
  await page.fill(id('typed'), await text(page, id('phrase')))
  check('1. the words shown turn the button on', await settle(() => page.isEnabled(id('confirm')), (on) => on, { timeoutMs: 5_000 }))
  await shoot(app, page, 'clear-3-second-question')
  await page.press(id('typed'), 'Enter')
  await new Promise((r) => setTimeout(r, 500))
  check('1. Enter in the box does nothing', (await step(page)) === 'type')
  await page.click(id('cancel'))
  await toStep(page, 'shut')
  check('1. no file was touched', untouched(staged, FILES))
}

/** Both questions answered; true when main says it was done. */
async function clearNow(page: Page, tick: string, label: string): Promise<boolean> {
  await open(page)
  await page.click(tick)
  await page.click(id('next'))
  await toStep(page, 'review')
  await page.click(id('continue'))
  await toStep(page, 'type')
  const phrase = await text(page, id('phrase'))
  note(`${label}: asked to type "${phrase}"`)
  await page.fill(id('typed'), phrase)
  await settle(() => page.isEnabled(id('confirm')), (on) => on, { timeoutMs: 5_000 })
  await page.click(id('confirm'))
  const done = await toStep(page, 'done')
  const reason = await page.$eval(id('result'), (el) => el.getAttribute('data-reason') ?? '').catch(() => 'no answer')
  check(`${label}: cleared, not refused`, done && reason === '', `${reason} ${await text(page, id('result'))}`)
  return done && reason === ''
}

/** STEPS 2 and 3. */
async function stepClear(app: ElectronApplication, page: Page, staged: Staged): Promise<boolean> {
  const one = await clearNow(page, `${id('character')}[data-character="Aldor"] ${id('character-tick')}`, '2. one character')
  check('2. only that file is emptied', emptied(staged, ALDOR) && untouched(staged, [BRINA, CHAR_FILE, SECOND]))
  await page.click(id('cancel'))
  await toStep(page, 'shut')
  if (!one) return false
  const all = await clearNow(page, id('all'), '3. all characters')
  await shoot(app, page, 'clear-4-done')
  check('3. every file is emptied, the sections before and after as they were', FILES.every((f) => emptied(staged, f)))
  await page.click(id('cancel'))
  await toStep(page, 'shut')
  const left = await settle(() => countOf(page, '[data-testid="spell-sets-set"]'), (n) => n === 0, { timeoutMs: 15_000 })
  check('3. the screen reads the files again: no set left', left === 0, String(left))
  await shoot(app, page, 'clear-5-after')
  return all
}

/** STEP 4: the words in the dialog say where Copies is; this does it. */
async function stepPutBack(page: Page, staged: Staged): Promise<void> {
  await page.click('[data-testid="spell-sets-copies"]')
  const row = '[data-testid="spell-sets-backup"][data-copy*="companion-original"]'
  const found = await settle(() => countOf(page, row), (n) => n === 1, { timeoutMs: 10_000 })
  check('4. Copies lists the copy of a cleared file', found === 1)
  if (found !== 1) return
  // A copy is named by the second: see spellSetsWriteSteps.mts, stepRestore.
  await new Promise((r) => setTimeout(r, 1_100))
  await page.click(`${row} [data-testid="spell-sets-restore"]`)
  await settle(() => countOf(page, '[data-testid="spell-sets-restore-dialog"]'), (n) => n === 1, { timeoutMs: 5_000 })
  await page.click('[data-testid="spell-sets-restore-confirm"]')
  const back = await settle(() => Promise.resolve(untouched(staged, [CHAR_FILE])), (ok) => ok, { timeoutMs: 20_000 })
  check('4. Restore this copy puts the file back byte for byte', back, await text(page, '[data-testid="spell-sets-restore-refused"]'))
  await page.click('[data-testid="spell-sets-copies-close"]')
  await settle(() => countOf(page, '[data-testid="spell-sets-copies-dialog"]'), (n) => n === 0, { timeoutMs: 5_000 })
}

/** STEP 5, and the dialog at 900 px. */
async function stepUnsentAndNarrow(app: ElectronApplication, page: Page): Promise<void> {
  await openSaved(page, 'Alpha Buffs')
  await page.fill('[data-testid="spell-sets-name"]', 'Mine')
  await settle(() => text(page, '[data-testid="spell-sets-status"]'), (t) => t.startsWith('1 unsent'), { timeoutMs: 5_000 })
  await open(page)
  check('5. a file with unsent changes cannot be ticked', await page.isDisabled(id(`file-${CHAR_FILE}`)))
  await page.click(id('cancel'))
  await toStep(page, 'shut')
  await choose(page, 'spell-sets-file', 'Aldor')
  const other = await settle(() => text(page, '[data-testid="spell-sets-other-files"]'), (t) => t !== '', { timeoutMs: 5_000 })
  check('5. with another character\'s file shown, the bar says where the unsent change is', other.includes('Primitive, loadout 1'), other)
  await page.click('[data-testid="spell-sets-other-files"] button')
  check('5. …and a click there goes back to it', (await settle(() => page.$eval('[data-testid="spell-sets-name"]', (el) => (el as HTMLInputElement).value).catch(() => ''), (v) => v === 'Mine', { timeoutMs: 10_000 })) === 'Mine')
  await page.click('[data-testid="spell-sets-undo-all"]')
  check('5. the window goes to 900 px', await resizeMainWindow(app, page, { width: 900, height: 600 }))
  // The list folds behind its button a frame later; a click before that lands on a list that is going.
  await settle(() => countOf(page, '[data-testid="spell-sets-open-list"]'), (n) => n === 1, { timeoutMs: 5_000 })
  await shoot(app, page, 'clear-6-button-900')
  await open(page)
  await expectNoBrokenWords(page, id('dialog'), 'the picker at 900 px')
  await shoot(app, page, 'clear-7-pick-900')
  await page.click(id('all'))
  await page.click(id('next'))
  await toStep(page, 'review')
  await expectNoBrokenWords(page, id('dialog'), 'the first question at 900 px')
  await shoot(app, page, 'clear-8-first-question-900')
  await page.click(id('continue'))
  await toStep(page, 'type')
  await expectNoBrokenWords(page, id('dialog'), 'the second question at 900 px')
  await expectNoSidewaysScroll(page, [id('dialog')], 'the clear dialog at 900 px')
  await shoot(app, page, 'clear-9-second-question-900')
  await page.click(id('cancel'))
}

async function main(): Promise<void> {
  buildIfStale()
  const install = stageFixture('e2e-planner.log')
  const staged: Staged = new Map(FILES.map((f) => [f, writeCharacterFile(install.installDir, f)]))
  writeSpellTable(install.installDir)
  const { app, close } = await launchOnFixture(install)
  let page: Page | null = null
  const errors: string[] = []
  try {
    page = await mainWindow(app)
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text())
    })
    page.on('pageerror', (e) => errors.push(String(e)))
    await page.waitForSelector('[data-testid="nav-overview"]', { timeout: 60_000 })
    await resizeMainWindow(app, page, { width: 1400, height: 900 })
    await page.click('[data-testid="nav-spells"]')
    await page.click('[data-testid="tab-spellLines"]')
    await settle(() => countOf(page as Page, '[data-testid="spell-sets-set"]'), (n) => n > 0, { timeoutMs: 20_000 })
    if (await guardFolder(app, page, install.installDir, FILES)) {
      await stepCareful(app, page, staged)
      if (await stepClear(app, page, staged)) {
        await stepPutBack(page, staged)
        await stepUnsentAndNarrow(app, page)
      }
    }
    check('no renderer console errors', errors.length === 0, errors.slice(0, 3).join(' | '))
  } catch (err) {
    check('the spec ran to completion', false, String(err))
  } finally {
    if (page !== null && failures.length > 0) await dumpArtifacts(page, 'spell-sets-clear-FAIL')
    await close()
    await install.dispose()
  }
  if (shots.length > 0) console.log(`shots:\n${shots.join('\n')}`)
  reportRun()
}

main().catch((err: unknown) => {
  console.error('e2e: harness error -', err)
  process.exitCode = 1
})
