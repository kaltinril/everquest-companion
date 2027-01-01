// spells/spellPicksStore.ts - THE SPELLS YOU PUT IN A SUGGESTED SET YOURSELF (fork #57), AND THE ONES YOU KEEP OUT.
//
// Kept per character and per suggested kind ("Combat, not globally all spell sets"), one `kind>out>in`
// mark a pick and one `kind>name` an excluded spell (owner, 2026-12-27), in the shared per-character marks store (lib/characterMarks.ts, as Best in slot's locked
// items are). The rules are pure, in src/shared/spellSetOverrides.ts. Read by
// useSpellSetSuggestInputs.ts alone, so the suggested sets, the spell panel's copy of them and the overlay's
// feed always agree.

import { useMemo, useSyncExternalStore } from 'react'
import { overrideMarks, overridesFromMarks, withExcluded, withPick, withoutExcluded, withoutPick, type SpellSetOverrides } from '@shared/spellSetOverrides'
import type { SuggestPaneKind } from '@shared/spellSetSuggest'
import { createMarksStore, marksBlockedText } from '../../lib/characterMarks'

export const SPELL_PICKS_KEY = 'eq.spells.setPicks.byCharacter'

export interface SpellPicks {
  /** stable identity until a change or a character switch, so a sound memo dependency */
  overrides: SpellSetOverrides
  /** put `spell` in place of the suggested `out`, in this kind's set */
  pick: (kind: SuggestPaneKind, out: string, spell: string) => void
  /** back to the suggested `out` */
  undo: (kind: SuggestPaneKind, out: string) => void
  /** keep `spell` out of this kind's set: the next best takes its gem */
  exclude: (kind: SuggestPaneKind, spell: string) => void
  /** these excluded spells may be suggested again */
  putBack: (kind: SuggestPaneKind, spells: readonly string[]) => void
  /** why a choice cannot be made now (no character yet, or still reading it); null when it can */
  blocked: string | null
}

const store = createMarksStore({ key: SPELL_PICKS_KEY, storage: () => localStorage, bridge: () => window.eq })

const change = (to: (all: SpellSetOverrides) => SpellSetOverrides): void => store.edit((marks) => overrideMarks(to(overridesFromMarks(marks))))

export function useSpellPicks(): SpellPicks {
  const snap = useSyncExternalStore(store.subscribe, store.snapshot)
  return useMemo(
    () => ({
      overrides: overridesFromMarks(snap.keys),
      pick: (kind, out, spell) => change((all) => withPick(all, kind, out, spell)),
      undo: (kind, out) => change((all) => withoutPick(all, kind, out)),
      exclude: (kind, spell) => change((all) => withExcluded(all, kind, spell)),
      putBack: (kind, spells) => change((all) => withoutExcluded(all, kind, spells)),
      blocked: marksBlockedText(snap.status, 'Swapped and excluded spells')
    }),
    [snap]
  )
}
