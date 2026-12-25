// The Pet Den's Best in slot sheet (src/shared/pets/petSheet.ts; Malkil, 2026-12-12): the best set
// from every item the pets can use, against every set by brute force; the gates (era, unobtainable,
// temporary, excluded, held); one copy of a Lore item, two of any other; the next five; the pet's own
// item on a tie; and over the real corpus the prefilter's answer and its time.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import itemsJson from '../src/main/data/items.json'
import type { ItemDbFile } from '../src/main/itemsDb'
import { buildGearIndex } from '../src/main/planner/gearIndex'
import { eraUnconfirmed } from '../src/renderer/src/features/planner/plannerData'
import { petStatPairs, petStats, petStatText } from '../src/renderer/src/features/pets/petBisText'
import { canPlace, gearByKey, petWornRows, petPlan, planValue, storageCandidates, type PetCandidate, type PetPick } from '../src/shared/pets/petPlan'
import type { PetMode } from '../src/shared/pets/petScore'
import { petSetup } from '../src/shared/pets/petSetup'
import { petSheet, type PetSheet, type PetSheetInput } from '../src/shared/pets/petSheet'
import type { GearRow } from '../src/shared/planner/gear'

const BASE = { full: 0, fraction: 0 }
const row = (name: string, slots: string[], stats: Record<string, number>, more: Partial<GearRow> = {}): GearRow =>
  ({ key: name.toLowerCase(), name, searchKey: name.toLowerCase(), slots, classes: ['WAR'], races: ['ALL'], flags: [], quest: false, playerCrafted: false, stats, effects: [], ...more }) as unknown as GearRow
const sword = (name: string, dmg: number, more: Partial<GearRow> = {}, stats: Record<string, number> = {}): GearRow => row(name, ['PRIMARY', 'SECONDARY'], { DMG: dmg, DELAY: 20, ...stats }, { skill: '1H Slashing', ...more })
const rule = { pairs: [['WAR', 'BST']] as never[], mine: ['WAR', 'SHM'] as never[] }
const ctx = { baseHit: 40, dw: 0.55, cleave: 0.25 }
const input = (rows: GearRow[], more: Partial<PetSheetInput> = {}): PetSheetInput => ({ rows, state: BASE, worn: [], storage: [], rule, slots: 3, mode: 'damage', ctx, admit: () => true, excluded: new Set(), ...more })
const names = (s: PetSheet): string[] => s.cards.flatMap((c) => (c.pick ? [c.pick.cand.row.name] : []))
const worn = (rows: GearRow[], items: { slot: string; name: string }[]) => petWornRows({ ts: 1, items }, gearByKey(rows))

/** The best score of any set of up to `slots` items, by trying them all. */
function bruteForce(rows: readonly GearRow[], slots: number, mode: PetMode): number {
  const copies: PetCandidate[] = rows.flatMap((r) => (r.flags.length > 0 ? [0] : [0, 1]).map((n) => ({ id: `${r.key}#${String(n)}`, label: r.name, row: r, where: '', onPet: false, worn: false, proc: null })))
  let best = 0
  const go = (from: number, picks: PetPick[]): void => {
    best = Math.max(best, planValue(picks, mode, ctx))
    if (picks.length === slots) return
    for (let i = from; i < copies.length; i++) for (const slot of copies[i].row.slots) if (canPlace(picks, copies[i], slot)) go(i + 1, [...picks, { cand: copies[i], slot }])
  }
  go(0, [])
  return best
}

/** A small repeatable random source. */
function dice(seed: number): (n: number) => number {
  let x = seed
  return (n) => {
    x = (x * 1103515245 + 12345) % 2147483648
    return x % n
  }
}

test('THE BEST SET: the sheet scores what trying every set scores, in every mode', () => {
  const armor = ['WAIST', 'HEAD', 'WRIST', 'HANDS']
  for (let seed = 1; seed <= 60; seed++) {
    const d = dice(seed * 7919)
    const lore = (): Partial<GearRow> => (d(2) === 0 ? { flags: ['Lore Equipped'] } : {})
    const stats = (): Record<string, number> => ({ STR: d(30), DEX: d(30), AC: d(40), STA: d(20), ...(d(3) === 0 ? { HASTE: 10 + d(40) } : {}) })
    const rows = [
      ...Array.from({ length: 4 }, (_, i) => sword(`Sword ${String(i)}`, 8 + d(14), lore(), stats())),
      row('Great Axe', ['PRIMARY'], { DMG: 30 + d(25), DELAY: 40, ...stats() }, { skill: '2H Slashing' }),
      // Some real items fit two wear slots, or a hand and a wear slot (Spirit Wracked Cord, Cinctured Whip).
      ...Array.from({ length: 5 }, (_, i) => row(`Armor ${String(i)}`, [...new Set([armor[d(4)], armor[d(4)]])], stats(), lore())),
      sword('Whip', 5 + d(10), { slots: ['PRIMARY', 'SECONDARY', 'WAIST'] as never, flags: ['Lore Equipped'] }, stats()),
      // A weapon worn in Hands swings in an empty hand (Malkil, 2026-12-18; Celestial Fists).
      row('Fists', ['HANDS'], { DMG: 8 + d(16), DELAY: 20, ...stats() }, { skill: 'Hand to Hand', flags: ['Lore Equipped'] })
    ]
    for (const mode of ['damage', 'tank', 'balanced'] as const) {
      const s = petSheet(input(rows, { mode }))
      const best = bruteForce(rows, 3, mode)
      assert.ok(Math.abs(s.total - best) < 1e-6, `seed ${String(seed)} ${mode}: sheet ${String(s.total)}, best ${String(best)} (${names(s).join(', ')})`)
    }
  }
})

test('a Lore item is placed once; any other weapon may fill both hands', () => {
  assert.deepEqual(names(petSheet(input([sword('Fist', 20)]))), ['Fist', 'Fist'])
  assert.deepEqual(names(petSheet(input([sword('Fist', 20, { flags: ['Lore Item'] })]))), ['Fist'])
})

test('a slot nothing helps stays an empty card, one card per pet slot', () => {
  const s = petSheet(input([sword('Blade', 20, { flags: ['Lore Item'] })]))
  assert.deepEqual(s.cards.map((c) => [c.order, c.slot]), [[1, 'PRIMARY'], [2, undefined], [3, undefined]])
})

test('the gates: class, era, unobtainable, Temporary and excluded; a held copy passes the era and unobtainable ones only', () => {
  const rows = [
    row('Rogue Belt', ['WAIST'], { STR: 90 }, { classes: ['ROG'] } as never),
    row('Summoned: Belt', ['WAIST'], { STR: 80 }),
    row('GM Belt', ['WAIST'], { STR: 70 }, { unobtainable: true } as never),
    row('Velious Belt', ['WAIST'], { STR: 60 }),
    row('Plain Belt', ['WAIST'], { STR: 10 })
  ]
  const admit = (r: GearRow): boolean => r.name !== 'Velious Belt'
  assert.deepEqual(names(petSheet(input(rows, { admit }))), ['Plain Belt'])
  const hold = (name: string): PetCandidate => ({ id: name, label: name, row: rows.find((r) => r.name === name)!, where: 'Bank 1, slot 1', onPet: false, worn: false, proc: null })
  const held = petSheet(input(rows, { admit, storage: [hold('Velious Belt'), hold('Summoned: Belt')] }))
  assert.deepEqual(names(held), ['Velious Belt'])
  assert.equal(held.cards[0].pick?.owned, true)
  assert.equal(held.cards[0].pick?.cand.where, 'Bank 1, slot 1')
  const without = petSheet(input(rows, { admit, excluded: new Set(['plain belt']) }))
  assert.deepEqual(names(without), [], 'the excluded belt is gone')
})

test('pets use no Range or Ammo slot', () => {
  assert.deepEqual(names(petSheet(input([row('Bow', ['RANGE'], { STR: 50 }), row('Arrow', ['AMMO'], { STR: 50 })]))), [])
})

test('what the pet wears: the same item is kept on a tie, a better one is compared with it, the rest is left out by name', () => {
  const rows = [row('Belt B', ['WAIST'], { STR: 20 }), row('Belt A', ['WAIST'], { STR: 20 }), row('Old Cap', ['HEAD'], { STR: 5 }), row('New Cap', ['HEAD'], { STR: 15 }), row('Cloak', ['BACK'], { AC: 5 })]
  const s = petSheet(input(rows, { worn: worn(rows, [{ slot: 'Waist', name: 'Belt A' }, { slot: 'Head', name: 'Old Cap' }, { slot: 'Back', name: 'Cloak' }]) }))
  const [head, waist] = s.cards
  assert.deepEqual([waist.slot, waist.pick?.cand.row.name, waist.pick?.cand.onPet], ['WAIST', 'Belt A', true])
  assert.deepEqual([head.slot, head.pick?.cand.row.name, head.worn?.label], ['HEAD', 'New Cap', 'Old Cap'])
  assert.ok(head.worn!.item!.score < head.pick!.score)
  assert.deepEqual(s.leftOut, ['Old Cap', 'Cloak'])
  assert.ok(s.total > s.now)
})

test("the pet's gear is scored at the slider's tier, not its own", () => {
  const rows = [row('Belt', ['WAIST'], { STR: 20 })]
  const gear = worn(rows, [{ slot: 'Waist', name: 'Belt +10' }])
  const at0 = petSheet(input(rows, { worn: gear }))
  assert.equal(at0.now, at0.total)
  assert.ok(petSheet(input(rows, { worn: gear, state: { full: 10, fraction: 0 } })).now > at0.now)
})

test('the next five for a wear slot, best first, each counted inside the set (haste does not stack)', () => {
  const belts = [60, 50, 40, 30, 20, 15, 10].map((n) => row(`Belt ${String(n)}`, ['WAIST'], { STR: n }))
  const s = petSheet(input([...belts, row('Haste Belt', ['WAIST'], { HASTE: 20 }), row('Haste Gloves', ['HANDS'], { HASTE: 41 })]))
  const waist = s.cards.find((c) => c.slot === 'WAIST')
  assert.equal(waist?.pick?.cand.row.name, 'Belt 60')
  assert.deepEqual(waist?.next.map((n) => n.cand.row.name), ['Belt 50', 'Belt 40', 'Belt 30', 'Belt 20', 'Belt 15'], "the belt's 20% adds nothing beside the gloves' 41%")
})

test("a two-hander's card counts a one-hander with its off hand: a pair of fists, a Lore one with another, and what gives way for it", () => {
  const staff = row('Great Staff', ['PRIMARY'], { DMG: 40, DELAY: 40 }, { skill: '2H Blunt' })
  const fist = row('Fist', ['PRIMARY', 'SECONDARY'], { DMG: 10, DELAY: 20 }, { skill: 'Hand to Hand' })
  const value = (...picks: [GearRow, string][]): number => planValue(picks.map(([r, slot], i) => ({ cand: { id: `${r.key}#${String(i)}`, label: r.name, row: r, where: '', onPet: false, worn: false, proc: null }, slot: slot as never })), 'damage', ctx)
  const pairOfFists = value([fist, 'PRIMARY'], [fist, 'SECONDARY'])
  assert.ok(value([staff, 'PRIMARY']) > pairOfFists && pairOfFists > value([fist, 'PRIMARY']), 'the staff beats the pair, the pair beats one fist')

  // A free pet slot: no Secondary card, and the fist's entry is the pair (the off hand once scored empty).
  const free = petSheet(input([staff, fist]))
  assert.deepEqual(names(free), ['Great Staff'])
  assert.ok(!free.cards.some((c) => c.slot === 'SECONDARY'), 'no Secondary card beside a two-hander')
  const [fistNext] = free.cards[0].next
  assert.deepEqual([fistNext.cand.row.name, fistNext.pair?.twin, fistNext.pair?.off.cand.row.name, fistNext.pair?.displaces], ['Fist', true, 'Fist', undefined])
  assert.notEqual(fistNext.pair?.off.cand.id, fistNext.cand.id, 'two copies, one in each hand')
  assert.ok(Math.abs(fistNext.score - pairOfFists) < 1e-9, `the pair's ${String(pairOfFists)}, not one fist's`)
  assert.ok(fistNext.score < free.cards[0].pick!.score)

  // No slot free: the set's item whose leaving costs least gives way, and the score is the set's without it.
  const belt = row('Belt', ['WAIST'], { STR: 10 })
  const full = petSheet(input([staff, fist, belt], { slots: 2 }))
  assert.deepEqual(names(full), ['Great Staff', 'Belt'])
  const swap = full.cards.find((c) => c.slot === 'PRIMARY')!.next[0]
  assert.deepEqual([swap.pair?.twin, swap.pair?.displaces?.row.name], [true, 'Belt'])
  assert.ok(Math.abs(swap.score - (pairOfFists - value([belt, 'WAIST']))) < 1e-9, 'the pair in the staff and belt places, against the set without the staff')

  // A Lore fist has one copy: it pairs with the best other off hand, never with itself.
  const loreFist = row('Fist', ['PRIMARY', 'SECONDARY'], { DMG: 10, DELAY: 20 }, { skill: 'Hand to Hand', flags: ['Lore Item'] })
  const lore = petSheet(input([staff, loreFist, sword('Dagger', 6)]))
  const loreNext = lore.cards[0].next.find((n) => n.cand.row.name === 'Fist')
  assert.deepEqual([loreNext?.pair?.twin, loreNext?.pair?.off.cand.row.name], [false, 'Dagger'])
  assert.equal(lore.cards[0].next.filter((n) => n.pair !== undefined && [n.cand.row.name, n.pair.off.cand.row.name].sort().join() === 'Dagger,Fist').length, 1, 'the same two items with the hands swapped are listed once')

  // Without a free slot or anything to give way (one pet slot), a one-hander stands alone.
  const one = petSheet(input([staff, fist], { slots: 1 }))
  assert.equal(one.cards[0].next[0].pair, undefined)
})

// Feedback the owner passed on, 2026-12-25: "All pet slots are considered 'Any' slots. As long as there's no
// overlapping ... always recommend the best gear for each slot."
const cardOf = (s: PetSheet, slot: string): PetSheet['cards'][number] => s.cards.find((c) => c.slot === slot)!
const nextNames = (s: PetSheet, slot: string): string[] => cardOf(s, slot).next.map((n) => n.cand.row.name)

test("an armor card's next best come from every wear slot, each with its own, and never double a wear slot the set holds", () => {
  const rows = [row('Crown', ['HEAD'], { STR: 60 }), row('Belt', ['WAIST'], { STR: 50 }), row('Hood', ['HEAD'], { STR: 10 }), row('Straps', ['ARMS'], { STR: 40 }), row('Old Belt', ['WAIST'], { STR: 45 })]
  const s = petSheet(input(rows, { slots: 2 }))
  assert.deepEqual(names(s), ['Crown', 'Belt'])
  // Old Belt would be a second WAIST item beside the Belt: not on the Crown's card, first on the Belt's own.
  assert.deepEqual(cardOf(s, 'HEAD').next.map((n) => [n.cand.row.name, n.slot]), [['Straps', 'ARMS'], ['Hood', 'HEAD']])
  assert.deepEqual(cardOf(s, 'WAIST').next.map((n) => [n.cand.row.name, n.slot]), [['Old Belt', 'WAIST'], ['Straps', 'ARMS']])
  assert.ok(cardOf(s, 'HEAD').anySlot)
})

test('a paired wear slot takes a second item, never a third; a Lore item in the set is not offered again', () => {
  const lore = { flags: ['Lore Equipped'] } as Partial<GearRow>
  const rows = [row('Crown', ['HEAD'], { STR: 60 }), row('Ring A', ['FINGER'], { STR: 50 }, lore), row('Ring B', ['FINGER'], { STR: 40 }, lore), row('Ring C', ['FINGER'], { STR: 30 }, lore)]
  assert.deepEqual(nextNames(petSheet(input(rows, { slots: 2 })), 'HEAD'), ['Ring B', 'Ring C'], 'one ring in the set: another fits, the Lore one not twice')
  assert.deepEqual(nextNames(petSheet(input(rows, { slots: 3 })), 'HEAD'), [], 'two rings in the set: no third')
  const plain = [row('Crown', ['HEAD'], { STR: 60 }), row('Ring A', ['FINGER'], { STR: 50 })]
  assert.deepEqual(nextNames(petSheet(input(plain, { slots: 2 })), 'HEAD'), ['Ring A'], 'not Lore: a second one')
})

test('an item that fits once another of the set moves to its other wear slot is offered', () => {
  const rows = [row('Crown', ['HEAD'], { STR: 60 }), row('Cord', ['WAIST', 'HEAD'], { STR: 50 }, { flags: ['Lore Equipped'] }), row('Belt', ['WAIST'], { STR: 40 }), row('Hood', ['HEAD'], { STR: 10 })]
  const s = petSheet(input(rows, { slots: 2 }))
  assert.deepEqual(s.cards.map((c) => [c.pick?.cand.row.name, c.slot]), [['Crown', 'HEAD'], ['Cord', 'WAIST']])
  assert.deepEqual(cardOf(s, 'HEAD').next.map((n) => [n.cand.row.name, n.slot]), [['Belt', 'WAIST'], ['Hood', 'HEAD']])
})

test('a next best in another wear slot stands beside what the pet wears there, not in the card\'s slot', () => {
  const rows = [row('Crown', ['HEAD'], { STR: 60 }), row('Hood', ['HEAD'], { STR: 10 }), row('Straps', ['ARMS'], { STR: 40 }), row('Old Sleeves', ['ARMS'], { STR: 20 }), row('Cape', ['BACK'], { STR: 5 })]
  const s = petSheet(input(rows, { slots: 1, worn: worn(rows, [{ slot: 'Head', name: 'Hood' }, { slot: 'Arms', name: 'Old Sleeves' }]) }))
  const { worn: at, next } = cardOf(s, 'HEAD')
  assert.equal(at?.label, 'Hood')
  const by = (n: string) => next.find((x) => x.cand.row.name === n)!
  assert.equal(by('Straps').worn?.label, 'Old Sleeves')
  assert.ok(Math.abs(by('Straps').worn!.item!.score - by('Old Sleeves').score) < 1e-9)
  assert.equal(by('Old Sleeves').worn?.item?.cand.row.name, 'Old Sleeves', 'the pet wears it: it is marked')
  assert.equal(by('Hood').worn, undefined, "the card's own wear slot reads the card's worn item")
  assert.equal(by('Cape').worn, undefined, 'nothing worn there')
})

test("a weapon's card keeps its own wear slot's list, and so does a Hands weapon that swings in an empty hand", () => {
  const lore = { flags: ['Lore Equipped'] } as Partial<GearRow>
  const fists = row('Fists', ['HANDS'], { DMG: 22, DELAY: 20 }, { skill: 'Hand to Hand', ...lore })
  const rows = [row('Main Blade', ['PRIMARY'], { DMG: 40, DELAY: 20 }, { skill: '1H Slashing', ...lore }), row('Old Blade', ['PRIMARY'], { DMG: 30, DELAY: 20 }, { skill: '1H Slashing', ...lore }), fists, row('Gloves', ['HANDS'], { STR: 20 }), row('Belt', ['WAIST'], { STR: 100 }), row('Helm', ['HEAD'], { STR: 90 })]
  const s = petSheet(input(rows, { slots: 3 }))
  assert.deepEqual(names(s), ['Main Blade', 'Fists', 'Belt'])
  assert.deepEqual(s.cards.map((c) => c.anySlot), [false, false, true])
  assert.deepEqual([nextNames(s, 'PRIMARY'), nextNames(s, 'HANDS')], [['Old Blade'], ['Gloves']])
  // Tank counts no swing: there the same item is a pair of gloves like any other.
  const tank = petSheet(input([row('Fists', ['HANDS'], { DMG: 22, DELAY: 20, AC: 9 }, { skill: 'Hand to Hand', ...lore }), row('Helm', ['HEAD'], { AC: 5 })], { slots: 1, mode: 'tank' }))
  assert.deepEqual(nextNames(tank, 'HANDS'), ['Helm'])
})

test('the card words: the numbers the score reads, and the table pairs them', () => {
  const axe = row('Axe', ['PRIMARY'], { DMG: 40, DELAY: 40, STR: 10, AC: 5 }, { skill: '2H Slashing' })
  const blade = sword('Blade', 10, {}, { HASTE: 20 })
  assert.deepEqual(petStats(axe, 'PRIMARY', 'damage', ctx).map((s) => s.label), ['2H ratio', 'STR'])
  assert.deepEqual(petStats(axe, 'PRIMARY', 'tank', ctx).map((s) => s.label), ['2H ratio', 'AC'])
  assert.deepEqual(petStatPairs(petStats(axe, 'PRIMARY', 'damage', ctx), petStats(blade, 'PRIMARY', 'damage', ctx)).map((r) => [r.label, r.best, r.worn, r.diff, r.ahead]), [
    ['2H ratio', '1.00', '-', '+1.00', 'best'],
    ['STR', '+10', '-', '+10', 'best'],
    ['1H ratio', '-', '0.50', '\u22120.50', 'worn'],
    ['Haste', '-', '20%', '\u221220%', 'worn']
  ])
  // A weapon worn in Hands shows its ratio, worded as the empty hand's (Malkil, 2026-12-18; Celestial Fists).
  const fists = row('Celestial Fists', ['HANDS'], { DMG: 22, DELAY: 26, STR: 20 }, { skill: 'Hand to Hand' })
  assert.deepEqual(petStats(fists, 'HANDS', 'damage', ctx).map((s) => [s.label, petStatText(s)]), [['1H ratio, in an empty hand', '0.85'], ['STR', '+20']])
  assert.deepEqual(petStats(row('Gloves', ['HANDS'], { STR: 5 }), 'HANDS', 'damage', ctx).map((s) => s.label), ['STR'])
})

// Malkil, 2026-12-20: "the pet's item slots are all flexible and should not be tied to a gear type". Beside a weapon worn in
// Hands an empty off hand still swings it, and the pet slot an off-hand weapon would hold can take an item elsewhere: the off
// hand's next best lists only a weapon that adds more than that (Blade of Tactics and Whistling Fists beside Ragebringer did not).
test("a hand's next best beside a Hands weapon must beat the empty hand plus the best item the freed pet slot could hold", () => {
  const lore = { flags: ['Lore Equipped'] } as Partial<GearRow>
  const off = (name: string, dmg: number, attack: number): GearRow => row(name, ['SECONDARY'], { DMG: dmg, DELAY: 20, ATTACK: attack * 5 }, { skill: '1H Slashing', ...lore })
  const fists = row('Fists', ['HANDS'], { DMG: 22, DELAY: 20, STR: 133 }, { skill: 'Hand to Hand', ...lore })
  const rows = [row('Main Blade', ['PRIMARY'], { DMG: 40, DELAY: 20 }, { skill: '1H Slashing', ...lore }), fists, off('Rage', 20, 80), off('Weak', 18, 20), off('Fair', 18, 60), row('Belt', ['WAIST'], { STR: 100 }, lore), row('Helm', ['HEAD'], { STR: 67 }, lore)]
  const nextOf = (s: PetSheet): string[] => s.cards.find((c) => c.slot === 'SECONDARY')?.next.map((n) => n.cand.row.name) ?? []
  const sheet = petSheet(input(rows, { slots: 4 }))
  assert.deepEqual(names(sheet), ['Main Blade', 'Rage', 'Fists', 'Belt'])
  // Weak adds a little over the Fists' swing (its ATK), less than the Helm the freed pet slot would hold instead.
  const at = (name: string, slot: string): PetPick => ({ cand: { id: name, label: name, row: rows.find((r) => r.name === name) as GearRow, where: '', onPet: false, worn: false, proc: null }, slot }) as PetPick
  const rest = [at('Main Blade', 'PRIMARY'), at('Fists', 'HANDS'), at('Belt', 'WAIST')]
  const gain = (p: PetPick): number => planValue([...rest, p], 'damage', ctx) - planValue(rest, 'damage', ctx)
  assert.ok(gain(at('Weak', 'SECONDARY')) > 0 && gain(at('Weak', 'SECONDARY')) < gain(at('Helm', 'HEAD')), 'Weak beats the empty hand alone, not the empty hand and the Helm')
  assert.ok(gain(at('Fair', 'SECONDARY')) > gain(at('Helm', 'HEAD')), 'Fair beats both')
  assert.deepEqual(nextOf(sheet), ['Fair'])
  // With no Hands weapon the empty hand swings nothing and no freed-slot bar applies.
  assert.deepEqual(nextOf(petSheet(input(rows.filter((r) => r !== fists), { slots: 4 }))), ['Fair', 'Weak'])
})

// ---- the real corpus --------------------------------------------------------------------------

const CORPUS = buildGearIndex(itemsJson as unknown as ItemDbFile).rows

test('THE REAL CORPUS: never below the storage plan or the pet\'s gear, and the time it takes', (t) => {
  const byKey = gearByKey(CORPUS)
  const admit = (r: GearRow): boolean => !eraUnconfirmed(r as never, true)
  const gear = petWornRows({ ts: 1, items: [{ slot: 'Primary', name: 'Fangol +10' }, { slot: 'Waist', name: 'Belt of the Four Winds +10' }, { slot: 'Shoulders', name: 'Sode of Empowerment +6' }] }, byKey)
  const storage = storageCandidates(["Wu's Fist of Mastery", "Wu's Fist of Mastery", 'Cloak of Treason'].map((name, i) => ({ name, searchKey: name.toLowerCase(), location: `Bank${String(i + 1)}`, count: 1, lane: 'bank', line: i + 1 })), byKey)
  for (const [mine, pets, slots] of [[['WAR', 'MNK', 'SHM'], ['shm'], 5], [['MAG', 'BST', 'NEC'], ['magWater', 'bst', 'nec'], 12]] as const) {
    const setup = petSetup([...pets] as never[], [...mine] as never[], 50, () => 10)
    for (const mode of ['damage', 'tank'] as const) {
      const start = performance.now()
      const s = petSheet({ rows: CORPUS, state: BASE, worn: gear, storage, rule: setup.rule, slots, mode, ctx: setup.ctx, admit, excluded: new Set() })
      const ms = performance.now() - start
      t.diagnostic(`${mine.join('/')} ${mode}, ${String(slots)} slots: ${ms.toFixed(0)} ms, ${s.total.toFixed(1)} (${names(s).join(', ')})`)
      assert.equal(s.cards.length, slots)
      assert.ok(s.total >= s.now - 1e-9)
      const fromStorage = petPlan({ pool: storage, slots, mode, ctx: setup.ctx })
      assert.ok(s.total >= planValue(fromStorage, mode, setup.ctx) - 1e-9)
      const beaten = s.cards.flatMap((c) => c.next.filter((n) => n.score > (c.pick?.score ?? 0) + 1e-9).map((n) => `${n.cand.row.name} in ${c.slot ?? ''}`))
      assert.deepEqual(beaten, [], 'no next-best item beats the pick')
      assert.ok(s.cards.filter((c) => c.pick).every((c) => c.next.length === 5), 'five alternatives everywhere')
    }
  }
})

/** What excluding an armor card's pick does to the set, when that changes one item: the item that comes in. */
function cameIn(before: PetSheet, after: PetSheet, pick: string): string | null {
  const [a, b] = [names(before), names(after)]
  const left = [...a]
  const added = b.filter((n) => { const i = left.indexOf(n); if (i >= 0) left.splice(i, 1); return i < 0 })
  return added.length === 1 && left.length === 1 && left[0] === pick ? added[0] : null
}

test('THE CROWN OF RILE (2026-12-25): its next best is Straps of Savagery, ahead of the next HEAD item, as excluding it gives', () => {
  const setup = petSetup(['magAir'] as never[], ['MAG', 'WIZ', 'CLR'] as never[], 50, () => 10)
  const sheet = (excluded: string[] = []): PetSheet =>
    petSheet({ rows: CORPUS, state: { full: 10, fraction: 0 }, worn: [], storage: [], rule: setup.rule, slots: 7, mode: 'damage', ctx: setup.ctx, admit: (r) => !eraUnconfirmed(r as never, true), excluded: new Set(excluded) })
  const s = sheet()
  const crown = cardOf(s, 'HEAD')
  assert.equal(crown.pick?.cand.row.name, 'Crown of Rile')
  assert.deepEqual([crown.next[0].cand.row.name, crown.next[0].slot], ['Straps of Savagery', 'ARMS'])
  assert.ok(!crown.next.some((n) => n.cand.row.name === 'Executioners Hood'), 'five better items stand before the next HEAD item')
  assert.equal(cameIn(s, sheet(['crown of rile']), 'Crown of Rile'), 'Straps of Savagery')
})

test('THE REAL CORPUS: the first next best of an armor card is what excluding its pick brings in, whenever that is one item', (t) => {
  let [same, wider] = [0, 0]
  // The last one's belt gives its place up when another item goes: excluding moves two there.
  for (const [mine, pet, slots, asks] of [[['MAG', 'WIZ', 'CLR'], 'magAir', 7, [['damage', 10], ['tank', 10], ['balanced', 10]]], [['MAG', 'SHM', 'WAR'], 'magWater', 8, [['damage', 0]]]] as const) {
    const setup = petSetup([pet] as never[], [...mine] as never[], 50, () => 10)
    for (const [mode, full] of asks) {
      const sheet = (excluded: string[]): PetSheet => petSheet({ rows: CORPUS, state: { full, fraction: 0 }, worn: [], storage: [], rule: setup.rule, slots, mode, ctx: setup.ctx, admit: (r) => !eraUnconfirmed(r as never, true), excluded: new Set(excluded) })
      const s = sheet([])
      const armor = s.cards.flatMap(({ pick, next, anySlot }) => (pick !== undefined && anySlot ? [{ pick, next }] : []))
      const checked = armor.map(({ pick, next }) => ({ pick, next, without: sheet([pick.cand.row.key]) })).map((c) => ({ ...c, came: cameIn(s, c.without, c.pick.cand.row.name) }))
      const one = checked.filter((c) => c.came !== null)
      same += one.length
      wider += checked.length - one.length
      for (const { pick, next, without, came } of one) {
        const where = `${mine.join('/')} ${mode} +${String(full)}, ${pick.cand.row.name}: listed ${next[0].cand.row.name}, excluding brings ${String(came)}`
        // Of two items worth the same either may be named first.
        assert.ok(Math.abs(pick.score - next[0].score - (s.total - without.total)) < 1e-6, where)
        assert.ok(next.some((n) => n.cand.row.name === came), where)
      }
    }
  }
  t.diagnostic(`${String(same)} cards agree, on ${String(wider)} excluding moves more than one item`)
  assert.ok(same > wider && wider > 0)
})

test("the Pet Den's sheet is worked out again when only the Amplified box changes", async () => {
  const { petSheetKey } = await import('../src/shared/pets/petSheet')
  const setup = petSetup(['magWater'] as never[], ['MAG'] as never[], 50, () => 10)
  const input: PetSheetInput = { rows: [], state: { full: 11, fraction: 0 }, worn: [], storage: [], rule: setup.rule, slots: 1, mode: 'damage', ctx: setup.ctx, admit: () => true, excluded: new Set() }
  const same = (a: readonly unknown[], b: readonly unknown[]): boolean => a.length === b.length && a.every((v, k) => Object.is(v, b[k]))
  assert.ok(same(petSheetKey(input), petSheetKey({ ...input })), 'the same inputs are the same key')
  assert.ok(!same(petSheetKey(input), petSheetKey({ ...input, state: { full: 11, fraction: 0, amplified: true } })), 'an amplified +11 is not the plain +11 the cache held')
  // Every input is in the key: a new value of any one of them is a new key.
  for (const k of Object.keys(input) as (keyof PetSheetInput)[]) {
    if (k === 'state') continue
    assert.ok(!same(petSheetKey(input), petSheetKey({ ...input, [k]: k === 'slots' ? 2 : k === 'mode' ? 'tank' : k === 'admit' ? () => false : k === 'excluded' ? new Set() : k === 'rows' || k === 'worn' || k === 'storage' ? [] : { ...(input[k] as object) } })), k)
  }
})

// Replaced items are removed data (owner, 2026-12-15: "we don't need a filter and we never want to see replaced items").
test('a replaced sword is never offered on the Pet Den sheet', () => {
  const rows = [sword('Old Sword', 30, { replacedBy: ['New Sword'] }), sword('New Sword', 10)]
  const sheet = petSheet(input(rows))
  assert.ok(!names(sheet).includes('Old Sword'))
  assert.ok(names(sheet).includes('New Sword'))
})

test('the era rules: Current era and the Era menu each count what they alone keep off, and switched off it is offered', () => {
  const rows = [sword('Old Sword', 10), sword('Future Sword', 30), sword('Kunark Sword', 25), sword('Both Sword', 40)]
  const notOut = new Set(['Future Sword', 'Both Sword'])
  const unticked = new Set(['Kunark Sword', 'Both Sword'])
  const admit = (r: GearRow): boolean => !notOut.has(r.name)
  const listed = (r: GearRow): boolean => !unticked.has(r.name)
  const hiding = petSheet(input(rows, { admit, listed }))
  // Both Sword is refused by both rules: neither switch alone brings it back, so neither counts it.
  assert.deepEqual([hiding.hiddenEra, hiding.hiddenReleases], [1, 1])
  assert.deepEqual(names(hiding), ['Old Sword', 'Old Sword'])
  const eraOff = petSheet(input(rows, { listed }))
  assert.deepEqual([eraOff.hiddenEra, eraOff.hiddenReleases], [0, 2], 'Current era off: the menu alone now hides Both Sword too')
  assert.ok(names(eraOff).includes('Future Sword'), 'Current era off: what is not out yet is offered')
  const menuOff = petSheet(input(rows, { admit }))
  assert.deepEqual([menuOff.hiddenEra, menuOff.hiddenReleases], [2, 0])
  assert.ok(names(menuOff).includes('Kunark Sword'), 'every box ticked: the Kunark item is offered')
})
