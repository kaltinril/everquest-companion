// spellSetCompare.ts - A SAVED SET AGAINST THE SUGGESTED SETS OF ITS CLASSES (fork #64).
//
// The suggested pane compares one suggestion with every saved set (spellSetStage.ts `closestSets`); this is the other
// way round: which suggestion a saved set is closest to, which of the changes the player still has to look at, and the
// ones they take, made in the staged set. A change keeps the gem it is about, so the set's order stays the player's.
//
// Pure: no React, no Electron. Tests: tests/spellSetCompare.test.mts.

import type { ClassAbbr } from './classCombo'
import type { UnlockSpell } from './levelUnlocks'
import { foldName } from './spellKey'
import { lineRoleOf, type LineRole } from './spellLineRef'
import type { SpellSetDraft } from './spellSetsEdit'
import { closestSets, olderRungs, takeSwap } from './spellSetStage'
import type { SuggestedSet, SuggestPaneKind } from './spellSetSuggest'
import type { SpellSwap } from './spellSetSwaps'

type Swap = SpellSwap<{ name: string }>

/** One change's identity: what a line kept as the player's own is remembered by. */
export const swapId = (s: Swap): string => `${s.kind}|${s.out ?? ''}|${s.in?.name ?? ''}`

/** The suggested sets that hold a spell: the ones a saved set can be laid against. */
export function comparable(sets: readonly SuggestedSet[]): SuggestedSet[] {
  return sets.filter((s) => s.gems.length > 0)
}

/** The suggested kind a spell of this job belongs to, when the set itself does not hold it. */
const KIND_OF: Readonly<Record<LineRole, SuggestPaneKind | null>> = { buff: 'buff', utility: 'buff', heal: 'heal', damage: 'damage', debuff: 'damage', cc: 'damage', pet: 'pet', other: null }

/**
 * The suggested set a saved one is most like: most spells in common (an older spell of a line counted as its newer
 * one), or of that set's job, then fewest spells apart. By spells apart alone every small set was like the Pet set.
 */
export function closestSuggestion(saved: readonly string[], sets: readonly SuggestedSet[], at: { spells: readonly UnlockSpell[]; classes: readonly ClassAbbr[]; level: number; cap: number }): SuggestedSet | undefined {
  const newer = olderRungs(saved, at.spells, at)
  const full = comparable(sets)
  const byName = new Map(at.spells.map((s) => [foldName(s.name), s] as const))
  const jobs = saved.map((n) => {
    const s = byName.get(foldName(n))
    return s === undefined ? null : KIND_OF[lineRoleOf(s)]
  })
  const like = full.map((set) => {
    const near = closestSets([{ key: '', name: '', spells: saved }], set.gems.map((g) => g.name), newer)[0]
    return { set, held: near.same + near.older + jobs.filter((k) => k === set.kind).length, apart: near.apart }
  })
  return [...like].sort((a, b) => b.held - a.held || a.apart - b.apart).at(0)?.set
}

/** The changes not kept as the player's own. */
export function openSwaps<S extends Swap>(swaps: readonly S[], kept: readonly string[]): S[] {
  return swaps.filter((s) => !kept.includes(swapId(s)))
}

/** How the changes read the spell file and the set. */
export interface SwapIds {
  /** the id of a spell that comes in; null or undefined when the spell file has none, or is not read yet */
  idOf: (name: string) => number | null | undefined
  /** the name of a gem's id */
  nameOf: (id: number) => string
}

/** Whether the change can be made: a spell that comes in must be in the spell file. */
export function canTake(s: Swap, idOf: SwapIds['idOf']): boolean {
  return s.in === undefined || typeof idOf(s.in.name) === 'number'
}

/** The changes that can be made. */
export function takeable<S extends Swap>(swaps: readonly S[], idOf: SwapIds['idOf']): S[] {
  return swaps.filter((s) => canTake(s, idOf))
}

/** The set with the changes made, each in the gem of the spell that goes (an added one in the first empty gem). */
export function takeSwaps(sets: readonly SpellSetDraft[], key: string, swaps: readonly Swap[], ids: SwapIds): SpellSetDraft[] {
  return takeable(swaps, ids.idOf).reduce<SpellSetDraft[]>(
    (all, s) => {
      const gems = all.find((x) => x.key === key)?.gems ?? []
      const { out } = s
      const going = out === undefined ? undefined : gems.find((g) => g !== null && foldName(ids.nameOf(g)) === foldName(out))
      // The spell that goes is no longer there: nothing to change.
      if (out !== undefined && typeof going !== 'number') return all
      return takeSwap(all, key, going ?? undefined, s.in === undefined ? undefined : (ids.idOf(s.in.name) ?? undefined))
    },
    [...sets]
  )
}

/** Id to name of the spells that come in, for the gems they go in. */
export function swapNames(swaps: readonly Swap[], idOf: SwapIds['idOf']): Record<string, string> {
  return Object.fromEntries(takeable(swaps, idOf).flatMap((s) => (s.in === undefined ? [] : [[String(idOf(s.in.name)), s.in.name]])))
}
