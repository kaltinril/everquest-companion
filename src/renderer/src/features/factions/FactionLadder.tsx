// factions/FactionLadder.tsx — the /con ladder as a strip: every rung in its colour, equal widths,
// and (on a row) a marker where the standing sits. The legend above the table names each rung and its
// range, so a chip reading `amiable` has a meaning on screen (owner ask, 2026-10-12).

import { type JSX } from 'react'
import { Box, Typography } from '@mui/material'
import { CONSIDER_FACTION_COLOR, CONSIDER_FACTION_LABEL } from '@shared/considerFaction'
import { GameCommand } from '../../lib/GameCommand'
import { TIER_BANDS, factionTier, ladderPosition, nextTier, tierRange, tierRangeShort } from './factionTiers'

/** What a row's strip says on hover: the number, the rung, and the next rung up. */
export function ladderTitle(standing: number, toMax: number): string {
  const here = CONSIDER_FACTION_LABEL[factionTier(standing)]
  const next = nextTier(standing)
  const up =
    next === null
      ? 'top rung'
      : `${CONSIDER_FACTION_LABEL[next.faction]} at ${String(next.floor)}, ${String(next.floor - standing)} to go`
  return `${String(standing)}, ${here} · ${up} · ${String(toMax)} to max`
}

/** A row's strip: the rungs, faint, and a marker at the standing. */
export function LadderBar({ standing, title }: { standing: number; title: string }): JSX.Element {
  return (
    <Box title={title} sx={{ position: 'relative', display: 'flex', height: 8, borderRadius: 1, overflow: 'hidden' }}>
      {TIER_BANDS.map((b) => (
        <Box key={b.faction} sx={{ flex: 1, bgcolor: CONSIDER_FACTION_COLOR[b.faction], opacity: 0.35 }} />
      ))}
      <Box
        data-testid="factions-ladder-marker"
        sx={{
          position: 'absolute',
          top: 0,
          bottom: 0,
          width: 3,
          ml: '-1px',
          left: `${String(ladderPosition(standing) * 100)}%`,
          bgcolor: 'text.primary'
        }}
      />
    </Box>
  )
}

/** The legend: every rung by name in its colour, its range on a smaller line inside the bar and on the hover (owner,
 *  2026-12-07: a clean legend, no developer captions; then "can we put the ranges back inside here?"). The range
 *  reads "-2000 to -751" while the legend is wide and "-2000…-751" when it is narrow (a container query on the
 *  legend's own width), wrapping at the "…" if even that does not fit; black text, at least 4.5:1 on every rung
 *  colour (tests/factionLadder.test.mts). The floors are the classic-EQ thresholds (factionTiers.ts). One plain line under it says
 *  why /con still matters: the game's rung adds race, class, deity and illusion to the raw points (owner, 2026-12-04). */
export function LadderLegend(): JSX.Element {
  return (
    <Box data-testid="factions-ladder-legend" sx={{ pb: 1, containerType: 'inline-size' }}>
      <Box sx={{ display: 'flex', gap: '2px' }}>
        {TIER_BANDS.map((b) => (
          <Box
            key={b.faction}
            title={`${CONSIDER_FACTION_LABEL[b.faction]}: ${tierRange(b)}`}
            sx={{ flex: 1, minWidth: 0, textAlign: 'center', borderRadius: 0.5, bgcolor: CONSIDER_FACTION_COLOR[b.faction], cursor: 'help' }}
          >
            <Typography variant="caption" noWrap sx={{ display: 'block', color: 'common.black', fontWeight: 600, lineHeight: 1.6, px: 0.5 }}>
              {CONSIDER_FACTION_LABEL[b.faction]}
            </Typography>
            <Typography
              variant="caption"
              data-testid="factions-ladder-range"
              sx={{
                display: 'block',
                color: 'common.black',
                fontSize: 10,
                lineHeight: 1.3,
                pb: 0.25,
                px: 0.25,
                fontVariantNumeric: 'tabular-nums',
                '& .long': { display: 'inline' },
                '& .short': { display: 'none' },
                '@container (max-width: 860px)': { '& .long': { display: 'none' }, '& .short': { display: 'inline' } }
              }}
            >
              <span className="long">{tierRange(b)}</span>
              {/* a zero-width space after the "…" lets a very narrow bar wrap the range to two lines */}
              <span className="short">{tierRangeShort(b).replace('…', '…​')}</span>
            </Typography>
          </Box>
        ))}
      </Box>
      <Typography variant="caption" data-testid="factions-con-note" sx={{ color: 'text.secondary', display: 'block', pt: 0.5 }}>
        Your race, class, deity and illusions change how NPCs see you. <GameCommand cmd="/con" /> before a hand-in.
      </Typography>
    </Box>
  )
}
