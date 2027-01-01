// coinMerged.test.mts — coin past the engine's 20,000 rows (progression_coin.rs): the oldest lines are merged into one
// row per short stretch of time, and what the merged auto-sales paid comes in `mergedSale*`.
// The engine's half: engine/crates/fold/tests/progression_ledger.rs.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { instantSales } from '../src/shared/levelingGuideLog'
import { mergeProgression } from '../src/shared/logArchive/mergeProgression'
import { EMPTY_PROGRESSION } from '../src/renderer/src/features/leveling/progressionDelta'
import type { LootEvent } from '../src/shared/types'

const MIN = 60_000
const T0 = Date.parse('2026-08-01T12:00:00Z')

test('an item keeps its price when its auto-sales were merged, and a merged row prices nothing', () => {
  // 25, 25, 30 merged and 40, 40 still printed: the middle of five is 30
  const printed = { coinTs: [T0 + 1, T0 + 5 * MIN, T0 + 6 * MIN], coinCopper: [80_000, 40, 40], coinSold: ['', '', ''] }
  const merged = { mergedSaleItem: ['Rusty Dagger', 'Rusty Dagger', 'Opal'], mergedSaleEach: [30, 25, 800], mergedSaleLines: [1, 2, 1] }
  const sold = (ts: number, item = 'Rusty Dagger'): LootEvent => ({ ts, item, disposition: 'sold' })
  const loot = [sold(T0), sold(T0 + 1000, 'Opal'), sold(T0 + 2000), sold(T0 + 3000), sold(T0 + 5 * MIN), sold(T0 + 6 * MIN)]
  assert.deepEqual([...instantSales({ ...printed, ...merged }, loot)], [['rusty dagger', 30], ['opal', 800]])
  assert.deepEqual([...instantSales(printed, loot)], [['rusty dagger', 40]], 'with none merged, the printed lines alone')
})

test('the prices of merged auto-sales join across an archive, and stay absent when neither side merged any', () => {
  const old = { ...EMPTY_PROGRESSION, mergedSaleItem: ['Rat Eye'], mergedSaleEach: [30], mergedSaleLines: [5] }
  const live = { ...EMPTY_PROGRESSION, mergedSaleItem: ['Rat Eye', 'Opal'], mergedSaleEach: [40, 800], mergedSaleLines: [2, 1] }
  const m = mergeProgression(old, live)
  assert.deepEqual(m?.mergedSaleItem, ['Rat Eye', 'Rat Eye', 'Opal'])
  assert.deepEqual(m?.mergedSaleEach, [30, 40, 800])
  assert.deepEqual(m?.mergedSaleLines, [5, 2, 1])
  assert.deepEqual(mergeProgression(old, EMPTY_PROGRESSION)?.mergedSaleEach, [30])
  assert.equal(mergeProgression(EMPTY_PROGRESSION, EMPTY_PROGRESSION)?.mergedSaleItem, undefined)
})
