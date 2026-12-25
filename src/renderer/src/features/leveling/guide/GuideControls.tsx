// leveling/guide/GuideControls.tsx — what to rank, solo or group, how to group levels, kept loot,
// and over My log which visits make the number and since when (owner, 2026-11-29: "yes we want our
// best visit, probably an average excluding outliers right? then they can choose, default being
// best?", "perhaps also include some sort of last 30 days calculation to exclude OLD data as an
// option?").

import type { JSX } from 'react'
import { Box, MenuItem, Stack, TextField, Tooltip, Typography } from '@mui/material'
import { GROUP_BYS, hasUnsplitMotes, type GroupBy, type GuideData, type GuidePick, type GuidePrefs, type GuideView } from '@shared/levelingGuide'
import { RATE_MODES, SINCE_CHOICES, type RateMode, type SinceDays } from '@shared/levelingGuideRate'
import { GROUP_COLOR, SOLO_COLOR } from './guideColors'
import { FilterChip } from '../../../components/FilterChip'
import { ViewToggle, type ViewChoiceOption } from '../../../components/ViewToggle'

const VIEWS: readonly ViewChoiceOption<GuideView>[] = [
  { value: 'levels', label: 'Levels/hr', testId: 'guide-view-levels' },
  { value: 'gold', label: 'Gold/hr', testId: 'guide-view-gold' },
  { value: 'potential', label: 'Major Potential/hr', testId: 'guide-view-potential' }
]

const Dot = ({ color }: { color: string }): JSX.Element => (
  <Box component="span" sx={{ width: 9, height: 9, borderRadius: '50%', bgcolor: color, mr: 0.75, display: 'inline-block' }} />
)

// "Either", not "All": solo and group are never pooled (owner, 2026-11-29: "solo and group need to be
// split that's not fair because if i suck, and i'm in a group with 4 bards doing DDD at 3k dps... and
// i'm doing 300dps that's not valid"); each cell shows its better side with an S or G badge
const PICKS: readonly ViewChoiceOption<GuidePick>[] = [
  { value: 'S', label: <><Dot color={SOLO_COLOR} />Solo</>, testId: 'guide-pick-S', title: 'Solo time only' },
  { value: 'G', label: <><Dot color={GROUP_COLOR} />Group</>, testId: 'guide-pick-G', title: 'Group time only' },
  { value: 'A', label: 'Either', testId: 'guide-pick-A', title: 'The better of solo and group in each cell, never the two mixed: the S or G badge says which' }
]

const RATES: Record<RateMode, { label: string; tip: string }> = {
  best: { label: 'Best visit', tip: 'Your fastest single visit (20+ active minutes; Major Potential 3+ looted)' },
  typical: { label: 'Typical', tip: 'Your visits averaged by time, unusually fast or slow ones left out (1.5 x IQR, from 4 visits up)' },
  all: { label: 'Every visit', tip: 'All your time there pooled: total over total hours' }
}

const SINCE_LABEL: Record<SinceDays, string> = { 0: 'All time', 90: 'Last 90 days', 30: 'Last 30 days', 7: 'Last 7 days' }

const DEV_TIP = "The developer's route keeps final rates only, so it has no visits or dates to choose from"

/** Rate (Best visit | Typical | Every visit) and Since, over My log; shown disabled on the developer's route. */
function VisitControls({ prefs, set, mine }: { prefs: GuidePrefs; set: (patch: Partial<GuidePrefs>) => void; mine: boolean }): JSX.Element {
  const rate = (
    <ViewToggle
      label="Rate"
      disabled={!mine}
      value={mine ? prefs.rateMode : 'all'}
      options={RATE_MODES.map((m) => ({ value: m, label: RATES[m].label, title: mine ? RATES[m].tip : undefined, testId: `guide-rate-mode-${m}` }))}
      onChange={(rateMode) => set({ rateMode })}
    />
  )
  const since = (
    <TextField
      select
      size="small"
      label="Since"
      disabled={!mine}
      value={mine ? prefs.since : 0}
      onChange={(e) => {
        // MUI hands back the MenuItem's number though the type says text: compare as text on both sides
        const picked = e.target.value as string | number
        const v = SINCE_CHOICES.find((c) => String(c) === String(picked))
        if (v !== undefined) set({ since: v })
      }}
      sx={{ width: 150 }}
      slotProps={{ htmlInput: { 'data-testid': 'guide-since' } }}
    >
      {SINCE_CHOICES.map((d) => (
        <MenuItem key={d} value={d}>
          {SINCE_LABEL[d]}
        </MenuItem>
      ))}
    </TextField>
  )
  if (mine) {
    return (
      <>
        {rate}
        {since}
      </>
    )
  }
  // a disabled control fires no hover: the tooltip sits on a wrapper
  return (
    <Tooltip title={DEV_TIP}>
      <Box component="span" sx={{ display: 'inline-flex', gap: 1.5, alignItems: 'center' }} data-testid="guide-visit-disabled">
        {rate}
        {since}
      </Box>
    </Tooltip>
  )
}

export default function GuideControls({
  prefs,
  set,
  rows,
  mine = false
}: {
  prefs: GuidePrefs
  set: (patch: Partial<GuidePrefs>) => void
  /** the rows shown: Major Potential rows with no solo/group split (an older Developer's route) get a note */
  rows?: GuideData
  /** My log is shown: Rate and Since apply (the developer's route has final rates only) */
  mine?: boolean
}): JSX.Element {
  const unsplitPotential = prefs.view === 'potential' && rows !== undefined && hasUnsplitMotes(rows)
  return (
    <Stack direction="row" spacing={1.5} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
      <ViewToggle label="Rank by" value={prefs.view} options={VIEWS} onChange={(view) => set({ view })} />
      {/* every view, Major Potential too (owner, 2026-11-29: "they should have the same feeling, toggle for solo/group") */}
      <ViewToggle label="Solo or group" value={prefs.pick} options={PICKS} onChange={(pick) => set({ pick })} />
      <TextField
        select
        size="small"
        label="Group levels by"
        value={prefs.by}
        onChange={(e) => {
          set({ by: Number(e.target.value) as GroupBy, col: null })
        }}
        sx={{ width: 140 }}
        slotProps={{ htmlInput: { 'data-testid': 'guide-group-by' } }}
      >
        {GROUP_BYS.map((b) => (
          <MenuItem key={b} value={b}>
            {b}
          </MenuItem>
        ))}
      </TextField>
      <VisitControls prefs={prefs} set={set} mine={mine} />
      {prefs.view === 'gold' && (
        <FilterChip
          label="Count loot kept"
          on={prefs.kept}
          onChange={(kept) => {
            set({ kept })
          }}
          title="Count the loot you kept too, at its merchant sale or best-vendor price"
          testId="guide-kept"
        />
      )}
      {unsplitPotential && prefs.pick !== 'A' && (
        <Typography variant="body2" sx={{ color: 'text.secondary', flexBasis: '100%' }} data-testid="guide-potential-unsplit">
          These Major Potential numbers have no solo/group split yet, so Solo and Group show nothing for them. Pick Either.
        </Typography>
      )}
    </Stack>
  )
}
