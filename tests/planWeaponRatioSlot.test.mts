// WHERE A WEAPON'S RATIO COUNTS ON THE PLAN (hunt 2026-12-11, UP3) — `roleWeights.ts slotRatio`.
//
// The Plan route and its equip advisory read the same law as the BiS sheet's `tierWeights.ratioCounts`
// (BRANCH_NOTES "Kept laws": ratios only in the hands (1H, 2H) and RANGE (ranged); a 1H ratio in
// SECONDARY only for a dual-wield class). Before, Plan counted any weapon's ratio in PRIMARY,
// SECONDARY and RANGE for any class: Chill Dagger (states RANGE and SECONDARY) was advised into a
// cleric's Range slot on its melee ratio. A row that states no skill keeps the old reading.
//
// Synthetic rows; the scores are `roleValue`'s own numbers.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { GearRow } from '../src/shared/planner/gear'
import { candidatePool, roleValue, type PlanCorpora } from '../src/shared/planner/progressionPlan'
import type { GearOwnership, GearOwnershipMap, OwnedFact } from '../src/renderer/src/features/gear/gearOwnership'
import { ownedKeysOf, ownedSide, ownedUpgrades } from '../src/renderer/src/features/plan/planOwned'
import { offHandWeight } from '../src/shared/planner/meleeModel'
import { gearEffectiveRatio } from '../src/shared/planner/gearScale'

function row(over: Partial<GearRow> & Pick<GearRow, 'key' | 'name'>): GearRow {
  return { searchKey: over.name.toLowerCase(), slots: ['CHEST'], classes: [], races: ['ALL'], flags: [], quest: false, playerCrafted: false, stats: {}, effects: [], ...over }
}
function own(over: Partial<Pick<GearOwnership, 'facts' | 'looted' | 'exaltations'>>): GearOwnership {
  const facts = over.facts ?? []
  return { facts, exaltations: 0, owned: facts.length > 0, looted: false, lootedNotInDump: false, ...over }
}
const at = (place: OwnedFact['place'], count = 1): OwnedFact => ({ place, count })

const DAGGER = { DMG: 6, DELAY: 20, STR: 2 }
const BOW = { DMG: 20, DELAY: 40, DEX: 2 }

test('a 1H weapon`s ratio does not count in RANGE, for any class', () => {
  const stat = roleValue(DAGGER, 'dps', { slot: 'CHEST', classes: ['CLR'] })
  for (const classes of [['CLR'], ['ROG'], []] as const) {
    assert.equal(roleValue(DAGGER, 'dps', { slot: 'RANGE', classes, skill: '1H Piercing' }), roleValue(DAGGER, 'dps', { slot: 'CHEST', classes }))
  }
  assert.ok(roleValue(DAGGER, 'dps', { slot: 'PRIMARY', classes: ['CLR'], skill: '1H Piercing' }) > stat)
})

test('a 1H ratio counts in SECONDARY only for a dual-wield class (or no class picked)', () => {
  const offhand = (classes: readonly ('CLR' | 'ROG' | 'WAR' | 'BRD' | 'WIZ')[]): number => roleValue(DAGGER, 'dps', { slot: 'SECONDARY', classes, skill: '1H Piercing' })
  const main = (classes: readonly ('CLR' | 'ROG' | 'WAR' | 'BRD' | 'WIZ')[]): number => roleValue(DAGGER, 'dps', { slot: 'PRIMARY', classes, skill: '1H Piercing' })
  assert.equal(offhand(['CLR']), roleValue(DAGGER, 'dps', { slot: 'CHEST', classes: ['CLR'] }))
  assert.equal(offhand(['CLR', 'WIZ']), roleValue(DAGGER, 'dps', { slot: 'CHEST', classes: ['CLR', 'WIZ'] }))
  // 2026-12-12, the wiki's model: the off hand counts the plain ratio times its weight (dual wield
  // chance x its round factor, `meleeModel.offHandWeight`), the main hand adds the damage bonus.
  const mainRatio = gearEffectiveRatio(DAGGER, '1h') ?? 0
  for (const classes of [['ROG'], ['WAR'], ['BRD'], ['CLR', 'ROG'], []] as const) {
    const weight = offHandWeight(classes, 50).weight
    assert.ok(weight > 0.5 && weight < 0.6, `${classes.join('/')}: ${String(weight)}`)
    // Both are weapon rows (the same damped garnish), so they differ by the ratio term alone.
    assert.ok(Math.abs(main(classes) - offhand(classes) - (mainRatio - weight * (6 / 20)) * 40) < 0.002, classes.join('/'))
  }
})

test('a 2H ratio never counts in SECONDARY; a bow`s counts in RANGE and not in the hands', () => {
  const two = { DMG: 30, DELAY: 40 }
  assert.equal(roleValue(two, 'dps', { slot: 'SECONDARY', classes: ['WAR'], skill: '2H Slashing' }), roleValue(two, 'dps', { slot: 'CHEST', classes: ['WAR'] }))
  assert.ok(roleValue(two, 'dps', { slot: 'PRIMARY', classes: ['WAR'], skill: '2H Slashing' }) > 0)
  const ranged = roleValue(BOW, 'dps', { slot: 'RANGE', classes: ['RNG'], skill: 'Archery' })
  assert.equal(ranged, roleValue(BOW, 'dps', { classes: ['RNG'] }))
  assert.ok(ranged > roleValue(BOW, 'dps', { slot: 'CHEST', classes: ['RNG'] }))
  assert.equal(roleValue(BOW, 'dps', { slot: 'PRIMARY', classes: ['RNG'], skill: 'Archery' }), roleValue(BOW, 'dps', { slot: 'CHEST', classes: ['RNG'] }))
})

test('a row with no skill keeps the old reading: its plain ratio counts in every weapon slot, the off hand by dual wield', () => {
  const free = roleValue(DAGGER, 'dps', { classes: ['CLR'] })
  for (const slot of ['PRIMARY', 'RANGE'] as const) assert.equal(roleValue(DAGGER, 'dps', { slot, classes: ['CLR'] }), free, slot)
  // No known hand, so no damage bonus; in the off hand it swings only for a dual wielder, at the off hand's weight (2026-12-12).
  assert.equal(roleValue(DAGGER, 'dps', { slot: 'SECONDARY', classes: ['CLR'] }), roleValue(DAGGER, 'dps', { slot: 'CHEST', classes: ['CLR'] }))
  assert.ok(roleValue(DAGGER, 'dps', { slot: 'SECONDARY', classes: ['ROG'] }) < roleValue(DAGGER, 'dps', { slot: 'PRIMARY', classes: ['ROG'] }))
})

test('the equip advisory does not put a banked melee dagger in a cleric`s Range or off hand on its ratio', () => {
  const sword = row({ key: 'big sword', name: 'Big Sword', slots: ['PRIMARY'], skill: '1H Slashing', stats: { DMG: 20, DELAY: 20 } })
  const rangeStat = row({ key: 'stat stone', name: 'Stat Stone', slots: ['RANGE'], stats: { AC: 5, STR: 5 } })
  const dagger = row({ key: 'chill dagger', name: 'Chill Dagger', slots: ['RANGE', 'SECONDARY'], skill: '1H Slashing', stats: { DMG: 6, DELAY: 20 } })
  const shield = row({ key: 'shield', name: 'Shield', slots: ['SECONDARY'], skill: 'Shield', stats: { AC: 10 } })
  const byKey = new Map([sword, rangeStat, dagger, shield].map((r) => [r.key, r]))
  const map: GearOwnershipMap = new Map([
    [sword.key, own({ facts: [at('equipped')] })],
    [rangeStat.key, own({ facts: [at('equipped')] })],
    [shield.key, own({ facts: [at('equipped')] })],
    [dagger.key, own({ facts: [at('bank')] })]
  ])
  const keys = ownedKeysOf(map)
  const cleric = { role: 'dps' as const, classes: ['CLR' as const] }
  assert.deepEqual(ownedUpgrades(keys, byKey, ownedSide(keys, byKey, cleric), cleric), [])
  // A rogue swings it from the off hand, so the dagger's ratio beats the shield there.
  const rogue = { role: 'dps' as const, classes: ['ROG' as const] }
  assert.deepEqual(
    ownedUpgrades(keys, byKey, ownedSide(keys, byKey, rogue), rogue).map((u) => [u.name, u.slot]),
    [['Chill Dagger', 'SECONDARY']]
  )
})

test('the route scores a melee weapon stating RANGE as the stat item it is there', () => {
  const dagger = row({ key: 'chill dagger', name: 'Chill Dagger', slots: ['RANGE'], skill: '1H Slashing', stats: DAGGER, wikiSources: [{ mob: 'a kobold', zone: 'Crushbone' }] })
  const corpora: PlanCorpora = { gear: [dagger], profiles: new Map(), mobLevel: () => 10, con: () => 'even', owned: new Set(), ownedBestBySlot: new Map() }
  const [cand] = candidatePool({ classes: ['CLR'], role: 'dps', eraOnly: false }, corpora)
  assert.equal(cand.score, roleValue(DAGGER, 'dps', { slot: 'CHEST', classes: ['CLR'] }))
})
