// BossLargeTile — one boss in the TILE view at the LARGE density (owner, 2026-12-12: "make a LARGE mode for
// tiles so they can get back to the original sizes"). It is the roster card from before the redesign
// (main_community at 167236dae^, BossSections.TargetCard at the Compact density the tab opened on): a 120px
// card with the portrait 70px tall, the tier chip on its top-right corner, the kill tick top-left, the name,
// then the last kill's date (Overall) or the week's five rungs (This Week), and the hide eye bottom-right.
// What is new around it is the redesign's: the zone-box packing, the icons row under the card, and the
// detail panel on the right that the card's hover fills.
//
// The e2e contract is the Tile's (BossTile.tsx): `boss-card` with the `<name> - ...` title, a portrait img,
// `not defeated` on an undefeated Overall card (the chip), and the ladder alone at the end of its box.

import type { JSX } from 'react'
import { Box, Paper, Typography } from '@mui/material'
import { chipFacts, entryTitle, killDateTitle, type ChipFacts, type EntryProps } from './bossCard'
import { BossPortrait } from './BossPortrait'
import { useBossHover } from './BossInfo'
import { BossIcons } from './BossIcons'
import { useBossFacts } from './useBossFacts'
import { HideTargetButton, TargetKilledBadge } from './cardCorners'
import DifficultyLadder from './DifficultyLadder'
import { formatDate } from '../../lib/formatDate'
import { Tooltip } from '../../lib/Tooltip'

/** The original card's width (its Compact grid column, 116px min, drew ~120px at 1280) and portrait height. */
export const LARGE_CARD = { w: 120, h: 70 } as const

/** The portrait and the tier chip over its top-right corner ("not defeated" on a neutral scrim). */
function CardMedia({ s, chip }: Pick<EntryProps, 's'> & { chip: ChipFacts }): JSX.Element {
  return (
    <Box sx={{ position: 'relative' }}>
      <BossPortrait target={s.target} width="100%" height={LARGE_CARD.h} dim={!chip.on} />
      <Box
        component="span"
        sx={{
          position: 'absolute',
          top: 4,
          right: 4,
          height: 20,
          lineHeight: '20px',
          px: 0.75,
          borderRadius: 2.5,
          fontSize: 11,
          fontWeight: 700,
          whiteSpace: 'nowrap',
          bgcolor: chip.on ? chip.style.bg : 'rgba(0,0,0,0.65)',
          color: chip.on ? chip.style.fg : '#fff'
        }}
      >
        {chip.label}
      </Box>
    </Box>
  )
}

/** The name, then the week's ladder (the last thing in the box) or the last kill's date. */
function CardCaption({ s, ladder, baseMark }: Pick<EntryProps, 's' | 'ladder' | 'baseMark'>): JSX.Element {
  return (
    // two caption lines tall whatever it holds, so an undefeated card (no date) is as tall as its neighbours
    <Box sx={{ p: 0.75, minHeight: 52 }}>
      <Typography variant="caption" component="div" noWrap title={s.target.name} sx={{ fontWeight: 600, color: s.killed ? 'text.primary' : 'text.secondary' }}>
        {s.target.name}
      </Typography>
      {ladder ? (
        <DifficultyLadder rungs={ladder} compact baseMark={baseMark} />
      ) : (
        s.killed && (
          <Tooltip title={killDateTitle(s)}>
            <Typography variant="caption" noWrap sx={{ color: 'text.secondary', display: 'block' }}>
              {formatDate(s.lastTs || s.firstTs)}
            </Typography>
          </Tooltip>
        )
      )}
    </Box>
  )
}

export function BossLargeTile({ s, flash, lock, ladder, baseMark, onOpen, hidden, onToggleHidden }: EntryProps): JSX.Element {
  const chip = chipFacts(s, lock)
  const tc = chip.style.bg
  const view = useBossFacts(s.target)
  const { hover, shown } = useBossHover(s.target.name, onOpen)
  return (
    <Box
      data-testid="boss-card"
      data-density="large"
      title={entryTitle(s.target.name)}
      onClick={onOpen}
      {...hover}
      sx={{ width: LARGE_CARD.w, cursor: 'pointer', opacity: hidden ? 0.45 : 1, outline: 'none', borderRadius: 1, '&:focus-visible > .boss-large-card': { outline: '1px solid', outlineColor: 'secondary.main' } }}
    >
      <Paper
        variant="outlined"
        className="boss-large-card"
        sx={{
          overflow: 'hidden',
          position: 'relative',
          borderWidth: 2,
          borderColor: flash || chip.on ? tc : 'divider',
          boxShadow: flash ? `0 0 22px ${tc}, 0 0 8px ${tc}` : shown ? '0 0 0 2px rgba(111,179,210,0.55)' : chip.on ? `0 0 10px ${tc}55` : 'none',
          transform: flash ? 'scale(1.04)' : 'none',
          transition: 'transform 200ms, box-shadow 200ms, border-color 200ms',
          '&:hover': { transform: flash ? 'scale(1.04)' : 'translateY(-2px)' }
        }}
      >
        {chip.on && <TargetKilledBadge tier={chip.style} />}
        {onToggleHidden && <HideTargetButton name={s.target.name} hidden={hidden} onToggle={onToggleHidden} />}
        <CardMedia s={s} chip={chip} />
        <CardCaption s={s} ladder={ladder} baseMark={baseMark} />
      </Paper>
      <Box sx={{ display: 'flex', justifyContent: 'center', mt: 0.25 }}>
        <BossIcons target={s.target} view={view} size={13} popover={false} />
      </Box>
    </Box>
  )
}
