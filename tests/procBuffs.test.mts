// procBuffs.test.mts - a Rogue's poisons in the spell lists and the Permanent set, and what a weapon proc buff's proc
// does (fork #64, LeBigNasty).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildLevelUnlocks } from '../src/main/data/levelUnlocks'
import type { ClassAbbr } from '../src/shared/classCombo'
import { POISONS } from '../src/shared/poisons'
import { isPoison, poisonSlot } from '../src/shared/procBuffs'
import { DEFAULT_STAT_WEIGHTS, buffContest, loadoutCandidates } from '../src/shared/spellLoadout'
import { linesForClass } from '../src/main/data/spellLineLookup'
import { suggestSpellSet, type SuggestedSet, type SuggestPaneKind } from '../src/shared/spellSetSuggest'

const REAL = buildLevelUnlocks()
const set = (classes: ClassAbbr[], level: number, kind: SuggestPaneKind = 'permanent'): SuggestedSet => suggestSpellSet(REAL, classes, level, { kind })
const poisons = (s: SuggestedSet): string[] => s.gems.map((g) => g.name).filter(isPoison).sort()

test('every poison is a Rogue spell at its roster level, in a line, and permanent', () => {
  const inLines = new Map(linesForClass('ROG').flatMap((l) => l.members.map((m) => [m.name, m.level] as const)))
  for (const p of POISONS) {
    const row = REAL.spells.find((s) => s.name === p.name)
    assert.deepEqual(row?.at, [{ cls: 'ROG', level: p.level }], p.name)
    assert.equal(row.permanent, true, p.name)
    assert.equal(inLines.get(p.name), p.level, `${p.name} in its line`)
  }
})

test('the Permanent set holds one utility poison, and one of each combat venom line', () => {
  assert.deepEqual(poisons(set(['ROG'], 50)), ['Blood Draw Venom', 'Cobra Venom', 'Paralytic Poison', 'Stunning Venom'])
  assert.deepEqual(poisons(set(['ROG', 'WAR', 'SHM'], 30)), ['Asp Venom', 'Blood Siphon Venom', 'Mind Wrack Poison', 'Stunning Venom'])
  assert.deepEqual(poisons(set(['ROG'], 18)), ['Asp Venom', 'Blood Siphon Venom', 'Clumsiness Poison', 'Stunning Venom'])
  for (let level = 1; level <= 60; level++) {
    const slots = poisons(set(['ROG'], level)).map(poisonSlot)
    assert.equal(new Set(slots).size, slots.length, `level ${String(level)}: ${slots.join(', ')}`)
  }
})

test('two utility poisons contest though they are in two lines, and two venoms of different lines do not', () => {
  const cands = loadoutCandidates(REAL.spells, ['ROG'], DEFAULT_STAT_WEIGHTS, { level: 50 })
  const contest = (a: string, b: string): unknown => {
    const [x, y] = [a, b].map((n) => cands.find((c) => c.name === n))
    assert.ok(x !== undefined && y !== undefined)
    return buffContest(x, y, { worn: 50, cast: 50 })
  }
  assert.equal(contest('Clumsiness Poison', 'Paralytic Poison'), 'exact')
  assert.equal(contest('Cobra Venom', 'Asp Venom'), 'exact')
  assert.equal(contest('Cobra Venom', 'Stunning Venom'), null)
  assert.equal(contest('Cobra Venom', 'Paralytic Poison'), null)
})
