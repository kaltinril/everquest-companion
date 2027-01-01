// spells/SetFolds.tsx - THE FOLDS OVER THE OPEN SET'S GEMS, SUGGESTED OR SAVED (owner, 2026-12-27).
//
// "Seems all messy and overwhelming": the comparison and the advice stood between the picked set and its spells. So
// one line of folds sits over the list: how the set differs (its count always there), the missing spells, and what
// the next motes buy. Open or closed outlives the tab (spellSetsViewPicks.ts).

import { type JSX, type ReactNode, useMemo } from 'react'
import { Button, Paper, Stack } from '@mui/material'
import { adviseSet, missingLabel, nextMotesLabel } from '@shared/spellSetAdvice'
import type { SuggestedGem, SuggestPaneKind } from '@shared/spellSetSuggest'
import { FoldToggle } from '../../lib/FoldToggle'
import { MissingPanel, MotesPanel, type AdviceAt } from './SuggestedAdvice'
import { setSpellSetsView, useSpellSetsView } from './spellSetsViewPicks'

/** One fold of the line: its words and what it opens. Its id is its key in the remembered view. */
export interface Fold {
  id: 'changes' | 'missing' | 'advice'
  label: string
  panel: ReactNode
}

export function Folds({ folds }: { folds: readonly Fold[] }): JSX.Element {
  const view = useSpellSetsView()
  return (
    <>
      <Stack direction="row" sx={{ columnGap: 2.5, rowGap: 0.25, alignItems: 'center', flexWrap: 'wrap', mt: 0.75, py: 0.5, borderTop: 1, borderBottom: 1, borderColor: 'divider' }} data-testid="spell-suggest-folds">
        {folds.map((f) => (
          <FoldToggle key={f.id} strong label={f.label} open={view[f.id]} onToggle={() => setSpellSetsView({ [f.id]: !view[f.id] })} testId={`spell-suggest-fold-${f.id}`} />
        ))}
      </Stack>
      {folds
        .filter((f) => view[f.id])
        .map((f) => (
          <Paper key={f.id} variant="outlined" sx={{ p: 1.5, my: 1 }} data-fold={f.id} data-testid={`spell-suggest-panel-${f.id}`}>
            {f.panel}
            {/* A long panel scrolls its fold out of sight (owner, 2026-12-27: "it is not obvious how to minimize"), so it closes at its foot too. */}
            <Stack direction="row" sx={{ justifyContent: 'flex-end', mt: 0.5 }}>
              <Button size="small" onClick={() => setSpellSetsView({ [f.id]: false })} data-testid={`spell-suggest-close-${f.id}`}>
                Close
              </Button>
            </Stack>
          </Paper>
        ))}
    </>
  )
}

/** The missing spells and the next motes of these gems, as folds. */
export function useAdviceFolds(gems: readonly SuggestedGem[], at: AdviceAt, kind: SuggestPaneKind | undefined): Fold[] {
  const advice = useMemo(() => adviseSet(gems, { spells: at.data.spells, level: at.level, ranks: at.ranks, classes: at.classes, views: at.views, kind }), [gems, kind, at.data.spells, at.level, at.ranks, at.classes, at.views])
  const missing = missingLabel(advice, at.exported)
  return [
    ...(missing === null ? [] : [{ id: 'missing' as const, label: missing, panel: <MissingPanel advice={advice} at={at} /> }]),
    { id: 'advice', label: nextMotesLabel(advice, at.exported), panel: <MotesPanel advice={advice} at={at} /> }
  ]
}
