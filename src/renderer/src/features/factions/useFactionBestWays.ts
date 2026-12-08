// factions/useFactionBestWays.ts — every faction's Ways list (shared/factionWays.ts), worked out once per dump, filter
// and mob catalog, for the remake's work-first pieces (owner, 2026-12-07): the collapsed row's "Best:" line, the race
// cards' best way per faction, and the Quick wins strip (factionBestWays.ts). The inputs are the opened row's own
// (FactionWaysList.tsx `waysOf`): the quests after the quest filters and the kills after the kill filters, so the
// line on a closed row and the Best ways tab of the opened row name the same way.

import { useMemo } from 'react'
import { factionKillRows } from '@shared/factionKills'
import { factionWays, type FactionWay } from '@shared/factionWays'
import type { RowDerived } from './factionDerive'
import { quickWins, type QuickWin } from './factionBestWays'
import { killsOf, wayRankOf, type RaiseContext } from './useFactionKills'
import type { FactionRowVm } from './useFactionRows'

/** Each row's ways by row id, fewest repeats first; empty for a row at max. */
export function useWaysById(
  all: readonly FactionRowVm[] | null,
  base: ReadonlyMap<number, RowDerived>,
  raise: RaiseContext
): ReadonlyMap<number, FactionWay[]> {
  const { index, care, buyOf, filters } = raise
  return useMemo(() => {
    const rank = wayRankOf({ buyOf, care })
    const out = new Map<number, FactionWay[]>()
    for (const row of all ?? []) {
      if (row.toMax <= 0) continue
      const kills = factionKillRows(killsOf(index, row.name), care, filters)
      out.set(row.id, factionWays({ faction: row.name, toMax: row.toMax, quests: base.get(row.id)?.work?.raise ?? [], kills, rank }))
    }
    return out
  }, [all, base, index, care, buyOf, filters])
}

/** How many Quick wins the strip shows. */
export const QUICK_WINS_MAX = 4

/** The Quick wins strip's factions (factionBestWays.ts `quickWins`), Ignored factions left out. */
export function useQuickWins(
  all: readonly FactionRowVm[] | null,
  waysById: ReadonlyMap<number, FactionWay[]>,
  ignored: ReadonlySet<string> | undefined
): QuickWin[] {
  return useMemo(
    () => quickWins(all ?? [], (r) => waysById.get(r.id) ?? [], { max: QUICK_WINS_MAX, ...(ignored === undefined ? {} : { ignored }) }),
    [all, waysById, ignored]
  )
}
