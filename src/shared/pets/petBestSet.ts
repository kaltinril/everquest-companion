// pets/petBestSet.ts: the best set of up to N items for a pet from a big pool (the whole game's items:
// petSheet.ts), by the pets' own scores (petScore.ts). Exact, where the storage plan's climb
// (petPlan.ts) moves one or two items at a time and can stop short of a set that needs three.
//
// THE PREFILTER LOSES NOTHING (`rankSlots`). The scores only rise with an item's numbers (ratio,
// damage percent, haste, backstab; tank points), so an item that at least N others of its wear slot
// match or beat in every number is never needed: one of those is outside the set and can take its
// place. That leaves about 200 to 400 of some 3,000 usable items.
//
// THE SEARCH (`bestPetSet`). Damage is the hands' round times the set's percent times its HIGHEST
// haste. So: take each item that could bring the haste (or none), fill the other wear slots with the
// highest percents (`fillFor`), and try that under every pair of hands. Tank is plain addition: the
// same with no haste. Balanced is both: points added up, with the hands' round times the haste. A weapon worn in Hands (Celestial Fists) swings in an empty hand (handsWeapon.ts),
// so every pair of hands with an empty, open hand is also tried with it pinned in Hands (`handSets`).

import { EQUIP_SLOTS, PAIRED_SLOTS, type EquipSlot } from '../planner/types'
import type { GearRow } from '../planner/gear'
import { placedCand, planValue, type PetCandidate, type PetPick } from './petPlan'
import { isHandsWeapon } from '../planner/handsWeapon'
import { balancedOf, besideWorth, damageOf, damagePercent, isTwoHand, meleeRatio, roundOf, tankValue, type PetMode, type PetScoreContext, type Placed } from './petScore'

const EPS = 1e-9

/** What a set is for: how many items, which score, which pets. */
export interface SetAsk {
  slots: number
  mode: PetMode
  ctx: PetScoreContext
}

// ---- the prefilter -------------------------------------------------------------------------

/** The numbers an item's score in a wear slot rises with. */
function strengths(cand: PetCandidate, slot: EquipSlot, mode: PetMode, ctx: PetScoreContext): number[] {
  const { row } = cand
  if (mode === 'tank') return [tankValue([{ slot, row }])]
  const armor = [besideWorth(row, mode, ctx), row.stats.HASTE ?? 0]
  const proc = cand.handProcs?.[slot]?.damage ?? 0
  if (slot === 'SECONDARY') return [meleeRatio(row), ...armor, proc]
  // A weapon worn in Hands swings in an empty hand (handsWeapon.ts): its ratio is a number its score rises with.
  if (slot === 'HANDS') return [isHandsWeapon(row) ? meleeRatio(row) : 0, ...armor]
  return slot === 'PRIMARY' ? [meleeRatio(row), ...armor, proc, ctx.backstab === undefined ? 0 : (row.stats.BACKSTAB ?? 0)] : armor
}

/** An item and how many others of its wear slot match or beat it in every number. */
export interface Ranked {
  cand: PetCandidate
  behind: number
}

/**
 * The items of one group that fewer than `keep` others match or beat in every number. Sorted by those
 * numbers (a tie keeps the pool's order, the copy at hand first), so whatever beats an item stands
 * before it; counting the kept ones is enough, since what beats a dropped item beats all it beats.
 */
function strongest(group: readonly PetCandidate[], strengthOf: (cand: PetCandidate) => number[], keep: number): Ranked[] {
  const list = group.map((cand) => ({ cand, s: strengthOf(cand) })).filter((x) => x.s.some((v) => v > EPS))
  list.sort((a, b) => {
    const i = a.s.findIndex((v, j) => v !== b.s[j])
    return i < 0 ? 0 : b.s[i] - a.s[i]
  })
  const kept: (Ranked & { s: number[] })[] = []
  for (const x of list) {
    let behind = 0
    for (const k of kept) if (k.s.every((v, i) => v >= x.s[i]) && ++behind >= keep) break
    if (behind < keep) kept.push({ cand: x.cand, s: x.s, behind })
  }
  return kept
}

/** The strongest items per wear slot: the main hand's one-handers and two-handers apart, since a two-hander closes the off hand. */
function strongestFor(slot: EquipSlot, cands: readonly PetCandidate[], ask: SetAsk, keep: number): Ranked[] {
  const here = cands.filter((c) => c.row.slots.includes(slot))
  const of = (group: readonly PetCandidate[]): Ranked[] => strongest(group, (c) => strengths(c, slot, ask.mode, ask.ctx), keep)
  if (slot !== 'PRIMARY') return of(here)
  return [...of(here.filter((c) => !isTwoHand(c.row))), ...of(here.filter((c) => isTwoHand(c.row)))]
}

/** Every wear slot's strongest items, as many as fewer than `keep` others beat, strongest numbers first. */
export function rankSlots(cands: readonly PetCandidate[], ask: SetAsk, keep: number): ReadonlyMap<EquipSlot, readonly Ranked[]> {
  return new Map(EQUIP_SLOTS.map((s) => [s, strongestFor(s, cands, ask, keep)]))
}

// ---- the wear slots beside the hands -------------------------------------------------------

export const isHand = (slot: EquipSlot): boolean => slot === 'PRIMARY' || slot === 'SECONDARY'
const fitsBeside = (c: PetCandidate): boolean => c.row.slots.some((s) => !isHand(s))
const hasteOf = (c: PetCandidate | null): number => c?.row.stats.HASTE ?? 0

type Seats = Map<EquipSlot, PetCandidate[]>

/** The hands' weapon worn in Hands, seated before the fill and never moved out of Hands (it swings only from there). */
function pinnedSeats(pinned: PetCandidate | null): Seats {
  return new Map(pinned === null ? [] : [['HANDS', [pinned]]])
}

/** Seat an item in one of its wear slots, moving others (never `pinned`) to another of theirs when that makes room. False when it cannot sit. */
function seat(seats: Seats, cand: PetCandidate, tried = new Set<EquipSlot>(), pinned: PetCandidate | null = null): boolean {
  for (const slot of cand.row.slots) {
    if (isHand(slot) || tried.has(slot)) continue
    tried.add(slot)
    const here = seats.get(slot) ?? []
    if (here.length < ((PAIRED_SLOTS as readonly string[]).includes(slot) ? 2 : 1)) {
      seats.set(slot, [...here, cand])
      return true
    }
    const moved = here.find((other) => other !== pinned && seat(seats, other, tried, pinned))
    if (moved === undefined) continue
    seats.set(slot, [...here.filter((x) => x !== moved), cand])
    return true
  }
  return false
}

/** The items beside the hands, best first, and what the first k of them add up to. */
interface Fill {
  items: PetCandidate[]
  sums: number[]
  haste: number
}

/** The wear slots filled with the highest worths, `carrier` (the haste) seated first whatever it is worth. */
/** How a fill is made: each item's worth, how many items at most, and the Hands weapon whose seat is taken (null: none). */
interface FillAsk {
  worth: (row: GearRow) => number
  slots: number
  pinned: PetCandidate | null
}

function fillFor(carrier: PetCandidate | null, list: readonly PetCandidate[], { worth, slots, pinned }: FillAsk): Fill {
  const seats = pinnedSeats(pinned)
  const items: PetCandidate[] = []
  const sums = [0]
  const add = (c: PetCandidate): boolean => {
    if (!seat(seats, c, undefined, pinned)) return false
    items.push(c)
    sums.push(sums[sums.length - 1] + worth(c.row))
    return true
  }
  // A carrier that cannot sit (Hands held by the pinned weapon) brings no haste: this fill is then the no-haste one.
  const carried = carrier !== null && add(carrier)
  for (const c of list) {
    if (items.length >= slots) break
    if (c !== carrier && worth(c.row) > EPS) add(c)
  }
  return { items, sums, haste: carried ? hasteOf(carrier) : 0 }
}

// ---- the search ----------------------------------------------------------------------------

/** What is in the hands. */
interface Hands {
  held: PetCandidate[]
  placed: Placed[]
  /** one of them also fits beside the hands, so a fill may hold it too */
  shared: boolean
  /** a weapon worn in Hands swinging in an empty hand (handsWeapon.ts): held, placed in HANDS, and the fill's Hands seat taken */
  pinned: PetCandidate | null
}

/**
 * Every way to fill the hands: none, one, or both (a two-hander closes the off hand). With `fists` (weapons
 * worn in Hands, not in Tank), each way that leaves a hand empty and open is also tried with each of them in
 * Hands swinging there (Malkil, 2026-12-18; handsWeapon.ts): the one coupling between Hands and the hands.
 */
function handSets(mains: readonly PetCandidate[], offs: readonly PetCandidate[], slots: number, fists: readonly PetCandidate[] = []): Hands[] {
  const out: Hands[] = []
  for (const main of [null, ...mains]) {
    for (const off of [null, ...offs]) {
      if (main !== null && off !== null && (off.id === main.id || isTwoHand(main.row))) continue
      const held = [main, off].filter((c) => c !== null)
      if (held.length > slots) continue
      const placed: Placed[] = [...(main ? [placedCand(main, 'PRIMARY')] : []), ...(off ? [placedCand(off, 'SECONDARY')] : [])]
      const hands: Hands = { held, placed, shared: held.some(fitsBeside), pinned: null }
      out.push(hands, ...withFists(hands, main === null || (off === null && !isTwoHand(main.row)), fists, slots))
    }
  }
  return out
}

/** These hands again with each Hands weapon pinned in Hands, when a hand is empty and open and a slot is left for it. */
function withFists(hands: Hands, openHand: boolean, fists: readonly PetCandidate[], slots: number): Hands[] {
  if (!openHand || hands.held.length + 1 > slots) return []
  return fists.map((f) => ({ held: [...hands.held, f], placed: [...hands.placed, { slot: 'HANDS' as const, row: f.row }], shared: true, pinned: f }))
}

/** The score of these hands with `sum` and `haste` from the rest of the set. */
function scorer(hands: Hands, { mode, ctx }: SetAsk): (sum: number, haste: number) => number {
  if (mode === 'tank') {
    const own = tankValue(hands.placed)
    return (sum) => own + sum
  }
  const round = roundOf(hands.placed, ctx)
  const pct = hands.held.reduce((s, c) => s + damagePercent(c.row), 0)
  const own = Math.max(0, ...hands.held.map(hasteOf))
  if (mode === 'balanced') {
    const tank = tankValue(hands.placed)
    return (sum, haste) => balancedOf(round, { pct, haste: Math.max(own, haste), tank }, ctx) + sum
  }
  return (sum, haste) => damageOf(round, pct + sum, Math.max(own, haste), ctx)
}

/** The picks in their wear slots, hands first, then head to feet. */
function placedPicks(hands: Hands, beside: readonly PetCandidate[]): PetPick[] {
  const seats = pinnedSeats(hands.pinned)
  for (const c of beside) seat(seats, c, undefined, hands.pinned)
  const inHands = hands.held.flatMap((cand, i) => (isHand(hands.placed[i].slot) ? [{ cand, slot: hands.placed[i].slot }] : []))
  return [...inHands, ...EQUIP_SLOTS.filter((s) => !isHand(s)).flatMap((slot) => (seats.get(slot) ?? []).map((cand) => ({ cand, slot })))]
}

/** What a search runs over: the items beside the hands, best first, and every way to fill the hands with its scorer. */
interface Field {
  beside: readonly PetCandidate[]
  hands: readonly { hands: Hands; score: (sum: number, haste: number) => number }[]
  /** what an item is worth beside the hands (`worthIn`) */
  worth: (row: GearRow) => number
}

/** `besideWorth`, each row's worked out once: a search asks for it at every seat. */
function worthIn({ mode, ctx }: SetAsk): (row: GearRow) => number {
  const known = new Map<GearRow, number>()
  return (row) => {
    const had = known.get(row)
    if (had !== undefined) return had
    const worth = besideWorth(row, mode, ctx)
    known.set(row, worth)
    return worth
  }
}

const scored = (hands: readonly Hands[], ask: SetAsk): Field['hands'] => hands.map((h) => ({ hands: h, score: scorer(h, ask) }))

/**
 * The ways worth trying: one that another, holding no more items and none a fill could want, matches or beats in every
 * number the score rises with is never needed (the prefilter's rule, for the hands). Hundreds become a dozen or two.
 */
function strongestHands(hands: readonly Hands[], { ctx }: SetAsk): Hands[] {
  const numbered = hands.map((h) => {
    const { hits, procs } = roundOf(h.placed, ctx)
    const pct = h.held.reduce((s, c) => s + damagePercent(c.row), 0)
    return { h, s: [-h.held.length, hits, procs, pct, Math.max(0, ...h.held.map(hasteOf)), tankValue(h.placed)] }
  })
  const kept: typeof numbered = []
  // Strongest first, so few are compared with many; a way that shares an item with the fills never stands for another.
  for (const x of numbered.sort((a, b) => Number(a.h.shared) - Number(b.h.shared) || b.s[1] - a.s[1])) {
    if (!kept.some((k) => !k.h.shared && k.s.every((v, i) => v >= x.s[i]))) kept.push(x)
  }
  return kept.map((x) => x.h)
}

/** The best set over this field that scores above `bar`, or null when none does. */
function searchField({ beside, hands: ways, worth }: Field, ask: SetAsk, bar0 = -Infinity): PetPick[] | null {
  const { slots, mode } = ask
  const carriers = [null, ...(mode !== 'tank' ? beside.filter((c) => hasteOf(c) > 0) : [])]
  const fills = carriers.map((c) => fillFor(c, beside, { worth, slots, pinned: null }))
  let best: { value: number; hands: Hands; items: PetCandidate[] } | null = null
  for (const { hands, score } of ways) {
    const room = slots - hands.held.length
    fills.forEach((fill, i) => {
      if (fill.haste > 0 && room === 0) return
      const bar = (best?.value ?? bar0) + EPS
      const valueOf = (f: Fill): number => score(f.sums[Math.min(room, f.items.length)], room > 0 ? f.haste : 0)
      if (valueOf(fill) <= bar) return
      // The hands' own item may be in the fill as well: fill again without it (the sum above was then at least the true one).
      const carrier = carriers[i]
      if (hands.shared && carrier !== null && hands.held.includes(carrier)) return
      const own = hands.shared ? fillFor(carrier, beside.filter((c) => !hands.held.includes(c)), { worth, slots, pinned: hands.pinned }) : fill
      const value = valueOf(own)
      if (value > bar) best = { value, hands, items: own.items.slice(0, room) }
    })
  }
  const found = best as { hands: Hands; items: PetCandidate[] } | null
  return found === null ? null : placedPicks(found.hands, found.items)
}

/** The items a search needs of a pool: per hand and Hands weapon, and beside the hands, best first. */
function neededOf(cands: readonly PetCandidate[], ranked: ReadonlyMap<EquipSlot, readonly Ranked[]>, { slots, mode, ctx }: SetAsk): { mains: PetCandidate[]; offs: PetCandidate[]; fists: PetCandidate[]; beside: PetCandidate[] } {
  const needed = (slot: EquipSlot): PetCandidate[] => (ranked.get(slot) ?? []).filter((r) => r.behind < slots).map((r) => r.cand)
  const keep = new Set(EQUIP_SLOTS.filter((s) => !isHand(s)).flatMap(needed))
  const worth = (c: PetCandidate): number => besideWorth(c.row, mode, ctx)
  return {
    mains: needed('PRIMARY'),
    offs: needed('SECONDARY'),
    fists: mode !== 'tank' ? needed('HANDS').filter((c) => isHandsWeapon(c.row)) : [],
    beside: cands.filter((c) => keep.has(c)).sort((a, b) => worth(b) - worth(a))
  }
}

/** The best set of up to `slots` items. `cands` stand in order of preference: of two equal sets the earlier items win. */
export function bestPetSet(cands: readonly PetCandidate[], ranked: ReadonlyMap<EquipSlot, readonly Ranked[]>, ask: SetAsk): PetPick[] {
  const { mains, offs, fists, beside } = neededOf(cands, ranked, ask)
  return searchField({ beside, hands: scored(handSets(mains, offs, ask.slots, fists), ask), worth: worthIn(ask) }, ask) ?? []
}

/** The best set of a pool, and the better one an item outside the pool would make with it. */
export interface PoolSets {
  picks: PetPick[]
  value: number
  /** the best set with `cand` in it, when that beats the pool's own; else null */
  withItem: (cand: PetCandidate) => PetPick[] | null
}

/**
 * What one more item would do for the best set of `cands`, for thousands of items in turn (petWish.ts): the pool's
 * hands and their scorers are worked out once, and an item that as many of the pool as there are pet slots match or beat
 * in every number, in each of its wear slots, is answered without a search (the prefilter's rule). Exact, as `bestPetSet`.
 */
export function poolSets(cands: readonly PetCandidate[], ask: SetAsk): PoolSets {
  const { slots, mode, ctx } = ask
  const ranked = rankSlots(cands, ask, slots)
  const { mains, offs, fists, beside } = neededOf(cands, ranked, ask)
  const own = scored(strongestHands(handSets(mains, offs, slots, fists), ask), ask)
  const worth = worthIn(ask)
  const picks = searchField({ beside, hands: own, worth }, ask) ?? []
  const value = planValue(picks, mode, ctx)
  const strong = new Map([...ranked].map(([slot, list]) => [slot, list.map(({ cand }) => ({ two: isTwoHand(cand.row), s: strengths(cand, slot, mode, ctx) }))]))
  const matters = (cand: PetCandidate, slot: EquipSlot): boolean => {
    const s = strengths(cand, slot, mode, ctx)
    if (!s.some((v) => v > EPS)) return false
    const two = isTwoHand(cand.row)
    const ahead = (strong.get(slot) ?? []).filter((o) => (slot !== 'PRIMARY' || o.two === two) && o.s.every((v, i) => v >= s[i]))
    return ahead.length < slots
  }
  const withItem = (cand: PetCandidate): PetPick[] | null => {
    const where = cand.row.slots.filter((slot) => matters(cand, slot))
    if (where.length === 0) return null
    const at = beside.findIndex((c) => worth(c.row) < worth(cand.row))
    const list = where.every(isHand) ? beside : at < 0 ? [...beside, cand] : [...beside.slice(0, at), cand, ...beside.slice(at)]
    return searchField({ beside: list, hands: [...own, ...scored(handsWith(cand, where), ask)], worth }, ask, value)
  }
  /** Every way to fill the hands that holds the item: in either hand, or in Hands swinging in an empty one. */
  const handsWith = (cand: PetCandidate, where: readonly EquipSlot[]): Hands[] => [
    ...(where.includes('PRIMARY') ? handSets([cand], offs, slots, fists) : []),
    ...(where.includes('SECONDARY') ? handSets(mains, [cand], slots, fists) : []),
    ...(where.includes('HANDS') && mode !== 'tank' && isHandsWeapon(cand.row) ? handSets(mains, offs, slots, [cand]) : [])
  ].filter((h) => h.held.includes(cand))
  return { picks, value, withItem }
}

// ---- seating a given set -------------------------------------------------------------------

/** Items that must all be worn, and the ways to seat one more with them. */
export interface Seating {
  /** the best way to wear them all with `cand`: hands and wear slots change only where that scores more; null when it cannot join */
  join: (cand: PetCandidate) => { picks: PetPick[]; value: number } | null
}

/** `cand` in a free wear slot beside the hands, `first` before the others, else by moving another; the seats with it, or null. */
function seatedWith(seats: Seats, cand: PetCandidate, first?: EquipSlot): Seats | null {
  const with1 = new Map(seats)
  const free = (s: EquipSlot): boolean => !isHand(s) && (seats.get(s) ?? []).length < ((PAIRED_SLOTS as readonly string[]).includes(s) ? 2 : 1)
  const slot = first !== undefined && cand.row.slots.includes(first) && free(first) ? first : cand.row.slots.find(free)
  if (slot === undefined) return seat(with1, cand) ? with1 : null
  return with1.set(slot, [...(seats.get(slot) ?? []), cand])
}

/**
 * The ways to wear `picks` with one more item (petNextBest.ts): every way to share the hands among them and it, the rest
 * seated beside. A pet slot is not tied to a wear slot, so a weapon that comes in may send the one that stays to the other
 * hand. As they stand comes first, so nothing moves that need not. `first`: the wear slot to try first.
 */
export function seatingOf(picks: readonly PetPick[], { mode, ctx }: SetAsk, first?: EquipSlot): Seating {
  const cands = picks.map((p) => p.cand)
  const heldIn = (slot: EquipSlot): PetCandidate | null => picks.find((p) => p.slot === slot)?.cand ?? null
  /** the items beside the hands when these are held */
  const without = (main: PetCandidate | null, off: PetCandidate | null): Seats | null => {
    let seats: Seats | null = new Map()
    for (const p of picks) if (seats !== null && p.cand !== main && p.cand !== off) seats = seatedWith(seats, p.cand, p.slot)
    return seats
  }
  const legal = (main: PetCandidate | null, off: PetCandidate | null): boolean => (main === null || off === null || (main !== off && !isTwoHand(main.row))) && (main?.row.slots.includes('PRIMARY') ?? true) && (off?.row.slots.includes('SECONDARY') ?? true)
  const picksOf = (main: PetCandidate | null, off: PetCandidate | null, seats: Seats): PetPick[] => [
    ...(main ? [{ cand: main, slot: 'PRIMARY' as const }] : []),
    ...(off ? [{ cand: off, slot: 'SECONDARY' as const }] : []),
    ...EQUIP_SLOTS.flatMap((slot) => (seats.get(slot) ?? []).map((cand) => ({ cand, slot })))
  ]
  const [main0, off0] = [heldIn('PRIMARY'), heldIn('SECONDARY')]
  const holders = [null, ...cands.filter((c) => c.row.slots.some(isHand))]
  const stands = (main: PetCandidate | null, off: PetCandidate | null): number => (main === main0 ? 0 : 1) + (off === off0 ? 0 : 1)
  // The hands filled from the set alone, for an item worn beside them; and what one of the set can hold beside the item.
  const kept = holders.flatMap((main) => holders.map((off) => ({ main, off })))
    .filter(({ main, off }) => legal(main, off))
    .sort((a, b) => stands(a.main, a.off) - stands(b.main, b.off))
    .flatMap(({ main, off }) => { const seats = without(main, off); return seats === null ? [] : [{ main, off, seats }] })
  const other = holders.flatMap((c) => { const seats = without(c, null); return seats === null ? [] : [{ c, seats }] })
  const join = (cand: PetCandidate): { picks: PetPick[]; value: number } | null => {
    let best: { picks: PetPick[]; value: number } | null = null
    const take = (set: PetPick[]): void => {
      const value = planValue(set, mode, ctx)
      if (value > (best?.value ?? -Infinity) + EPS) best = { picks: set, value }
    }
    if (fitsBeside(cand)) for (const { main, off, seats } of kept) {
      const all = seatedWith(seats, cand, first)
      if (all !== null) take(picksOf(main, off, all))
    }
    if (!cand.row.slots.some(isHand)) return best
    // The hand the item does not take: whoever holds it now is tried first, so a tie moves nothing.
    const mine = other.filter(({ c }) => legal(cand, c)).sort((a, b) => Number(a.c !== off0) - Number(b.c !== off0))
    const theirs = other.filter(({ c }) => legal(c, cand)).sort((a, b) => Number(a.c !== main0) - Number(b.c !== main0))
    for (const { c, seats } of mine) take(picksOf(cand, c, seats))
    for (const { c, seats } of theirs) take(picksOf(c, cand, seats))
    return best
  }
  return { join }
}
