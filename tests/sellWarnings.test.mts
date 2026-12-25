// The release's check that no sell warning goes unnoticed (scripts/community/sell-warnings.mts; owner 2026-12-25: 0.1.86 was
// taken back over warnings its page rewrites lost).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { sellWarningsDiff } from '../scripts/community/sellWarningsLib.mts'

const REAL = new Set(['silk swatch', 'ancient coin', 'pearl'])
const diff = (before: Record<string, number>, now: Record<string, number>, accepted: Parameters<typeof sellWarningsDiff>[2]['accepted'] = []) =>
  sellWarningsDiff({ Fist: before }, { Fist: now }, { isItem: (k) => REAL.has(k), accepted, base: 'community-1' })
const right = { since: 'community-1', list: 'Fist', items: ['silk swatch'], why: 'the page no longer takes it' }

test('an item of ours no longer warned about is lost, whatever came in its place', () => {
  const d = diff({ 'silk swatch': 2, pearl: 1 }, { pearl: 1, 'ancient coin': 6 })
  assert.deepEqual(d.lost, [{ list: 'Fist', item: 'silk swatch' }])
  assert.deepEqual(d.gained, [{ list: 'Fist', item: 'ancient coin' }])
})

test('a list that is gone loses everything in it', () => {
  const d = sellWarningsDiff({ Fist: { pearl: 1 } }, {}, { isItem: () => true, accepted: [], base: 'community-1' })
  assert.deepEqual(d.lost, [{ list: 'Fist', item: 'pearl' }])
})

test('said to be right, with its reason, it is no loss; only against the release it was said of, and only for its list', () => {
  assert.deepEqual(diff({ 'silk swatch': 2 }, {}, [right]).lost, [])
  assert.equal(diff({ 'silk swatch': 2 }, {}, [right]).accepted[0].why, right.why)
  assert.equal(diff({ 'silk swatch': 2 }, {}, [{ ...right, since: 'community-0' }]).lost.length, 1)
  assert.equal(diff({ 'silk swatch': 2 }, {}, [{ ...right, list: 'Robe' }]).lost.length, 1)
})

test('fewer copies, and a name no item page carries, are told and are no loss', () => {
  const d = diff({ pearl: 4, 'the shiny thing': 1 }, { pearl: 2 })
  assert.deepEqual(d.lost, [])
  assert.deepEqual(d.fewer, [{ list: 'Fist', item: 'pearl', from: 4, to: 2 }])
  assert.deepEqual(d.notItems, [{ list: 'Fist', item: 'the shiny thing' }])
})
