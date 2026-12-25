// The pet wishlist (src/shared/pets/petWish.ts): what the pets could use that the character does
// not own, by what each adds to the best set of what they own over all the pet's slots; era gate; search.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { GearRow } from '../src/shared/planner/gear'
import type { PetCandidate } from '../src/shared/pets/petPlan'
import { filterPetWish, petWishView, type PetWishInput, type PetWishRow, type PetWishSource } from '../src/shared/pets/petWish'
import { togglePetType, sanitizePetTypes, defaultPetTypes, newerPetGear, petSetup } from '../src/shared/pets/petSetup'

const row = (name: string, slots: string[], classes: string[], stats: Record<string, number>): PetWishSource =>
  ({ key: name.toLowerCase(), name, searchKey: name.toLowerCase(), slots, classes, races: ['ALL'], flags: [], quest: false, playerCrafted: false, stats, effects: [] }) as unknown as PetWishSource
const owned = (r: GearRow): PetCandidate => ({ id: r.name, label: r.name, row: r, where: 'Bank 1, slot 1', onPet: false, worn: false, proc: null })

const rule = { pairs: [['WAR', 'BST']] as never[], mine: ['WAR', 'SHM'] as never[] }
const ctx = { baseHit: 40, dw: 0.55, cleave: 0.25 }
const STR_BELT = row('Strong Belt', ['WAIST'], ['WAR'], { STR: 10 })
const BIG_BELT: PetWishSource = { ...row('Giant Belt', ['WAIST'], ['WAR'], { STR: 30 }), dropMobs: ['a giant'], dropZones: ['Rathe Mountains'] }
const SMALL_BELT = row('Weak Belt', ['WAIST'], ['WAR'], { STR: 5 })
const ROGUE_MASK = row('Rogue Mask', ['FACE'], ['ROG'], { DEX: 20 })
const KUNARK_BELT = row('Kunark Belt', ['WAIST'], ['WAR'], { STR: 50 })

const input = (index: PetWishSource[]) => ({ index, owned: [owned(STR_BELT)], rule, ctx, mode: 'damage' as const, slots: 4, hidden: (r: GearRow) => r.name === 'Kunark Belt' })

const petWishRows = (i: PetWishInput): PetWishRow[] => petWishView(i).rows

test('the wishlist lists only gains over the best owned copy, biggest first, never what you own, never out of era', () => {
  const rows = petWishRows(input([STR_BELT, BIG_BELT, SMALL_BELT, ROGUE_MASK, KUNARK_BELT]))
  assert.deepEqual(rows.map((r) => r.row.name), ['Giant Belt'], 'the owned belt, the weaker belt, the unusable mask and the out-of-era belt stay off')
  assert.equal(rows[0].slot, 'WAIST')
  assert.ok(rows[0].gain > 0)
})

test('the wishlist search reaches the drop mob and zone', () => {
  const rows = petWishRows(input([BIG_BELT]))
  assert.equal(filterPetWish(rows, 'ALL', 'rathe').length, 1)
  assert.equal(filterPetWish(rows, 'FACE', '').length, 0)
})

const lore = (r: PetWishSource): PetWishSource => ({ ...r, flags: ['Lore Equipped'] })

test("THE GAIN IS THE WHOLE SET'S: an item for a wear slot you own nothing for gains only what it adds over what it pushes out", () => {
  const have = [row('Belt', ['WAIST'], ['WAR'], { STR: 40 }), row('Cap', ['HEAD'], ['WAR'], { STR: 20 })]
  const goGet = [row('Weak Cloak', ['BACK'], ['WAR'], { STR: 15 }), row('Good Cloak', ['BACK'], ['WAR'], { STR: 30 })]
  const wish = (slots: number, own = have): PetWishRow[] => petWishRows({ ...input(goGet), owned: own.map(owned), slots, hidden: () => false })
  // The pet's two slots are full: the Weak Cloak would push out the better Cap, the Good Cloak gains only 10 STR over it.
  const full = wish(2)
  assert.deepEqual(full.map((r) => r.row.name), ['Good Cloak'])
  const alone = wish(1, []).find((r) => r.row.name === 'Good Cloak')!
  assert.ok(Math.abs(full[0].gain - alone.gain / 3) < 1e-9, 'a third of its 30 STR')
  assert.ok(Math.abs(full[0].score - alone.score) < 1e-9, 'its share of the set is all of it')
  // A free pet slot: both gain what they add.
  const free = wish(3)
  assert.deepEqual(free.map((r) => r.row.name), ['Good Cloak', 'Weak Cloak'])
  assert.ok(free.every((r) => Math.abs(r.gain - r.score) < 1e-9))
})

test("the wishlist's gain knows the set: haste beside better haste adds nothing, an off hand needs its main hand, a Lore copy counts once", () => {
  const weapon = (name: string, slots: string[], dmg: number): PetWishSource => ({ ...row(name, slots, ['WAR'], { DMG: dmg, DELAY: 20 }), skill: '1H Slashing' }) as PetWishSource
  const base = { ...input([]), hidden: () => false }
  const slow = row('Slow Gloves', ['HANDS'], ['WAR'], { HASTE: 20 })
  assert.deepEqual(petWishRows({ ...base, index: [slow], owned: [owned(row('Fast Belt', ['WAIST'], ['WAR'], { HASTE: 41 }))] }), [])
  const side = weapon('Side Blade', ['SECONDARY'], 10)
  assert.deepEqual(petWishRows({ ...base, index: [side], owned: [] }), [], 'nothing in the main hand')
  assert.equal(petWishRows({ ...base, index: [side], owned: [owned(weapon('Blade', ['PRIMARY'], 10))] })[0].slot, 'SECONDARY')
  const ring = lore(row('Ring', ['FINGER'], ['WAR'], { STR: 30 }))
  const twice = [{ ...owned(ring), id: 'a' }, { ...owned(ring), id: 'b' }]
  assert.deepEqual(petWishRows({ ...base, index: [row('Band', ['FINGER'], ['WAR'], { STR: 10 })], owned: twice, slots: 2 }).map((r) => r.row.name), ['Band'], 'two copies of a Lore ring fill one of the two places')
})

test('nothing is hidden without a count: what the wider gate would list, past the limit too', () => {
  const many = Array.from({ length: 70 }, (_, i) => row(`Belt ${String(i)}`, ['WAIST'], ['WAR'], { STR: 20 + i }))
  const late = (r: GearRow): boolean => Number(r.name.slice(5)) >= 65
  const v = petWishView({ ...input(many), hidden: late }, () => false)
  assert.equal(v.rows.length, 60)
  assert.equal(v.hidden, 5, 'five of the wider list are not out yet, though both lists are full')
  assert.ok(!v.rows.some((r) => late(r.row)))
  assert.equal(petWishView(input(many)).hidden, 0)
})

test('pet picks: toggle keeps one and at most three, a stored list is read back clean, defaults follow the loadout', () => {
  assert.deepEqual(togglePetType(['shm'], 'shm'), ['shm'], 'the last pick stays')
  assert.deepEqual(togglePetType(['shm', 'bst', 'nec'], 'enc'), ['bst', 'nec', 'enc'], 'the oldest drops past three')
  assert.deepEqual(sanitizePetTypes(['shm', 'nope', 'shm', 'bst']), ['shm', 'bst'])
  assert.equal(sanitizePetTypes('x'), null)
  assert.deepEqual(defaultPetTypes(['WAR', 'MNK', 'SHM'] as never[], 50), ['shm'])
  assert.deepEqual(defaultPetTypes(['MAG', 'NEC'] as never[], 40), ['magWater', 'nec'])
})

test('the kept check: the newer of the stored one and the log\'s wins', () => {
  const a = { ts: 1, items: [] }
  const b = { ts: 2, items: [{ slot: 'Primary', name: 'Fangol +10' }] }
  const now = b.ts + 1_000
  assert.equal(newerPetGear(a, b, now), b)
  assert.equal(newerPetGear(b, a, now), b)
  assert.equal(newerPetGear(b, null, now), b)
  assert.equal(newerPetGear(b, { ...b, items: [...b.items] }, now), b, 'the same check: the stored copy, so its identity holds across snapshots')
})

test("a stored check stamped hours ahead of the PC never hides the log's new one (fork #51: the game's clock in another zone)", () => {
  const now = Date.parse('2026-12-23T19:31:00')
  const ahead = { ts: now + 5 * 3_600_000, items: [{ slot: 'Primary', name: 'Fangol +9' }] }
  const fresh = { ts: now - 5_000, items: [{ slot: 'Primary', name: 'Fangol +10' }] }
  assert.equal(newerPetGear(ahead, fresh, now), fresh)
  assert.equal(newerPetGear(ahead, { ...ahead }, now), ahead, 'the log still says the same check: nothing moves')
  assert.equal(newerPetGear({ ...ahead, ts: now + 2_000 }, fresh, now)?.ts, now + 2_000, 'a second or two is no other zone')
})

test('no pet picked: the rule falls back to WAR, every summoned pet being a Warrior', () => {
  const s = petSetup([], ['SHM'] as never[], 50, () => undefined)
  assert.deepEqual(s.rule.pairs, [['WAR']])
  assert.equal(s.petLevel, null)
})

test('Pet facts: one row per pet type at your level, dual wield start levels from the Pet Guide with "?" as unknown', async () => {
  const { petFactRows, PET_RULES } = await import('../src/shared/pets/petRules')
  const { PET_FAMILIES, petDualWield, petFamily, petTierAt } = await import('../src/shared/pets/petFacts')
  const rows = petFactRows({ mine: ['SHM'] as never[], level: 50, rank: 10, rankOf: (spell) => (spell === 'Frenzied Spirit' ? 10 : undefined) })
  assert.equal(rows.length, PET_FAMILIES.length)
  const shm = rows.find((r) => r.family.id === 'shm')
  assert.equal(shm?.tier.spell, 'Frenzied Spirit')
  assert.equal(shm?.yours, true)
  assert.equal(shm?.ownRank, 10, 'your rank from the cast line')
  assert.equal(shm?.petLevel, 46, 'Frenzied Spirit X at 50: 36 + 10, as the Pet window shows')
  assert.equal(shm?.damage, 40, 'fist 20 x (1 + 10/10)')
  assert.equal(rows.find((r) => r.family.id === 'enc')?.dualsYet, 'unknown', 'the guide says "?"')
  const low = petFactRows({ mine: [] as never[], level: 1, rank: 0, rankOf: () => undefined })
  assert.equal(low.find((r) => r.family.id === 'bst')?.dualsYet, 'no', 'a level 1 warder is below its dual wield level 5')
  assert.equal(low.find((r) => r.family.id === 'shm')?.ownRank, null)
  assert.equal(petFamily('bst')?.dualWieldFrom, 5)
  assert.equal(petFamily('shm')?.dualWieldFrom, null)
  const bst = petFamily('bst')!
  assert.equal(petDualWield(bst, petTierAt(bst, 4), 4), 0, 'below its dual wield level the pet uses one hand')
  assert.ok(PET_RULES.some((r) => r.status === 'Verified' && /current loadout/.test(r.rule)))
})
