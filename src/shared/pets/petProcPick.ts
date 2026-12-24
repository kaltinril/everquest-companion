// pets/petProcPick.ts: the damage proc each weapon on the Pet Den's Best in slot sheet is scored with
// (Malkil's list, 2026-12-22: "Claw of the Spiritual Elder (with Conflag exalt) for maximum dps if you
// have BST in your trio"). A weapon at +4 or more takes a Proc Exaltation (its own proc sits in the same
// socket); below that only its own. The sheet is like for like, so every weapon gets the best that fits.
//
// DIRECT DAMAGE ONLY. A damage over time proc is not scored: most mobs a pet fights die before its ticks
// run, and a second one on the same mob replaces the first. Haste, debuff and utility procs are not scored
// either; the Exaltations section lists them.

import type { GearRow } from '../planner/gear'
import type { ItemUpgradeState } from '../itemUpgrade'
import { extractionTier, procSeatSwings, slotFits, socketedClasses } from '../planner/rules'
import type { EquipSlot } from '../planner/types'
import { exaltationEffect } from './petExalt'
import { petUse, type HandProc, type PetWearRule } from './petPlan'
import { isTwoHand, meleeRatio } from './petScore'

/** An item whose proc does direct damage and fires at the pet's level. */
export interface ProcDonor {
  row: GearRow
  effect: string
  damage: number
}

/** The +N the Proc socket opens at. */
const PROC_OPENS = extractionTier('proc')

/** The procs a pet of this level can fire among the `rows` that are `shown`: the spells a damage lookup needs. */
export function procEffects(rows: readonly GearRow[], petLevel: number | null, shown: (row: GearRow) => boolean = () => true): { row: GearRow; effect: string }[] {
  return rows.flatMap((row) => {
    const e = row.slots.some(procSeatSwings) && shown(row) ? exaltationEffect(row, 'Proc') : null
    return e === null || (petLevel !== null && (e.reqLevel ?? 0) > petLevel) ? [] : [{ row, effect: e.name }]
  })
}

/** Those with direct damage, biggest first. */
export function procDonors(procs: readonly { row: GearRow; effect: string }[], damageOf: (effect: string) => number): ProcDonor[] {
  return procs
    .map((p) => ({ ...p, damage: damageOf(p.effect) }))
    .filter((p) => p.damage > 0)
    .sort((a, b) => b.damage - a.damage || a.row.name.localeCompare(b.row.name))
}

/** May this weapon carry the donor's proc in this hand and the pets still use it: the Exaltations tab's socket rules. */
function carries(weapon: GearRow, donor: GearRow, slot: EquipSlot, rule: PetWearRule): boolean {
  if (!slotFits(donor.slots, weapon.slots, slot)) return false
  const classes = socketedClasses(weapon.classes, donor.classes)
  return classes !== null && petUse({ ...weapon, classes }, rule) !== null
}

/** The best proc this weapon can fire in each hand it goes in; undefined when it has none. */
export function handProcs(weapon: GearRow, { procs, state, rule }: { procs?: readonly ProcDonor[]; state: ItemUpgradeState; rule: PetWearRule }): Partial<Record<EquipSlot, HandProc>> | undefined {
  if (procs === undefined || meleeRatio(weapon) === 0) return undefined
  const out: Partial<Record<EquipSlot, HandProc>> = {}
  for (const slot of weapon.slots) {
    if (!procSeatSwings(slot) || (slot === 'SECONDARY' && isTwoHand(weapon))) continue
    const best = procs.find((d) => d.row.key === weapon.key || (state.full >= PROC_OPENS && carries(weapon, d.row, slot, rule)))
    if (best !== undefined) out[slot] = { effect: best.effect, damage: best.damage, donor: best.row.name }
  }
  return out
}
