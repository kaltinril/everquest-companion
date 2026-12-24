// The community's pet weapon pairs (Malkil, 2026-12-22, "From community parsing for pet Primary and
// Secondary weapons"), as what the Pet Den's Best in slot works out over the real items: nothing in the
// app names these items. Every item at +10, a level 50 magician's rank X pet.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import itemsJson from '../src/main/data/items.json'
import type { ItemDbFile } from '../src/main/itemsDb'
import { buildGearIndex } from '../src/main/planner/gearIndex'
import { eraUnconfirmed } from '../src/renderer/src/features/planner/plannerData'
import type { ClassAbbr } from '../src/shared/classCombo'
import { petSlotCount, type PetFamilyId } from '../src/shared/pets/petFacts'
import { handProcs, procDonors, procEffects } from '../src/shared/pets/petProcPick'
import { procDirectDamage, type ProcSpell } from '../src/shared/pets/petProcWorth'
import type { PetMode } from '../src/shared/pets/petScore'
import { petSetup } from '../src/shared/pets/petSetup'
import { petSheet, type PetSheet } from '../src/shared/pets/petSheet'
import type { GearRow } from '../src/shared/planner/gear'

interface SpellRow { name: string; effects: string[]; targetType?: string; spellType?: string; durationText?: string }

const SPELLS = new Map<string, SpellRow>()
function readSpells(o: unknown): void {
  if (Array.isArray(o)) o.forEach(readSpells)
  else if (o !== null && typeof o === 'object') {
    const s = o as Partial<SpellRow>
    if (typeof s.name === 'string' && Array.isArray(s.effects)) SPELLS.set(s.name, s as SpellRow)
    else Object.values(o).forEach(readSpells)
  }
}
readSpells(JSON.parse(readFileSync(join(import.meta.dirname, '../src/main/data/spells.json'), 'utf8')))
const spellOf = (name: string): ProcSpell | undefined => {
  const s = SPELLS.get(name)
  return s && { found: true, effects: s.effects, targetType: s.targetType, durationText: s.durationText, nature: /detrimental/i.test(s.spellType ?? '') ? 'detrimental' : 'beneficial' }
}

const ROWS = buildGearIndex(itemsJson as unknown as ItemDbFile).rows
const admit = (r: GearRow): boolean => !eraUnconfirmed(r as never, true)
const DONORS = procDonors(procEffects(ROWS.filter((r) => admit(r) && r.unobtainable !== true), 50), (e) => procDirectDamage(spellOf(e), 50))

function sheet(pet: PetFamilyId, mine: ClassAbbr[], mode: PetMode, excluded: string[] = []): PetSheet {
  const s = petSetup([pet], mine, 50, () => 10)
  return petSheet({ rows: ROWS, state: { full: 10, fraction: 0 }, worn: [], storage: [], rule: s.rule, slots: petSlotCount(mine), mode, ctx: s.ctx, admit, excluded: new Set(excluded), procs: DONORS })
}
const card = (s: PetSheet, slot: string): PetSheet['cards'][number]['pick'] => s.cards.find((c) => c.slot === slot)?.pick
/** The two hands: the main hand's weapon, and the off hand's, or the weapon worn in Hands that swings there. */
const hands = (s: PetSheet): string => `${card(s, 'PRIMARY')?.cand.row.name ?? 'nothing'} + ${(card(s, 'SECONDARY') ?? card(s, 'HANDS'))?.cand.row.name ?? 'nothing'}`

const EVERY_PET: readonly PetFamilyId[] = ['magAir', 'magWater', 'magEpic']

test('"Rod of Annihilation + Shield for maximum tanking"', () => {
  for (const pet of EVERY_PET) assert.equal(hands(sheet(pet, ['MAG', 'WIZ', 'CLR'], 'tank')), 'Rod of Annihilation + Shield of Elders', pet)
})

test('"Rod of Annihilation + Claw of the Spiritual Elder (with Conflag exalt) for maximum dps if you have BST in your trio"', () => {
  for (const pet of EVERY_PET) {
    const s = sheet(pet, ['MAG', 'BST', 'CLR'], 'damage')
    assert.equal(hands(s), 'Rod of Annihilation + Claw of the Spiritual Elder', pet)
    assert.deepEqual(card(s, 'SECONDARY')?.cand.handProcs?.SECONDARY, { effect: 'Conflagration', damage: 900, donor: 'Steel Hilted Flint Dagger' })
  }
})

test('"Rod of Annihilation + Whistling Fists / Celestial Fists for air pet and epic"', () => {
  for (const pet of ['magAir', 'magEpic'] as const) {
    assert.equal(hands(sheet(pet, ['MAG', 'WIZ', 'CLR'], 'damage')), 'Rod of Annihilation + Celestial Fists', pet)
  }
  assert.equal(hands(sheet('magAir', ['MAG', 'WIZ', 'CLR'], 'damage', ['celestial fists'])), 'Rod of Annihilation + Whistling Fists')
})

test('"Rod of Annihilation + Ragebringer for water pets"', () => {
  assert.equal(hands(sheet('magWater', ['MAG', 'WIZ', 'CLR'], 'damage')), 'Rod of Annihilation + Ragebringer')
})

test('"Rod of Annihilation + Dagas for an in-between from shield vs dps"', () => {
  for (const pet of EVERY_PET) for (const second of ['WIZ', 'BST'] as const) {
    assert.equal(hands(sheet(pet, ['MAG', second, 'CLR'], 'balanced')), 'Rod of Annihilation + Dagas', `${pet} ${second}`)
  }
})

test('a proc needs its socket and its classes: below +4 only the weapon\'s own, and Conflagration (RNG BST) never in a monk fist', () => {
  const s = petSetup(['magAir'], ['MAG', 'BST', 'CLR'], 50, () => 10)
  const row = (n: string): GearRow => ROWS.find((r) => r.name === n)!
  const at = (n: string, full: number): string | undefined => handProcs(row(n), { procs: DONORS, state: { full, fraction: 0 }, rule: s.rule })?.SECONDARY?.effect
  assert.equal(at('Claw of the Spiritual Elder', 4), 'Conflagration')
  assert.equal(at('Claw of the Spiritual Elder', 3), undefined, 'its own proc is a buff')
  assert.equal(at('Steel Hilted Flint Dagger', 0), 'Conflagration', 'built in')
  assert.notEqual(at('Whistling Fists', 10), 'Conflagration')
})

test('damage over time is not scored, and a pet too low for a proc does not get it', () => {
  assert.ok(!DONORS.some((d) => d.effect === 'Boil Blood'))
  assert.ok(!procEffects(ROWS, 49).some((p) => p.effect === 'Conflagration'))
})
