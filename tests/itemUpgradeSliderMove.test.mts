// Moving the Upgrade slider keeps the Amplified box and the donor picked at +11 (2026-12-25: a look at a lower tier and
// back lost the donor). They count at +11 only.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { isAmplified, movedTo } from '../src/shared/itemUpgrade'

test('the slider down and back up keeps the donor', () => {
  const picked = { full: 11, fraction: 0, amplified: true, donor: "Blood's Unity" }
  const down = movedTo(picked, 4, 3)
  assert.deepEqual(down, { full: 4, fraction: 3, amplified: true, donor: "Blood's Unity" })
  assert.equal(isAmplified(down), false)
  assert.deepEqual(movedTo(down, 11, 0), picked)
})

test('an unticked box stays unticked', () => {
  assert.deepEqual(movedTo({ full: 11, fraction: 0 }, 2, 1), { full: 2, fraction: 1 })
})
