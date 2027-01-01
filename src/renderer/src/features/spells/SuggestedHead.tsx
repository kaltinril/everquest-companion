// spells/SuggestedHead.tsx - THE SUGGESTED SET'S NAME, ITS ACTIONS, AND THREE FOLDS (owner, 2026-12-27).
//
// "Seems all messy and overwhelming": saving, the compare and the advice stood between the picked set and
// its spells. Now the set's name and what to do with it are one row, and one line of three folds sits over
// the list: the changes against the closest saved set (its count always there), the missing spells, and
// what the next motes buy. Each opens what stood there before (SuggestedSave.tsx, SuggestedAdvice.tsx), and
// open or closed outlives the pane and the tab (spellSetsViewPicks.ts).

import { type JSX, type ReactNode, useMemo, useState } from 'react'
import { Button, Paper, Stack, Typography } from '@mui/material'
import { adviseSet, nextMotesLabel, missingLabel } from '@shared/spellSetAdvice'
import { lessExcluded, type ExcludedTest } from '@shared/spellSetOverrides'
import { suggestedSetText, type SuggestPaneKind, type SuggestedSet } from '@shared/spellSetSuggest'
import type { SpellSetFile } from '@shared/spellSetsFile'
import { copyLabel, copyText, type CopyResult } from '../../lib/clipboard'
import { FoldToggle } from '../../lib/FoldToggle'
import InfoTip from '../../lib/InfoTip'
import { PetsLink } from '../../lib/petsLink'
import { MotesPanel, MissingPanel, needMotes, type AdviceAt } from './SuggestedAdvice'
import { ChangesPanel, SaveActions, SaveNotes, useChanges, useSuggestedSave } from './SuggestedSave'
import { setSpellSetsView, useSpellSetsView } from './spellSetsViewPicks'
import { useWorkbenchFile } from './useWorkbenchFile'

const BLURB: Record<SuggestPaneKind, string> = {
  buff: 'The best timed buffs that stack together. Lasting buffs are under Permanent, pet buffs under Pet. An older spell stays where it does more.',
  permanent: 'Your buffs that last until you die or zone. They stack with the Buffs set; the totals are these alone. Older spells stay where better.',
  pet: 'Buffs for your pet, apart from yours and not in your totals. Newest spells only.',
  heal: 'The best direct heal and heal over time first, then the next best. Newest spells only.',
  damage: 'All a fight needs: damage first, then slow, malo, cripple, dispel, cures, haste, regen, heal and pet. An older debuff stays where it does more.'
}

export interface SuggestedHeadProps {
  set: SuggestedSet
  at: AdviceAt
  cap: number
  showRanks: boolean
  /** the spells kept out of the set's solve: the player's exclusions, and the missing ones with "Hide missing" (`outOfSolve`) */
  excluded?: ExcludedTest
}

function CopyAsText({ set, at, showRanks }: SuggestedHeadProps): JSX.Element {
  const [copied, setCopied] = useState<CopyResult | null>(null)
  const text = suggestedSetText(set, at.classes, at.level, { showRanks, exported: at.exported, motes: (need) => needMotes(at, need) })
  return (
    <Button size="small" data-testid="spell-suggest-copy" onClick={() => void copyText(text).then((ok) => setCopied({ text, ok }))}>
      {copyLabel(copied, text)}
    </Button>
  )
}

/** One fold of the line: its words and what it opens. Its id is its key in the remembered view. */
interface Fold {
  id: 'changes' | 'missing' | 'advice'
  label: string
  panel: ReactNode
}

function Folds({ folds }: { folds: readonly Fold[] }): JSX.Element {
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
          <Paper key={f.id} variant="outlined" sx={{ p: 1.5, my: 1 }} data-testid={`spell-suggest-panel-${f.id}`}>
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

/** The row and the folds, with the saving parts when there is a character file to save into. */
function Frame({ p, actions, notes, changes }: { p: SuggestedHeadProps; actions?: ReactNode; notes?: ReactNode; changes?: Fold }): JSX.Element {
  const { set, at } = p
  const advice = useMemo(() => adviseSet(set.gems, { spells: at.data.spells, level: at.level, ranks: at.ranks, classes: at.classes, views: at.views, kind: set.kind }), [set.gems, set.kind, at.data.spells, at.level, at.ranks, at.classes, at.views])
  const some = set.gems.length > 0
  const missing = missingLabel(advice, at.exported)
  const blurb = BLURB[set.kind]
  const folds: Fold[] = [
    ...(changes === undefined ? [] : [changes]),
    ...(missing === null ? [] : [{ id: 'missing' as const, label: missing, panel: <MissingPanel advice={advice} at={at} /> }]),
    { id: 'advice', label: nextMotesLabel(advice, at.exported), panel: <MotesPanel advice={advice} at={at} /> }
  ]
  return (
    <>
      <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap', mt: 1 }}>
        <Typography variant="h6">{set.label}</Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary' }} data-testid="spell-suggest-count">
          {`${String(set.gems.length)} of ${String(set.gemCount)} gems`}
        </Typography>
        <InfoTip title={blurb} label={blurb} testId="spell-suggest-about" />
        {set.kind === 'pet' && <PetsLink text="Pet Den" testid="spell-suggest-pets-link" />}
        {some && (
          <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap', ml: 'auto' }}>
            {actions}
            <CopyAsText {...p} />
          </Stack>
        )}
      </Stack>
      {some && notes}
      {some && <Folds folds={folds} />}
    </>
  )
}

function HeadWithFile({ p, file, names }: { p: SuggestedHeadProps; file: SpellSetFile; names: Readonly<Record<string, string>> }): JSX.Element {
  const { set, at, cap, excluded } = p
  // An excluded spell is no newer rung to change to, so the comparison reads the spells the set was picked from.
  const q = useMemo(() => {
    const spells = [...lessExcluded(at.data.spells, excluded)]
    return { set, data: { ...at.data, spells }, classes: at.classes, level: at.level, cap }
  }, [set, at, cap, excluded])
  const save = useSuggestedSave(q, file, names)
  const diff = useChanges(q, save.choices)
  return (
    <Frame
      p={p}
      actions={<SaveActions save={save} file={file} />}
      notes={<SaveNotes save={save} />}
      {...(diff === null ? {} : { changes: { id: 'changes' as const, label: diff.label, panel: <ChangesPanel diff={diff} save={save} exported={at.exported} /> } })}
    />
  )
}

export default function SuggestedHead(p: SuggestedHeadProps): JSX.Element {
  const { reply, file } = useWorkbenchFile()
  // Keyed by kind: a name typed for one set is not the next one's.
  if (reply !== null && file !== undefined) return <HeadWithFile key={p.set.kind} p={p} file={file} names={reply.names} />
  const none = reply !== null && (
    <Typography variant="caption" component="p" sx={{ color: 'text.secondary' }} data-testid="spell-suggest-save-none">
      No character file with saved sets was found, so there is nothing to save into yet.
    </Typography>
  )
  return <Frame p={p} notes={none} />
}
