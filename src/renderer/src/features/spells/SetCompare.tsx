// spells/SetCompare.tsx - A SAVED SET AGAINST A SUGGESTED ONE, AS THE CHANGES TO MAKE (fork #13, fork #64).
//
// Owner, 2026-12-01: "under Suggested, include the DIFF from option C", "perhaps highlight the spell that's being
// recommended to change": one row a change, "your spell -> suggested spell" with the incoming spell highlighted, then
// "add X" or "drop Y", and the spells both hold on one collapsed dimmed line. Since 2026-12-31 the same rows stand on
// both sides. On a suggestion they say what Overwrite would do to the picked saved set (the closest until another is
// picked; every character file's sets are offered). On a saved set they say how it differs from the suggested set of
// its own classes, and each has Use and Keep mine.
//
// The matching is `pairSavedWithSuggested`, the rows `swapsFromPairs` (src/shared); both node-tested.

import { type JSX, type ReactNode, useMemo } from 'react'
import { Box, Button, Link, MenuItem, Stack, TextField, Typography } from '@mui/material'
import type { ClassAbbr } from '@shared/classCombo'
import type { UnlockSpell } from '@shared/levelUnlocks'
import { foldName } from '@shared/spellKey'
import { NEWER_SPELL, swapGainWords } from '@shared/spellSwapGain'
import { pairSavedWithSuggested } from '@shared/spellSetPairing'
import type { SuggestedGem } from '@shared/spellSetSuggest'
import { sameLine, swapsFromPairs, type SpellSwap, type SpellSwapList } from '@shared/spellSetSwaps'
import { useObservedSpellRanks } from '../../lib/useObservedSpellRanks'
import { SpellTooltip } from '../../lib/SpellCard'
import SpellIcon from './SpellIcon'
import { setSpellSetsView, useSpellSetsView } from './spellSetsViewPicks'
import { UnseenChip } from './UnseenChip'
import { useSpellIconOf } from './useSpellIconOf'

/** What a comparison is worked out from. `spells` are the ones the suggestion was picked from. */
export interface CompareQuestion {
  saved: readonly string[] | undefined
  gems: readonly SuggestedGem[]
  spells: readonly UnlockSpell[]
  classes: readonly ClassAbbr[]
  level: number
  cap: number
}

/** The saved set's spells against the suggestion's, as changes to make; null with no saved set. */
export function useSwaps({ saved, gems, spells, classes, level, cap }: CompareQuestion): SpellSwapList<SuggestedGem> | null {
  const ranks = useObservedSpellRanks()
  return useMemo(() => {
    if (saved === undefined) return null
    const { pairs } = pairSavedWithSuggested(saved, gems, spells, { classes, level, cap, ranks })
    const found = swapsFromPairs(pairs)
    // What each change to a newer spell is for (owner, 2026-12-27: a swap "which has no benefit that i can see").
    const byName = new Map(spells.map((s) => [foldName(s.name), s] as const))
    const spell = (name: string | undefined): UnlockSpell | undefined => (name === undefined ? undefined : byName.get(foldName(name)))
    const swaps = found.swaps.map((s) => (s.kind === 'upgrade' ? { ...s, gain: swapGainWords(spell(s.out), spell(s.in?.name), level) } : s))
    return { ...found, swaps }
  }, [saved, gems, spells, classes, level, cap, ranks])
}

/**
 * The spell that goes: muted and struck through, with its icon and its card like the one that comes in (owner,
 * 2026-12-27: "i should be able to hover and see the old spell i currently have on the left ... so i can compare").
 */
function Outgoing({ name }: { name: string }): JSX.Element {
  const iconOf = useSpellIconOf()
  return (
    <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', minWidth: 0 }}>
      <Box sx={{ display: 'flex', opacity: 0.6 }}>
        <SpellIcon iconId={iconOf(name)} />
      </Box>
      <SpellTooltip name={name} placement="right">
        <Typography variant="body2" noWrap sx={{ color: 'text.secondary', textDecoration: 'line-through' }} data-testid="spell-suggest-swap-out">
          {name}
        </Typography>
      </SpellTooltip>
    </Stack>
  )
}

/** The suggested spell that comes in: the highlighted one, with its icon and card. */
function Incoming({ gem }: { gem: SuggestedGem }): JSX.Element {
  return (
    <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', minWidth: 0 }}>
      <SpellIcon iconId={gem.iconId} />
      <SpellTooltip name={gem.name} placement="right">
        <Typography variant="body2" noWrap sx={{ fontWeight: 700, color: 'success.main' }} data-testid="spell-suggest-swap-in">
          {gem.name}
        </Typography>
      </SpellTooltip>
    </Stack>
  )
}

/** The left column: the spell that goes, or the word for a one-sided change. */
function SwapLead({ s }: { s: SpellSwap<SuggestedGem> }): JSX.Element {
  if (s.kind === 'add' || s.out === undefined) {
    return (
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        add
      </Typography>
    )
  }
  if (s.kind === 'drop') {
    return (
      <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', minWidth: 0 }}>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          drop
        </Typography>
        <Outgoing name={s.out} />
      </Stack>
    )
  }
  return <Outgoing name={s.out} />
}

/** One change: "your spell → suggested spell", "add X" or "drop Y" (owner, 2026-12-01: "highlight the spell that's being recommended"). */
export function SwapRow({ s, exported, children }: { s: SpellSwap<SuggestedGem>; exported: boolean; children?: ReactNode }): JSX.Element {
  const arrow = s.kind === 'upgrade' || s.kind === 'swap'
  return (
    <Stack
      direction="row"
      spacing={0.75}
      useFlexGap
      sx={{ alignItems: 'center', flexWrap: 'wrap', py: 0.125 }}
      data-testid="spell-suggest-swap"
      data-kind={s.kind}
      data-out={s.out ?? ''}
      data-in={s.in?.name ?? ''}
    >
      <Box sx={{ width: '13rem', flexShrink: 0, display: 'flex', justifyContent: s.kind === 'add' ? 'flex-end' : 'flex-start', minWidth: 0 }}>
        <SwapLead s={s} />
      </Box>
      <Typography variant="body2" sx={{ color: 'text.secondary', width: 16, textAlign: 'center' }}>
        {arrow ? '→' : ''}
      </Typography>
      {s.in !== undefined && <Incoming gem={s.in} />}
      {s.kind === 'upgrade' && (
        <Typography variant="caption" sx={{ color: 'text.secondary' }} data-testid="spell-suggest-swap-gain">
          {s.gain ?? NEWER_SPELL}
        </Typography>
      )}
      {s.in?.seen === false && <UnseenChip exported={exported} />}
      {children !== undefined && (
        <Stack direction="row" sx={{ ml: 'auto' }}>
          {children}
        </Stack>
      )}
    </Stack>
  )
}

/** What both sides hold: one collapsed, dimmed line, opened on a click (owner, 2026-11-30: "dim them"). */
export function Same({ gems }: { gems: readonly SuggestedGem[] }): JSX.Element | null {
  const open = useSpellSetsView().sameOpen
  if (gems.length === 0) return null
  return (
    <Box sx={{ opacity: 0.6, mt: 0.5 }} data-testid="spell-suggest-swaps-same">
      <Link
        component="button"
        variant="caption"
        underline="hover"
        color="text.secondary"
        onClick={() => setSpellSetsView({ sameOpen: !open })}
        aria-expanded={open}
        data-testid="spell-suggest-swaps-same-toggle"
      >
        {`${open ? '▾' : '▸'} ${sameLine(gems.length)}`}
      </Link>
      {open && (
        <Stack direction="row" spacing={1.5} useFlexGap sx={{ flexWrap: 'wrap', pl: 1.5, mt: 0.25 }} data-testid="spell-suggest-swaps-same-list">
          {gems.map((g) => (
            <Stack key={g.name} direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
              <SpellIcon iconId={g.iconId} />
              <SpellTooltip name={g.name} placement="right">
                <Typography variant="caption">{g.name}</Typography>
              </SpellTooltip>
            </Stack>
          ))}
        </Stack>
      )}
    </Box>
  )
}

/** The picker of what it is compared with, and the button beside it. */
export function ComparePicker({ label, value, options, onPick, children }: { label: string; value: string; options: readonly { key: string; label: string }[]; onPick: (key: string) => void; children?: ReactNode }): JSX.Element {
  return (
    <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap', mb: 0.75 }}>
      <TextField
        select
        size="small"
        label={label}
        value={value}
        onChange={(e) => onPick(e.target.value)}
        sx={{ minWidth: 260, maxWidth: '100%' }}
        slotProps={{ htmlInput: { 'data-testid': 'spell-suggest-compare-set' } }}
      >
        {options.map((c) => (
          <MenuItem key={c.key} value={c.key}>
            {c.label}
          </MenuItem>
        ))}
      </TextField>
      {children}
    </Stack>
  )
}

/** The button beside the picker, and every small action of a comparison. */
export function CompareButton({ text, onClick, testId, disabled, outlined = false }: { text: string; onClick: () => void; testId: string; disabled?: boolean; outlined?: boolean }): JSX.Element {
  return (
    <Button size="small" {...(outlined ? { variant: 'outlined' as const } : { sx: { minWidth: 0, px: 0.75, py: 0 } })} disabled={disabled} onClick={onClick} data-testid={testId}>
      {text}
    </Button>
  )
}
