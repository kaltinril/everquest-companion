// spells/suggestedDraftStore.ts - THE SUGGESTED SETS THE PLAYER CHANGED, ONE VALUE FOR THE WINDOW (fork #64).
//
// A changed suggestion is not a saved set yet: it is held here, in memory, per character, classes and kind, so it outlives a
// look at another set and an app tab switch (a view unmounts on every one, AGENTS.md). A restart drops it, as it
// drops unsent edits. Beside it: the gem picked in that set, and the lines of a saved set's comparison the player
// keeps as they are ("Keep mine"). The rules are src/shared/spellSetDraft.ts. Never read by the overlay's feed.
//
// Relative imports and no MUI: node-tested in tests/suggestedDraftStore.test.mts.

import { useSyncExternalStore } from 'react'
import type { ClassAbbr } from '../../../../shared/classCombo'
import { NO_DRAFT, type SetDraft } from '../../../../shared/spellSetDraft'
import type { SuggestPaneKind } from '../../../../shared/spellSetSuggest'

interface DraftsState {
  drafts: Readonly<Record<string, SetDraft>>
  /** the picked gem per draft; absent: the first empty one */
  gems: Readonly<Record<string, number | null>>
  /** comparison lines kept as they are, per saved set and suggestion */
  kept: Readonly<Record<string, readonly string[]>>
}

const EMPTY: DraftsState = { drafts: {}, gems: {}, kept: {} }
let state: DraftsState = EMPTY
const listeners = new Set<() => void>()

function put(next: DraftsState): void {
  state = next
  for (const l of listeners) l()
}

function subscribe(l: () => void): () => void {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

/** One draft's key: the same classes in another order are the same set; another character's are not (`who`). */
export function draftKey(who: string, classes: readonly ClassAbbr[], kind: SuggestPaneKind): string {
  return `${who}|${[...classes].sort().join('/')}|${kind}`
}

export function editDraft(key: string, change: (d: SetDraft) => SetDraft): void {
  const was = state.drafts[key] ?? NO_DRAFT
  const next = change(was)
  if (next !== was) put({ ...state, drafts: { ...state.drafts, [key]: next } })
}

export function pickDraftGem(key: string, gem: number | null): void {
  if (state.gems[key] !== gem) put({ ...state, gems: { ...state.gems, [key]: gem } })
}

/** Keep these comparison lines as the player's own; an empty list asks about all of them again. */
export function keepLines(key: string, lines: readonly string[]): void {
  put({ ...state, kept: { ...state.kept, [key]: lines } })
}

export function useSuggestedDrafts(): DraftsState {
  return useSyncExternalStore(subscribe, () => state)
}

/** The state now, outside React (tests). */
export function draftsNow(): DraftsState {
  return state
}

export function resetDraftsForTest(): void {
  state = EMPTY
}
