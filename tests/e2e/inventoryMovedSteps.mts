// THE PROBABLY-MOVED STEP of the Inventory tab spec (AO1), next door because inventory-tab.e2e.mts is at the max-lines
// budget. The rules are pinned in tests/storageSnapshots.test.mts and tests/exportWitness.test.mts; this proves the
// wiring: the export is read, the ENGINE says what left between the two, and the store and the screen get the answer.

import { writeFileSync } from 'node:fs'
import type { Page } from 'playwright-core'
import { check, settle } from './appHarness.mjs'
import type { FixtureLog } from './logFixture.mjs'

/** An export with no Hoard and no Depot rows, so a quest item gone from it may have moved there. */
const dump = (horns: string[]): string =>
  ['Location\tName\tID\tCount\tSlots', 'Head\tCrown of Rile +4\t1\t1\t10', ...horns, '', 'KeyRing\tName\tID', 'Equipment\tCloak of Flames\t7'].join('\r\n')

/** What the character's stored counts say of the horns: seen in the bags, probably moved, still waiting. */
const horns = (p: Page): Promise<string> =>
  p.evaluate(async () => {
    const s = (await window.eq.getProgress()).inventoryStorages
    return `bags ${String(s?.carried?.counts['minotaur horn'] ?? 0)}, moved ${String(s?.movedUnseen?.counts['minotaur horn'] ?? 0)}, waiting ${String(s?.unjudged?.windows.length ?? 0)}`
  })

/** Three Minotaur Horns, one destroyed in the log, none in the next export: two are probably in the Hoard. */
export async function stepMoved(p: Page, log: FixtureLog, file: string): Promise<void> {
  writeFileSync(file, dump(['General 1\tMinotaur Horn\t9001\t3\t0']))
  const before = await settle(() => horns(p), (t) => t.startsWith('bags 3'), { timeoutMs: 30_000 })
  check('an export with three quest items is read', before.startsWith('bags 3, moved 0'), before)
  // The log's stamps are whole seconds: the next line must be later than the export.
  await new Promise((r) => setTimeout(r, 1_500))
  log.append('You successfully destroyed 1 Minotaur Horn.')
  writeFileSync(file, dump([]))
  const after = await settle(() => horns(p), (t) => t === 'bags 0, moved 2, waiting 0', { timeoutMs: 30_000 })
  check('gone from the next one, two are probably moved: the engine said one was destroyed', after === 'bags 0, moved 2, waiting 0', after)
}
