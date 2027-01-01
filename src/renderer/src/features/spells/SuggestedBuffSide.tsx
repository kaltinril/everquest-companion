// spells/SuggestedBuffSide.tsx - WHAT THE SUGGESTED SET SHOWS AROUND ITS GEMS (fork #13).
//
// The owner (2026-11-30), on Spells > Loadout next to Spells > Spell sets: "to me loadout and spell
// set should be combined into 1 no? loadout barely has anything different, so just incorporate
// things from loadout that are missing into the new Spell sets". What the Loadout tab had and the
// suggested set did not is drawn here, around the suggestion's own gems:
//
//   * its controls (the group strip, Simulate upgrade) are in SuggestedOptions.tsx;
//   * under the gems: a Rogue's poisons, which take no gem (fork #64), then the "From your buffs" totals (owner, 2026-09-10), a fold, open until it is closed;
//   * then how sure the stacking is, what a group-mate keeps up on you (by caster, in their
//     colour), and "Left out, and why" with what each buff that lost its slot would have given.
//
// NOTHING HERE RANKS OR FILTERS (ruling 4): `suggestSpellSet` and `spellSetBuffSide.ts` do it all.

import type { JSX, ReactNode } from 'react'
import { Box, Button, Chip, Stack, Typography } from '@mui/material'
import type { GroupGems, SuggestedBuffSide, SuggestedLeftOut } from '@shared/spellSetBuffSide'
import type { SuggestedSet } from '@shared/spellSetSuggest'
import { FoldToggle } from '../../lib/FoldToggle'
import BuffStatsPanel from './BuffStatsPanel'
import { RejectRow, TINY_CHIP } from './LoadoutRows'
import InfoTip from '../../lib/InfoTip'
import { sourceCreditText } from '@shared/sourceCredits'
import { setSpellSetsView, useSpellSetsView } from './spellSetsViewPicks'

/** The poisons a Rogue keeps on beside the Permanent gems (fork #64: "but not spell gems"); `children` are their rows. */
export function OnWeapon({ children }: { children: ReactNode }): JSX.Element {
  return (
    <Box sx={{ mt: 1 }} data-testid="spell-suggest-on-weapon">
      <Typography variant="overline" component="h3" sx={{ color: 'text.secondary', lineHeight: 1.8, m: 0 }}>
        Poisons to have on
      </Typography>
      <Typography variant="caption" component="p" sx={{ color: 'text.secondary' }}>
        They go on your weapon and take no spell gem.
      </Typography>
      {children}
    </Box>
  )
}

/** What the Buffs, Permanent or Pet set adds up to, under its gems (fork #64: beside them is the list to pick from now). */
export function Totals({ set, tier }: { set: SuggestedSet; tier: number }): JSX.Element | null {
  const open = useSpellSetsView().totals
  // A Pet set of the summon alone holds no buff, so there is nothing to add up.
  if (set.buffs === undefined || set.buffs.read.total === 0 || set.gems.length + set.buffs.group.length === 0) return null
  return (
    <Box sx={{ mt: 1 }}>
      <FoldToggle strong label="Totals" open={open} onToggle={() => setSpellSetsView({ totals: !open })} testId="spell-suggest-totals" />
      {open && <BuffStatsPanel totals={set.buffs.totals} tier={tier} grouped={set.buffs.group.length > 0} pet={set.kind === 'pet'} />}
    </Box>
  )
}

/** The stacking check's credit: EQEmu's rules, read beside EQL Info's port (shared/sourceCredits.ts). */
const STACK_CREDIT = `${sourceCreditText('eqemu')} ${sourceCreditText('eql-info')}`

/**
 * HOW SURE THE STACKING IS. `exact`: the player's own spell file answered for every buff, and the
 * verdicts are the game's rules. `flagged`: it answered for none, so two buffs that state the same
 * stat were called conflicting, which is not a stacking verdict. `mixed`: the count of each.
 */
function StackingLine({ side }: { side: SuggestedBuffSide }): JSX.Element {
  const { certainty, read } = side
  const sentence =
    certainty === 'exact'
      ? "Stacking is the game's own rules, read from your EverQuest spell file."
      : certainty === 'mixed'
        ? `Your EverQuest spell file answered for ${String(read.exact)} of these ${String(read.total)} buffs. The rest are marked "probably contests": they state the same stat, which is not a stacking verdict.`
        : 'Without your EverQuest spell file, buffs that state the same stat are taken to conflict, which is not a stacking verdict: the game may run some of them together.'
  return (
    <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'baseline', flexWrap: 'wrap', mt: 0.5 }}>
      <Chip
        size="small"
        variant="outlined"
        data-testid="spell-suggest-certainty"
        data-certainty={certainty}
        color={certainty === 'exact' ? 'success' : certainty === 'mixed' ? 'info' : 'default'}
        label={certainty === 'mixed' ? `${String(read.exact)}/${String(read.total)} exact` : certainty}
        sx={TINY_CHIP}
      />
      {!side.provenOptimal && (
        <Chip
          size="small"
          variant="outlined"
          data-testid="spell-suggest-not-proven"
          label="not proven best"
          title="One group of conflicting buffs was too large to search exhaustively, so this is a good answer rather than a proven best one."
          sx={TINY_CHIP}
        />
      )}
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {sentence}
      </Typography>
      {/* Whose stacking rules these are (owner, 2026-12-14: credit outside sources on the page, behind an (i)). */}
      <InfoTip title={STACK_CREDIT} label={STACK_CREDIT} testId="spell-suggest-stack-credit" />
    </Stack>
  )
}

/** What each group-mate keeps up on you, one block per caster in their colour. */
function GroupBlocks({
  group,
  paint,
  rows
}: {
  group: readonly GroupGems[]
  paint: (caster: string) => string
  rows: (g: GroupGems) => JSX.Element
}): JSX.Element | null {
  if (group.length === 0) return null
  return (
    <Box sx={{ mt: 1 }} data-testid="spell-suggest-group">
      <Typography variant="overline" sx={{ color: 'text.secondary' }}>
        Kept up on you by your group
      </Typography>
      <Stack spacing={1}>
        {group.map((g) => (
          <Box
            key={g.caster}
            data-testid="spell-suggest-group-caster"
            data-caster={g.caster}
            sx={{ borderLeft: 2, borderColor: paint(g.caster), pl: 1 }}
          >
            <Typography variant="subtitle2" sx={{ color: paint(g.caster) }}>
              {`${g.caster} (${String(g.gems.length)})`}
            </Typography>
            {rows(g)}
          </Box>
        ))}
      </Stack>
    </Box>
  )
}

/**
 * Every buff that lost its slot, what beat it and what it would have given; closed until asked for. On Combat, the
 * pet summon, the cures and the weapon proc buff or area spell that have no gem (spellCombatProc.ts).
 */
export function LeftOut({ left, paint }: { left: readonly SuggestedLeftOut[]; paint: (caster: string) => string }): JSX.Element | null {
  // Open or closed outlives the pane and the tab (spellSetsViewPicks.ts).
  const open = useSpellSetsView().leftOut
  const setOpen = (next: boolean): void => setSpellSetsView({ leftOut: next })
  if (left.length === 0) return null
  return (
    <Box sx={{ mt: 1 }} data-testid="spell-suggest-left-out">
      <Button size="small" data-testid="spell-suggest-left-out-toggle" onClick={() => setOpen(!open)}>
        {`${open ? 'Hide' : 'Show'} left out, and why (${String(left.length)})`}
      </Button>
      {open && (
        <Stack>
          {left.map((r) => (
            <RejectRow key={r.name} r={r} casters={(r.casters ?? []).map((name) => ({ name, paint: paint(name) }))} />
          ))}
        </Stack>
      )}
    </Box>
  )
}

/** Under the Buffs and Pet gems: the stacking line, the group's share, and the left-out list. */
export function BuffSideDetails({
  side,
  paint,
  rows
}: {
  side: SuggestedBuffSide
  paint: (caster: string) => string
  rows: (g: GroupGems) => JSX.Element
}): JSX.Element {
  return (
    <>
      {side.read.total > 0 && <StackingLine side={side} />}
      <GroupBlocks group={side.group} paint={paint} rows={rows} />
      <LeftOut left={side.left} paint={paint} />
    </>
  )
}
