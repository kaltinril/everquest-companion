import { test } from 'node:test'
import { withReactGlobal } from './reactGlobal.mts'
import assert from 'node:assert/strict'
import { renderToStaticMarkup } from 'react-dom/server'
import { createElement } from 'react'
import { BUFF_WHOSE, type BuffWhose } from '../src/shared/buffAllow'
import { applyBuffOverlayOptions, runningRowCount } from '../src/shared/buffOverlayOptions'
import { buildTimerRows, filterPermanentRows, orderTimerRows, timerDrops } from '../src/shared/buffTimers'
import type { ActiveBuff, BuffStat, BuffsSnap } from '../src/shared/buffTypes'
import { BuffTimerGroup, timeLabel } from '../src/renderer/src/overlay/buffTimerBars'

const stat = (spell: string, cls: BuffStat['cls'] = 'buff'): BuffStat => ({
  spell, cls, n: 0, medianMs: null, p25: null, p75: null, minMs: null, maxMs: null
})
const active = (spell: string, self = true): ActiveBuff => ({
  spell, self, cls: 'buff', startedTs: 1000, estimatedMs: null, p25: null, p75: null, n: 0,
  ...(!self ? { target: 'Pet' } : {})
})
const prefs = { optIn: true, showMissing: true, lines: { clarity: true, haste: true, slow: true } }
const snap = (buffs: ActiveBuff[] = []): BuffsSnap => ({
  active: buffs, stats: { clarity: stat('Clarity'), haste: stat('Haste'), slow: stat('Slow', 'debuff') }
})
const rows = (buffs: BuffsSnap) => buildTimerRows(buffs, { holds: [], ends: [] })

test('checked beneficial spells missing from self draw once; pet presence does not satisfy self', () => {
  const buffs = snap([active('Clarity II'), active('Haste', false)])
  const result = applyBuffOverlayOptions(rows(buffs), buffs, prefs)
  assert.deepEqual(result.filter((row) => row.missing).map((row) => row.name), ['Haste'])
  assert.equal(result.length, 3)
  assert.deepEqual(result.map((r) => r.group), ['self', 'self', 'target'])
  // The reminder leads the self block: gone is the soonest a buff can need a recast.
  assert.equal(result[0].missing, true)
  assert.equal(timeLabel(result[0], 0), '0s')
  assert.equal(timeLabel(result[0], 999999), '0s')
})

test('both options at their default hand back the rows untouched; several reminders lead the self block by name', () => {
  const buffs = snap([active('Clarity'), active('Haste', false)])
  const live = rows(buffs)
  assert.equal(applyBuffOverlayOptions(live, buffs, { optIn: true, lines: { clarity: true } }), live)
  const none = snap()
  const both = applyBuffOverlayOptions(rows(none), none, prefs)
  assert.deepEqual(both.map((r) => [r.name, r.missing === true]), [['Clarity', true], ['Haste', true]])
  const petOnly = snap([active('Haste', false)])
  const flat = orderTimerRows(applyBuffOverlayOptions(rows(petOnly), petOnly, prefs), 'none')
  assert.equal(flat[0].missing, true, 'the time-left sort puts a reminder first too')
  assert.equal(runningRowCount(flat), 1, 'the header counts the pet\'s Haste, not the two reminders')
})

test('You removes other targets, Everyone keeps them, and missing mode needs checked tracking', () => {
  const buffs = snap([active('Clarity'), active('Haste', false)])
  const live = rows(buffs)
  assert.deepEqual(applyBuffOverlayOptions(live, buffs, { optIn: false, lines: {} }), live)
  assert.deepEqual(applyBuffOverlayOptions(live, buffs, { ...prefs, optIn: false }), live)
  assert.deepEqual(applyBuffOverlayOptions(live, buffs, { ...prefs, showMissing: false, whose: 'you' }).map((r) => r.name), ['Clarity'])
  assert.deepEqual(applyBuffOverlayOptions(live, buffs, { ...prefs, whose: 'you' }).map((r) => r.name), ['Haste', 'Clarity'])
})

test('permanent rows hidden for display still satisfy presence; candidate families and ranks match', () => {
  const buffs = snap([{ ...active('Clarity'), permanent: true }, { ...active('Family'), candidates: ['Haste II', 'Other'] }])
  const shown = filterPermanentRows(rows(buffs), false)
  assert.equal(applyBuffOverlayOptions(shown, buffs, prefs).some((r) => r.missing), false)
})

test('unchecked and unknown checked names add nothing; rank variants cannot duplicate a reminder', () => {
  const buffs = snap()
  buffs.stats.rank = stat('Clarity II')
  const result = applyBuffOverlayOptions([], buffs, { ...prefs, lines: { clarity: true, haste: false, unknown: true } })
  assert.equal(result.length, 1)
  assert.equal(result[0].name, 'Clarity')
})

test('a reminder disappears on landing without announcing a buff drop and returns on fade', () => {
  const missing = applyBuffOverlayOptions([], snap(), prefs)
  const buffs = snap([active('Clarity'), active('Haste')])
  const live = applyBuffOverlayOptions(rows(buffs), buffs, prefs)
  assert.deepEqual(timerDrops(missing, live, { rebuilt: false }), [])
  assert.equal(timerDrops(live, missing, { rebuilt: false }).length, 2)
  assert.deepEqual(timerDrops(live, missing, { rebuilt: true }), [])
})

test('missing reminders render red at 0s without a dismiss action', (t) => {
  withReactGlobal(t)
  const missing = applyBuffOverlayOptions([], snap(), prefs)
  const html = renderToStaticMarkup(createElement(BuffTimerGroup, {
    label: 'Your buffs', inferred: false, rows: missing, nowMs: 2000, onDismiss: () => assert.fail('missing reminders cannot be dismissed')
  }))
  assert.match(html, /data-missing="true"/)
  assert.match(html, /color:#e07a6a/)
  assert.match(html, />0s</)
  assert.doesNotMatch(html, /buff-timer-dismiss/)
})

// WHERE A BUFF CAN LAND (the owner, 2026-12-17: a pet-only buff must not read as missing on you).
const burnout = { ...stat('Burnout'), petOnly: true as const }
const petSnap = (buffs: ActiveBuff[]): BuffsSnap => ({ active: buffs, stats: { clarity: stat('Clarity'), burnout } })
const petPrefs = { optIn: true, showMissing: true, lines: { clarity: true, burnout: true } }
const onPet = (spell: string, disposition?: ActiveBuff['disposition']): ActiveBuff => ({
  ...active(spell, false), ...(disposition ? { disposition } : {})
})

test('a checked self buff that is not on you is missing on you', () => {
  const buffs = petSnap([onPet('Haste', 'summoned')])
  const missing = applyBuffOverlayOptions(rows(buffs), buffs, { ...petPrefs, lines: { clarity: true } }).filter((r) => r.missing)
  assert.deepEqual(missing.map((r) => [r.name, r.group]), [['Clarity', 'self']])
})

test('a pet-only buff missing from your pet is drawn in the pet\'s block, never on you', () => {
  const buffs = petSnap([active('Clarity'), onPet('Haste', 'summoned')])
  const result = applyBuffOverlayOptions(rows(buffs), buffs, petPrefs)
  const missing = result.filter((r) => r.missing)
  assert.deepEqual(missing.map((r) => [r.name, r.group, r.target]), [['Burnout', 'target', 'Pet']])
  assert.deepEqual(result.map((r) => `${r.name}${r.missing ? '!' : ''}`), ['Clarity', 'Burnout!', 'Haste'], 'it leads the pet\'s block')
  assert.equal(applyBuffOverlayOptions(rows(buffs), buffs, { ...petPrefs, whose: 'you' }).some((r) => r.missing), false, 'hidden with your pet')
  assert.deepEqual(applyBuffOverlayOptions(rows(buffs), buffs, { ...petPrefs, whose: 'pets' }), result, 'You + pets keeps it all here')
})

test('a pet-only buff with no pet of yours in the model is missing from nothing', () => {
  for (const buffs of [petSnap([active('Clarity')]), petSnap([active('Clarity'), onPet('Haste')])]) {
    assert.equal(applyBuffOverlayOptions(rows(buffs), buffs, petPrefs).some((r) => r.missing), false)
  }
})

test('a pet-only buff up on your pet is not missing, and that target counts as your pet', () => {
  const buffs = petSnap([active('Clarity'), onPet('Burnout')])
  assert.equal(applyBuffOverlayOptions(rows(buffs), buffs, petPrefs).some((r) => r.missing), false)
})

// WHOSE BUFFS (lemurguy, fork issue #50): You, You + pets, Everyone.
const held = (spell: string, target?: string, extra: Partial<ActiveBuff> = {}): ActiveBuff => ({
  ...active(spell, target === undefined), ...(target === undefined ? {} : { target }), ...extra
})
const drawnFor = (buffs: BuffsSnap, whose: BuffWhose): string[] =>
  applyBuffOverlayOptions(rows(buffs), buffs, { optIn: false, lines: {}, whose }).map((r) => `${r.name}@${r.target ?? 'you'}`).sort()

test('You keeps your rows, You + pets adds every pet of yours, Everyone adds other players', () => {
  const buffs: BuffsSnap = {
    ...petSnap([held('Clarity'), held('Haste', 'Vaner', { disposition: 'summoned' }), held('Clarity', 'a gnoll', { disposition: 'charmed' }), held('Haste', 'Bob', { disposition: 'hostile' })]),
    pets: [{ name: 'Vaner', disposition: 'summoned' }, { name: 'a gnoll', disposition: 'charmed' }]
  }
  assert.deepEqual(drawnFor(buffs, 'you'), ['Clarity@you'])
  assert.deepEqual(drawnFor(buffs, 'pets'), ['Clarity@a gnoll', 'Clarity@you', 'Haste@Vaner'])
  assert.deepEqual(drawnFor(buffs, 'everyone'), ['Clarity@a gnoll', 'Clarity@you', 'Haste@Bob', 'Haste@Vaner'])
})

test('a pet is known by its name: a buff that landed before the pet first answered is a pet row once it has', () => {
  const early = held('Haste', 'Vaner', { disposition: 'hostile' })
  assert.deepEqual(drawnFor(petSnap([early]), 'pets'), [], 'not yet yours')
  assert.deepEqual(drawnFor({ ...petSnap([early]), pets: [{ name: 'Vaner', disposition: 'summoned' }] }, 'pets'), ['Haste@Vaner'])
  // Your own pet-only buff lands on your own pet alone, so it names the pet by itself, and with it the pet's other buffs.
  assert.deepEqual(drawnFor(petSnap([early, held('Burnout', 'Vaner', { disposition: 'hostile' })]), 'pets'), ['Burnout@Vaner', 'Haste@Vaner'])
  assert.deepEqual(drawnFor(petSnap([held('Burnout', 'Zeb', { disposition: 'hostile', caster: 'Kelda' })]), 'pets'), [], "a friend's pet-only buff is on the friend's pet")
})

test('a buff whose target is unknown is drawn under Everyone only', () => {
  const buffs: BuffsSnap = { ...petSnap([{ ...active('Haste', false), target: undefined }]), pets: [{ name: 'Vaner', disposition: 'summoned' }] }
  assert.deepEqual(BUFF_WHOSE.map((w) => drawnFor(buffs, w).length), [0, 0, 1])
})

test('a missing buff follows the same choice: on a pet under You + pets, on another player under Everyone only', () => {
  const buffs: BuffsSnap = {
    active: [], pets: [{ name: 'Vaner', disposition: 'summoned' }, { name: 'Zeb', disposition: 'summoned' }],
    stats: { clarity: stat('Clarity'), haste: stat('Haste'), burnout }
  }
  const on = { optIn: true, showMissing: true, lines: { clarity: true, haste: true, burnout: true } }
  const missingFor = (whose: BuffWhose): string[] =>
    applyBuffOverlayOptions([], buffs, { ...on, whose }, { castOn: { haste: { on: 'other', name: 'Bob', ts: 1 } } }).map((r) => `${r.name}@${r.target ?? 'you'}`)
  assert.deepEqual(missingFor('you'), ['Clarity@you'])
  assert.deepEqual(missingFor('pets'), ['Clarity@you', 'Burnout@Vaner', 'Burnout@Zeb'])
  assert.deepEqual(missingFor('everyone'), ['Clarity@you', 'Burnout@Vaner', 'Burnout@Zeb', 'Haste@Bob'])
})

test('the drop notice follows the choice: a pet buff that ends is told under You + pets, another player\'s only under Everyone', () => {
  const pets: BuffsSnap['pets'] = [{ name: 'Vaner', disposition: 'summoned' }]
  const up: BuffsSnap = { ...petSnap([held('Clarity'), held('Haste', 'Vaner', { disposition: 'summoned' }), held('Haste', 'Bob')]), pets }
  const gone: BuffsSnap = { ...petSnap([]), pets }
  const told = (whose: BuffWhose): number => {
    const shown = (b: BuffsSnap): ReturnType<typeof rows> => applyBuffOverlayOptions(rows(b), b, { optIn: false, lines: {}, whose })
    return timerDrops(shown(up), shown(gone), { rebuilt: false }).length
  }
  assert.deepEqual(BUFF_WHOSE.map(told), [1, 2, 3])
})
