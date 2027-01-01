// maps/MapWhereNext - "Where next", from the player's own log, over the Where to level table (queue
// item 9, plans/BASICALLY_DONE/2026-12-22-competitor-features.md; owner, 2026-12-22: "Queue it all and do it all").
//
// One short ranked list (RULES.md rule 22, easy by default): the zones the player has leveled in at
// this level, fastest first by their own measured levels per hour, then the wiki's zones they have
// not leveled in there, marked "untried". A row's hover holds the rest: kills per hour, XP per kill,
// active time, solo and group, and the player's usual. "Show all" opens the whole list.
//
// The numbers are the Leveling Guide's own (`useLogGuide` with the Guide's settings: rate, climb
// penalties, Since), so this list and Leveling > Guide never disagree. The rules are
// shared/levelingAdvisor.ts's; this file only draws them.

import { useEffect, useMemo, useState, type JSX } from 'react'
import { Box, Link, Stack, Typography } from '@mui/material'
import {
  NEXT_SHOWN,
  advisorBand,
  fmtLevelsPerHour,
  measuredAt,
  mineDetails,
  untriedDetails,
  vsUsualText,
  whereNext,
  type NextPick,
  type WikiZone
} from '@shared/levelingAdvisor'
import { zoneShortName, zoneShortNameFromCatalog } from '@shared/zones'
import InfoTip from '../../lib/InfoTip'
import { Tooltip } from '../../lib/Tooltip'
import SideMark from '../leveling/guide/SideMark'
import { ZONE_LINK_SX } from './MapZoneLevelTable'
import { useGuidePrefs } from '../leveling/guide/useGuidePrefs'
import { useLogGuide } from '../leveling/guide/useLogGuide'

const HOW =
  'Zones by your own levels per hour near this level, then wiki zones for it you have not tried.'

const tipLines = (lines: readonly string[]): JSX.Element => (
  <Box component="span" sx={{ display: 'block', whiteSpace: 'pre-line' }}>
    {lines.join('\n')}
  </Box>
)

function ZoneName({ name, stem, onPick }: { name: string; stem: string | null; onPick?: (stem: string) => void }): JSX.Element {
  if (stem === null || onPick === undefined) return <>{name}</>
  return (
    <Link component="button" variant="body2" underline="none" title={`Open the ${name} map`} onClick={() => onPick(stem)} sx={{ ...ZONE_LINK_SX, textAlign: 'left' }}>
      {name}
    </Link>
  )
}

function PickRow({ pick, rank, details, onPick }: { pick: NextPick; rank: number; details: string[]; onPick?: (stem: string) => void }): JSX.Element {
  const mine = pick.kind === 'mine'
  return (
    <Tooltip title={tipLines(details)} placement="right-start" disableInteractive>
      <Stack direction="row" spacing={1} useFlexGap data-testid={`where-next-${pick.kind}`} sx={{ alignItems: 'baseline', flexWrap: 'wrap', py: 0.1, width: 'fit-content' }}>
        <Box component="span" sx={{ color: 'text.disabled', minWidth: 18, fontVariantNumeric: 'tabular-nums' }}>{`${String(rank)}.`}</Box>
        <Box component="span">
          {mine ? (
            <ZoneName name={pick.zone.zone} stem={zoneShortName(pick.zone.zone)} onPick={onPick} />
          ) : (
            <ZoneName name={pick.zone.zone} stem={zoneShortNameFromCatalog(pick.zone.zone)} onPick={onPick} />
          )}
        </Box>
        {mine ? (
          <>
            <Box component="span" sx={{ fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
              {fmtLevelsPerHour(pick.zone.best.levelsPerHour)}
              <SideMark side={pick.zone.best.mode} testId={`where-next-side-${pick.zone.best.mode}`} />
            </Box>
            {vsUsualText(pick.zone) !== null && (
              <Typography component="span" variant="caption" sx={{ color: 'text.secondary', whiteSpace: 'nowrap' }}>
                {vsUsualText(pick.zone)}
              </Typography>
            )}
            {pick.zone.best.small && (
              <Typography component="span" variant="caption" data-testid="where-next-small" sx={{ color: 'warning.light', whiteSpace: 'nowrap' }}>
                small sample
              </Typography>
            )}
          </>
        ) : (
          <>
            <Typography component="span" variant="caption" sx={{ color: 'text.secondary', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
              {`${pick.zone.src === 'wiki' ? 'wiki' : 'mobs'} ${pick.zone.open ? `${String(pick.zone.lo)}+` : `${String(pick.zone.lo)}-${String(pick.zone.hi)}`}`}
            </Typography>
            <Typography component="span" variant="caption" sx={{ color: 'text.disabled', fontStyle: 'italic', whiteSpace: 'nowrap' }}>
              untried
            </Typography>
          </>
        )}
      </Stack>
    </Tooltip>
  )
}

interface Props {
  level: number
  cap: number
  /** the wiki's zones for the level, in Where to level's Experience order */
  wiki: readonly WikiZone[]
  onPick?: (stem: string) => void
}

/** The list mounts a frame after the view, so the tab switch paints the table first: folding the
 *  log into the Guide's rows is the Guide's own cost (~85 ms at the fold caps, agent/areas/leveling.md). */
export default function MapWhereNext(props: Props): JSX.Element | null {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    const id = requestAnimationFrame(() => setReady(true))
    return () => cancelAnimationFrame(id)
  }, [])
  return ready ? <WhereNextList {...props} /> : null
}

function WhereNextList({ level, cap, wiki, onPick }: Props): JSX.Element | null {
  const [prefs] = useGuidePrefs()
  const own = useLogGuide(prefs)
  const [all, setAll] = useState(false)
  const result = useMemo(() => measuredAt(own.log.data.levels, own.log.kills, advisorBand(level, cap)), [own.log, level, cap])
  const picks = useMemo(() => whereNext(result.zones, wiki), [result, wiki])
  if (!Number.isFinite(level) || level <= 0 || picks.length === 0) return null
  const shown = all ? picks : picks.slice(0, NEXT_SHOWN)
  const { lo, hi } = result.band
  return (
    <Box data-testid="where-next" sx={{ mb: 1, px: 1, py: 0.75, border: 1, borderColor: 'divider', borderRadius: 1, flexShrink: 0, maxHeight: all ? 260 : undefined, overflow: 'auto' }}>
      <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center', mb: 0.25 }}>
        <Typography variant="subtitle2">{`Where next at ${String(lo)}-${String(hi)}, from your log`}</Typography>
        <InfoTip title={HOW} label={HOW} testId="where-next-how" />
        {result.zones.length === 0 && (
          <Typography variant="caption" sx={{ color: 'text.disabled' }}>
            no XP measured at these levels yet
          </Typography>
        )}
      </Stack>
      {shown.map((p, i) => (
        <PickRow
          key={`${p.kind}:${p.zone.zone}`}
          pick={p}
          rank={i + 1}
          details={p.kind === 'mine' ? mineDetails(p.zone, result) : untriedDetails(p.zone, result.band)}
          onPick={onPick}
        />
      ))}
      {picks.length > NEXT_SHOWN && (
        <Link component="button" variant="caption" data-testid="where-next-all" onClick={() => setAll(!all)} sx={{ mt: 0.25 }}>
          {all ? 'Show fewer' : `Show all ${String(picks.length)}`}
        </Link>
      )}
    </Box>
  )
}
