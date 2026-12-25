// The Pet Den's next best lists (src/shared/pets/petNextBest.ts) against their meaning: what comes in when a card's
// item is excluded (the owner, 2026-12-25: "a generic rule for all pet gear"). Every card, weapons too, over the shipped
// items; and small random sets against every way to wear them.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import itemsJson from '../src/main/data/items.json'
import type { ItemDbFile } from '../src/main/itemsDb'
import { buildGearIndex } from '../src/main/planner/gearIndex'
import { eraUnconfirmed } from '../src/renderer/src/features/planner/plannerData'
import type { GearRow } from '../src/shared/planner/gear'
import { canPlace, planValue, type PetCandidate, type PetPick } from '../src/shared/pets/petPlan'
import { seatingOf } from '../src/shared/pets/petBestSet'
import type { PetMode } from '../src/shared/pets/petScore'
import { petSetup } from '../src/shared/pets/petSetup'
import { petSheet, type PetSheet } from '../src/shared/pets/petSheet'

const CORPUS = buildGearIndex(itemsJson as unknown as ItemDbFile).rows
const admit = (r: GearRow): boolean => !eraUnconfirmed(r as never, true)
const names = (s: PetSheet): string[] => s.cards.flatMap((c) => (c.pick ? [c.pick.cand.row.name] : []))

/** How many of the set's items change from one sheet to the other. */
function changed(before: PetSheet, after: PetSheet): number {
  const left = names(before)
  for (const n of names(after)) if (left.includes(n)) left.splice(left.indexOf(n), 1)
  return left.length
}

const TRIOS = [
  { mine: ['WAR', 'MNK', 'SHM'], pets: ['shm'], slots: 5, tiers: [0, 10, 5] },
  { mine: ['MAG', 'WIZ', 'CLR'], pets: ['magAir'], slots: 7, tiers: [10, 5, 0] },
  { mine: ['MAG', 'BST', 'NEC'], pets: ['magWater', 'bst', 'nec'], slots: 12, tiers: [5, 0, 10] }
] as const
const MODES = ['damage', 'tank', 'balanced'] as const

for (const { mine, pets, slots, tiers } of TRIOS) {
  test(`EVERY CARD (${mine.join('/')}): the first next best is worth what excluding the item leaves, whenever that changes one item`, (t) => {
    const setup = petSetup([...pets] as never[], [...mine] as never[], 50, () => 10)
    let [same, wider] = [0, 0]
    MODES.forEach((mode: PetMode, i) => {
      const sheet = (excluded: string[]): PetSheet =>
        petSheet({ rows: CORPUS, state: { full: tiers[i], fraction: 0 }, worn: [], storage: [], rule: setup.rule, slots, mode, ctx: setup.ctx, admit, excluded: new Set(excluded) })
      const s = sheet([])
      for (const { pick, next, slot } of s.cards) {
        if (pick === undefined) continue
        const without = sheet([pick.cand.row.key])
        const loss = s.total - without.total
        const where = `${mode} +${String(tiers[i])}, ${pick.cand.row.name} (${slot ?? ''}): ${String(next[0]?.cand.row.name)} loses ${String(pick.score - next[0]?.score)}, excluding ${String(loss)}`
        assert.ok(pick.score - next[0].score >= loss - 1e-6, `never better than the best set without it: ${where}`)
        if (changed(s, without) > 1) { wider++; continue }
        same++
        assert.ok(Math.abs(pick.score - next[0].score - loss) < 1e-6, where)
      }
    })
    t.diagnostic(`${String(same)} cards agree, on ${String(wider)} excluding changes more than one item`)
    assert.ok(same > wider)
  })
}

test('ONE MORE ITEM IN A SET: seated the best of every legal way to wear them all', () => {
  const ctx = { baseHit: 40, dw: 0.55, cleave: 0.25 }
  let x = 7
  const d = (n: number): number => (x = (x * 1103515245 + 12345) % 2147483648) % n
  const WEAR = ['HEAD', 'WAIST', 'WRIST', 'HANDS']
  const item = (i: number): PetCandidate => {
    const kind = d(5)
    const slots = kind === 0 ? ['PRIMARY'] : kind === 1 ? ['PRIMARY', 'SECONDARY'] : kind === 2 ? ['SECONDARY', WEAR[d(4)]] : kind === 3 ? [...new Set([WEAR[d(4)], WEAR[d(4)]])] : ['HANDS']
    const weapon = kind !== 3
    const skill = kind === 0 ? '2H Slashing' : kind === 4 ? 'Hand to Hand' : '1H Slashing'
    const row = { key: `i${String(i)}`, name: `i${String(i)}`, searchKey: '', slots, classes: ['WAR'], races: ['ALL'], flags: [], stats: { STR: d(60), AC: d(30), HASTE: d(3) === 0 ? d(40) : 0, ...(weapon ? { DMG: 5 + d(25), DELAY: 20 } : {}) }, effects: [], ...(weapon ? { skill } : {}) } as unknown as GearRow
    return { id: row.key, label: row.name, row, where: '', onPet: false, worn: false, proc: null }
  }
  let joined = 0
  for (let round = 0; round < 1500; round++) {
    const mode = MODES[round % 3]
    const all = Array.from({ length: 2 + d(3) }, (_, i) => item(i))
    const ways = (cands: PetCandidate[]): PetPick[][] => cands.reduce<PetPick[][]>((sets, cand) => sets.flatMap((set) => cand.row.slots.flatMap((slot) => (canPlace(set, cand, slot) ? [[...set, { cand, slot }]] : []))), [[]])
    const [cand, ...rest] = all
    const worn = ways(rest)
    if (worn.length === 0) continue
    const best = Math.max(-Infinity, ...ways([...rest].concat(cand)).concat(ways([cand, ...rest])).map((set) => planValue(set, mode, ctx)))
    const got = seatingOf(worn[d(worn.length)], { slots: 9, mode, ctx }).join(cand)
    if (got !== null) joined++
    assert.ok(best === -Infinity ? got === null : got !== null && Math.abs(got.value - best) < 1e-6, `round ${String(round)} ${mode}: ${String(got?.value)} against ${String(best)}`)
  }
  assert.ok(joined > 500)
})
