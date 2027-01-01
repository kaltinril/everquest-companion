// spells/SuggestedHead.tsx - THE SUGGESTED SET'S NAME, ITS SAVES, AND ITS FOLDS (owner, 2026-12-27).
//
// The set's name and whether the player changed it are one row, the saves another, and one line of folds sits over
// the list: the changes against the closest saved set (SuggestedSave.tsx), the missing spells and the next motes
// (SetFolds.tsx). A changed set (spellSetDraft.ts, fork #64) says so, with Undo and the way back.

import { type JSX, type ReactNode, useMemo } from 'react'
import { Button, Chip, Stack, Typography } from '@mui/material'
import { lessExcluded, type ExcludedTest } from '@shared/spellSetOverrides'
import { suggestedSetText, type SuggestPaneKind, type SuggestedSet } from '@shared/spellSetSuggest'
import type { SpellSetFile } from '@shared/spellSetsFile'
import InfoTip from '../../lib/InfoTip'
import { PetsLink } from '../../lib/petsLink'
import { TINY_CHIP } from './LoadoutRows'
import { CopySet } from './CopySet'
import { Folds, useAdviceFolds, type Fold } from './SetFolds'
import { needMotes, type AdviceAt } from './SuggestedAdvice'
import { ChangesPanel, SaveActions, SaveNotes, useChanges, useSuggestedSave, type SaveQuestion } from './SuggestedSave'
import { useWorkbenchFile } from './useWorkbenchFile'

const BLURB: Record<SuggestPaneKind, string> = {
  buff: 'The best timed buffs that stack together. Lasting buffs are under Permanent, pet buffs under Pet. An older spell stays where it does more.',
  permanent: 'Your buffs that last until you die or zone. They stack with the Buffs set; the totals are these alone. Older spells stay where better.',
  pet: 'Buffs for your pet, apart from yours and not in your totals. Newest spells only.',
  heal: 'The best direct heal and heal over time first, then the next best. Newest spells only.',
  damage: 'All a fight needs: damage first, then slow, malo, cripple, dispel, cures, haste, regen, heal and pet. An older debuff stays where it does more.'
}

export interface SuggestedHeadProps {
  /** the set as it is on screen */
  set: SuggestedSet
  /** its 14 gems, empty ones included */
  gems: readonly (string | null)[]
  at: AdviceAt
  cap: number
  showRanks: boolean
  /** the spells kept out of the set's solve: the player's exclusions, and the missing ones with "Hide missing" (`outOfSolve`) */
  excluded?: ExcludedTest
  draft: {
    changed: boolean
    /** the change before taken back; null with none */
    undo: (() => void) | null
    /** back to the set as suggested */
    reset: () => void
  }
}

/** "suggested", or that the player changed it and where it is kept, with the ways back. */
function State({ draft }: Pick<SuggestedHeadProps, 'draft'>): JSX.Element {
  return (
    <>
      <Chip size="small" variant="outlined" color={draft.changed ? 'warning' : 'default'} label={draft.changed ? 'changed by you, not saved' : 'suggested'} data-testid="spell-suggest-state" sx={TINY_CHIP} />
      {draft.undo !== null && (
        <Button size="small" sx={{ minWidth: 0, px: 0.75, py: 0 }} title="Take back your last change to this suggested set." onClick={draft.undo} data-testid="spell-suggest-draft-undo">
          Undo
        </Button>
      )}
      {draft.changed && (
        <Button size="small" sx={{ minWidth: 0, px: 0.75, py: 0 }} onClick={draft.reset} data-testid="spell-suggest-reset">
          Back to suggested
        </Button>
      )}
    </>
  )
}

/** The rows and the folds, with the saving parts when there is a character file to save into. */
function Frame({ p, actions, notes, changes }: { p: SuggestedHeadProps; actions?: ReactNode; notes?: ReactNode; changes?: Fold }): JSX.Element {
  const { set, at, showRanks, draft } = p
  const advice = useAdviceFolds(set.gems, at, set.kind)
  const some = set.gems.length > 0
  const blurb = BLURB[set.kind]
  const text = suggestedSetText(set, at.classes, at.level, { showRanks, exported: at.exported, motes: (need) => needMotes(at, need), changed: draft.changed })
  return (
    <>
      <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap', mt: 1 }}>
        <Typography variant="h6">{set.label}</Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary' }} data-testid="spell-suggest-count">
          {`${String(set.gems.length)} of ${String(set.gemCount)} gems`}
        </Typography>
        <State draft={draft} />
        <InfoTip title={blurb} label={blurb} testId="spell-suggest-about" />
        {set.kind === 'pet' && <PetsLink text="Pet Den" testid="spell-suggest-pets-link" />}
        {some && <CopySet text={text} testId="spell-suggest-copy" />}
      </Stack>
      {some && (
        <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap', mt: 0.75 }}>
          {actions}
        </Stack>
      )}
      {some && notes}
      {some && <Folds folds={[...(changes === undefined ? [] : [changes]), ...advice]} />}
    </>
  )
}

function HeadWithFile({ p, file, names, onSaved }: { p: SuggestedHeadProps; file: SpellSetFile; names: Readonly<Record<string, string>>; onSaved: () => void }): JSX.Element {
  const { set, gems, at, cap, excluded } = p
  // An excluded spell is no newer rung to change to, so the comparison reads the spells the set was picked from.
  const data = useMemo(() => ({ ...at.data, spells: [...lessExcluded(at.data.spells, excluded)] }), [at.data, excluded])
  const q: SaveQuestion = { set, gems, data, classes: at.classes, level: at.level, cap, onSaved }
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

export default function SuggestedHead({ onSaved, ...p }: SuggestedHeadProps & { onSaved: () => void }): JSX.Element {
  const { reply, file } = useWorkbenchFile()
  // Keyed by kind: a name typed for one set is not the next one's.
  if (reply !== null && file !== undefined) return <HeadWithFile key={p.set.kind} p={p} file={file} names={reply.names} onSaved={onSaved} />
  const none = reply !== null && (
    <Typography variant="caption" component="p" sx={{ color: 'text.secondary' }} data-testid="spell-suggest-save-none">
      No character file with saved sets was found, so there is nothing to save into yet.
    </Typography>
  )
  return <Frame p={p} notes={none} />
}
