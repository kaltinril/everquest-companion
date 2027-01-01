// loadoutPins.test.mts - a picked trio on the Spell sets tab: whose it is, and when it ends (fork #64).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { ClassAbbr } from '../src/shared/classCombo'
import { ownClassPin, readOwnClassPins, sameClassSet, stepClassPin, stepOwnClassPins, withOwnClassPin, type DetectedLoadout, type OwnClassPins } from '../src/shared/loadoutPins'

const PICK: ClassAbbr[] = ['SHD', 'WAR', 'MNK']
const whole = (...classes: ClassAbbr[]): DetectedLoadout => ({ classes, full: true })
const part = (...classes: ClassAbbr[]): DetectedLoadout => ({ classes, full: false })
const A = whole('WAR', 'SHM', 'MNK')
const B = whole('DRU', 'SHM', 'MNK')
/** A pick made on `on`, through its stored text, as the tab reads it back. */
const picked = (on: DetectedLoadout | null, who = 'Main'): OwnClassPins => readOwnClassPins(JSON.stringify(withOwnClassPin({}, who, PICK, on)))
const after = (pins: OwnClassPins, ...seen: DetectedLoadout[]): readonly ClassAbbr[] | null =>
  ownClassPin(seen.reduce((p, now) => stepOwnClassPins(p, 'Main', 'Main', now), pins), 'Main')?.classes ?? null

test('a pick stands while the loadout it was made on stands, and ends when that changes', () => {
  assert.deepEqual(after(picked(A), A, whole('MNK', 'WAR', 'SHM'), A), PICK, 'the order of the classes is nothing')
  assert.equal(after(picked(A), B), null)
  assert.equal(after(picked(A), B, A), null, 'an ended pick does not come back with the old loadout')
  assert.equal(after(picked(whole('WAR', 'SHM')), A), null, 'a third class is another loadout')
  assert.equal(after(picked(A), part('DRU')), null, 'one class outside a known loadout is proof enough')
})

test('no answer, or part of the same one, ends nothing', () => {
  const pins = picked(A)
  assert.deepEqual(after(pins, part(), whole(), part('WAR'), part('SHM', 'MNK'), A), PICK)
  assert.equal(stepOwnClassPins(pins, 'Main', 'Main', A), pins, 'nothing to write when nothing changed')
})

test('a pick made before the loadout is known takes the first whole one as its own', () => {
  for (const on of [null, part(), part('SHM')]) {
    assert.deepEqual(after(picked(on), part('SHM'), A, A), PICK)
    assert.equal(after(picked(on), A, B), null)
  }
  assert.equal(after(picked(part('ENC')), A), null, 'the class it was made on is gone')
  assert.equal(after(picked(part('ENC', 'WIZ')), part('SHM', 'MNK')), null, 'four classes are two loadouts')
  assert.deepEqual(after(picked(part('SHM')), part('MNK')), PICK)
})

test('a pick stored before the loadout was kept ends at the first whole loadout that differs from it', () => {
  const old = readOwnClassPins(JSON.stringify({ Main: PICK, Twink: [] }))
  assert.deepEqual(after(old), PICK)
  assert.deepEqual(after(old, part(), part('DRU')), PICK, 'an unfinished answer ends nothing')
  assert.equal(after(old, A), null)
  assert.equal(after(old, whole('MNK', 'SHD', 'WAR'), A), null)
  assert.deepEqual(after(old, whole('MNK', 'SHD', 'WAR')), PICK)
})

test("a pick is its own character's, and one made with no character attached is nobody's", () => {
  const pins = withOwnClassPin(picked(A, '*'), 'Main', PICK, A)
  assert.equal(ownClassPin(pins, 'Twink'), null)
  assert.deepEqual(ownClassPin(pins, '*')?.classes, PICK)
  const both = withOwnClassPin(pins, 'Twink', ['DRU'], B)
  assert.deepEqual(ownClassPin(both, 'Main')?.classes, PICK)
  assert.deepEqual(ownClassPin(stepOwnClassPins(both, 'Twink', 'Twink', A), 'Main')?.classes, PICK, "the twink's swap is not the main's")
  // A pick an alias saved ends under the primary's name, which is the one read from then on.
  const ended = stepOwnClassPins(picked(A, 'Alias'), 'Main', 'Alias', B)
  assert.deepEqual([ended.Main.classes, ended.Alias.classes], [[], PICK])
  assert.equal(ownClassPin({}, 'constructor'), null)
})

test('clearing is stored, and a cleared pick has nothing to end', () => {
  const pins = withOwnClassPin(picked(A), 'Main', [], A)
  assert.deepEqual(pins.Main, { classes: [], on: null, full: false })
  assert.equal(stepOwnClassPins(pins, 'Main', 'Main', B), pins)
})

test('stored picks are validated', () => {
  for (const text of [null, '', '{nope', '"MNK"', '["SHD","WAR"]', '{"Main":"MNK"}', '{"Main":{"on":[]}}']) assert.deepEqual(readOwnClassPins(text), {})
  assert.deepEqual(readOwnClassPins('{"Main":{"classes":["MNK","MNK","XYZ","WAR","SHM","ENC"],"on":"x","full":true}}').Main, { classes: ['MNK', 'WAR', 'SHM'], on: null, full: false })
  const pin = withOwnClassPin({}, 'Main', PICK, A).Main
  assert.equal(stepClassPin(pin, A), pin)
  assert.equal(sameClassSet(['MNK', 'WAR'], ['WAR', 'MNK']), true)
  assert.equal(sameClassSet(['MNK'], ['MNK', 'WAR']), false)
})
