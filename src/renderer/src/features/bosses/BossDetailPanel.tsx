// BossDetailPanel — everything the app knows about one raid boss, beside the roster (owner-approved
// mockup, 2026-12-11). TILE: a fixed column on the right; with nothing hovered or pinned it shows the
// board's summary (targets per difficulty). LIST: an overlay docked away from the pointer, drawn only
// while an i is hovered or a boss is pinned, so the list keeps its full width otherwise.
//
// What it shows: the portrait and the page's identity (level, class, era, zone, other names); your kills
// in the mode's reading (highest tier ever, or locked this week) with first and last kill, the count and
// the lockout's reset; the week's five rungs with the d0 hand mark; the Kunark voidling where the board
// knows it; the quests that need the boss; the loot table; the faction hits; Open mob page and Hide.

import type { JSX } from 'react'
import { Box, Button, IconButton, Stack, Typography } from '@mui/material'
import CloseIcon from '@mui/icons-material/Close'
import { useSyncExternalStore } from 'react'
import type { TargetStatus } from './bossStatus'
import { chipFacts, killCountText, mobTargetForStatus } from './bossCard'
import { BossPortrait } from './BossPortrait'
import { useDetail } from './BossInfo'
import { shownBoss } from './detailStore'
import { BossLoot } from './BossLoot'
import { TierPill } from './BossListRow'
import DifficultyLadder from './DifficultyLadder'
import { lockoutWindow, tierLadder, untilReset, type TierLock } from './lockout'
import { ERA_LABEL, raidVoidlingFor, targetEra, voidlingLine } from './raidEras'
import { levelClassText, type BossIntel } from './raidIntel'
import { useRaidIntel, type RaidIntel } from './useRaidIntel'
import { TIER_STYLES } from '../../lib/tierChip'
import { formatDateTime } from '../../lib/formatDate'
import { useVoidlingSpots } from '../maps/useVoidlings'
import type { MobTarget } from '../mobs/mobTarget'

/** What the panel needs from the board: the statuses, the mode's readers, and the two actions. */
export interface PanelProps {
  statuses: readonly TargetStatus[]
  /** the visible roster, for the summary's counts */
  roster: readonly TargetStatus[]
  /** present = THIS WEEK */
  lockOf?: (s: TargetStatus) => TierLock[]
  manualClear?: { baseTs: (s: TargetStatus) => number | undefined; canMarkBase: (s: TargetStatus) => boolean; onToggleBase: (s: TargetStatus) => void }
  hiddenOf: (name: string) => boolean
  onToggleHidden: (name: string) => void
  onOpenMob: (t: MobTarget) => void
}

const H4 = { fontSize: 11, letterSpacing: '0.06em', textTransform: 'uppercase', color: 'text.disabled', fontWeight: 700, mt: 1.5, mb: 0.6 } as const

function Heading({ children, note }: { children: string; note?: string }): JSX.Element {
  return (
    <Typography sx={H4}>
      {children}
      {note && (
        <Box component="span" sx={{ textTransform: 'none', letterSpacing: 0, fontWeight: 400, fontSize: 10, ml: 0.75 }}>
          {note}
        </Box>
      )}
    </Typography>
  )
}

/** Portrait, name, the page's identity line, other names, the pin mark and the close. */
function PanelHeader({ s, intel, pinned, borderColor }: { s: TargetStatus; intel: BossIntel | undefined; pinned: boolean; borderColor: string | undefined }): JSX.Element {
  const { store } = useDetail()
  const line = [intel ? levelClassText(intel) : '', ERA_LABEL[targetEra(s.target)], s.target.zone ?? ''].filter(Boolean).join(' · ')
  return (
    <Stack direction="row" spacing={1.25} sx={{ alignItems: 'flex-start' }}>
      <Box sx={{ border: 2, borderColor: borderColor ?? 'divider', borderRadius: 1.5, overflow: 'hidden', flexShrink: 0 }}>
        <BossPortrait target={s.target} width={72} height={72} />
      </Box>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography sx={{ fontSize: 16, fontWeight: 700, lineHeight: 1.25 }}>{s.target.name}</Typography>
        <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>{line}</Typography>
        {intel && intel.otherNames.length > 0 && <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>aka {intel.otherNames.join(', ')}</Typography>}
      </Box>
      {pinned && <Typography sx={{ fontSize: 11, color: 'secondary.main', flexShrink: 0 }}>pinned</Typography>}
      <IconButton size="small" aria-label="Close the details" data-testid="boss-detail-close" onClick={() => store.close()} sx={{ p: 0.25 }}>
        <CloseIcon fontSize="small" />
      </IconButton>
    </Stack>
  )
}

/** Your kills, in the mode's reading, and the lockout's reset. */
function KillFacts({ s, lock }: { s: TargetStatus; lock: TierLock[] | undefined }): JSX.Element {
  const chip = chipFacts(s, lock)
  const rows: [string, JSX.Element | string][] = [
    [
      lock ? 'This week' : 'Highest',
      chip.on ? (
        <>
          <TierPill chip={chip} />{' '}
          <Box component="span" sx={{ color: 'text.secondary' }}>
            {chip.style.long}
          </Box>
        </>
      ) : (
        <Box component="span" sx={{ color: 'text.disabled' }}>
          {chip.label}
        </Box>
      )
    ]
  ]
  if (s.killed) rows.push(['First kill', formatDateTime(s.firstTs)], ['Last kill', formatDateTime(s.lastTs)], ['Kills', killCountText(s.count)])
  rows.push(['Lockout', `weekly, resets Tue 8 AM PT (in ${untilReset(lockoutWindow(Date.now()))})`])
  return (
    <Box data-testid="boss-detail-kills" sx={{ display: 'grid', gridTemplateColumns: 'auto 1fr', columnGap: 1.25, rowGap: 0.4, fontSize: 12 }}>
      {rows.map(([k, v]) => (
        <Box key={k} sx={{ display: 'contents' }}>
          <Box sx={{ color: 'text.secondary' }}>{k}</Box>
          <Box>{v}</Box>
        </Box>
      ))}
    </Box>
  )
}

/** The Kunark voidling where the board knows it (raidEras.raidVoidlingFor: your log > the wiki > the seed > bosses.json). */
function VoidlingBox({ s }: { s: TargetStatus }): JSX.Element | null {
  const spots = useVoidlingSpots()
  const v = raidVoidlingFor(s.target, spots)
  if (v === undefined) return null
  return (
    <>
      <Heading>Voidling</Heading>
      <Box data-testid="boss-detail-voidling" sx={{ bgcolor: 'rgba(110,18,34,0.5)', border: '1px solid rgba(224,90,107,0.45)', borderRadius: 1.5, px: 1, py: 0.75 }}>
        <Typography sx={{ fontSize: 13, fontWeight: 600 }}>{voidlingLine(v)}</Typography>
        <Typography sx={{ fontSize: 10, color: 'text.disabled' }}>{v.source}</Typography>
      </Box>
    </>
  )
}

function QuestChips({ quests }: { quests: readonly string[] }): JSX.Element {
  if (quests.length === 0) {
    return (
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        No quest names this boss.
      </Typography>
    )
  }
  return (
    <Box data-testid="boss-detail-quests" sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
      {quests.map((q) => (
        <Box key={q} component="span" sx={{ fontSize: 11, lineHeight: '18px', borderRadius: 2.5, px: 0.9, bgcolor: 'rgba(255,255,255,0.06)', color: 'text.secondary' }}>
          {q}
        </Box>
      ))}
    </Box>
  )
}

function Factions({ intel }: { intel: BossIntel }): JSX.Element | null {
  if (intel.factions.length === 0) return null
  return (
    <>
      <Heading>Faction on kill</Heading>
      <Typography sx={{ fontSize: 12, color: 'text.secondary' }}>
        {intel.factions.map((f, i) => (
          <Box key={f.name} component="span">
            {i > 0 && ' · '}
            {f.amount && (
              <Box component="span" sx={{ color: f.amount.startsWith('-') ? 'error.light' : 'success.main' }}>
                {f.amount}{' '}
              </Box>
            )}
            {f.name}
          </Box>
        ))}
      </Typography>
    </>
  )
}

/** One boss, in full. */
function BossDetail({ s, raid, pinned, props }: { s: TargetStatus; raid: RaidIntel | null; pinned: boolean; props: PanelProps }): JSX.Element {
  const { lockOf, manualClear } = props
  const lock = lockOf?.(s)
  const chip = chipFacts(s, lock)
  const intel = raid?.of(s.target)
  const hidden = props.hiddenOf(s.target.name)
  return (
    <Box data-testid="boss-detail" data-boss={s.target.name}>
      <PanelHeader s={s} intel={intel} pinned={pinned} borderColor={chip.on ? chip.style.bg : undefined} />
      <Heading>Your kills</Heading>
      <KillFacts s={s} lock={lock} />
      {lockOf && (
        <>
          <Typography sx={{ fontSize: 12, color: 'text.secondary', mt: 0.75, mb: 0.4 }}>Difficulty ladder this week (green = cleared)</Typography>
          <DifficultyLadder
            rungs={tierLadder(lockOf(s), manualClear?.baseTs(s))}
            compact={false}
            rungSize={18}
            cornerPad={false}
            baseMark={manualClear && { canMark: manualClear.canMarkBase(s), onToggle: () => manualClear.onToggleBase(s) }}
          />
        </>
      )}
      <VoidlingBox s={s} />
      <Heading note="the wiki: the mob page's related quests, and quests that need one of its drops">Needed for</Heading>
      {intel ? <QuestChips quests={intel.quests} /> : <Typography variant="caption">Reading the quest data…</Typography>}
      <Heading note="the wiki page's loot; blue = one of your classes can use it">Loot table</Heading>
      {intel && raid ? <BossLoot page={intel.page} drops={intel.drops} byItem={raid.byItem} /> : <Typography variant="caption">Reading the mob data…</Typography>}
      {intel && <Factions intel={intel} />}
      <Stack direction="row" spacing={1} sx={{ mt: 1.5 }}>
        <Button size="small" variant="outlined" sx={{ flex: 1 }} onClick={() => props.onOpenMob(mobTargetForStatus(s))}>
          Open mob page
        </Button>
        <Button size="small" variant="outlined" color="inherit" sx={{ flex: 1, color: 'text.secondary' }} onClick={() => props.onToggleHidden(s.target.name)}>
          {hidden ? 'Unhide' : 'Hide'}
        </Button>
      </Stack>
    </Box>
  )
}

/** The Tile column with nothing hovered: targets per difficulty, in the mode's reading. */
function Summary({ roster, lockOf }: { roster: readonly TargetStatus[]; lockOf?: (s: TargetStatus) => TierLock[] }): JSX.Element {
  const counts = [4, 3, 2, 1, 0].map((t) => ({
    t,
    n: roster.filter((s) => (lockOf ? lockOf(s).some((l) => l.tier === t) : s.killed && s.bestTier === t)).length
  }))
  const max = Math.max(1, ...counts.map((c) => c.n))
  return (
    <Box data-testid="boss-detail-summary">
      <Typography sx={{ fontSize: 13, color: 'text.secondary' }}>Hover a portrait or its i for everything the app knows about it; click the i to pin it here.</Typography>
      <Box sx={{ display: 'grid', gridTemplateColumns: 'auto 1fr auto', columnGap: 1, rowGap: 0.6, alignItems: 'center', mt: 1.25, fontSize: 12 }}>
        {counts.map(({ t, n }) => (
          <Box key={t} sx={{ display: 'contents' }}>
            <TierPill chip={{ on: true, label: TIER_STYLES[t].label, style: TIER_STYLES[t] }} />
            <Box sx={{ height: 8, borderRadius: 1, bgcolor: 'action.hover', overflow: 'hidden' }}>
              <Box sx={{ height: '100%', width: `${String((100 * n) / max)}%`, bgcolor: TIER_STYLES[t].bg }} />
            </Box>
            <Box>{n}</Box>
          </Box>
        ))}
      </Box>
      <Typography sx={{ fontSize: 12, color: 'text.secondary', mt: 0.75 }}>
        {lockOf ? 'Targets with each difficulty locked this week.' : 'Targets by highest difficulty ever killed.'}
      </Typography>
    </Box>
  )
}

/** The panel's content: the shown boss, else (Tile only) the summary, else nothing (the List overlay). */
export function BossDetailContent({ props, summary }: { props: PanelProps; summary: boolean }): JSX.Element | null {
  const { store } = useDetail()
  const state = useSyncExternalStore(store.subscribe, store.get)
  const raid = useRaidIntel()
  const name = shownBoss(state)
  const s = name === null ? undefined : props.statuses.find((x) => x.target.name === name)
  if (s) return <BossDetail s={s} raid={raid} pinned={state.pinned === name} props={props} />
  return summary ? <Summary roster={props.roster} lockOf={props.lockOf} /> : null
}
