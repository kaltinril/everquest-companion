// The magician's epic pet, Manifest Elements (petFacts `magEpic`). Files: spells_us.txt id 1936, a
// Magician spell at level 50; the cached Magician Epic Quest page gives its scroll with the Orb of
// Mastery. Player report via the owner, 2026-12-09: Warrior, Monk and Rogue at once; level 49 at rank
// 0, one more per rank, never above the caster (cap 55). Its damage and dual wield are measured from
// Malkil's rank X pets in the owner's log (MEASURED.md "The magician's epic pet"); its delay is unknown.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { petBackstab, petBaseHit, petCastOf, petFamily, petLevelOf } from '../src/shared/pets/petFacts'
import { petFactRows } from '../src/shared/pets/petRules'
import { petSetup } from '../src/shared/pets/petSetup'
import { effectiveSpellLevel } from '../src/shared/spellRankLevel'

const epic = petFamily('magEpic')
const noRank = (): undefined => undefined

test('THE EPIC PET IS A MAGICIAN SPELL AT 50, A THREE-CLASS PET, ITS HITS MEASURED, ITS DELAY UNKNOWN', () => {
  assert.ok(epic)
  assert.equal(epic.who, 'MAG')
  assert.deepEqual(epic.pair, ['WAR', 'MNK', 'ROG'])
  assert.equal(epic.tiers.length, 1)
  const tier = epic.tiers[0]
  assert.equal(tier.spell, 'Manifest Elements')
  assert.equal(tier.at, 50)
  assert.equal(tier.petLevel, 49)
  assert.equal(tier.dmg, 38)
  assert.equal(tier.delay, null)
  assert.equal(tier.dw, 76)
  // The two tops seen at rank X: 2 x (fist 76 + ratio x 28) + bonus 17, the Rod +10 (ratio 3) 337 and Dagas +10 (22/21) 228.
  assert.equal(petBaseHit(tier, 10), 76)
  assert.equal(Math.round(2 * (76 + 3 * 28) + 17), 337)
  assert.equal(Math.round(2 * (76 + (22 / 21) * 28) + 17), 228)
  assert.ok(petBackstab(epic) > 0, 'Rogue is one of its classes')
  assert.match(epic.from ?? '', /Epic Quest/)
})

test('PET LEVEL = MIN(49 + RANK, CASTER LEVEL, 55)', () => {
  assert.ok(epic)
  const tier = epic.tiers[0]
  assert.equal(petLevelOf(tier, 0, 50), 49)
  assert.equal(petLevelOf(tier, 4, 55), 53)
  assert.equal(petLevelOf(tier, 10, 55), 55, 'rank 10 would be 59: the level cap holds it')
  assert.equal(petLevelOf(tier, 10, 52), 52, 'never above the caster')
  assert.equal(petLevelOf(tier, 10, null), 55, 'caster unknown: still never above the cap')
})

test('RANK X IS CAST AT 45, AND THE PET THEN SUMMONS AT 45', () => {
  assert.ok(epic)
  assert.equal(effectiveSpellLevel(epic.tiers[0].at, 10), 45, '50 - floor(10 / 2)')
  const cast = petCastOf({ name: 'Manifest Elements X', ts: 1 })
  assert.equal(cast?.family.id, 'magEpic')
  assert.equal(cast?.rank, 10)
  // A level 45 magician who cast it: the summon's cap is its lowered cast level, 45.
  const s = petSetup(['magEpic'], ['MAG'], 45, { rankOf: noRank, casts: [{ name: 'Manifest Elements X', ts: 1 }] })
  assert.equal(s.pets[0].level, 45)
  assert.equal(s.pets[0].rank, 10)
})

test('THE EPIC PET COUNTS IN THE SCORE LIKE ANY OTHER', () => {
  const water = petSetup(['magWater'], ['MAG'], 50, noRank)
  const both = petSetup(['magWater', 'magEpic'], ['MAG'], 50, noRank)
  const alone = petSetup(['magEpic'], ['MAG'], 50, noRank)
  assert.equal(alone.ctx.baseHit, 38)
  assert.equal(alone.ctx.dw, 0.76)
  assert.equal(alone.ctx.backstab?.fist, 38)
  assert.equal(both.ctx.baseHit, (water.ctx.baseHit + 38) / 2, 'two pets share one inventory: their average')
  assert.deepEqual(alone.rule.pairs, [['WAR', 'MNK', 'ROG']], 'it can wear what any of its three classes wears')
})

test('THE FACTS TABLE CARRIES THE EPIC ROW WITH ITS MEASURED DAMAGE', () => {
  const rows = petFactRows({ mine: ['MAG'], level: 55, rank: 10, rankOf: noRank })
  const row = rows.find((r) => r.family.id === 'magEpic')
  assert.ok(row)
  assert.equal(row.petLevel, 55)
  assert.equal(row.damage, 76)
  assert.equal(row.dw, 76)
  assert.equal(row.dualsYet, 'unknown')
})

test('THE PROC SCALE LEAVES AN UNKNOWN DELAY OUT OF THE AVERAGE', async () => {
  const { procScale } = await import('../src/shared/pets/petProcWorth')
  const ctx = { baseHit: 20, dw: 0, cleave: 0 }
  assert.equal(procScale(50, ctx, [28, null], []).hitPerSec, procScale(50, ctx, [28], []).hitPerSec)
})
