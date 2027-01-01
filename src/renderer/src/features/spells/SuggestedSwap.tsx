// spells/SuggestedSwap.tsx - YOUR OWN SAY IN A SUGGESTED SET: YOUR SPELLS, EXCLUDE, AND THE WAY BACK (fork #57).
//
// A spell put in a suggested set counts for that set only (owner, 2027-01-01; src/shared/spellSetDraft.ts): the gem
// says "yours, not X", and "Always suggest it" makes it a standing pick, as Swap did until then. A gem of either kind
// has Undo. A standing pick that cannot stand is named above the list with why and Remove. EXCLUDE (owner,
// 2026-12-27: "maybe someone doesn't want to use the spell in that set or whatever") keeps a spell out of this kind's
// suggestions and the next best takes its gem; the excluded ones are named over the list, each with Put back. A
// changed gem has Undo in Exclude's place: it is your spell, and Undo is how it leaves. The rules are in
// src/shared/spellSetOverrides.ts, the store in spellPicksStore.ts.

import type { JSX } from 'react'
import { Box, Button, Chip, Stack, Typography } from '@mui/material'
import { contestText, ignoredPickText, type IgnoredPick } from '@shared/spellSetOverrides'
import type { SuggestPaneKind, SuggestedGem, SuggestedSet } from '@shared/spellSetSuggest'
import { SpellTooltip } from '../../lib/SpellCard'
import { TINY_CHIP } from './LoadoutRows'
import { useSpellPicks } from './spellPicksStore'

/** A row's small text button: the list has one a gem, so it takes no more room than its word. */
const ROW_BUTTON = { minWidth: 0, px: 0.75, py: 0, flexShrink: 0 } as const

/** What a buff the player put in the set does not stack with. */
export function ContestNote({ gem }: { gem: Pick<SuggestedGem, 'contests' | 'stackUnknown'> }): JSX.Element | null {
  const stack = contestText(gem)
  if (stack === '') return null
  return (
    <Typography variant="caption" sx={{ color: 'warning.main' }} data-testid="spell-suggest-contest">
      {stack}
    </Typography>
  )
}

/** One gem of the open suggestion, for the words and buttons below. */
export interface OwnGem {
  kind: SuggestPaneKind
  name: string
  /** the suggested spell it stands in for, when it is the player's */
  over?: string
  /** it is a standing pick, not this set's alone */
  always: boolean
}

/** On the player's own gem: what it stands in for, and the way to make it a standing pick. `onAlways`: it is no change of this set any more. */
export function OwnNotes({ gem, onAlways }: { gem: OwnGem; onAlways: () => void }): JSX.Element {
  const picks = useSpellPicks()
  const { kind, name, over, always } = gem
  return (
    <>
      <Chip size="small" color="primary" variant="outlined" label={over === undefined ? 'yours' : `yours, not ${over}`} data-testid="spell-suggest-picked" sx={TINY_CHIP} />
      {always && (
        <Typography variant="caption" sx={{ color: 'text.secondary' }} data-testid="spell-suggest-always-on">
          always suggested
        </Typography>
      )}
      {!always && over !== undefined && (
        <Button
          size="small"
          sx={ROW_BUTTON}
          disabled={picks.blocked !== null}
          title={picks.blocked ?? `Suggest it in place of ${over} from now on, on the overlay too.`}
          data-testid="spell-suggest-always"
          onClick={() => {
            picks.pick(kind, over, name)
            onAlways()
          }}
        >
          Always suggest it
        </Button>
      )}
    </>
  )
}

/** At the right of a row: Exclude, or Undo on the player's own gem. `onUndo` takes back one of this set alone. */
export function OwnButtons({ gem, onUndo }: { gem: OwnGem; onUndo?: () => void }): JSX.Element | null {
  const picks = useSpellPicks()
  const { kind, name, over, always } = gem
  if (over !== undefined) {
    return (
      <Button size="small" sx={ROW_BUTTON} aria-label={`Undo: back to ${over}`} data-testid="spell-suggest-undo" onClick={() => (always ? picks.undo(kind, over) : onUndo?.())}>
        Undo
      </Button>
    )
  }
  return (
    <Button
      size="small"
      sx={ROW_BUTTON}
      disabled={picks.blocked !== null}
      title={picks.blocked ?? 'Stop suggesting it in this set; the next best spell takes its place.'}
      aria-label={`Exclude ${name}`}
      data-testid="spell-suggest-exclude"
      onClick={() => picks.exclude(kind, name)}
    >
      Exclude
    </Button>
  )
}

/** "1 excluded: Ice Strike", each with its way back: shown whenever something is kept out of this set. */
export function ExcludedLine({ set: { kind, excluded = [] } }: { set: Pick<SuggestedSet, 'kind' | 'excluded'> }): JSX.Element {
  const picks = useSpellPicks()
  return (
    <Stack direction="row" role="status" sx={{ columnGap: 1, alignItems: 'center', flexWrap: 'wrap', py: excluded.length > 0 ? 0.5 : 0 }}>
      {excluded.length > 0 && (
        <Typography variant="body2" sx={{ color: 'text.secondary' }} data-testid="spell-suggest-excluded">
          {`${String(excluded.length)} excluded:`}
        </Typography>
      )}
      {excluded.map((name) => (
        <Stack key={name} direction="row" sx={{ alignItems: 'center' }}>
          <SpellTooltip name={name} placement="right">
            <Typography variant="body2">{name}</Typography>
          </SpellTooltip>
          <Button size="small" sx={ROW_BUTTON} aria-label={`Put back ${name}`} data-testid="spell-suggest-put-back" onClick={() => picks.putBack(kind, [name])}>
            Put back
          </Button>
        </Stack>
      ))}
      {excluded.length > 1 && (
        <Button size="small" sx={ROW_BUTTON} data-testid="spell-suggest-put-back-all" onClick={() => picks.putBack(kind, excluded)}>
          Put all back
        </Button>
      )}
    </Stack>
  )
}

/** The picks that do not stand for these classes and level, each with why. They are kept until removed. */
export function IgnoredPicks({ kind, ignored }: { kind: SuggestPaneKind; ignored: readonly IgnoredPick[] }): JSX.Element | null {
  const picks = useSpellPicks()
  if (ignored.length === 0) return null
  return (
    <Box data-testid="spell-suggest-ignored">
      {ignored.map((p) => (
        <Stack key={p.key} direction="row" spacing={0.5} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
          <Typography variant="caption" sx={{ color: 'warning.main' }}>
            {ignoredPickText(p)}
          </Typography>
          <Button size="small" color="warning" sx={ROW_BUTTON} aria-label={`Remove your pick ${p.in}`} data-testid="spell-suggest-ignored-remove" onClick={() => picks.undo(kind, p.key)}>
            Remove
          </Button>
        </Stack>
      ))}
    </Box>
  )
}
