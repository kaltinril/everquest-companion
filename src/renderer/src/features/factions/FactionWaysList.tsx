// factions/FactionWaysList.tsx — "Ways (N)" on an opened faction row (Malkil's idea, owner-approved 2026-12-07): every
// quest and every mob that raises the faction on ONE list, fewest repeats to max first: the kind, the name (a click
// opens the Faction Planner on it), who and where, the raise per turn-in or kill, the repeats to max from the live
// standing, and what else it changes. The list is shared/factionWays.ts; its inputs are the panel's own: the quests
// after the quest filters (factionQuests.ts) and the kills after the kill filters (shared/factionKills.ts), so this
// list and the Quests / Kills sections below it never disagree about what raises the faction.
//
// A FOLD, open by default, remembered for the tab like the switch below it (`WAYS_OPEN_KEY`).

import { type JSX, useMemo, useState } from 'react'
import { Box, Button, Table, TableBody, TableCell, TableHead, TableRow, Typography } from '@mui/material'
import { factionKillRows } from '@shared/factionKills'
import { factionWays, repeatsWords, waySortValue, type FactionWay, type WayColumn } from '@shared/factionWays'
import { sortByColumn, TABLE_SORT_KEYS, type SortDir } from '@shared/tableSort'
import { SortHeadCell } from '../../lib/SortHeadCell'
import { useColumnSort, type ColumnSortSpec } from '../../lib/useTableSort'
import type { PlannerTarget } from '@shared/factionPlanner'
import { TagChip } from '../../lib/TagChip'
import { CellLink } from '../../lib/CellLink'
import { useRawPref } from '../combat/useCombatPrefs'
import { HitList } from './FactionReceipt'
import { ShowAllButton, type WorkPanelLinks } from './FactionWorkPanel'
import type { FactionWork } from './factionQuests'
import { killsOf, type RaiseContext } from './useFactionKills'

/** Where the fold's state is remembered (a promise to every install: never rename). */
export const WAYS_OPEN_KEY = 'eq.factions.waysOpen'

/** How many ways the list shows before "Show all N". */
export const WAYS_CAP = 10

const NATURAL_UP: ReadonlySet<WayColumn> = new Set(['way', 'repeats', 'also'])
/** No header clicked: the list's own order, fewest repeats first (the Kills table's arrangement). */
const WAY_SORT: ColumnSortSpec<WayColumn> = {
  keys: ['way', 'per', 'repeats', 'also'],
  initial: null,
  natural: (k): SortDir => (NATURAL_UP.has(k) ? 'asc' : 'desc')
}

const CELL = { py: 0.25, px: 0.5, fontSize: 13, verticalAlign: 'top' } as const
const HEAD = { py: 0.25, px: 0.5, fontSize: 12 } as const

export interface WaysListProps {
  /** the faction's name, as the dump spells it */
  name: string
  /** points from the live standing to the faction's cap */
  toMax: number
  /** its quests, narrowed by the quest filters */
  work: FactionWork | null
  raise: RaiseContext
  links: WorkPanelLinks
  /** open the planner on a way; absent: the names are plain text */
  onPlan?: (t: PlannerTarget) => void
}

/** Every way for one faction, from the panel's own inputs (the planner's Faction picker reads it for a new pick). */
export function waysOf(p: Pick<WaysListProps, 'name' | 'toMax' | 'work' | 'raise'>): FactionWay[] {
  const kills = factionKillRows(killsOf(p.raise.index, p.name), p.raise.care, p.raise.filters)
  return factionWays({ faction: p.name, toMax: p.toMax, quests: p.work?.raise ?? [], kills })
}

/** `waysOf`, kept while its inputs hold. */
export function useFactionWays(p: Pick<WaysListProps, 'name' | 'toMax' | 'work' | 'raise'>): FactionWay[] {
  const { name, toMax, work, raise } = p
  return useMemo(() => waysOf({ name, toMax, work, raise }), [name, toMax, work, raise])
}

function WayRow({ way, faction, links, onPlan }: { way: FactionWay; faction: string; links: WorkPanelLinks; onPlan?: (t: PlannerTarget) => void }): JSX.Element {
  const open = onPlan === undefined ? null : () => onPlan({ faction, kind: way.kind, name: way.name, page: way.page })
  return (
    <TableRow data-testid="factions-way" data-kind={way.kind} data-page={way.page}>
      <TableCell sx={CELL}>
        <TagChip label={way.kind} variant="outlined" sx={{ mr: 0.75 }} color={way.kind === 'quest' ? 'primary' : 'default'} />
        {open === null ? way.name : <CellLink text={way.name} onOpen={open} />}
        {way.where !== '' && (
          <Typography component="span" variant="caption" sx={{ color: 'text.secondary', ml: 0.75 }}>
            · {way.where}
          </Typography>
        )}
      </TableCell>
      <TableCell sx={{ ...CELL, textAlign: 'right', color: 'success.main', fontWeight: 600, whiteSpace: 'nowrap' }}>{way.perWords}</TableCell>
      <TableCell sx={{ ...CELL, textAlign: 'right', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }} data-testid="factions-way-repeats" title={way.once === true ? 'a one-time quest: it raises the faction once' : undefined}>
        {repeatsWords(way)}
      </TableCell>
      <TableCell sx={{ ...CELL, fontSize: 12 }}>
        {way.also.length === 0 ? (
          <Box component="span" sx={{ color: 'text.disabled' }}>none</Box>
        ) : (
          <HitList hits={way.also.map((a) => ({ name: a.faction, key: a.key, up: a.up, words: a.words }))} links={links} />
        )}
      </TableCell>
    </TableRow>
  )
}

/** The fold: "Ways to max (N)", then the list, fewest repeats first. Nothing when the faction is at max. */
export default function FactionWaysList(p: WaysListProps): JSX.Element | null {
  const listed = useFactionWays(p)
  const state = useColumnSort(TABLE_SORT_KEYS.factionWays, WAY_SORT)
  const ways = useMemo(() => sortByColumn(listed, state.sort, waySortValue, (w) => w.name), [listed, state.sort])
  const [rawOpen, setRawOpen] = useRawPref(WAYS_OPEN_KEY)
  const open = rawOpen !== 'off'
  const [all, setAll] = useState(false)
  if (p.toMax <= 0) return null
  return (
    <Box data-testid="factions-ways" sx={{ pb: 0.5 }}>
      <Button
        size="small"
        variant="text"
        data-testid="factions-ways-toggle"
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation()
          setRawOpen(open ? 'off' : null)
        }}
        sx={{ textTransform: 'none', px: 0, minWidth: 0, color: 'text.secondary', fontWeight: 600 }}
      >
        {`${open ? '▾' : '▸'} Ways to max (${String(ways.length)})${p.raise.index === null ? ' · reading the mob pages…' : ''}`}
      </Button>
      {open && ways.length === 0 && (
        <Typography variant="caption" component="div" sx={{ color: 'text.secondary' }}>
          No quest or mob on record raises it with these filters.
        </Typography>
      )}
      {open && ways.length > 0 && (
        <>
          <Typography variant="caption" component="div" sx={{ color: 'text.secondary' }}>
            Fewest repeats first (until a header is clicked), from your standing to max ({p.toMax.toLocaleString('en-US')} points). Click one to plan it.
          </Typography>
          <Table size="small" sx={{ width: 'auto', minWidth: '70%' }} data-testid="factions-ways-table">
            <TableHead>
              <TableRow>
                <SortHeadCell col="way" state={state} sx={HEAD}>Quest or mob</SortHeadCell>
                <SortHeadCell col="per" state={state} align="right" sx={HEAD}>Per</SortHeadCell>
                <SortHeadCell col="repeats" state={state} align="right" sx={HEAD}>Repeats to max</SortHeadCell>
                <SortHeadCell col="also" state={state} sx={HEAD}>Also changes</SortHeadCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {(all ? ways : ways.slice(0, WAYS_CAP)).map((w) => (
                <WayRow key={`${w.kind}:${w.page}:${w.name}`} way={w} faction={p.name} links={p.links} {...(p.onPlan === undefined ? {} : { onPlan: p.onPlan })} />
              ))}
            </TableBody>
          </Table>
          <ShowAllButton all={all} total={ways.length} cap={WAYS_CAP} noun="ways" onToggle={() => setAll((v) => !v)} testId="factions-ways-all" />
        </>
      )}
    </Box>
  )
}
