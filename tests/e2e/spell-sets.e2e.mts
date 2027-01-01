/**
 * SPELL SETS ON SCREEN (fork #13, fork #64): Spells > Spell sets, one screen with what to start from, the open set
 * and the spells to pick from; the saved sets' copies, their staged edits and "Send to game" (beta), "Restore this
 * copy", and the Spell set (beta) overlay — one launch against a staged install that holds a character file with
 * a `[SpellLoadouts]` section and an invented `spells_us.txt` (spellSetsFixture.mts).
 *
 *   1. Spells > Spell sets mounts as one screen, no tabs in it, the spell lines beside the suggested Buffs.
 *   2. The suggested sets: a cleric has Buffs / Permanent / Heals / Combat in that order, no Pet;
 *      Buffs, Heals and Combat each reach a list; the Undead box changes
 *      Cleric 50's combat list, a chip saying so while Options is shut; Show ranks stores the shared
 *      setting; the name (prefilled, typed), Save as new set, Overwrite, and the closest saved set's difference
 *      (Gamma Heals against the Heals list: what would go, come in, or be upgraded);
 *      what the Loadout tab had (folded in 2026-11-30): the totals and stacking line with
 *      Buffs, the group strip, Simulate upgrade, a Combat gem's figures.
 *      Your own spell in a gem (fork #57, fork #64): for this set only, or "Always suggest it"; Undo; moved by keyboard and
 *      drag, emptied, Back to suggested; Exclude, the next best in its place, Put back; the
 *      "Next motes" fold, its table and its link to Upgrades; the missing spells.
 *   3. The saved sets: the file's sets listed, the first set's gems with names, the bar, the spells to pick
 *      from: one (usable and greyed) opens the spell card, no native title; a click on
 *      a filled gem's name picks the gem; the Save Set line; Copies: Back up sets lists a copy.
 *      Whose spells (fork #44), the search, the keyboard, several sets ticked, a spell's page and back (spellSetsPanelSteps.mts).
 *   4. A saved set: rename, click a gem then a spell (it lands, the pick
 *      moves on, Undo takes it back), delete a set in the middle, Save as new set on the suggested Heals,
 *      Send to game and confirm; the file on disk read back by this spec (slots 1..n, names, CRLF,
 *      the long game-written name kept, the other sections unchanged).
 *   5. Copies > Restore this copy on the first copy: the file is the original again.
 *      Then from a suggested set (fork #64): rearranged and saved, it opens beside the edits staged elsewhere; its name, its
 *      classes, Undo, an Overwrite and a send; a saved set against a suggested one, line by line (spellSetsEditSteps.mts).
 *   6. The Spell set overlay opens and its footer's Rank button is the tab's Show ranks setting; a change for
 *      one set only is not told to it, a standing pick is.
 *   7. The Buffs tab's pointer chip (header row) opens Spells > Spell sets on the suggested Buffs.
 *   8. Picks stored by the three tabs (until 0.1.93) still open; the next motes of a Warrior / Shaman / Monk at 55.
 *   9. Warrior / Shaman / Monk 55: the pet summon is under Combat's "left out" and first in the Pet set; a Shaman at 32
 *      has a Pet set of the summon alone.
 *  10. A picked trio ends when the log names another loadout.
 *  11. A Rogue's poisons are named under the Permanent gems and can be put in none, in a suggested or a saved set.
 *
 * THE GAME CHECK IS REAL: the send and the restore ask main's own process scan (macros/gameRunning.ts)
 * whether EverQuest runs; there is no test seam. With the game open on this PC they refuse, and
 * steps 4 and 5 fail saying "refused" — run the spec with the game closed.
 *
 * Wiring only; the values are unit-tested (spellSetsSteps.mts header). Pictures go to
 * EQ_E2E_SHOT_DIR when set, else this run's artifacts folder.
 *
 * Run: `npm run test:e2e -- spell-sets` (Node 24, ELECTRON_RUN_AS_NODE unset).
 */
import type { Page } from 'playwright-core'
import { buildIfStale, check, dumpArtifacts, failures, note, reportRun } from './appHarness.mjs'
import { mainWindow, resizeMainWindow } from './appWindow.mjs'
import { launchOnFixture, stageFixture } from './logFixture.mjs'
import { writeCharacterFile, writeSpellTable } from './spellSetsFixture.mjs'
import { shots, stepBuffsPointer, stepLinesTab, stepSavedSets, stepSuggested, WIDE } from './spellSetsSteps.mjs'
import { stepMotesOrder, stepPetSummon, stepOverlayTold, stepPickEnds, stepPicksAndAdvice } from './spellSetsPickSteps.mjs'
import { stepEditSuggested } from './spellSetsEditSteps.mjs'
import { stepPoisons } from './spellSetsPoisonSteps.mjs'
import { stepPanel } from './spellSetsPanelSteps.mjs'
import { guardFolder, stepEditAndSend, stepOverlay, stepRestore } from './spellSetsWriteSteps.mjs'

/** The picked classes the Spell sets tab reads (LoadoutClasses.tsx), by the fixture's character. */
const CLASS_PIN_KEY = 'eq.spells.loadout.classes.byCharacter'

async function main(): Promise<void> {
  buildIfStale()
  const staged = stageFixture('e2e-planner.log')
  const charFile = writeCharacterFile(staged.installDir)
  writeSpellTable(staged.installDir)
  console.log(`staged install: ${staged.installDir}`)
  const { app, close } = await launchOnFixture(staged)
  let page: Page | null = null
  const consoleErrors: string[] = []
  try {
    page = await mainWindow(app)
    page.on('console', (m) => {
      if (m.type() === 'error') consoleErrors.push(m.text())
    })
    page.on('pageerror', (e) => consoleErrors.push(String(e)))
    await page.waitForSelector('[data-testid="nav-overview"]', { timeout: 60_000 })
    const pin = (classes: readonly string[]): Promise<void> => (page as Page).evaluate(([k, v]) => localStorage.setItem(k, v), [CLASS_PIN_KEY, JSON.stringify({ Primitive: { classes, on: [], full: false } })] as const)
    await pin(['CLR'])
    await resizeMainWindow(app, page, WIDE)

    if (await stepLinesTab(app, page)) {
      const heals = await stepSuggested(app, page)
      await stepPicksAndAdvice(app, page)
      // The Heals names into the spell table, so a save can turn them into ids.
      writeSpellTable(staged.installDir, heals)
      const listed = await stepSavedSets(app, page)
      if (listed) await stepPanel(app, page)
      const safe = listed && (await guardFolder(app, page, staged.installDir))
      if (!safe) note('steps 4 and 5 skipped: the sets did not list, or the folder is not the staged one')
      const sent = safe && (await stepEditAndSend(app, page, { installDir: staged.installDir, path: charFile.path }, heals))
      if (sent) await stepRestore(app, page, charFile.path, charFile.bytes)
      if (sent) await stepEditSuggested(app, page, charFile.path)
      await stepOverlay(app, page)
      await stepOverlayTold(page)
      await stepBuffsPointer(page)
      await stepMotesOrder(app, page, { pin, log: staged })
      await stepPoisons(app, page, pin)
      await stepPetSummon(app, page, pin)
      await stepPickEnds(page, staged)
    }
    check('no renderer console errors', consoleErrors.length === 0, consoleErrors.slice(0, 3).join(' | '))
  } catch (err) {
    check('the spec ran to completion', false, String(err))
  } finally {
    if (page !== null && failures.length > 0) await dumpArtifacts(page, 'spell-sets-FAIL')
    await close()
    await staged.dispose()
  }
  if (shots.length > 0) console.log(`shots:\n${shots.join('\n')}`)
  reportRun()
}

main().catch((err: unknown) => {
  console.error('e2e: harness error —', err)
  note('the spell-sets spec did not complete')
  process.exitCode = 1
})
