// spellSetDraft.ts - A SUGGESTED SET THE PLAYER CHANGED FOR THIS SET ONLY (fork #64).
//
// Owner, 2027-01-01, asked whether a spell put in a suggested set counts "only this set, or every time": only this
// set, with "Always suggest it" for a standing rule ("sure"). Until then Swap was always the standing rule
// (spellSetOverrides.ts). So a suggestion has a DRAFT: its 14 gems as the player arranged them, held in the app
// until they are saved as a set. The suggestion itself, and the overlay that shows it, do not move.
//
// THE DRAFT FOLLOWS THE SUGGESTION. It is kept per character, classes and kind, not per level, so a level gained while
// planning does not throw the work away. When what is suggested changes under it (a level, an exclusion, an option,
// a spell made standing), `slotsNow` lays the old arrangement over the new suggestion: the player's own spells and
// the order stay, a spell that is no longer suggested gives its gem to one that now is. That is worked out on
// every read and stored only with the next change, so a look at another level and back loses nothing.
//
// THE SET BUILDER STILL DOES THE SUMS. `handOf` says what differs as picks, added and dropped spells; the builder
// (spellSetSuggest.ts) then reads stacking, totals and figures for the spells on screen. Nothing here ranks.
//
// Pure: no React, no Electron. Tests: tests/spellSetDraft.test.mts.

import { noGemReason } from './procBuffs'
import { foldName } from './spellKey'
import { SPELL_SET_GEMS } from './spellSetsFile'
import type { HandChanges } from './spellSetOverrides'

/** One gem of the draft. `over`: the suggested spell this gem held before the player changed it. */
export interface DraftSlot {
  name: string | null
  over?: string
}

/** What the draft reads of a suggested gem: `pickedOver` is the spell a standing pick stands in for. */
export interface DraftGem {
  name: string
  pickedOver?: string
}

/** An arrangement, and the suggestion it was made over. */
export interface DraftState {
  base: readonly string[]
  slots: readonly DraftSlot[]
}

/** A suggested set's changes; `now` null is the set as suggested. `past`: what Undo goes back to, newest last. */
export interface SetDraft {
  now: DraftState | null
  past: readonly (DraftState | null)[]
}

export const NO_DRAFT: SetDraft = { now: null, past: [] }
/** Undo steps kept per draft. */
const DRAFT_UNDO_MAX = 50

const same = (a: string, b: string): boolean => foldName(a) === foldName(b)
const keyOf = (g: DraftGem): string => g.pickedOver ?? g.name
const has = (names: readonly string[], name: string): boolean => names.some((n) => same(n, name))

/** The set as suggested, in its 14 gems. */
export function suggestedSlots(gems: readonly DraftGem[]): DraftSlot[] {
  return Array.from({ length: SPELL_SET_GEMS }, (_, i) => ({ name: gems[i]?.name ?? null }))
}

/** The gems now: the draft laid over what is suggested now (see the header). */
export function slotsNow(draft: SetDraft, gems: readonly DraftGem[]): DraftSlot[] {
  const { now } = draft
  if (now === null) return suggestedSlots(gems)
  const names = gems.map((g) => g.name)
  const held = now.slots.flatMap((s) => (s.name === null ? [] : [s.name]))
  const fresh = names.filter((n) => !has(now.base, n) && !has(held, n))
  const next = (): DraftSlot => ({ name: fresh.shift() ?? null })
  const slots = now.slots.map((s): DraftSlot => {
    if (s.name === null) return s
    // A spell that is suggested now is no change of the player's, whoever put it there.
    if (has(names, s.name)) return { name: s.name }
    return s.over === undefined && has(now.base, s.name) ? next() : s
  })
  // What the suggestion gained beyond that goes in the gems nobody emptied, in its order.
  return slots.map((s) => (s.name === null && s.over === undefined && fresh.length > 0 ? next() : s))
}

/** Whether the gems are not as suggested. */
export function isChanged(slots: readonly DraftSlot[], gems: readonly DraftGem[]): boolean {
  return slots.some((s, i) => (s.name ?? '') !== (gems.at(i)?.name ?? ''))
}

/** What the set builder is told: picks in place of a suggested spell, spells added, suggested spells taken out. */
export function handOf(slots: readonly DraftSlot[], gems: readonly DraftGem[]): HandChanges {
  const names = gems.map((g) => g.name)
  const mine = slots.flatMap((s) => (s.name === null || has(names, s.name) ? [] : [{ name: s.name, over: s.over }]))
  const keys = gems.map(keyOf)
  const picks = mine.flatMap((s) => (s.over !== undefined && has(keys, s.over) ? [{ out: s.over, in: s.name }] : []))
  const picked = (name: string): boolean => picks.some((p) => same(p.in, name))
  const gone = gems.filter((g) => !slots.some((s) => s.name !== null && same(s.name, g.name)) && !picks.some((p) => same(p.out, keyOf(g))))
  return { picks, add: mine.filter((s) => !picked(s.name)).map((s) => s.name), drop: gone.map((g) => g.name) }
}

/** The change made, with the way back. A change that moves nothing is none. */
export function withSlots(draft: SetDraft, slots: readonly DraftSlot[], gems: readonly DraftGem[]): SetDraft {
  const now = isChanged(slots, gems) ? { base: gems.map((g) => g.name), slots } : null
  const was = slotsNow(draft, gems)
  if (slots.every((s, i) => s.name === was[i].name && s.over === was[i].over)) return draft
  return { now, past: [...draft.past, draft.now].slice(-DRAFT_UNDO_MAX) }
}

/** The change before taken back. */
export function undoDraft(draft: SetDraft): SetDraft {
  return draft.past.length === 0 ? draft : { now: draft.past[draft.past.length - 1], past: draft.past.slice(0, -1) }
}

/** Back to the set as suggested (or: it was saved). Itself one step of Undo. */
export function asSuggested(draft: SetDraft): SetDraft {
  return draft.now === null ? draft : { now: null, past: [...draft.past, draft.now].slice(-DRAFT_UNDO_MAX) }
}

/**
 * The spell in this gem was made the standing pick, so it is no change of this set any more: every state kept has the
 * spell it stands in for there again, and the new suggestion fills the gem. Undo of the pick is then the whole way back.
 */
export function madeStanding(draft: SetDraft, gem: number, gems: readonly DraftGem[]): SetDraft {
  const put = slotsNow(draft, gems).at(gem)
  const spell = put?.name ?? null
  const over = put?.over
  if (spell === null || over === undefined) return draft
  const back = gems.find((g) => same(keyOf(g), over))?.name ?? over
  const plain = (st: DraftState | null): DraftState | null => {
    if (st === null) return null
    const slots = st.slots.map((s) => (s.name !== null && s.over !== undefined && same(s.name, spell) && same(s.over, over) ? { name: back } : s))
    return isChanged(slots, gems) ? { ...st, slots } : null
  }
  const now = plain(draft.now)
  const states = [...draft.past.map(plain), now]
  return { now, past: states.slice(0, -1).filter((st, i) => JSON.stringify(st) !== JSON.stringify(states[i + 1])) }
}

// ---- the edits ------------------------------------------------------------------------------------

/** The spell this gem is a change from: what was noted before, else the suggested spell it holds now. */
function overOf(slot: DraftSlot, gems: readonly DraftGem[]): string | undefined {
  if (slot.over !== undefined || slot.name === null) return slot.over
  const held = slot.name
  const g = gems.find((x) => same(x.name, held))
  return g === undefined ? undefined : keyOf(g)
}

const slot = (name: string | null, over: string | undefined): DraftSlot => (over === undefined ? { name } : { name, over })

/** A spell in one gem. One the set already holds moves there, as `placeSpell` does in a saved set. A poison goes nowhere. */
export function putSpell(slots: readonly DraftSlot[], gem: number, name: string, gems: readonly DraftGem[]): DraftSlot[] {
  if (noGemReason(name) !== undefined) return [...slots]
  const suggested = has(gems.map((g) => g.name), name)
  return slots.map((s, i) => {
    if (i === gem) return slot(name, suggested ? undefined : overOf(s, gems))
    return s.name !== null && same(s.name, name) ? { name: null } : s
  })
}

/** A gem emptied; it remembers the suggested spell, so the next spell put there says what it stands in for. */
export function emptySlot(slots: readonly DraftSlot[], gem: number, gems: readonly DraftGem[]): DraftSlot[] {
  return slots.map((s, i) => (i === gem ? slot(null, overOf(s, gems)) : s))
}

/** One changed gem back to the spell it stands in for (or to the standing pick of that spell). */
export function revertSlot(slots: readonly DraftSlot[], gem: number, gems: readonly DraftGem[]): DraftSlot[] {
  const over = slots.at(gem)?.over
  if (over === undefined) return [...slots]
  const back = gems.find((g) => same(keyOf(g), over))?.name ?? over
  return slots.map((s, i) => (i === gem ? { name: back } : s.name !== null && same(s.name, back) ? { name: null } : s))
}

/** Where a gem dragged between two others lands: `at` is the gap, 0 over the first gem. */
export function gapTarget(from: number, at: number): number {
  return at > from ? at - 1 : at
}

/** One item moved, those between shifting one along. */
export function moveItem<T>(list: readonly T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return [...list]
  const out = [...list]
  const [moved] = out.splice(from, 1)
  out.splice(to, 0, moved)
  return out
}

/** Two items in each other's place. */
export function swapItems<T>(list: readonly T[], a: number, b: number): T[] {
  return list.map((x, i) => (i === a ? list[b] : i === b ? list[a] : x))
}

/** The first empty gem, where a clicked spell goes while no gem is picked; null in a full set. */
export function firstEmpty(gems: readonly unknown[]): number | null {
  const at = gems.findIndex((g) => g === null)
  return at === -1 ? null : at
}
