// pets/petNextBest.ts: the next best items of a Best in slot card (petSheet.ts).
//
// ONE RULE FOR EVERY CARD (the owner, 2026-12-25: "It should have been a generic rule for all pet gear"). A pet slot is not
// tied to a wear slot: what replaces a card's item is whatever can be worn with the rest of the set, in any wear slot or
// either hand, scored by the whole set. That is what excluding the item gives, whenever excluding changes one item.
// The only limits are the game's: one item per wear slot (two for ear, wrist, finger), a two-hander closes the off hand,
// one copy of a Lore item. Nothing here reads which wear slot the card has, but for the two weapon rules below.
//
// THE WEAPON RULES beside it:
// - `bestPair`: what fills both hands (a two-hander, or a Hands weapon swinging in both) is replaced by two weapons, so a
//   one-hander there comes with its best off hand (owner, 2026-12-15).
// - `freedFloor`: beside a Hands weapon a hand's weapon must beat the empty hand and the best other item the freed pet
//   slot could hold (Malkil, 2026-12-20).

import { EQUIP_SLOTS, type EquipSlot } from '../planner/types'
import { isHandsWeapon } from '../planner/handsWeapon'
import { isHand, seatingOf, type Ranked, type SetAsk } from './petBestSet'
import { canPlace, placedOfPicks, planValue, type PetCandidate, type PetPick } from './petPlan'
import type { PetSheetItem, PetSheetPair } from './petSheet'
import { isTwoHand, petHands } from './petScore'

/** How many next-best items a card lists: the Gear sheet's five. */
const RUNNERS_UP = 5
/** How many stronger copies may stand before an item still worth ranking for them: the set, and two copies of each better runner-up and of the pick. */
export const RUNNERS_REACH = 2 * RUNNERS_UP + 1
const EPS = 1e-9

export const hasteOfPicks = (picks: readonly PetPick[]): number => picks.reduce((h, p) => Math.max(h, p.cand.row.stats.HASTE ?? 0), 0)

export interface NextAsk {
  ask: SetAsk
  owned: ReadonlySet<string>
  /** every wear slot's ranked items */
  ranked: ReadonlyMap<EquipSlot, readonly Ranked[]>
  /** each copy's place in the pool, which the best set's ties go by */
  order: ReadonlyMap<PetCandidate, number>
}

/** An item in the pick's place: the set worn with it, and what that scores over the set without the pick. */
interface Swap {
  cand: PetCandidate
  slot: EquipSlot
  score: number
  moves?: PetSheetItem['moves']
}

/** The pick fills both hands: a two-hander, or a Hands weapon swinging in both (Tank counts no swing). */
function fillsBothHands(pick: PetPick, rest: readonly PetPick[], { mode }: SetAsk): boolean {
  if (pick.slot === 'PRIMARY') return isTwoHand(pick.cand.row)
  if (pick.slot !== 'HANDS' || mode === 'tank') return false
  const { primary, secondary } = petHands(placedOfPicks([...rest, pick]))
  return primary.from === 'hands' && secondary.from === 'hands'
}

/** The best way each item outside the set can take the pick's place, by item; `both`: the pick fills both hands, so every item may matter as half of a pair. */
function swapsFor({ pick, rest, base, both }: { pick: PetPick; rest: readonly PetPick[]; base: number; both: boolean }, { ask, ranked }: NextAsk): Map<string, Swap> {
  const used = new Set(rest.map((p) => p.cand.id))
  const { join } = seatingOf(rest, ask, pick.slot)
  const wasIn = new Map(rest.map((p) => [p.cand, p.slot]))
  const out = new Map<string, Swap>()
  for (const slot of EQUIP_SLOTS) {
    // Behind this many of its wear slot, five others are offered before it: only the set's own items there cannot be.
    const reach = both ? Infinity : RUNNERS_REACH + [pick, ...rest].filter((p) => p.cand.row.slots.includes(slot)).length
    for (const { cand, behind } of ranked.get(slot) ?? []) {
      if (behind >= reach || out.has(cand.row.key) || cand.row.key === pick.cand.row.key || used.has(cand.id)) continue
      const set = join(cand)
      if (set === null) continue
      const at = set.picks.find((p) => p.cand === cand)
      const moved = set.picks.find((p) => p.cand !== cand && p.slot !== wasIn.get(p.cand) && (isHand(p.slot) || isHand(wasIn.get(p.cand) ?? p.slot)))
      out.set(cand.row.key, { cand, slot: at?.slot ?? pick.slot, score: set.value - base, ...(moved === undefined ? {} : { moves: moved }) })
    }
  }
  return out
}

/**
 * A one-hander in the place of what filled both hands, with its best off hand (owner, 2026-12-15: Wu's Fist of Mastery
 * scored ~50 alone on the Bo Staff's card where a pair of them scores ~95, read as "never considered for Secondary"). THE
 * SCORE IS THE SET'S, like every other on the card, less what the set scores without the pick (`base`), so the pick's
 * score less the pair's is what the whole set loses by taking the pair.
 * The pair holds two pet slots where the pick held one: when the set has no slot free, the set's item whose
 * leaving costs least gives way (each is tried, with this pair) and is named. Nothing else is moved, so the pair's
 * score is never above what the best re-built set around it would give, and never above the pick's.
 */
function bestPair(main: PetCandidate, rest: readonly PetPick[], base: number, { ask, owned, ranked }: NextAsk): { score: number; pair: PetSheetPair; otherHaste: number } | null {
  const { mode, ctx, slots } = ask
  // A free pet slot keeps the whole rest; otherwise one item of it leaves (none would mean no room at all).
  const rests: { kept: readonly PetPick[]; out?: PetCandidate }[] = rest.length + 2 <= slots ? [{ kept: rest }] : rest.map((p) => ({ kept: rest.filter((q) => q !== p), out: p.cand }))
  let best: { score: number; pair: PetSheetPair; otherHaste: number } | null = null
  for (const { kept, out } of rests) {
    if (!canPlace(kept, main, 'PRIMARY')) continue
    const withMain = [...kept, { cand: main, slot: 'PRIMARY' as const }]
    const used = new Set(withMain.map((p) => p.cand.id))
    for (const { cand: off } of ranked.get('SECONDARY') ?? []) {
      // The pool holds a second copy only where one may be worn (`canDouble`); `canPlace` refuses a Lore Equipped twin.
      if (used.has(off.id) || !canPlace(withMain, off, 'SECONDARY')) continue
      const score = planValue([...withMain, { cand: off, slot: 'SECONDARY' }], mode, ctx) - base
      if (best !== null && score <= best.score + EPS) continue
      const pair: PetSheetPair = { off: { cand: off, owned: owned.has(off.id) }, twin: off.row.key === main.row.key, ...(out === undefined ? {} : { displaces: out }) }
      best = { score, pair, otherHaste: hasteOfPicks([...kept, { cand: off, slot: 'SECONDARY' }]) }
    }
  }
  return best
}

/**
 * THE FREED PET SLOT (Malkil, 2026-12-20: "the pet's item slots are all flexible and should not be tied to a gear type"):
 * with a weapon worn in Hands (Celestial Fists) in the set, an empty hand still swings it (handsWeapon.ts), and the pet
 * slot a hand's weapon would hold can take an item in another wear slot instead. So on a hand's card a weapon is listed
 * only above the best item worn beside the hands: one that adds less (Blade of Tactics, Whistling Fists beside
 * Ragebringer) is never the better choice. Not in Tank (it counts no swing), nor with a pet slot free beside the item.
 */
function freedFloor(pick: PetPick, rest: readonly PetPick[], swaps: Iterable<Swap>, { mode, slots }: SetAsk): number {
  if (mode === 'tank' || !isHand(pick.slot) || rest.length + 1 < slots || !rest.some((p) => p.slot === 'HANDS' && isHandsWeapon(p.cand.row))) return 0
  return [...swaps].reduce((floor, s) => (isHand(s.slot) ? floor : Math.max(floor, s.score)), 0)
}

/** Best first; of equal scores the pool's earlier item, as the best set takes. The same two items with the hands swapped are one choice: the better way round is listed. */
function listed(items: readonly PetSheetItem[], order: NextAsk['order']): PetSheetItem[] {
  const pairs = new Set<string>()
  const once = (n: PetSheetItem): boolean => {
    if (n.pair === undefined) return true
    const both = [n.cand.row.key, n.pair.off.cand.row.key].sort().join('\n')
    if (pairs.has(both)) return false
    pairs.add(both)
    return true
  }
  const placeOf = (n: PetSheetItem): number => order.get(n.cand) ?? 0
  return [...items]
    .sort((a, b) => (Math.abs(a.score - b.score) > EPS ? b.score - a.score : placeOf(a) - placeOf(b)))
    .filter(once)
    .slice(0, RUNNERS_UP)
}

/** The five best other items for a card's pet slot, the rest of the set kept. */
export function nextBest(pick: PetPick, rest: readonly PetPick[], next: NextAsk): PetSheetItem[] {
  const { ask, owned, order } = next
  const base = planValue(rest, ask.mode, ask.ctx)
  const both = fillsBothHands(pick, rest, ask)
  const swaps = swapsFor({ pick, rest, base, both }, next)
  const floor = freedFloor(pick, rest, swaps.values(), ask)
  const otherHaste = hasteOfPicks(rest)
  const items = [...swaps.values()].flatMap(({ cand, slot, score, moves }): PetSheetItem[] => {
    const bar = isHand(slot) ? floor : 0
    const pair = both && cand.row.slots.includes('PRIMARY') && !isTwoHand(cand.row) ? bestPair(cand, rest, base, next) : null
    if (pair !== null && pair.score > Math.max(score, bar) + EPS) return [{ cand, slot: 'PRIMARY', owned: owned.has(cand.id), ...pair }]
    return score > bar + EPS ? [{ cand, slot, owned: owned.has(cand.id), score, otherHaste, ...(moves === undefined ? {} : { moves }) }] : []
  })
  return listed(items, order)
}
