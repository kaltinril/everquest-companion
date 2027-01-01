// spells/SavedCompare.tsx - A SAVED SET AGAINST THE SUGGESTED SET OF ITS CLASSES, LINE BY LINE (fork #64).
//
// The suggested kind it is closest to is picked until another is. Use makes the one change; Keep mine puts the line
// away, with the count and the way back in its place, so what is left is what the player has not looked at. Staged like
// every edit; what is kept as mine is in memory only.

import { type JSX, useMemo } from 'react'
import { Box, Typography } from '@mui/material'
import { lessExcluded, outOfSolve } from '@shared/spellSetOverrides'
import type { SpellSetDraft } from '@shared/spellSetsEdit'
import { canTake, closestSuggestion, comparable, openSwaps, swapId, swapNames, takeable, takeSwaps, type SwapIds } from '@shared/spellSetCompare'
import type { SuggestedGem, SuggestedSet, SuggestPaneKind } from '@shared/spellSetSuggest'
import { changesLabel, type SpellSwap } from '@shared/spellSetSwaps'
import { CompareButton, ComparePicker, Same, SwapRow, useSwaps } from './SetCompare'
import type { Fold } from './SetFolds'
import { setSpellSetsView, useSpellSetsView } from './spellSetsViewPicks'
import { keepLines, useSuggestedDrafts } from './suggestedDraftStore'
import { useSpellIdsFor } from './useSpellIdsFor'
import type { SpellSetEditor } from './useSpellSetEditor'
import type { SuggestedSets } from './useSuggestedSets'

interface CompareProps {
  editor: SpellSetEditor
  set: SpellSetDraft
  /** the 14 gems' spells */
  names: readonly (string | null)[]
  sets: SuggestedSets
}

const NO_GEMS: readonly SuggestedGem[] = []
const NONE: readonly string[] = []

/** The fold on a saved set; null with no suggestion to lay beside it. */
export function useSavedCompare({ editor, set, names, sets }: CompareProps): Fold | null {
  const { against } = useSpellSetsView()
  const saved = useMemo(() => names.filter((n): n is string => n !== null), [names])
  const closest = useMemo(() => closestSuggestion(saved, sets.sets, { spells: sets.data.spells, classes: sets.classes, level: sets.level, cap: sets.cap }), [saved, sets])
  const picked = sets.sets.find((s) => s.kind === against && s.gems.length > 0) ?? closest
  const gems = picked?.gems ?? NO_GEMS
  const spells = useMemo(() => (picked === undefined ? sets.data.spells : [...lessExcluded(sets.data.spells, outOfSolve(sets.queryOf(picked.kind), picked.kind))]), [picked, sets])
  const list = useSwaps({ saved, gems, spells, classes: sets.classes, level: sets.level, cap: sets.cap })
  const coming = useMemo(() => gems.map((g) => g.name), [gems])
  const idOf = useSpellIdsFor(coming, sets.classes)
  const key = `${editor.file.file}|${set.name}|${picked?.kind ?? ''}`
  const kept = useSuggestedDrafts().kept[key] ?? NONE
  if (picked === undefined || list === null) return null
  const open = openSwaps(list.swaps, kept)
  const take = (lines: readonly SpellSwap<SuggestedGem>[]): void => {
    editor.learn(swapNames(lines, idOf))
    editor.edit((was) => takeSwaps(was, set.key, lines, { idOf, nameOf: editor.nameOf }))
  }
  const panel = (
    <ComparePanel
      picked={picked}
      closest={picked === closest && against !== picked.kind}
      sets={sets.sets}
      open={open}
      kept={list.swaps.length - open.length}
      same={list.same}
      exported={sets.exported}
      idOf={idOf}
      onUse={take}
      onKeep={(s) => keepLines(key, [...kept, swapId(s)])}
      onAskAgain={() => keepLines(key, [])}
    />
  )
  return { id: 'changes', label: changesLabel(`Suggested ${picked.label}`, open.length), panel }
}

interface PanelProps {
  picked: SuggestedSet
  closest: boolean
  sets: readonly SuggestedSet[]
  open: readonly SpellSwap<SuggestedGem>[]
  kept: number
  same: readonly SuggestedGem[]
  exported: boolean
  /** the spell file's id of a spell that comes in */
  idOf: SwapIds['idOf']
  onUse: (lines: readonly SpellSwap<SuggestedGem>[]) => void
  onKeep: (line: SpellSwap<SuggestedGem>) => void
  onAskAgain: () => void
}

function ComparePanel(p: PanelProps): JSX.Element {
  const { picked, open, kept } = p
  const options = comparable(p.sets).map((s) => ({ key: s.kind, label: `Suggested ${s.label}` }))
  const usable = takeable(open, p.idOf)
  return (
    <Box data-testid="spell-sets-compare">
      <ComparePicker label={p.closest ? 'Closest suggested set' : 'Compare with'} value={picked.kind} options={options} onPick={(kind) => setSpellSetsView({ against: kind as SuggestPaneKind })}>
        {usable.length > 1 && <CompareButton outlined text={`Use all ${String(usable.length)}`} onClick={() => p.onUse(usable)} testId="spell-sets-use-all" />}
      </ComparePicker>
      {open.map((s) => (
        <SwapRow key={swapId(s)} s={s} exported={p.exported}>
          {!canTake(s, p.idOf) && (
            <Typography variant="caption" sx={{ color: 'text.secondary', alignSelf: 'center' }}>
              not in your spell file
            </Typography>
          )}
          {canTake(s, p.idOf) && <CompareButton text="Use" onClick={() => p.onUse([s])} testId="spell-sets-use" />}
          <CompareButton text="Keep mine" onClick={() => p.onKeep(s)} testId="spell-sets-keep" />
        </SwapRow>
      ))}
      {kept > 0 && (
        <Typography variant="caption" component="div" sx={{ color: 'text.secondary' }} data-testid="spell-sets-kept">
          {`${String(kept)} kept as yours `}
          <CompareButton text="Ask again" onClick={p.onAskAgain} testId="spell-sets-ask-again" />
        </Typography>
      )}
      <Same gems={p.same} />
    </Box>
  )
}
