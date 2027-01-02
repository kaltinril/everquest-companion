// The spell corrections the owner's spellbook export of 2027-01-01 (WAR/MNK/SHM) proved, over the committed scrape.
import test from 'node:test'
import assert from 'node:assert/strict'
import spells from '../src/main/data/spells.json' with { type: 'json' }
import { applySpellCorrections } from '../src/main/data/spellCorrections'
import { parseSpellbookDump } from '../src/shared/outputs/spellbook'
import { spellLevelFor } from '../src/shared/spellLevels'
import type { SpellEntry } from '../src/shared/types'

// Lines of the export. 255 is a spell of another loadout, still scribed.
const EXPORT = ['255\tWind of Tashanian', '51\tEverlasting Breath', '51\tLevitation'].join('\r\n')

test('the spells of the export are in the catalog by the name and the level the game gives', () => {
  const { spells: rows, report } = applySpellCorrections((spells as unknown as { spells: SpellEntry[] }).spells)
  assert.deepEqual(report.stale.filter((s) => /Tashanian|Tishanian|Everlasting Breath|Levitation/.test(JSON.stringify(s))), [])
  for (const line of parseSpellbookDump(EXPORT)) {
    const row = rows.find((s) => s.name === line.name)
    assert.ok(row, line.name)
    if (line.level !== 51) continue
    assert.deepEqual([spellLevelFor(row.classes, 'SHM'), spellLevelFor(row.classes, 'ENC'), spellLevelFor(row.classes, 'DRU')], [51, 51, 50], line.name)
  }
  assert.equal(spellLevelFor(rows.find((s) => s.name === 'Levitation')?.classes, 'WIZ'), 50)
  assert.ok(!rows.some((s) => s.name === 'Wind of Tishanian'))
})
