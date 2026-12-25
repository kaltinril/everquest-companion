// pets/petWish.ts: the pet wishlist (owner F4, 2026-12-04: "a pet wishlist so it shows items
// they should go get that they don't have in their inventory"). Items the pets can use that the
// character does not own, biggest gain first, with where they drop.
//
// THE GAIN IS THE SET'S (the owner, 2026-12-25: one generic rule for all pet gear): what the best set of your pets' slots
// scores with the item, less what the best set of what you own scores. A pet slot is not tied to a wear slot, so an item
// for a wear slot you own nothing for gains nothing when the pet's slots are full of better. An item that would not
// enter the set is not listed.

import type { GearRow } from '../planner/gear'
import type { EquipSlot } from '../planner/types'
import { isLoreRow } from '../planner/bisSheet'
import { itemValue, type PetMode, type PetScoreContext } from './petScore'
import { poolSets } from './petBestSet'
import { petSlots, petUse, petWearRow, planValue, type PetCandidate, type PetUse, type PetWearRule } from './petPlan'

/** A gear row with the drop witnesses the gear index view carries. */
export type PetWishSource = GearRow & { dropMobs?: readonly string[]; dropZones?: readonly string[]; dropPages?: readonly string[] }

export interface PetWishRow {
  row: PetWishSource
  use: PetUse
  /** the wear slot it goes in, in the best set with it */
  slot: EquipSlot
  /** its share of that set, as Best gear's Score */
  score: number
  /** what that set scores over the best set of what you own */
  gain: number
  hay: string
}

export interface PetWishInput {
  index: readonly PetWishSource[]
  owned: readonly PetCandidate[]
  rule: PetWearRule
  ctx: PetScoreContext
  mode: PetMode
  /** how many items the pets hold (`petSlotCount`) */
  slots: number
  /** the era gate: true hides the row (gearData `eraHidden`) */
  hidden: (row: GearRow) => boolean
}

/** The most rows listed: the wishlist is a short list of what to go get. */
export const PET_WISH_LIMIT = 60

/** What you own that the pets can use, one copy of a Lore item (the best): a set holds no two. */
function ownedPool({ owned, rule, mode, ctx }: PetWishInput): PetCandidate[] {
  const out: PetCandidate[] = []
  const lore = new Map<string, number>()
  for (const c of owned) {
    if (petUse(c.row, rule) === null || petSlots(c.row).length === 0) continue
    const cand = { ...c, row: petWearRow(c.row) }
    const at = isLoreRow(c.row) ? lore.get(c.row.key) : undefined
    if (at !== undefined) {
      if (itemValue(c.row, mode, ctx) > itemValue(out[at].row, mode, ctx)) out[at] = cand
      continue
    }
    if (isLoreRow(c.row)) lore.set(c.row.key, out.length)
    out.push(cand)
  }
  return out
}

function hayOf(r: PetWishSource): string {
  return [r.name, r.slots.join(' '), r.skill ?? '', (r.dropMobs ?? []).join(' '), (r.dropZones ?? []).join(' '), r.effects.map((e) => e.name).join(' ')].join(' ').toLowerCase()
}

/** Every item that would make the pets' best set better, biggest gain first, uncut. */
function gains(input: PetWishInput): PetWishRow[] {
  const { rule, mode, ctx, slots } = input
  const ownedKeys = new Set(input.owned.map((c) => c.row.key))
  const { value, withItem } = poolSets(ownedPool(input), { slots, mode, ctx })
  const out: PetWishRow[] = []
  for (const row of input.index) {
    if (ownedKeys.has(row.key) || petSlots(row).length === 0 || input.hidden(row)) continue
    const use = petUse(row, rule)
    if (use === null) continue
    const cand: PetCandidate = { id: `wish:${row.key}`, label: row.name, row: petWearRow(row), where: '', onPet: false, worn: false, proc: null }
    const set = withItem(cand)
    const pick = set?.find((p) => p.cand === cand)
    if (set === null || pick === undefined) continue
    const total = planValue(set, mode, ctx)
    out.push({ row, use, slot: pick.slot, score: total - planValue(set.filter((p) => p !== pick), mode, ctx), gain: total - value, hay: hayOf(row) })
  }
  return out.sort((a, b) => b.gain - a.gain || a.row.name.localeCompare(b.row.name))
}

export interface PetWishView {
  rows: PetWishRow[]
  /** how many rows the list would show with the wider gate and does not now */
  hidden: number
}

/**
 * The list, `PET_WISH_LIMIT` rows at most. Nothing is hidden without a way back (owner, 2026-12-15): `wide` is the gate with
 * the rule switched off, and `hidden` counts what the switch would bring onto the list ("N hidden: not out yet"). The sets are
 * searched once for both.
 */
export function petWishView(input: PetWishInput, wide?: (row: GearRow) => boolean): PetWishView {
  const all = gains({ ...input, hidden: wide ?? input.hidden })
  if (wide === undefined) return { rows: all.slice(0, PET_WISH_LIMIT), hidden: 0 }
  return { rows: all.filter((r) => !input.hidden(r.row)).slice(0, PET_WISH_LIMIT), hidden: all.slice(0, PET_WISH_LIMIT).filter((r) => input.hidden(r.row)).length }
}

/** The wishlist's filter: the same slot and words as the storage table. */
export function filterPetWish(rows: readonly PetWishRow[], slot: EquipSlot | 'ALL', query: string): PetWishRow[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  return rows.filter((r) => (slot === 'ALL' || r.row.slots.includes(slot)) && words.every((w) => r.hay.includes(w)))
}
