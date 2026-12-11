import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DEFAULT_HIDDEN_COLUMNS, hiddenColumnsOrDefault } from '../src/renderer/src/features/gear/gearPrefs'

test('never chose (nothing stored): the lighter default columns', () => {
  assert.deepEqual(hiddenColumnsOrDefault(null), DEFAULT_HIDDEN_COLUMNS)
  assert.ok(DEFAULT_HIDDEN_COLUMNS.length > 0)
})

test('a saved choice is kept exactly, including "nothing hidden"', () => {
  assert.deepEqual(hiddenColumnsOrDefault([]), [])
  assert.deepEqual(hiddenColumnsOrDefault(['slot']), ['slot'])
  assert.deepEqual(hiddenColumnsOrDefault(['classes', 'slot']), ['slot', 'classes'])
})

import { gearTableLayout, ITEM_MIN_PX, percentItemFloorPx, statedPercentOf } from '../src/renderer/src/features/gear/gearColumns'

test('percentItemFloorPx: the item column keeps at least ITEM_MIN_PX of the table', () => {
  for (const stated of [0, 30, 60, 84]) {
    const floor = percentItemFloorPx(stated)
    assert.ok((floor * (100 - stated)) / 100 >= ITEM_MIN_PX - 1, `stated ${String(stated)}`)
  }
})

test('statedPercentOf reads the layout percentages and nothing for the item', () => {
  const layout = gearTableLayout(4, false, true)
  assert.equal(statedPercentOf(layout, 'name', []), 0)
  assert.equal(statedPercentOf(layout, 'wish', []), parseFloat(layout.wish))
  assert.equal(statedPercentOf(layout, 'AC', ['AC']), parseFloat(layout.numeric))
})
