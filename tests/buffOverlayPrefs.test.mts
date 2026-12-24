import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  BUFF_WHOSE,
  applyBuffAllowPatch,
  normalizeBuffAllowPrefs,
  sameBuffAllowPrefs
} from '../src/shared/buffAllow'

test('overlay options default to off and Everyone, stored as absent, and accept only their own values', () => {
  const defaults = { optIn: false, lines: {} }
  for (const raw of [undefined, {}, { showMissing: false, whose: 'everyone' }, { showMissing: 'true', whose: 'nobody' }, { whose: true }]) {
    assert.deepEqual(normalizeBuffAllowPrefs(raw), defaults)
  }
  for (const whose of ['you', 'pets'] as const) {
    assert.deepEqual(normalizeBuffAllowPrefs({ showMissing: true, whose }), { ...defaults, showMissing: true, whose })
  }
})

test('the old "Only show my buffs" switch: on moves to You, off to Everyone, and nothing else stored is lost', () => {
  const rest = { optIn: true, showMissing: true, lines: { valor: true, haste: false }, expect: { vaner_server: ['valor'] } }
  assert.deepEqual(normalizeBuffAllowPrefs({ ...rest, selfOnly: true }), { ...rest, whose: 'you' })
  assert.deepEqual(normalizeBuffAllowPrefs({ ...rest, selfOnly: false }), rest)
  assert.deepEqual(normalizeBuffAllowPrefs(rest), rest)
  assert.deepEqual(normalizeBuffAllowPrefs({ selfOnly: 1 }), { optIn: false, lines: {} }, 'only a real true was ever on')
})

test('once a choice is stored the old switch no longer speaks: a newer choice wins, and a write leaves the old key behind', () => {
  assert.equal(normalizeBuffAllowPrefs({ selfOnly: true, whose: 'pets' }).whose, 'pets')
  assert.equal(normalizeBuffAllowPrefs({ selfOnly: true, whose: 'everyone' }).whose, undefined)
  // Main's own path: read the old record, apply a press, store the answer, read it back.
  const moved = normalizeBuffAllowPrefs({ optIn: false, lines: {}, selfOnly: true })
  for (const whose of BUFF_WHOSE) {
    const stored: unknown = JSON.parse(JSON.stringify(applyBuffAllowPatch(moved, { whose })))
    assert.equal(Object.hasOwn(stored as object, 'selfOnly'), false)
    assert.equal(normalizeBuffAllowPrefs(stored).whose ?? 'everyone', whose)
  }
  assert.equal(applyBuffAllowPatch(moved, { optIn: true }).whose, 'you', 'another control moves it no further')
})

test('overlay patches preserve unrelated preferences and survive opt-in changes', () => {
  const initial = normalizeBuffAllowPrefs({ optIn: true, lines: { valor: true, haste: false } })
  const missing = applyBuffAllowPatch(initial, { showMissing: true })
  const both = applyBuffAllowPatch(missing, { whose: 'pets' })
  assert.deepEqual(both, { ...initial, showMissing: true, whose: 'pets' })
  const off = applyBuffAllowPatch(both, { optIn: false })
  assert.deepEqual(applyBuffAllowPatch(off, { optIn: true }), both)
  assert.deepEqual(applyBuffAllowPatch(both, { showMissing: false }), { ...initial, whose: 'pets' })
  assert.deepEqual(applyBuffAllowPatch(both, { whose: 'everyone' }), { ...initial, showMissing: true })
  assert.deepEqual(applyBuffAllowPatch(both, { showMissing: null, whose: 'nobody' }), both)
})

test('preference equality detects overlay changes and treats absent options as their default', () => {
  const defaults = normalizeBuffAllowPrefs({})
  assert.equal(sameBuffAllowPrefs(defaults, { ...defaults, showMissing: false, whose: 'everyone' }), true)
  assert.equal(sameBuffAllowPrefs(defaults, { ...defaults, showMissing: true }), false)
  assert.equal(sameBuffAllowPrefs(defaults, { ...defaults, whose: 'you' }), false)
  assert.equal(sameBuffAllowPrefs({ ...defaults, whose: 'pets' }, { ...defaults, whose: 'you' }), false)
  const both = applyBuffAllowPatch(defaults, { showMissing: true, whose: 'you' })
  assert.equal(sameBuffAllowPrefs(both, normalizeBuffAllowPrefs(both)), true)
})
