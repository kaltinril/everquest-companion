// THE GEAR TAB'S CURRENT ERA FILTER AFTER THE KUNARK LAUNCH (owner, 2026-12-08). Imbued Fighters Staff is a
// `{{Kunark Era}}` page whose droppers (a frenzied pox scarab, a pox scarab in Old Sebilis) the wiki's
// `eqlmetadata` answered `outOfEra: true` at ITS era (classic), so layer 3's definitive `drop-mob` edge kept the
// row hidden after launch. The edge now lifts a dropper whose own banner names an opened expansion (the
// `mobOutOfEra` rule): before launch hidden, after launch shown, Kunark unticked hidden again, Velious still out.
// Asked through `buildGearIndex` and `eraHides`, the two calls the Gear tab makes. Every test puts the clock back.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import itemsJson from '../src/main/data/items.json'
import type { ItemDbFile } from '../src/main/itemsDb'
import { buildGearIndex } from '../src/main/planner/gearIndex'
import { eraHides } from '../src/renderer/src/features/planner/plannerData'
import { setEraClock, setExpansionPrefs } from '../src/shared/eraScope'
import type { ExpansionId } from '../src/shared/expansions'
import type { GearRow } from '../src/shared/planner/gear'

const file = itemsJson as unknown as ItemDbFile
/** Dec 8, after the launch instant (14:00 UTC). */
const DEC_8 = new Date(Date.UTC(2026, 11, 8, 18, 0, 0))

function rowsOn(day: Date | null, excluded: ExpansionId[] = []): Map<string, GearRow> {
  setEraClock(day === null ? null : () => new Date(day.getTime()))
  setExpansionPrefs({ excluded })
  try {
    return new Map(buildGearIndex(file).rows.map((r) => [r.key, r]))
  } finally {
    setExpansionPrefs({ excluded: [] })
    setEraClock(null)
  }
}

function hiddenOn(day: Date | null, key: string, excluded: ExpansionId[] = []): boolean {
  const row = rowsOn(day, excluded).get(key)
  assert.ok(row, `${key} left the gear index`)
  setEraClock(day === null ? null : () => new Date(day.getTime()))
  setExpansionPrefs({ excluded })
  try {
    return eraHides(row, true)
  } finally {
    setExpansionPrefs({ excluded: [] })
    setEraClock(null)
  }
}

test('Imbued Fighters Staff: hidden by Current era before launch, shown after, hidden again with Kunark unticked', () => {
  assert.equal(hiddenOn(null, 'imbued fighters staff'), true, 'classic on TEST_DAY')
  const after = rowsOn(DEC_8).get('imbued fighters staff')
  assert.equal(after?.eraDerived, undefined, 'the scarab edge is lifted, so no derivation speaks')
  assert.equal(hiddenOn(DEC_8, 'imbued fighters staff'), false, 'Kunark is live: in era')
  assert.equal(hiddenOn(DEC_8, 'imbued fighters staff', ['kunark']), true, 'Preferences > Expansions still holds')
})

test('a Velious item stays hidden after the Kunark launch', () => {
  const rows = rowsOn(DEC_8)
  const giant = rows.get("a giant's broom")
  assert.equal(giant?.eraDerived?.basis, 'drop-mob', 'its storm giants are still walled')
  assert.equal(hiddenOn(DEC_8, "a giant's broom"), true)
})
