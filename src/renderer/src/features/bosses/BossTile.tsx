// BossTile — one boss in the TILE view (owner-approved mockup, 2026-12-11): a portrait in its zone box,
// 56px Compact / 96px Comfortable, framed and lit in the tier colour of what the mode counts (highest tier
// ever on Overall, highest locked this week on This Week), greyed when that is nothing. The tier label
// sits on the portrait's foot; the kill badge in its corner; the hide eye top-right on hover (always on a
// hidden tile); the week's ladder under it; then the icons row (BossIcons.tsx: voidling, wish star, class-quest
// scroll, notepad). Resting the pointer on the tile (or focusing it) fills the detail column on the right; a
// click, or Enter, opens the mob page, as every roster card always has. LARGE is the pre-redesign card
// (BossLargeTile.tsx).
//
// The e2e reads it as before: `boss-card` with the boss name in `data-boss`, a portrait `img`, the words
// `not defeated` on an undefeated Overall tile, and the ladder alone in its box (bosses-week.e2e.mts).

import type { JSX } from 'react'
import { Box, Typography } from '@mui/material'
import type { TargetStatus } from './bossStatus'
import { chipFacts, entryLabel, killCountText, killDateTitle, type ChipFacts, type EntryProps } from './bossCard'
import { BossPortrait } from './BossPortrait'
import { useBossHover } from './BossInfo'
import { BossLargeTile } from './BossLargeTile'
import { BossIcons, useBossVoidling } from './BossIcons'
import { useBossFacts } from './useBossFacts'
import { HideTargetButton, TargetKilledBadge } from './cardCorners'
import DifficultyLadder from './DifficultyLadder'
import { formatDate } from '../../lib/formatDate'
import { Tooltip } from '../../lib/Tooltip'
import { voidlingLine } from './raidEras'

const SIZE = { compact: { w: 56, h: 56 }, comfortable: { w: 96, h: 76 } } as const

/** The portrait, its frame and glow, and the tier label on its foot. */
function TilePicture({ s, chip, comfortable, flash }: { s: TargetStatus; chip: ChipFacts; comfortable: boolean; flash: boolean }): JSX.Element {
  const { w, h } = comfortable ? SIZE.comfortable : SIZE.compact
  const tc = chip.style.bg
  return (
    <Box
      sx={{
        width: w,
        height: h,
        position: 'relative',
        overflow: 'hidden',
        borderRadius: 1.5,
        border: 2,
        borderColor: flash || chip.on ? tc : 'divider',
        boxShadow: flash ? `0 0 22px ${tc}, 0 0 8px ${tc}` : chip.on ? `0 0 7px ${tc}66` : 'none',
        transform: flash ? 'scale(1.04)' : 'none',
        transition: 'transform 200ms, box-shadow 200ms, border-color 200ms'
      }}
    >
      <BossPortrait target={s.target} width="100%" height={h - 4} dim={!chip.on} />
      <Box
        sx={{
          position: 'absolute',
          left: 0,
          right: 0,
          bottom: 0,
          textAlign: 'center',
          fontSize: chip.label.length > 5 ? 8 : comfortable ? 10 : 9,
          lineHeight: comfortable ? '14px' : '12px',
          fontWeight: chip.on ? 800 : 600,
          bgcolor: chip.on ? tc : 'rgba(0,0,0,0.7)',
          color: chip.on ? chip.style.fg : 'text.secondary',
          whiteSpace: 'nowrap'
        }}
      >
        {chip.label}
      </Box>
    </Box>
  )
}

/** Comfortable only: the name, and on Overall the last kill and the count (the date's hover has first and last). */
function TileCaption({ s, voidling, week }: { s: TargetStatus; voidling: string | undefined; week: boolean }): JSX.Element {
  return (
    <>
      <Typography
        sx={{
          fontSize: 11,
          fontWeight: 600,
          lineHeight: '13px',
          mt: 0.4,
          height: 26,
          overflow: 'hidden',
          color: s.killed ? 'text.primary' : 'text.secondary'
        }}
      >
        {s.target.name}
      </Typography>
      <Typography noWrap title={s.target.zone} sx={{ fontSize: 10, color: 'text.secondary' }}>
        {s.target.zone ?? ''}
      </Typography>
      {voidling !== undefined && (
        <Typography noWrap data-testid="boss-card-voidling" title={voidling} sx={{ fontSize: 10, color: 'text.secondary' }}>
          {voidling}
        </Typography>
      )}
      {!week && s.killed && (
        <Tooltip title={killDateTitle(s)}>
          <Typography noWrap sx={{ fontSize: 10, color: 'text.secondary' }}>
            {formatDate(s.lastTs || s.firstTs)} · {killCountText(s.count)}
          </Typography>
        </Tooltip>
      )}
    </>
  )
}

/** The hide eye, top-right: faded in on hover (opacity, so it stays clickable), always on a hidden tile. */
function TileHide({ name, hidden, onToggle }: { name: string; hidden: boolean; onToggle: () => void }): JSX.Element {
  return (
    <Box className="boss-tile-hide" sx={{ position: 'absolute', top: -6, right: -6, zIndex: 2, display: 'flex', opacity: hidden ? 1 : 0, bgcolor: 'background.paper', borderRadius: '50%' }}>
      <HideTargetButton name={name} hidden={hidden} onToggle={onToggle} place="inline" />
    </Box>
  )
}

export function BossTile(props: EntryProps): JSX.Element {
  return props.large ? <BossLargeTile {...props} /> : <BossSmallTile {...props} />
}

/** Compact and Comfortable: the redesign's portrait tile. */
function BossSmallTile({ s, comfortable, flash, lock, ladder, baseMark, onOpen, hidden, onToggleHidden }: EntryProps): JSX.Element {
  const chip = chipFacts(s, lock)
  const { w } = comfortable ? SIZE.comfortable : SIZE.compact
  const { v } = useBossVoidling(s.target)
  const view = useBossFacts(s.target)
  const { hover, shown } = useBossHover(s.target.name, onOpen)
  return (
    <Box
      data-testid="boss-card"
      {...entryLabel(s.target.name)}
      onClick={onOpen}
      {...hover}
      sx={{
        width: w,
        position: 'relative',
        cursor: 'pointer',
        opacity: hidden ? 0.45 : 1,
        borderRadius: 1.5,
        // the tile the panel shows: a ring outside the portrait, so nothing moves
        outline: shown ? '2px solid rgba(111,179,210,0.55)' : 'none',
        outlineOffset: 2,
        '&:focus-visible': { outline: '2px solid', outlineColor: 'secondary.main' },
        '&:hover > .boss-tile-pic': { transform: flash ? undefined : 'translateY(-2px)' },
        // opacity, never display: the eye stays clickable (and visible to the e2e's click), it only fades in
        '&:hover > .boss-tile-hide': { opacity: 1 }
      }}
    >
      <Box className="boss-tile-pic" sx={{ transition: 'transform 150ms' }}>
        <TilePicture s={s} chip={chip} comfortable={comfortable} flash={flash} />
      </Box>
      {chip.on && <TargetKilledBadge tier={chip.style} size={16} />}
      {onToggleHidden && <TileHide name={s.target.name} hidden={hidden} onToggle={onToggleHidden} />}
      {comfortable && <TileCaption s={s} voidling={v && voidlingLine(v)} week={ladder !== undefined} />}
      {ladder && (
        // The ladder alone in its box: the last thing under the portrait (JOS-171; bosses-week.e2e reads it so).
        <Box sx={{ mt: 0.4 }}>
          <DifficultyLadder rungs={ladder} compact={!comfortable} baseMark={baseMark} rungSize={comfortable ? 12 : 7} cornerPad={false} />
        </Box>
      )}
      <Box sx={{ display: 'flex', justifyContent: comfortable ? 'flex-start' : 'center', mt: 0.25 }}>
        <BossIcons target={s.target} view={view} size={comfortable ? 13 : 10} popover={false} />
      </Box>
    </Box>
  )
}
