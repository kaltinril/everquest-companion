// spells/useSuggestedSets.ts - EVERY SUGGESTED SET FOR SOME CLASSES, ASKED ONCE FOR THE SCREEN (fork #64).
//
// The Spell sets screen lists all the kinds with their counts, opens one, offers them as a source of spells and lays
// a saved set beside them. The three tabs each asked the builder again for that; this asks once, with the one set of
// inputs the overlay's feed uses too (useSpellSetSuggestInputs.ts). All five kinds take about 50 ms.
//
// Heals and Combat are asked without the client's stacking rows, as they always were on this tab: a damage shield is
// read at the page's length. Buffs, Permanent and Pet are asked with them.

import { useMemo } from 'react'
import type { CharacterSnap } from '@shared/characterTypes'
import type { ClassAbbr } from '@shared/classCombo'
import { hasPetSpells } from '@shared/spellPetSummon'
import { hasPermanentBuffs } from '@shared/spellSetBuffSide'
import type { HandChanges } from '@shared/spellSetOverrides'
import { isBuffKind, suggestPaneKinds, suggestSpellSet, type SuggestPaneKind, type SuggestQuery, type SuggestedSet } from '@shared/spellSetSuggest'
import { useModule } from '../../lib/useModule'
import { useSpellSetsView } from './spellSetsViewPicks'
import { useSpellSetSuggestInputs, type SpellSetSuggestInputs } from './useSpellSetSuggestInputs'

type Asked = Omit<SuggestQuery, 'kind' | 'simulate' | 'gems' | 'hand'>

export interface SuggestedSets extends SpellSetSuggestInputs {
  classes: readonly ClassAbbr[]
  /** the character whose changes these are, name and server; '' while none is known */
  who: string
  /** the kinds these classes have, in order; empty with no class */
  sets: readonly SuggestedSet[]
  /** the query one kind is asked with */
  queryOf: (kind: SuggestPaneKind) => Asked
  /** the kind's set with the player's own changes to it laid over (spellSetDraft.ts) */
  withHand: (kind: SuggestPaneKind, hand: HandChanges) => SuggestedSet
}

const NO_VIEWS: NonNullable<SuggestQuery['views']> = new Map()

export function useSuggestedSets(classes: readonly ClassAbbr[]): SuggestedSets {
  const { tier, moteDown, hideMissing } = useSpellSetsView()
  const inputs = useSpellSetSuggestInputs(classes, classes.length > 0, moteDown)
  const { data, level, query, exported } = inputs
  const character = useModule<CharacterSnap>('character')?.character
  const who = character ? `${character.name}@${character.server}` : ''
  const asked = useMemo(() => {
    // "Hide missing" hides only once an exported spellbook was read: the log alone has not seen every spell.
    const own: Asked = hideMissing && exported ? { ...query, ownedOnly: true } : query
    const cast: Asked = { ...own, views: NO_VIEWS }
    const queryOf = (kind: SuggestPaneKind): Asked => (isBuffKind(kind) ? own : cast)
    const ask = (kind: SuggestPaneKind, hand?: HandChanges): SuggestedSet => suggestSpellSet(data, classes, level, { ...queryOf(kind), kind, simulate: tier, moteDown, ...(hand === undefined ? {} : { hand }) })
    const kinds = classes.length === 0 ? [] : suggestPaneKinds(hasPetSpells(data.spells, classes, level), hasPermanentBuffs(data.spells, classes, level, own.views))
    return { queryOf, withHand: ask, sets: kinds.map((k) => ask(k.kind)) }
  }, [data, classes, level, query, exported, tier, moteDown, hideMissing])
  return useMemo(() => ({ ...inputs, classes, who, ...asked }), [inputs, classes, who, asked])
}
