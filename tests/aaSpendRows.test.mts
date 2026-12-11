import test from 'node:test'
import assert from 'node:assert/strict'
import { aaSpendRows, type AaRecs } from '../src/shared/aaRecommend'

const item = (key: string, rank: number, reach: number): AaRecs['items'][number] =>
  ({ b: { r: { key, rank } }, next: 1, toMax: 3, gives: null, reach }) as never

test('the spend card lists the rows the points buy, and counts the rest', () => {
  const recs: AaRecs = { items: [1, 2, 3, 4, 5, 6, 7].map((n) => item(`a${String(n)}`, 0, n <= 6 ? 1 : 0)), used: 6, total: 20 }
  const { shown, more } = aaSpendRows(recs, 4)
  assert.equal(shown.length, 4)
  assert.equal(more, 2)
})
test('with nothing bought it lists the plan head and no more', () => {
  const recs: AaRecs = { items: [1, 2, 3, 4, 5].map((n) => item(`a${String(n)}`, 0, 0)), used: 0, total: 9 }
  assert.deepEqual(aaSpendRows(recs, 4), { shown: recs.items.slice(0, 4), more: 0 })
})
