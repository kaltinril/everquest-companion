// pets/petPlanView.ts: the Best gear card's rows: each pick against the pet's item it takes the
// place of (Keep, Swap in, Add), the pet's items the plan leaves out (Take out), and the proc
// swaps a pet weapon needs when its proc is above the pet's level.

import type { EquipSlot } from '../planner/types'
import type { PetMode, PetScoreContext } from './petScore'
import { canPlace, petUse, planValue, type PetPick, type PetWearRule, type PetWornRow } from './petPlan'
import { procSwapsFor, procTooHigh, type OwnedProcExaltation } from './petProcs'
import type { ProcWorthOf } from './petProcWorth'

export type PetDo = 'Keep' | 'Swap in' | 'Add'

export interface PlanRow {
  order: number
  pick: PetPick
  /** what the item adds to the planned set, in the card's mode (the set without it scores this much less) */
  score: number
  /** what the set gains over keeping the pet's item it takes the place of; null for a Keep */
  vsNow: number | null
  todo: PetDo
  /** the pet's item this one takes the place of (a Swap in): the one in its wear slot, else any other that leaves */
  was?: PetWornRow
}

/** How the card scores: its mode, the pets' context, the class rule. */
export interface PlanScoring {
  mode: PetMode
  ctx: PetScoreContext
  rule: PetWearRule
}

/**
 * Which of the pet's items each new pick takes the place of. A pet slot is not tied to a wear slot (the owner, 2026-12-25):
 * the pet's item in the pick's own wear slot must leave for it, and a pick with none there takes the place of another
 * item that leaves, the one worth most in its place. Only an item the set could still hold counts (an off hand closed by
 * a new two-hander is no choice). A pick with nothing leaving for it is an Add.
 */
function replacedBy(picks: readonly PetPick[], worn: readonly PetWornRow[], { mode, ctx, rule }: PlanScoring): Map<PetPick, PetWornRow> {
  const kept = new Set(picks.map((p) => p.cand.id))
  let leaving = worn.filter((w) => w.slot !== null && w.candidate !== null && !kept.has(w.candidate.id) && petUse(w.candidate.row, rule) !== null)
  const out = new Map<PetPick, PetWornRow>()
  const take = (pick: PetPick, w: PetWornRow | undefined): void => {
    if (w === undefined) return
    out.set(pick, w)
    leaving = leaving.filter((o) => o !== w)
  }
  const fresh = picks.filter((p) => !p.cand.onPet)
  for (const p of fresh) take(p, leaving.find((w) => w.slot === p.slot))
  for (const p of fresh) {
    if (out.has(p)) continue
    const without = picks.filter((q) => q !== p)
    const back = leaving.flatMap((w) => (w.candidate !== null && w.slot !== null && canPlace(without, w.candidate, w.slot) ? [{ w, value: planValue([...without, { cand: w.candidate, slot: w.slot }], mode, ctx) }] : []))
    take(p, back.sort((a, b) => b.value - a.value)[0]?.w)
  }
  return out
}

/** Each pick's row: Keep, Swap in or Add, with what it adds inside the whole set (haste does not stack, so an item alone says little). */
export function planRows(picks: readonly PetPick[], worn: readonly PetWornRow[], scoring: PlanScoring): PlanRow[] {
  const { mode, ctx } = scoring
  const total = planValue(picks, mode, ctx)
  const replaced = replacedBy(picks, worn, scoring)
  return picks.map((pick, i) => {
    const without = picks.filter((p) => p !== pick)
    const score = total - planValue(without, mode, ctx)
    if (pick.cand.onPet) return { order: i + 1, pick, score, vsNow: null, todo: 'Keep' as const }
    const cur = replaced.get(pick)
    const back = cur?.candidate && cur.slot ? [...without, { cand: cur.candidate, slot: cur.slot }] : without
    return { order: i + 1, pick, score, vsNow: total - planValue(back, mode, ctx), todo: cur ? ('Swap in' as const) : ('Add' as const), ...(cur ? { was: cur } : {}) }
  })
}

/** True when the plan is the pet's current gear as it stands: nothing to give, nothing to take out. */
export function planIsCurrent(rows: readonly PlanRow[], outs: readonly PetWornRow[]): boolean {
  return outs.length === 0 && rows.every((r) => r.todo === 'Keep')
}

/** The pet's items the plan does not keep: take them out (an unused one too). */
export function takeOuts(picks: readonly PetPick[], worn: readonly PetWornRow[]): PetWornRow[] {
  const kept = new Set(picks.map((p) => p.cand.id))
  return worn.filter((w) => w.candidate === null || !kept.has(w.candidate.id))
}

/** An owned exaltation offered for a swap: `copies` of it sit in that one place. */
export type ProcSwapExaltation = OwnedProcExaltation & { copies: number }

/** A weapon whose proc the pet cannot fire, and the owned exaltations it can, best first. */
export interface ProcSwap {
  /** the hand: one weapon in both hands is two swaps */
  slot: EquipSlot
  weapon: string
  proc: string
  needs: number
  exaltations: ProcSwapExaltation[]
}

/**
 * Copies of one exaltation in one place are one line, `x2` (the owner's errors.log, 2026-12-05: two
 * Earthshaker in Exaltations storage drew two identical lines under one key). Kept in the order
 * given, so the first copy (a spare before one in use) speaks for the place.
 */
export function exaltationsByPlace(exaltations: readonly OwnedProcExaltation[]): ProcSwapExaltation[] {
  const byPlace = new Map<string, ProcSwapExaltation>()
  for (const g of exaltations) {
    const key = `${g.name}\n${g.location}`
    const had = byPlace.get(key)
    if (had === undefined) byPlace.set(key, { ...g, copies: 1 })
    else had.copies++
  }
  return [...byPlace.values()]
}

export function procSwaps(picks: readonly PetPick[], exaltations: readonly OwnedProcExaltation[], petLevel: number | null, worthOf: ProcWorthOf): ProcSwap[] {
  if (petLevel === null) return []
  const out: ProcSwap[] = []
  for (const p of picks) {
    const proc = p.cand.proc
    if (proc === null || !procTooHigh(proc, petLevel) || (p.slot !== 'PRIMARY' && p.slot !== 'SECONDARY')) continue
    out.push({ slot: p.slot, weapon: p.cand.label, proc: proc.effect, needs: proc.reqLevel ?? 0, exaltations: exaltationsByPlace(procSwapsFor(exaltations, petLevel, worthOf)).slice(0, 5) })
  }
  return out
}
