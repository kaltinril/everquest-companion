// pets/petSheet.ts: the Pet Den's Best in slot sheet (Malkil, 2026-12-12: "Include a BiS tab as
// well, structured similar to the Gear BiS tab"): the best set for the pets' slot count from EVERY
// item in the game they can use, by the Pet Den's own Damage / Tank scores (petScore.ts).
//
// Rows pass the Gear sheet's own gate first (`bisAdmits`: excluded, Temporary, unobtainable, the era
// gate, a held copy passes), then the pets' class rule (`petUse`), and every item, the pet's own too,
// is scored at one upgrade tier. The set is picked as a whole (petBestSet.ts), never item by item.

import { bisAdmits, isLoreRow, type BisGate } from '../planner/bisSheet'
import type { GearRow } from '../planner/gear'
import { isHandsWeapon } from '../planner/handsWeapon'
import { donorRowFor, scaleGearRow } from '../planner/gearScale'
import { EQUIP_SLOTS, PAIRED_SLOTS, type EquipSlot } from '../planner/types'
import { isAmplified, type ItemUpgradeState } from '../itemUpgrade'
import { bestPetSet, isHand, rankSlots, seatByMoving, type Ranked } from './petBestSet'
import { canPlace, currentPicks, petSlots, placedOfPicks, petUse, planValue, type PetCandidate, type PetPick, type PetWearRule, type PetWornRow } from './petPlan'
import { planRows, takeOuts, type PlanRow } from './petPlanView'
import { handProcs, type ProcDonor } from './petProcPick'
import { isTwoHand, petHands, type PetMode, type PetScoreContext } from './petScore'

/** How many next-best items a card lists: the Gear sheet's five. */
const RUNNERS_UP = 5
/** How many stronger copies may stand before an item still worth ranking for them: the set, and two copies of each better runner-up and of the pick. */
const RUNNERS_REACH = 2 * RUNNERS_UP + 1
const EPS = 1e-9

export interface PetSheetInput {
  /** every gear index row, at base */
  rows: readonly GearRow[]
  /** the tier every item is scored at, the pet's own too */
  state: ItemUpgradeState
  worn: readonly PetWornRow[]
  storage: readonly PetCandidate[]
  rule: PetWearRule
  /** how many items the pets hold (`petSlotCount`) */
  slots: number
  mode: PetMode
  ctx: PetScoreContext
  /** the era gate (gearData `eraUnconfirmed`, negated); a held copy passes it */
  admit: (row: GearRow) => boolean
  /** the tab's Era menu (`bisAdmits`' `listed`): false for a row of a release left out, a held or worn copy too; absent while every box is ticked */
  listed?: (row: GearRow) => boolean
  /** item keys the player took off this sheet */
  excluded: ReadonlySet<string>
  /** the damage procs a pet weapon could carry, biggest first (petProcPick.ts `procDonors`); absent: procs are not scored */
  procs?: readonly ProcDonor[]
}

/**
 * What the sheet is worked out from, as a one-entry cache's key (pets/usePetSheet.ts): every input, the tier as
 * the three things that move a stat (an amplified +11 is not the plain +11, `isAmplified`).
 */
export function petSheetKey(i: PetSheetInput): readonly unknown[] {
  return [i.rows, i.state.full, i.state.fraction, isAmplified(i.state), i.state.donor, i.worn, i.storage, i.rule, i.slots, i.mode, i.ctx, i.admit, i.listed, i.excluded, i.procs]
}

/** An item in a card: what it adds to the set in that place. */
export interface PetSheetItem {
  cand: PetCandidate
  /** the wear slot it goes in: a next best's may be another than its card's (`anySlotNext`) */
  slot: EquipSlot
  /** you hold a copy (in storage, or worn by you); its place in words is `cand.where` */
  owned: boolean
  score: number
  /** the highest worn haste among the set's other items: this one's counts only above it */
  otherHaste: number
  /**
   * A one-hander offered in place of a two-hander comes with its best off hand (`score` is the pair's): another copy
   * of itself (`twin`) or another item, and, when the set has no pet slot free for the second hand, the set's item
   * that gives way (`displaces`). Absent on every other row.
   */
  pair?: PetSheetPair
  /** a next best in another wear slot than its card's: what the pet wears there now (the card's `worn` is for the card's own) */
  worn?: PetSheetWorn
}

/** The off hand that goes with a one-hand next best on a two-hander's card, and what makes room for it. */
export interface PetSheetPair {
  off: { cand: PetCandidate; owned: boolean }
  /** the off hand is a second copy of the main hand's item */
  twin: boolean
  /** the set's item left out to free a pet slot for the second hand; absent when a slot was free */
  displaces?: PetCandidate
}

/** What the pet wears in a card's wear slot now. */
export interface PetSheetWorn {
  /** as its check printed it */
  label: string
  /** the item at the sheet's tier and what it would add in the place of the item it stands beside; absent when the data does not know it or the pet cannot use it */
  item?: { cand: PetCandidate; score: number }
}

export interface PetSheetCard {
  /** the pet slot's number, 1 up */
  order: number
  /** the wear slot and the item; absent when nothing more adds to the score */
  slot?: EquipSlot
  pick?: PetSheetItem
  worn?: PetSheetWorn
  /** the next best items, the rest of the set kept: from every wear slot, or a weapon's own (`anySlot`) */
  next: PetSheetItem[]
  /** `next` is from every wear slot, not the card's alone */
  anySlot: boolean
}

export interface PetSheet {
  cards: PetSheetCard[]
  /** the set's score, and that of what the pet wears now at the same tier */
  total: number
  now: number
  /** what the pet wears now that the set leaves out, by name */
  leftOut: string[]
  /** items a pet could wear that the Current era gate alone keeps off (`admit`: not out yet, or undated) */
  hiddenEra: number
  /** items a pet could wear that the Era menu alone keeps off (`listed`: a release unticked there) */
  hiddenReleases: number
}

/** One copy's id: the sheet knows items by key, a second copy of the same one by number. */
const copyId = (key: string, nth: number): string => `${key}#${String(nth)}`

/** The row at the sheet's tier, in the wear slots a pet can use it in (a two-hander never goes in the off hand). */
function sheetRow(row: GearRow, state: ItemUpgradeState, donor?: GearRow): GearRow {
  const scaled = scaleGearRow(row, state, donor)
  const slots = petSlots(row)
  return { ...scaled, slots: isTwoHand(row) ? slots.filter((s) => s !== 'SECONDARY') : slots }
}

/** What the pet wears, each item the data knows at the sheet's tier under its copy id. */
function wornAtTier(input: PetSheetInput): PetWornRow[] {
  const keys = new Set(input.worn.flatMap((w) => (w.candidate === null ? [] : [w.candidate.row.key])))
  const base = new Map(input.rows.filter((r) => keys.has(r.key)).map((r) => [r.key, r]))
  const copies = new Map<string, number>()
  return input.worn.map((w) => {
    const row = w.candidate === null ? undefined : base.get(w.candidate.row.key)
    if (w.candidate === null || row === undefined) return { ...w, candidate: null }
    const nth = (copies.get(row.key) ?? 0) + 1
    copies.set(row.key, nth)
    const at = sheetRow(row, input.state, donorRowFor(input.rows, input.state))
    return { ...w, candidate: { ...w.candidate, id: copyId(row.key, nth), row: at, handProcs: handProcs(at, input) } }
  })
}

/** Could the set hold two of it: not Lore, and it fits two places (a paired slot, or more than one wear slot). */
function canDouble(row: GearRow): boolean {
  return !isLoreRow(row) && (row.slots.length > 1 || (PAIRED_SLOTS as readonly string[]).includes(row.slots[0]))
}

/** The copies at hand: how many the pet wears and where yours are, by item key. */
interface Holdings {
  onPet: ReadonlyMap<string, number>
  stored: ReadonlyMap<string, readonly PetCandidate[]>
  /** all of them counted: what the gate reads as held */
  held: ReadonlyMap<string, number>
}

function holdingsOf(storage: readonly PetCandidate[], worn: readonly PetWornRow[]): Holdings {
  const onPet = new Map<string, number>()
  for (const w of worn) if (w.candidate) onPet.set(w.candidate.row.key, (onPet.get(w.candidate.row.key) ?? 0) + 1)
  const stored = new Map<string, PetCandidate[]>()
  for (const c of storage) stored.set(c.row.key, [...(stored.get(c.row.key) ?? []), c])
  const held = new Map<string, number>(onPet)
  for (const [key, copies] of stored) held.set(key, (held.get(key) ?? 0) + copies.length)
  return { onPet, stored, held }
}

/** The copies of an item a set could use: the pet's, then yours, then one to go get. */
function copiesOf(row: GearRow, { onPet, stored }: Holdings): { cand: PetCandidate; owned: boolean }[] {
  const worn = onPet.get(row.key) ?? 0
  return (canDouble(row) ? [1, 2] : [1]).map((nth) => {
    const copy = nth > worn ? stored.get(row.key)?.[nth - worn - 1] : undefined
    const at = copy === undefined ? { where: '', worn: false } : { where: copy.where, worn: copy.worn, ...(copy.note === undefined ? {} : { note: copy.note }) }
    return { cand: { id: copyId(row.key, nth), label: row.name, row, onPet: nth <= worn, proc: null, ...at }, owned: copy !== undefined }
  })
}

/** What each switchable rule alone keeps off the sheet: the counts beside its control. */
type Hidden = Pick<PetSheet, 'hiddenEra' | 'hiddenReleases'>

interface Pool extends Hidden {
  cands: PetCandidate[]
  owned: ReadonlySet<string>
}

/**
 * Nothing is hidden without a way back (owner, 2026-12-15): the wearable rows the gate refuses that it admits with one
 * rule switched off. A row two rules refuse comes back by neither switch, so it is counted under neither (`bisHidden`).
 * Replaced items are removed data, never counted (owner, 2026-12-15: "we never want to see replaced items").
 */
function hiddenBy(wearable: readonly GearRow[], gate: BisGate): Hidden {
  const era = gate.admit === undefined ? null : { ...gate, admit: undefined }
  const menu = gate.listed === undefined ? null : { ...gate, listed: undefined }
  let hiddenEra = 0
  let hiddenReleases = 0
  if (era !== null || menu !== null) {
    for (const r of wearable) {
      if (bisAdmits(r, gate)) continue
      if (era !== null && bisAdmits(r, era)) hiddenEra++
      if (menu !== null && bisAdmits(r, menu)) hiddenReleases++
    }
  }
  return { hiddenEra, hiddenReleases }
}

/** Every item the sheet may use, at its tier: the pet's own first, then what you hold, so a tie goes to the copy at hand. */
function sheetPool(input: PetSheetInput, worn: readonly PetWornRow[]): Pool {
  const at = holdingsOf(input.storage, worn)
  const gate = { classes: [], deity: null, admit: input.admit, listed: input.listed, held: at.held, excluded: input.excluded }
  const wearable = input.rows.filter((r) => petUse(r, input.rule) !== null && petSlots(r).length > 0)
  const donor = donorRowFor(input.rows, input.state)
  const copies = wearable.filter((r) => bisAdmits(r, gate)).flatMap((r) => copiesOf(sheetRow(r, input.state, donor), at))
  const rank = (c: { cand: PetCandidate; owned: boolean }): number => (c.cand.onPet ? 0 : c.owned ? 1 : 2)
  for (const c of copies) c.cand.handProcs = handProcs(c.cand.row, input)
  copies.sort((a, b) => rank(a) - rank(b))
  return { cands: copies.map((c) => c.cand), owned: new Set(copies.filter((c) => c.owned).map((c) => c.cand.id)), ...hiddenBy(wearable, gate) }
}

const hasteOf = (picks: readonly PetPick[]): number => picks.reduce((h, p) => Math.max(h, p.cand.row.stats.HASTE ?? 0), 0)

interface NextAsk {
  input: PetSheetInput
  owned: ReadonlySet<string>
  /** the off hand's ranked items, for a two-hander's card */
  offHands: readonly Ranked[]
  /** every wear slot's ranked items, for the freed pet slot (`freedSlotFloor`) and the any-slot list (`anySlotNext`) */
  ranked: ReadonlyMap<EquipSlot, readonly Ranked[]>
  /** each copy's place in the pool, which the best set's ties go by */
  order: ReadonlyMap<PetCandidate, number>
  /** what the pet wears, at the sheet's tier */
  worn: readonly PetWornRow[]
}

/**
 * A one-hander in a two-hander's place with its best off hand (owner, 2026-12-15: Wu's Fist of Mastery scored ~50 alone
 * on the Bo Staff's card where a pair of them scores ~95, read as "never considered for Secondary"). THE SCORE IS THE
 * SET'S, like every other on the card: what the set scores with the pair in the two-hander's place, less what it scores
 * without the two-hander (`base`), so the pick's score less the pair's is what the whole set loses by taking the pair.
 * The pair holds two pet slots where the two-hander held one: when the set has no slot free, the set's item whose
 * leaving costs least gives way (each is tried, with this pair) and is named. Nothing else is moved, so the pair's
 * score is never above what the best re-built set around it would give, and never above the pick's.
 */
function bestPair(main: PetCandidate, rest: readonly PetPick[], base: number, { input, owned, offHands }: NextAsk): { score: number; pair: PetSheetPair; otherHaste: number } | null {
  const { mode, ctx, slots } = input
  // A free pet slot keeps the whole rest; otherwise one item of it leaves (none would mean no room at all).
  const rests: { kept: readonly PetPick[]; out?: PetCandidate }[] = rest.length + 2 <= slots ? [{ kept: rest }] : rest.map((p) => ({ kept: rest.filter((q) => q !== p), out: p.cand }))
  let best: { score: number; pair: PetSheetPair; otherHaste: number } | null = null
  for (const { kept, out } of rests) {
    const withMain = [...kept, { cand: main, slot: 'PRIMARY' as const }]
    const used = new Set(withMain.map((p) => p.cand.id))
    for (const { cand: off } of offHands) {
      // The pool holds a second copy only where one may be worn (`canDouble`); `canPlace` refuses a Lore Equipped twin.
      if (used.has(off.id) || !canPlace(withMain, off, 'SECONDARY')) continue
      const score = planValue([...withMain, { cand: off, slot: 'SECONDARY' }], mode, ctx) - base
      if (best !== null && score <= best.score + EPS) continue
      const pair: PetSheetPair = { off: { cand: off, owned: owned.has(off.id) }, twin: off.row.key === main.row.key, ...(out === undefined ? {} : { displaces: out }) }
      best = { score, pair, otherHaste: hasteOf([...kept, { cand: off, slot: 'SECONDARY' }]) }
    }
  }
  return best
}

/**
 * THE FREED PET SLOT (Malkil, 2026-12-20: "the pet's item slots are all flexible and should not be tied to a gear type"):
 * with a weapon worn in Hands (Celestial Fists) in the set, an empty hand still swings it (handsWeapon.ts), and the pet
 * slot a hand's weapon would hold can take an item in another wear slot instead. So on a hand's card the bar an
 * alternative must clear is not the empty hand alone but the empty hand plus the best item outside the set elsewhere:
 * a weapon that adds less (Blade of Tactics, Whistling Fists beside Ragebringer) is never the better choice. The best
 * set itself is already searched that way (petBestSet.ts); this is the next-best list's bar. Not in Tank: the search
 * tries no Hands weapon in Tank (it counts no swing). 0 when the set has a pet slot free beside the
 * alternative, or no Hands weapon.
 */
function freedSlotFloor(pick: PetPick, rest: readonly PetPick[], base: number, { input, ranked }: NextAsk): number {
  if (input.mode === 'tank' || (pick.slot !== 'PRIMARY' && pick.slot !== 'SECONDARY')) return 0
  if (rest.length + 1 < input.slots || !rest.some((p) => p.slot === 'HANDS' && isHandsWeapon(p.cand.row))) return 0
  const used = new Set(rest.map((p) => p.cand.id))
  let floor = 0
  for (const [slot, list] of ranked) {
    if (slot === pick.slot) continue
    for (const { cand } of list) {
      if (used.has(cand.id) || !canPlace(rest, cand, slot)) continue
      floor = Math.max(floor, planValue([...rest, { cand, slot }], input.mode, input.ctx) - base)
    }
  }
  return floor
}

/** A weapon's card keeps its own list (`nextBest`): the hands, and a weapon worn in Hands that swings in an empty one (Tank counts no swing). */
function isWeaponCard({ slot }: PetPick, picks: readonly PetPick[], mode: PetMode): boolean {
  if (isHand(slot)) return true
  if (slot !== 'HANDS' || mode === 'tank') return false
  const { primary, secondary } = petHands(placedOfPicks(picks))
  return primary.from === 'hands' || secondary.from === 'hands'
}

/** `rest` with `cand` in `slot`, others moved to another of their wear slots only when it fits nowhere as they stand; null when it cannot join. */
function joined(rest: readonly PetPick[], cand: PetCandidate, slot: EquipSlot): PetPick[] | null {
  if (canPlace(rest, cand, slot)) return [...rest, { cand, slot }]
  return isHand(slot) || cand.row.slots.some((s) => canPlace(rest, cand, s)) ? null : seatByMoving(rest, cand)
}

/**
 * THE NEXT BEST OF ANY WEAR SLOT (feedback the owner passed on, 2026-12-25: "All pet slots are considered 'Any' slots ... always
 * recommend the best gear for each slot"): a pet slot is not tied to the pick's wear slot, so what replaces the pick is
 * the best item that can join the rest of the set wherever it is worn, which is what excluding the pick gives. With
 * Crown of Rile out that is Straps of Savagery (ARMS), not the next HEAD item. Ties go by the pool's order, like the
 * best set's.
 */
function anySlotNext(pick: PetPick, rest: readonly PetPick[], ask: NextAsk): PetSheetItem[] {
  const { input, owned, ranked, order } = ask
  const base = planValue(rest, input.mode, input.ctx)
  const used = new Set(rest.map((p) => p.cand.id))
  const best = new Map<string, { cand: PetCandidate; set: PetPick[]; score: number }>()
  for (const slot of [pick.slot, ...EQUIP_SLOTS.filter((s) => s !== pick.slot)]) {
    // Behind this many of its wear slot, five others are offered before it: only the set's own items there cannot be.
    const reach = RUNNERS_REACH + [pick, ...rest].filter((p) => p.cand.row.slots.includes(slot)).length
    for (const { cand, behind } of ranked.get(slot) ?? []) {
      if (behind >= reach || cand.row.key === pick.cand.row.key || used.has(cand.id)) continue
      const set = joined(rest, cand, slot)
      if (set === null) continue
      const score = planValue(set, input.mode, input.ctx) - base
      if (score > (best.get(cand.row.key)?.score ?? 0) + EPS) best.set(cand.row.key, { cand, set, score })
    }
  }
  const placeOf = (c: PetCandidate): number => order.get(c) ?? 0
  const otherHaste = hasteOf(rest)
  return [...best.values()]
    .sort((a, b) => (Math.abs(a.score - b.score) > EPS ? b.score - a.score : placeOf(a.cand) - placeOf(b.cand)))
    .slice(0, RUNNERS_UP)
    .map(({ cand, set, score }) => {
      const slot = set.find((p) => p.cand === cand)?.slot ?? pick.slot
      const worn = slot === pick.slot ? undefined : wornInstead({ cand, slot, score }, set, base, ask)
      return { cand, slot, owned: owned.has(cand.id), score, otherHaste, ...(worn === undefined ? {} : { worn }) }
    })
}

/** What the pet wears in a next best's own wear slot, and what it would add there instead. */
function wornInstead({ cand, slot, score }: Pick<PetSheetItem, 'cand' | 'slot' | 'score'>, set: readonly PetPick[], base: number, { input, worn }: NextAsk): PetSheetWorn | undefined {
  const { rule, mode, ctx } = input
  const own = worn.find((w) => w.candidate?.id === cand.id)
  if (own !== undefined) return { label: own.label, item: { cand, score } }
  const kept = new Set(set.map((p) => p.cand.id))
  const was = worn.find((w) => w.slot === slot && w.candidate !== null && !kept.has(w.candidate.id) && petUse(w.candidate.row, rule) !== null)
  if (!was?.candidate) return idleIn(slot, worn, rule)
  const old = was.candidate
  return { label: was.label, item: { cand: old, score: planValue(set.map((p) => (p.cand === cand ? { cand: old, slot } : p)), mode, ctx) - base } }
}

/** What the pet wears in this wear slot and gets nothing from: an item the data does not know, or its classes cannot use. */
function idleIn(slot: EquipSlot, worn: readonly PetWornRow[], rule: PetWearRule): PetSheetWorn | undefined {
  const idle = worn.find((w) => w.slot === slot && (w.candidate === null || petUse(w.candidate.row, rule) === null))
  return idle === undefined ? undefined : { label: idle.label }
}

/** A weapon card's list: the five best other items for its wear slot, the rest of the set kept; on a two-hander's card a one-hander may bring its off hand (`bestPair`). */
function nextBest(pick: PetPick, rest: readonly PetPick[], ranked: readonly Ranked[], ask: NextAsk): PetSheetItem[] {
  const { input, owned } = ask
  const base = planValue(rest, input.mode, input.ctx)
  const floor = freedSlotFloor(pick, rest, base, ask)
  const used = new Set(rest.map((p) => p.cand.id))
  const otherHaste = hasteOf(rest)
  const twoHanded = pick.slot === 'PRIMARY' && isTwoHand(pick.cand.row)
  const seen = new Set([pick.cand.row.key])
  const out: PetSheetItem[] = []
  for (const { cand } of ranked) {
    if (seen.has(cand.row.key) || used.has(cand.id) || !canPlace(rest, cand, pick.slot)) continue
    seen.add(cand.row.key)
    const score = planValue([...rest, { cand, slot: pick.slot }], input.mode, input.ctx) - base
    const paired = twoHanded && !isTwoHand(cand.row) ? bestPair(cand, rest, base, ask) : null
    if (paired !== null && paired.score > Math.max(score, floor) + EPS) out.push({ cand, slot: pick.slot, owned: owned.has(cand.id), score: paired.score, otherHaste: paired.otherHaste, pair: paired.pair })
    else if (score > floor + EPS) out.push({ cand, slot: pick.slot, owned: owned.has(cand.id), score, otherHaste })
  }
  // The same two items with the hands swapped are one choice: the better way round is listed.
  const pairs = new Set<string>()
  const once = (n: PetSheetItem): boolean => {
    if (n.pair === undefined) return true
    const both = [n.cand.row.key, n.pair.off.cand.row.key].sort().join('\n')
    if (pairs.has(both)) return false
    pairs.add(both)
    return true
  }
  return out
    .sort((a, b) => b.score - a.score)
    .filter(once)
    .slice(0, RUNNERS_UP)
}

/** What the pet wears where this item goes: the item itself, the one it replaces, or one that gives nothing (unknown, or unused). */
function wornIn({ pick, score, vsNow, was }: PlanRow, worn: readonly PetWornRow[], rule: PetWearRule): PetSheetWorn | undefined {
  const own = worn.find((w) => w.candidate?.id === pick.cand.id)
  if (own !== undefined) return { label: own.label, item: { cand: pick.cand, score } }
  if (was?.candidate) return { label: was.label, item: { cand: was.candidate, score: score - (vsNow ?? 0) } }
  return idleIn(pick.slot, worn, rule)
}

/** The sheet: the best set for the pets' slots, each item against what the pet wears there, and the next five. */
export function petSheet(input: PetSheetInput): PetSheet {
  const { slots, mode, ctx, rule } = input
  const worn = wornAtTier(input)
  const { cands, owned, ...hidden } = sheetPool(input, worn)
  const ask = { slots, mode, ctx }
  const ranked = rankSlots(cands, ask, slots + RUNNERS_REACH)
  const picks = bestPetSet(cands, ranked, ask)
  const current = currentPicks(worn, rule, slots)
  const next: NextAsk = { input, owned, offHands: ranked.get('SECONDARY') ?? [], ranked, order: new Map(cands.map((c, i) => [c, i])), worn }
  const cards = planRows(picks, worn, { mode, ctx, rule }).map((r): PetSheetCard => {
    const { order, pick, score } = r
    const rest = picks.filter((p) => p !== pick)
    const now = wornIn(r, worn, rule)
    const anySlot = !isWeaponCard(pick, picks, mode)
    return {
      order,
      slot: pick.slot,
      pick: { cand: pick.cand, slot: pick.slot, owned: owned.has(pick.cand.id), score, otherHaste: hasteOf(rest) },
      ...(now === undefined ? {} : { worn: now }),
      next: anySlot ? anySlotNext(pick, rest, next) : nextBest(pick, rest, ranked.get(pick.slot) ?? [], next),
      anySlot
    }
  })
  for (let order = cards.length + 1; order <= slots; order++) cards.push({ order, next: [], anySlot: true })
  return { cards, total: planValue(picks, mode, ctx), now: planValue(current, mode, ctx), leftOut: takeOuts(picks, worn).map((w) => w.label), ...hidden }
}
