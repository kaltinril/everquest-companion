// pets/petSheet.ts: the Pet Den's Best in slot sheet (Malkil, 2026-12-12: "Include a BiS tab as
// well, structured similar to the Gear BiS tab"): the best set for the pets' slot count from EVERY
// item in the game they can use, by the Pet Den's own Damage / Tank scores (petScore.ts).
//
// Rows pass the Gear sheet's own gate first (`bisAdmits`: excluded, Temporary, unobtainable, the era
// gate, a held copy passes), then the pets' class rule (`petUse`), and every item, the pet's own too,
// is scored at one upgrade tier. The set is picked as a whole (petBestSet.ts), never item by item.

import { bisAdmits, isLoreRow, type BisGate } from '../planner/bisSheet'
import type { GearRow } from '../planner/gear'
import { donorRowFor, scaleGearRow } from '../planner/gearScale'
import { PAIRED_SLOTS, type EquipSlot } from '../planner/types'
import { isAmplified, type ItemUpgradeState } from '../itemUpgrade'
import { bestPetSet, rankSlots } from './petBestSet'
import { hasteOfPicks, nextBest, RUNNERS_REACH, type NextAsk } from './petNextBest'
import { canPlace, currentPicks, petSlots, petUse, petWearRow, planValue, type PetCandidate, type PetWearRule, type PetWornRow } from './petPlan'
import { planRows, takeOuts, type PlanRow } from './petPlanView'
import { handProcs, type ProcDonor } from './petProcPick'
import type { PetMode, PetScoreContext } from './petScore'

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
  /** the wear slot it goes in: a next best's may be another than its card's (petNextBest.ts) */
  slot: EquipSlot
  /** you hold a copy (in storage, or worn by you); its place in words is `cand.where` */
  owned: boolean
  score: number
  /** the highest worn haste among the set's other items: this one's counts only above it */
  otherHaste: number
  /**
   * A one-hander offered in place of what filled both hands (a two-hander, a Hands weapon swinging in both) comes with its
   * best off hand (`score` is the pair's): another copy of itself (`twin`) or another item, and, when the set has no pet
   * slot free for the second hand, the set's item that gives way (`displaces`). Absent on every other row.
   */
  pair?: PetSheetPair
  /** the set's weapon that goes to the other hand (or out of the hands) when this next best comes in, and where to */
  moves?: { cand: PetCandidate; slot: EquipSlot }
  /** a next best: the pet's item it takes the place of (its own wear slot's, else the card's) */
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

/** What the pet wears now that an item takes the place of: in the same wear slot, or any other that leaves (`planRows`). */
export interface PetSheetWorn {
  /** as its check printed it */
  label: string
  /** where the pet wears it */
  slot: EquipSlot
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
  /** the next best items of any wear slot, the rest of the set kept (petNextBest.ts) */
  next: PetSheetItem[]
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

/** The row at the sheet's tier, in the wear slots a pet can use it in. */
const sheetRow = (row: GearRow, state: ItemUpgradeState, donor?: GearRow): GearRow => petWearRow(scaleGearRow(row, state, donor))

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

/** What the pet wears in this wear slot and gets nothing from: an item the data does not know, or its classes cannot use. */
function idleIn(slot: EquipSlot, worn: readonly PetWornRow[], rule: PetWearRule): PetSheetWorn | undefined {
  const idle = worn.find((w) => w.slot === slot && (w.candidate === null || petUse(w.candidate.row, rule) === null))
  return idle === undefined ? undefined : { label: idle.label, slot }
}

/** The pet's item this one takes the place of: the item itself, the one that leaves for it, or one that gives nothing (unknown, or unused). */
function wornIn({ pick, score, vsNow, was }: PlanRow, worn: readonly PetWornRow[], rule: PetWearRule): PetSheetWorn | undefined {
  const own = worn.find((w) => w.candidate?.id === pick.cand.id)
  if (own !== undefined) return { label: own.label, slot: own.slot ?? pick.slot, item: { cand: pick.cand, score } }
  if (was?.candidate) return { label: was.label, slot: was.slot ?? pick.slot, item: { cand: was.candidate, score: score - (vsNow ?? 0) } }
  return idleIn(pick.slot, worn, rule)
}

/** The same for a next best (`score` more than the set without the card's item, whose own is `now`). */
function wornBeside(next: PetSheetItem, now: PetSheetWorn | undefined, leaving: readonly PetWornRow[], { worn, rule, valueWith }: { worn: readonly PetWornRow[]; rule: PetWearRule; valueWith: (cand: PetCandidate, slot: EquipSlot) => number | null }): PetSheetWorn | undefined {
  const own = worn.find((w) => w.candidate?.id === next.cand.id)
  if (own !== undefined) return { label: own.label, slot: own.slot ?? next.slot, item: { cand: next.cand, score: next.score } }
  if (now?.slot === next.slot) return now
  // What the pet wears in the item's own wear slot must leave for it, when the set does not keep it.
  const was = leaving.find((w) => w.slot === next.slot)
  const score = was?.candidate ? valueWith(was.candidate, next.slot) : null
  if (!was?.candidate || score === null) return idleIn(next.slot, worn, rule) ?? now
  return { label: was.label, slot: next.slot, item: { cand: was.candidate, score } }
}

/** The sheet: the best set for the pets' slots, each item against the pet's item it takes the place of, and the next five. */
export function petSheet(input: PetSheetInput): PetSheet {
  const { slots, mode, ctx, rule } = input
  const worn = wornAtTier(input)
  const { cands, owned, ...hidden } = sheetPool(input, worn)
  const ask = { slots, mode, ctx }
  const ranked = rankSlots(cands, ask, slots + RUNNERS_REACH)
  const picks = bestPetSet(cands, ranked, ask)
  const current = currentPicks(worn, rule, slots)
  const kept = new Set(picks.map((p) => p.cand.id))
  const leaving = worn.filter((w) => w.candidate !== null && !kept.has(w.candidate.id) && petUse(w.candidate.row, rule) !== null)
  const next: NextAsk = { ask, owned, ranked, order: new Map(cands.map((c, i) => [c, i])) }
  const cards = planRows(picks, worn, { mode, ctx, rule }).map((r): PetSheetCard => {
    const { order, pick, score } = r
    const rest = picks.filter((p) => p !== pick)
    const base = planValue(rest, mode, ctx)
    const now = wornIn(r, worn, rule)
    const valueWith = (cand: PetCandidate, slot: EquipSlot): number | null => (canPlace(rest, cand, slot) ? planValue([...rest, { cand, slot }], mode, ctx) - base : null)
    return {
      order,
      slot: pick.slot,
      pick: { cand: pick.cand, slot: pick.slot, owned: owned.has(pick.cand.id), score, otherHaste: hasteOfPicks(rest) },
      ...(now === undefined ? {} : { worn: now }),
      next: nextBest(pick, rest, next).map((n) => {
        const beside = wornBeside(n, now, leaving, { worn, rule, valueWith })
        return beside === undefined ? n : { ...n, worn: beside }
      })
    }
  })
  for (let order = cards.length + 1; order <= slots; order++) cards.push({ order, next: [] })
  return { cards, total: planValue(picks, mode, ctx), now: planValue(current, mode, ctx), leftOut: takeOuts(picks, worn).map((w) => w.label), ...hidden }
}
