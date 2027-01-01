// spells/SuggestedOptions.tsx - THE SPELL SETS SCREEN'S OPTIONS: WHAT FEW PLAYERS CHANGE, BEHIND ONE FOLD.
//
// Owner, 2026-12-27, on the Suggested tab: "Seems all messy and overwhelming". Undead, Mote up higher spells, Hide missing
// (owner, the same day: "maybe spell sets needs a hide missing so it only suggest what they have"),
// Simulate upgrade (owner, 2026-09-10: "put the +0 to +10 slider"; it moves the figures and the totals,
// never the picks), Show ranks (one setting with the overlay's Rank button) and the group strip on Buffs
// (Garrett, 2026-09-26) stood above the spells on every visit. They are in this panel now, and each one
// that is not at its default stays on the top line as a chip that takes it off, so nothing changes
// the set out of sight.

import type { JSX } from 'react'
import { FormControlLabel, Paper, Stack, Switch, Typography } from '@mui/material'
import type { SuggestPaneKind } from '@shared/spellSetSuggest'
import { FilterChip } from '../../components/FilterChip'
import { GameCommand } from '../../lib/GameCommand'
import LoadoutParty, { MemberChips } from './LoadoutParty'
import SpellTierSlider from './SpellTierSlider'
import { romanRank } from './spellbookFormat'
import { setLinesUndead } from './spellLinesPicks'
import { setSpellSetsView, useSpellSetsView } from './spellSetsViewPicks'
import type { LoadoutGroup } from './useLoadoutGroup'

export interface SuggestedOptionsProps {
  kind: SuggestPaneKind
  undead: boolean
  group: LoadoutGroup
  /** the Show ranks setting and its setter (useSpellSetShowRanks.ts) */
  ranks: [boolean, (show: boolean) => void]
  /** an exported spellbook was read: without one "Hide missing" hides nothing and says so */
  exported: boolean
}

const setTier = (tier: number): void => setSpellSetsView({ tier })
const setMoteDown = (moteDown: boolean): void => setSpellSetsView({ moteDown })
const setHideMissing = (hideMissing: boolean): void => setSpellSetsView({ hideMissing })

/** What "Hide missing" does. */
const HIDE_WORDS = 'Suggest only spells your exported spellbook shows you have.'

/** "Hide missing" is on and no spellbook was read: nothing is hidden, and how to read one. */
export function HideMissingWaits({ exported }: { exported: boolean }): JSX.Element | null {
  const { hideMissing } = useSpellSetsView()
  if (!hideMissing || exported) return null
  return (
    <Typography variant="caption" component="div" sx={{ color: 'warning.main', mt: 0.5 }} data-testid="spell-suggest-hide-missing-waits">
      {'Hide missing is on, but your spellbook was not read, so nothing is hidden. To read it, type '}
      <GameCommand cmd="/outputfile spellbook" />
    </Typography>
  )
}

/** What the slider moves, per kind: never the picks. */
const SLIDER_NOTE: Record<SuggestPaneKind, string> = {
  buff: 'the totals move; the picks stay what your ranks give',
  permanent: 'the totals move; the picks stay what your ranks give',
  pet: 'the totals move; the picks stay what your ranks give',
  heal: 'the healing figures move; the picks stay what your ranks give',
  damage: 'the damage figures move; the picks stay what your ranks give'
}

function Said({ chip, words }: { chip: JSX.Element; words: string }): JSX.Element {
  return (
    <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
      {chip}
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {words}
      </Typography>
    </Stack>
  )
}

/** The panel the Options fold opens. */
export function OptionsPanel({ kind, undead, group, ranks }: SuggestedOptionsProps): JSX.Element {
  const { tier, moteDown, hideMissing } = useSpellSetsView()
  const [showRanks, setShowRanks] = ranks
  return (
    <Paper variant="outlined" sx={{ p: 1.5, mt: 1 }} data-testid="spell-suggest-options-panel">
      <Stack spacing={1}>
        <Said chip={<FilterChip label="Undead" on={undead} onChange={setLinesUndead} testId="spell-suggest-undead" />} words="Also offer undead-only damage spells, here and on the overlay." />
        <Said
          chip={<FilterChip label="Mote up higher spells" on={moteDown} onChange={setMoteDown} testId="spell-suggest-mote-down" />}
          words="Also offer spells up to 5 levels above yours that upgrades let you cast."
        />
        <Said chip={<FilterChip label="Hide missing" on={hideMissing} onChange={setHideMissing} testId="spell-suggest-hide-missing" />} words={HIDE_WORDS} />
        <SpellTierSlider tier={tier} onTier={setTier} testId="spell-suggest-tier" baseLabel="your ranks" note={SLIDER_NOTE[kind]} />
        <FormControlLabel
          data-testid="spell-suggest-show-ranks"
          sx={{ ml: 0, gap: 0.5 }}
          control={<Switch checked={showRanks} onChange={(e) => setShowRanks(e.target.checked)} />}
          label={
            <Typography variant="body2">
              Show ranks{' '}
              <Typography component="span" variant="caption" sx={{ color: 'text.secondary' }}>
                here, in Copy as text and on the overlay
              </Typography>
            </Typography>
          }
        />
        {kind === 'buff' && <LoadoutParty group={group} />}
      </Stack>
    </Paper>
  )
}

/** One chip for each option that is not at its default; a press takes it off. */
export function OptionsOn({ kind, undead, group, ranks }: SuggestedOptionsProps): JSX.Element {
  const { tier, moteDown, hideMissing } = useSpellSetsView()
  const [showRanks, setShowRanks] = ranks
  const chip = (id: string, label: string, off: () => void): JSX.Element => <FilterChip label={label} on onChange={off} removable title="Press to take it off." testId={`spell-suggest-on-${id}`} />
  return (
    <>
      {undead && chip('undead', 'Undead', () => setLinesUndead(false))}
      {moteDown && chip('mote-down', 'Mote up higher spells', () => setMoteDown(false))}
      {hideMissing && chip('hide-missing', 'Hide missing', () => setHideMissing(false))}
      {tier > 0 && chip('tier', `Simulate upgrade: ${romanRank(tier)}`, () => setTier(0))}
      {!showRanks && chip('ranks', 'Ranks hidden', () => setShowRanks(true))}
      {kind === 'buff' && group.party.length > 0 && <MemberChips group={group} self={false} />}
    </>
  )
}
