// BossListRow — one boss in the LIST view (owner-approved mockup, 2026-12-11). Compact is one 24px line:
// the kill badge, the name, the icons (voidling, wish star, class-quest scroll, notepad: BossIcons.tsx), the
// tier chip, then the date (Overall) or the week's five rungs (This Week), and the hide eye. Comfortable adds the
// portrait, a subline (zone, level and class, the other name, the quests that need the boss) and a second
// line with the voidling and up to three drops worth a glance (wish-listed first, then quest items), then
// the first line of your note.
// The row's left edge and badge wear the tier colour of what the mode counts. Resting the pointer on the row
// (or focusing it) shows the boss in the detail panel on the right (BossInfo.useBossHover); a click, or Enter,
// opens the mob page.

import { type JSX, useMemo } from 'react'
import { Box, Stack, Typography } from '@mui/material'
import { hasWish } from '@shared/planner/wishlist'
import type { TargetStatus } from './bossStatus'
import { chipFacts, chipName, entryTitle, killCountText, killDateTitle, type ChipFacts, type EntryProps } from './bossCard'
import { BossPortrait } from './BossPortrait'
import { BossIcons, VoidlingGlyph, useBossVoidling, voidlingTitle } from './BossIcons'
import { useBossHover } from './BossInfo'
import { HideTargetButton, TargetKilledBadge } from './cardCorners'
import DifficultyLadder from './DifficultyLadder'
import { voidlingShort } from './raidEras'
import { levelClassText, notableDrops, questNeeds } from './raidIntel'
import { useBossFacts, useIsWished, type BossView } from './useBossFacts'
import { useRaidNote } from './useRaidNotes'
import { formatDate } from '../../lib/formatDate'
import { Tooltip } from '../../lib/Tooltip'
import { ItemIcon } from '../../lib/ItemIcon'
import { sourceItemKey } from '../../lib/itemSources'
import { itemBaseName } from '@shared/itemStats'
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
/** Compact's date: month and day, the year only when it is not this one (the hover has the full date). */
const SHORT_DAY: Intl.DateTimeFormatOptions = { month: 'numeric', day: 'numeric' }
function rowDate(ts: number, comfortable: boolean): string {
  if (comfortable || new Date(ts).getFullYear() !== new Date().getFullYear()) return formatDate(ts)
  return formatDate(ts, SHORT_DAY)
}

function DateCell({ s, comfortable }: { s: TargetStatus; comfortable: boolean }): JSX.Element {
  const sx = { width: comfortable ? 'auto' : 44, flexShrink: 0, textAlign: comfortable ? 'left' : 'right', fontSize: 12, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' } as const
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
        {rowDate(s.lastTs || s.firstTs, comfortable)}
      </Typography>
    </Tooltip>
  )
}

/** Comfortable's subline: zone, level and class, the other name, the quests that need the boss (yours gold, first). */
function Subline({ s, view }: { s: TargetStatus; view: BossView | null }): JSX.Element {
  const intel = view?.intel
  const mine = view?.facts.classQuests ?? []
  const quests = [...mine, ...(view?.facts.quests ?? []).filter((q) => !mine.includes(q))]
  const parts = [s.target.zone ?? '', intel ? levelClassText(intel) : '', intel?.otherNames[0] ? `aka ${intel.otherNames[0]}` : ''].filter(Boolean)
  return (
    <Typography
      component="span"
      title={quests.length ? `Needed for: ${quests.join(', ')}` : undefined}
      sx={{ display: 'block', fontSize: 11, lineHeight: 1.35, color: 'text.secondary' }}
    >
      {parts.join(' · ')}
      {quests.length > 0 && ' · for '}
      {quests.slice(0, 3).map((q, i) => (
        <Box key={q} component="span" sx={mine.includes(q) ? { color: 'primary.main', fontWeight: 600 } : undefined}>
          {i > 0 && ', '}
          {q}
        </Box>
      ))}
      {quests.length > 3 && ` +${String(quests.length - 3)}`}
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
        flex: 'none',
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
      <Box component="span">{chipName(item)}</Box>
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
function SecondLine({ s, view }: { s: TargetStatus; view: BossView | null }): JSX.Element | null {
  const { v } = useBossVoidling(s.target)
  const isWished = useIsWished()
  // The SHOWN drops (bossDrops.ts), the panel's own list: a row never offers a drop the panel hides.
  const drops = useMemo(
    () => (view ? notableDrops(view.drops.shown, { wished: isWished, quest: (item) => questNeeds(view.raid.byItem, item) }, 3) : []),
    [view, isWished]
  )
  if (v === undefined && drops.length === 0) return null
  return (
    // wraps onto another line rather than clipping a name (at most 3 drops, so at most two lines)
    <Stack direction="row" useFlexGap sx={{ ml: '66px', mt: 0.5, gap: 0.5, flexWrap: 'wrap', alignItems: 'center' }}>
      {v !== undefined && (
        <Typography
          component="span"
          noWrap
          data-testid="boss-card-voidling"
          title={voidlingTitle(v)}
          sx={{ flexShrink: 0, display: 'inline-flex', alignItems: 'center', gap: 0.4, fontSize: 11, lineHeight: '20px', pl: 0.4, pr: 0.75, borderRadius: 2.5, color: '#ffd6db', bgcolor: 'rgba(110,18,34,0.5)', border: '1px solid rgba(224,90,107,0.5)' }}
        >
          <VoidlingGlyph size={14} />
          {voidlingShort(v, s.target.zone)}
        </Typography>
      )}
      {drops.map((item) => (
        <DropChip key={item} item={item} />
      ))}
    </Stack>
  )
}

/** Comfortable: the first line of your note, under the drops; a click opens it like the icon does. */
function NoteLine({ name }: { name: string }): JSX.Element | null {
  const note = useRaidNote(name)
  if (note.text === '') return null
  return (
    <Typography noWrap data-testid="boss-row-note" title={note.text} sx={{ ml: '66px', mt: 0.4, fontSize: 12, color: '#e8d9a8' }}>
      {note.firstLine}
    </Typography>
  )
}

/** The row's look: the tier edge, the hover, the one the panel shows, the live-kill flash, the dimmed hidden state. */
function rowSx(chip: ChipFacts, flash: boolean, hidden: boolean, look: { comfortable: boolean; shown: boolean }): object {
  const { comfortable, shown } = look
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
    bgcolor: shown ? 'rgba(111,179,210,0.12)' : 'transparent',
    outline: 'none',
    '&:hover': { bgcolor: shown ? 'rgba(111,179,210,0.16)' : 'action.hover' },
    '&:focus-visible': { outline: '1px solid', outlineColor: 'secondary.main', outlineOffset: -1 }
  }
}

/** The row's head: the badge cell, the portrait (Comfortable), the name and its subline. */
/**
 * Comfortable's kill line under the name: the week's rungs, or the last kill's date and the count. Under
 * the name rather than at the row's end, so the 470px columns leave the name and subline room to read.
 */
function KillLine({ s, ladder, baseMark }: Pick<EntryProps, 's' | 'ladder' | 'baseMark'>): JSX.Element {
  if (ladder) {
    return (
      <Box sx={{ width: 130, mt: 0.4 }}>
        <DifficultyLadder rungs={ladder} compact={false} baseMark={baseMark} rungSize={14} cornerPad={false} />
      </Box>
    )
  }
  return (
    <Box sx={{ display: 'flex', gap: 1, alignItems: 'baseline', mt: 0.2 }}>
      <DateCell s={s} comfortable />
      {s.killed && <Typography component="span" sx={{ fontSize: 12, color: 'text.secondary' }}>{killCountText(s.count)}</Typography>}
    </Box>
  )
}

function RowHead({ s, chip, comfortable, view, week }: { s: TargetStatus; chip: ChipFacts; comfortable: boolean; view: BossView | null; week: Pick<EntryProps, 'ladder' | 'baseMark'> }): JSX.Element {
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
        <Typography noWrap={!comfortable} sx={{ fontSize: comfortable ? 14 : 13, fontWeight: chip.on ? 600 : 500, color: chip.on ? 'text.primary' : 'text.secondary', lineHeight: comfortable ? 1.3 : '24px' }}>
          {s.target.name}
        </Typography>
        {comfortable && <Subline s={s} view={view} />}
        {comfortable && <KillLine s={s} ladder={week.ladder} baseMark={week.baseMark} />}
      </Box>
    </>
  )
}

/** The row's tail: the tier chip, then the week's rungs or the date (and the kill count, Comfortable). */
function RowTail({ s, chip, comfortable, ladder, baseMark }: Pick<EntryProps, 's' | 'comfortable' | 'ladder' | 'baseMark'> & { chip: ChipFacts }): JSX.Element {
  // Comfortable carries its date or rungs under the name (KillLine): the tail is the chip alone.
  if (comfortable) {
    return <Box sx={{ width: 40, flexShrink: 0, textAlign: 'center', pt: 0.25 }}>{(ladder !== undefined || s.killed) && <TierPill chip={chip} />}</Box>
  }
  if (ladder) {
    return (
      <>
        <Box sx={{ width: 34, flexShrink: 0, textAlign: 'center' }}>
          <TierPill chip={chip} />
        </Box>
        <Box sx={{ width: 84, flexShrink: 0 }}>
          <DifficultyLadder rungs={ladder} compact baseMark={baseMark} rungSize={14} cornerPad={false} />
        </Box>
      </>
    )
  }
  return (
    <>
      <Box sx={{ width: 34, flexShrink: 0, textAlign: 'center' }}>{s.killed && <TierPill chip={chip} />}</Box>
      <DateCell s={s} comfortable={false} />
    </>
  )
}

export function BossListRow(props: EntryProps): JSX.Element {
  const { s, comfortable, flash, lock, onOpen, hidden, onToggleHidden } = props
  const chip = chipFacts(s, lock)
  const view = useBossFacts(s.target)
  const { hover, shown } = useBossHover(s.target.name, onOpen)
  return (
    <Box data-testid="boss-row" title={entryTitle(s.target.name)} onClick={onOpen} {...hover} sx={rowSx(chip, flash, hidden, { comfortable, shown })}>
      <Stack direction="row" spacing={comfortable ? 1 : 0.5} sx={{ alignItems: comfortable ? 'flex-start' : 'center', minHeight: 24 }}>
        <RowHead s={s} chip={chip} comfortable={comfortable} view={view} week={{ ladder: props.ladder, baseMark: props.baseMark }} />
        <BossIcons target={s.target} view={view} size={comfortable ? 14 : 12} popover />
        <RowTail s={s} chip={chip} comfortable={comfortable} ladder={props.ladder} baseMark={props.baseMark} />
        {onToggleHidden && <HideTargetButton name={s.target.name} hidden={hidden} onToggle={onToggleHidden} place="inline" />}
      </Stack>
      {comfortable && <SecondLine s={s} view={view} />}
      {comfortable && <NoteLine name={s.target.name} />}
    </Box>
  )
}
