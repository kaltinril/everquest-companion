// A SAVED SET AGAINST THE SUGGESTED SETS (src/shared/spellSetCompare.ts; fork #64): which one it is like, and the
// changes the player takes, each in the gem it is about.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildLevelUnlocks } from '../src/main/data/levelUnlocks'
import { liftedUnlocks } from '../src/shared/spellEra'
import { canTake, closestSuggestion, comparable, openSwaps, swapId, swapNames, takeSwaps, takeable } from '../src/shared/spellSetCompare'
import { SUGGEST_PANE_KINDS, suggestSpellSet } from '../src/shared/spellSetSuggest'
import type { SpellSwap } from '../src/shared/spellSetSwaps'
import type { SpellSetDraft } from '../src/shared/spellSetsEdit'

const IDS: Record<string, number> = { Alpha: 1, Beta: 2, Gamma: 3, Delta: 4, Newer: 5 }
const idOf = (n: string): number | null => IDS[n] ?? null
const nameOf = (id: number): string => Object.keys(IDS).find((k) => IDS[k] === id) ?? `#${String(id)}`
const ids = { idOf, nameOf }
const set = (...gems: (number | null)[]): SpellSetDraft[] => [
  { key: 'a', name: 'A', gems: Array.from({ length: 14 }, (_, i) => gems[i] ?? null) },
  { key: 'b', name: 'B', gems: Array.from({ length: 14 }, () => 9) }
]
const SWAPS: SpellSwap<{ name: string }>[] = [
  { kind: 'upgrade', out: 'Alpha', in: { name: 'Newer' } },
  { kind: 'drop', out: 'Beta' },
  { kind: 'add', in: { name: 'Delta' } },
  { kind: 'add', in: { name: 'Nowhere' } }
]

test('a change is made in the gem it is about; an added spell takes the first empty gem; others keep theirs', () => {
  const was = set(3, 1, null, 2)
  const out = takeSwaps(was, 'a', SWAPS, ids)
  assert.deepEqual(out[0].gems.slice(0, 5), [3, 5, 4, null, null])
  assert.deepEqual(out[1], was[1], 'the other set is untouched')
  assert.deepEqual(takeSwaps(set(3), 'a', [SWAPS[0]], ids)[0].gems.slice(0, 2), [3, null], 'the spell that goes is not there: nothing changes')
  const full = set(...Array.from({ length: 14 }, (_, i) => 100 + i))
  assert.deepEqual(takeSwaps(full, 'a', [SWAPS[2]], ids)[0].gems, full[0].gems, 'no empty gem: no spell is pushed out')
})

test('a spell the spell file does not hold cannot be taken, and is not named for a gem', () => {
  assert.deepEqual(SWAPS.map((s) => canTake(s, idOf)), [true, true, true, false])
  assert.equal(takeable(SWAPS, idOf).length, 3)
  assert.equal(canTake(SWAPS[0], () => undefined), false, 'the spell file is not read yet')
  assert.deepEqual(swapNames(SWAPS, idOf), { '5': 'Newer', '4': 'Delta' })
})

test('kept as mine: the line is put aside by what it says', () => {
  assert.deepEqual(openSwaps(SWAPS, [swapId(SWAPS[1])]).map((s) => s.kind), ['upgrade', 'add', 'add'])
})

test('the closest suggestion: a heals set reads as Heals, a pet set as Pet, with real spells', () => {
  const data = liftedUnlocks(buildLevelUnlocks())
  const { spells } = data
  const classes = ['CLR', 'SHM', 'NEC'] as never
  const all = SUGGEST_PANE_KINDS.map(({ kind }) => suggestSpellSet(data, classes, 50, { kind }))
  const at = { spells, classes, level: 50, cap: 65 }
  for (const s of comparable(all)) {
    assert.equal(closestSuggestion(s.gems.map((g) => g.name), all, at)?.kind, s.kind, `the ${s.kind} set itself`)
  }
  // By spells apart alone a small old set was closest to whichever suggestion is shortest.
  assert.equal(closestSuggestion(['Minor Healing', 'Light Healing'], all, at)?.kind, 'heal')
  assert.equal(closestSuggestion([], [], at), undefined)
})
