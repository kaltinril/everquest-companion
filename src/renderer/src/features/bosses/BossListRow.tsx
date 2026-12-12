// BossListRow — one boss in the LIST view (owner-approved mockup, 2026-12-11). Compact is one 24px line:
// the kill badge, the name, the circle-i, the tier chip, then the date (Overall) or the week's five rungs
// (This Week), and the hide eye - so the whole roster fits one screen at 1280. Comfortable adds the
// portrait, a subline (zone, level and class, the other name, the quests that need the boss) and a second
// line with the Kunark voidling and up to three drops worth a glance (wish-listed first, then quest items).
// The row's left edge and badge wear the tier colour of what the mode counts; a click opens the mob page.

import { type JSX, useMemo } from 'react'
import { Box, Stack, Typography } from '@mui/material'
import { hasWish } from '@shared/planner/wishlist'
import type { VoidlingSpot } from '@shared/voidlings'
import type { TargetStatus } from './bossStatus'
import { chipFacts, entryTitle, killCountText, killDateTitle, type ChipFacts, type EntryProps } from './bossCard'
import { BossPortrait } from './BossPortrait'
import { BossInfoButton } from './BossInfo'
import { HideTargetButton, TargetKilledBadge } from './cardCorners'
import DifficultyLadder from './DifficultyLadder'
import { raidVoidlingFor, voidlingLine, voidlingShort } from './raidEras'
import { levelClassText, notableDrops, questNeeds, type BossIntel } from './raidIntel'
import type { RaidIntel } from './useRaidIntel'
import { formatDate } from '../../lib/formatDate'
import { Tooltip } from '../../lib/Tooltip'
import { ItemIcon } from '../../lib/ItemIcon'
import { sourceItemKey } from '../../lib/itemSources'
import { itemBaseName } from '@shared/itemStats'
import { dropIsOutOfEra } from '../mobs/dropEra'
import WishStar from '../wishlist/WishStar'
import { useWishlist } from '../wishlist/useWishlist'
import { wishFromGear } from '../wishlist/wishSearch'

/** The tier chip as a pill; an unlit one is the neutral scrim ("open", "not defeated"). */
export function TierPill({ chip }: { chip: ChipFacts }): JSX.Element {
  return (
    <Box
      component="span"
      sx={{
        display: 'inline-block',
        fontSize: 11,
        fontWeight: chip.on ? 700 : 600,
        lineHeight: '18px',
        borderRadius: 2.5,
        px: 0.75,
        whiteSpace: 'nowrap',
        bgcolor: chip.on ? chip.style.bg : 'rgba(0,0,0,0.65)',
        color: chip.on ? chip.style.fg : '#fff'
      }}
    >
      {chip.label}
    </Box>
  )
}

/** Overall's tail: the last kill's date (hover: first and last), or the undefeated mark. */
function DateCell({ s, comfortable }: { s: TargetStatus; comfortable: boolean }): JSX.Element {
  const sx = { width: 74, flexShrink: 0, textAlign: 'right', fontSize: 12, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' } as const
  if (!s.killed) {
    return (
      <Typography component="span" title="not defeated" sx={{ ...sx, color: 'text.disabled', fontStyle: 'italic' }}>
        {comfortable ? 'not defeated' : '—'}
      </Typography>
    )
  }
  return (
    <Tooltip title={killDateTitle(s)}>
      <Typography component="span" sx={{ ...sx, color: 'text.secondary' }}>
        {formatDate(s.lastTs || s.firstTs)}
      </Typography>
    </Tooltip>
  )
}

/** Comfortable's subline: zone, level and class, the other name, the quests that need the boss. */
function Subline({ s, intel }: { s: TargetStatus; intel: BossIntel | undefined }): JSX.Element {
  const quests = intel?.quests ?? []
  const parts = [s.target.zone ?? '', intel ? levelClassText(intel) : '', intel?.otherNames[0] ? `aka ${intel.otherNames[0]}` : '']
  const forText = quests.length ? `for ${quests.slice(0, 3).join(', ')}${quests.length > 3 ? ` +${String(quests.length - 3)}` : ''}` : ''
  return (
    <Typography
      component="span"
      noWrap
      title={quests.length ? `Needed for: ${quests.join(', ')}` : undefined}
      sx={{ display: 'block', fontSize: 11, color: 'text.secondary' }}
    >
      {[...parts, forText].filter(Boolean).join(' · ')}
    </Typography>
  )
}

/** One drop on the second line: its icon, its name, the wish star. */
function DropChip({ item }: { item: string }): JSX.Element | null {
  const wishlist = useWishlist()
  const key = sourceItemKey(item)
  const wished = wishlist.ready && hasWish(wishlist.list, key)
  return (
    <Box
      component="span"
      title={item}
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 0.5,
        minWidth: 96,
        maxWidth: 170,
        flex: '0 1 auto',
        border: 1,
        borderColor: wished ? 'warning.main' : 'divider',
        borderRadius: 2.5,
        pl: 0.25,
        fontSize: 11,
        lineHeight: '22px',
        whiteSpace: 'nowrap'
      }}
    >
      <ItemIcon name={item} />
      <Box component="span" sx={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
        {item}
      </Box>
      {wishlist.ready && (
        <WishStar
          name={item}
          wished={wished}
          testId="boss-row-wish"
          onToggle={() => (wished ? wishlist.remove(key) : wishlist.add(wishFromGear({ key, name: itemBaseName(item) }, Date.now())))}
        />
      )}
    </Box>
  )
}

/** Comfortable's second line: the voidling where the board knows it, then the drops worth a glance. */
function SecondLine({ s, spots, raid }: { s: TargetStatus; spots: readonly VoidlingSpot[]; raid: RaidIntel | null }): JSX.Element | null {
  const wishlist = useWishlist()
  const v = raidVoidlingFor(s.target, spots)
  const intel = raid?.of(s.target)
  // Memoized: the era verdict per drop is the planner's join, and a Comfortable board asks it for every drop.
  const drops = useMemo(
    () =>
      intel && raid
        ? notableDrops(
            intel.drops,
            {
              wished: (item) => wishlist.ready && hasWish(wishlist.list, sourceItemKey(item)),
              quest: (item) => questNeeds(raid.byItem, item),
              isOut: (item) => dropIsOutOfEra({ item })
            },
            3
          )
        : [],
    [intel, raid, wishlist]
  )
  if (v === undefined && drops.length === 0) return null
  return (
    <Stack direction="row" spacing={0.5} sx={{ ml: '66px', mt: 0.5, overflow: 'hidden', flexWrap: 'nowrap', alignItems: 'center' }}>
      {v !== undefined && (
        <Typography
          component="span"
          noWrap
          data-testid="boss-card-voidling"
          title={`${voidlingLine(v)} (${v.source})`}
          sx={{ flexShrink: 0, fontSize: 11, lineHeight: '20px', px: 0.75, borderRadius: 2.5, color: '#ffd6db', bgcolor: 'rgba(110,18,34,0.5)', border: '1px solid rgba(224,90,107,0.5)' }}
        >
          {voidlingShort(v, s.target.zone)}
        </Typography>
      )}
      {drops.map((item) => (
        <DropChip key={item} item={item} />
      ))}
    </Stack>
  )
}

/** The row's look: the tier edge, the hover, the live-kill flash, the dimmed hidden state. */
function rowSx(chip: ChipFacts, flash: boolean, hidden: boolean, comfortable: boolean): object {
  const tc = chip.style.bg
  return {
    borderLeft: '2px solid',
    borderLeftColor: chip.on || flash ? tc : 'transparent',
    borderRadius: 0.5,
    px: comfortable ? 0.75 : 0.5,
    py: comfortable ? 0.6 : 0,
    borderBottom: comfortable ? '1px solid rgba(255,255,255,0.04)' : 'none',
    cursor: 'pointer',
    breakInside: 'avoid',
    opacity: hidden ? 0.45 : 1,
    boxShadow: flash ? `0 0 18px ${tc}, inset 0 0 8px ${tc}` : 'none',
    transition: 'box-shadow 200ms',
    '&:hover': { bgcolor: 'action.hover' }
  }
}

/** The row's head: the badge cell, the portrait (Comfortable), the name and its subline. */
function RowHead({ s, chip, comfortable, raid }: { s: TargetStatus; chip: ChipFacts; comfortable: boolean; raid: RaidIntel | null }): JSX.Element {
  return (
    <>
      <Box sx={{ width: 18, flexShrink: 0, display: 'flex', justifyContent: 'center', pt: comfortable ? 0.5 : 0 }}>
        {chip.on && <TargetKilledBadge tier={chip.style} place="inline" size={comfortable ? 18 : 14} />}
      </Box>
      {comfortable && (
        <Box sx={{ borderRadius: 1, overflow: 'hidden', flexShrink: 0 }}>
          <BossPortrait target={s.target} width={40} height={40} dim={!chip.on} />
        </Box>
      )}
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography noWrap sx={{ fontSize: comfortable ? 14 : 13, fontWeight: chip.on ? 600 : 500, color: chip.on ? 'text.primary' : 'text.secondary', lineHeight: comfortable ? 1.3 : '24px' }}>
          {s.target.name}
        </Typography>
        {comfortable && <Subline s={s} intel={raid?.of(s.target)} />}
      </Box>
    </>
  )
}

/** The row's tail: the tier chip, then the week's rungs or the date (and the kill count, Comfortable). */
function RowTail({ s, chip, comfortable, ladder, baseMark }: Pick<EntryProps, 's' | 'comfortable' | 'ladder' | 'baseMark'> & { chip: ChipFacts }): JSX.Element {
  if (ladder) {
    return (
      <>
        <Box sx={{ width: comfortable ? 40 : 34, flexShrink: 0, textAlign: 'center' }}>
          <TierPill chip={chip} />
        </Box>
        <Box sx={{ width: comfortable ? 110 : 96, flexShrink: 0 }}>
          <DifficultyLadder rungs={ladder} compact={!comfortable} baseMark={baseMark} rungSize={14} cornerPad={false} />
        </Box>
      </>
    )
  }
  return (
    <>
      <Box sx={{ width: comfortable ? 40 : 34, flexShrink: 0, textAlign: 'center' }}>{s.killed && <TierPill chip={chip} />}</Box>
      <DateCell s={s} comfortable={comfortable} />
      {comfortable && (
        <Typography component="span" sx={{ width: 52, flexShrink: 0, textAlign: 'right', fontSize: 12, color: 'text.secondary' }}>
          {s.killed ? killCountText(s.count) : ''}
        </Typography>
      )}
    </>
  )
}

export function BossListRow(props: EntryProps & { spots: readonly VoidlingSpot[]; raid: RaidIntel | null }): JSX.Element {
  const { s, spots, raid, comfortable, flash, lock, onOpen, hidden, onToggleHidden } = props
  const chip = chipFacts(s, lock)
  return (
    <Box data-testid="boss-row" title={entryTitle(s.target.name)} onClick={onOpen} sx={rowSx(chip, flash, hidden, comfortable)}>
      <Stack direction="row" spacing={comfortable ? 1 : 0.75} sx={{ alignItems: comfortable ? 'flex-start' : 'center', minHeight: 24 }}>
        <RowHead s={s} chip={chip} comfortable={comfortable} raid={raid} />
        <BossInfoButton name={s.target.name} size={14} />
        <RowTail s={s} chip={chip} comfortable={comfortable} ladder={props.ladder} baseMark={props.baseMark} />
        {onToggleHidden && <HideTargetButton name={s.target.name} hidden={hidden} onToggle={onToggleHidden} place="inline" />}
      </Stack>
      {comfortable && <SecondLine s={s} spots={spots} raid={raid} />}
    </Box>
  )
}
