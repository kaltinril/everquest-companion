// factions/factionBestWays.ts — THE WORK FIRST, as the Factions tab remake asked (owner, 2026-12-07, from the approved
// mockup): which races are closest to unlocking, each faction's best way in one short line, and the quick wins.
// PURE (no React, no IPC), node-testable, the factionRepeatRank.ts arrangement.
//
//   raceCards   the race unlocks still to earn as cards, closest first: the points left over every required
//               faction not yet done (live standing to the faction's own cap), fewest first; a faction the
//               faction export does not list has no known distance, so its race sorts after the measured ones.
//               A requirement is done when the achievements export marked it complete or the live standing is at
//               the cap; a race is open when the export OR the log completed it (useFactionRows'
//               `withLoggedRaceUnlocks`, already applied to the claims this reads).
//   bestWay     a faction's best way: the first of the Ways list (shared/factionWays.ts `factionWays`, fewest
//               repeats to max first), the ranking the opened row's Best ways tab draws, and its cost in words.
//   quickWins   the factions closest to their next rung or to max, with a known way: the repeats of the best way
//               to that mark, fewest first. Untouched factions (standing 0) and Ignored ones are left out: a quick
//               win is work on a faction the player is already raising.

import type { FactionWay } from '../../../../shared/factionWays'
import { factionNameKey } from '../../../../shared/outputs/factions'
import type { RaceUnlockClaim } from '../../../../shared/outputs/achievements'
import { CONSIDER_FACTION_LABEL } from '../../../../shared/considerFaction'
import { nextTier } from './factionTiers'

/** What these helpers read of a standings row (useFactionRows.ts `FactionRowVm`). */
export interface StandingRow {
  id: number
  name: string
  key: string
  standing: number
  cap: number
  toMax: number
  /** 0 to 100 from the scale floor to the cap */
  pct: number
}

/** One faction a race still needs, or has. */
export interface RaceNeed {
  name: string
  done: boolean
  /** the standings row; absent when the faction export does not list the faction */
  row?: StandingRow
  /** points to the cap; 0 when done; undefined when unknown */
  toGo?: number
}

export interface RaceCard {
  race: string
  needs: RaceNeed[]
  /** the points left over the needs whose distance is known */
  pointsLeft: number
  /** how many needs are not done */
  missing: number
  /** a need whose distance is unknown (not in the faction export) */
  unknown: boolean
}

function needOf(f: RaceUnlockClaim['factions'][number], byKey: ReadonlyMap<string, StandingRow>): RaceNeed {
  const row = byKey.get(factionNameKey(f.name))
  const done = f.complete || (row !== undefined && row.toMax <= 0)
  const toGo = done ? 0 : row?.toMax
  return { name: row?.name ?? f.name, done, ...(row === undefined ? {} : { row }), ...(toGo === undefined ? {} : { toGo }) }
}

/** The open races (names, the claims' order) and the races to earn as cards, closest first. */
export function raceCards(races: readonly RaceUnlockClaim[], rows: readonly StandingRow[]): { open: string[]; toEarn: RaceCard[] } {
  const byKey = new Map(rows.map((r) => [factionNameKey(r.name), r]))
  const open: string[] = []
  const toEarn: RaceCard[] = []
  for (const c of races) {
    if (c.complete) {
      open.push(c.race)
      continue
    }
    const needs = c.factions.map((f) => needOf(f, byKey))
    toEarn.push({
      race: c.race,
      needs,
      pointsLeft: needs.reduce((s, n) => s + (n.toGo ?? 0), 0),
      missing: needs.filter((n) => !n.done).length,
      unknown: needs.some((n) => !n.done && n.toGo === undefined)
    })
  }
  toEarn.sort((a, b) => Number(a.unknown) - Number(b.unknown) || a.pointsLeft - b.pointsLeft || a.race.localeCompare(b.race))
  return { open, toEarn }
}

/** A way's cost in short words: "400 turn-ins", "300 kills", "once, +25", "+? each". */
export function wayCost(w: FactionWay, repeats = w.repeats): string {
  if (w.once === true) return `once, ${w.perWords}`
  if (repeats === undefined) return `${w.perWords} each`
  const n = repeats.toLocaleString('en-US')
  if (w.kind === 'mob') return `${n} kill${repeats === 1 ? '' : 's'}`
  return `${n} turn-in${repeats === 1 ? '' : 's'}`
}

/** The best way of a list already in the Ways order (fewest repeats first), with its cost; null for none. */
export function bestWay(ways: readonly FactionWay[]): { way: FactionWay; cost: string } | null {
  const way = ways[0]
  return way === undefined ? null : { way, cost: wayCost(way) }
}

/** The collapsed row's line: "Best: Rogue Errands, 400 turn-ins"; null when no way is known. */
export function bestWayLine(ways: readonly FactionWay[]): string | null {
  const best = bestWay(ways)
  return best === null ? null : `Best: ${best.way.name}, ${best.cost}`
}

export interface QuickWin {
  row: StandingRow
  way: FactionWay
  /** "to max" or "to kindly" */
  target: string
  /** points to that mark */
  gap: number
  /** repeats of the way to that mark */
  repeats: number
}

/** The factions closest to their next rung or to max, by repeats of their best repeatable way; at most `max`. */
export function quickWins(
  rows: readonly StandingRow[],
  waysOf: (row: StandingRow) => readonly FactionWay[],
  opts: { max: number; ignored?: ReadonlySet<string> }
): QuickWin[] {
  const wins: QuickWin[] = []
  for (const row of rows) {
    if (row.toMax <= 0 || row.standing === 0 || opts.ignored?.has(row.key) === true) continue
    const way = waysOf(row).find((w) => w.once !== true && w.per !== undefined && w.per > 0)
    if (way?.per === undefined) continue
    const next = nextTier(row.standing)
    const toRung = next === null ? Infinity : next.floor - row.standing
    const toMax = row.toMax <= toRung
    const gap = toMax ? row.toMax : toRung
    const target = toMax || next === null ? 'to max' : `to ${CONSIDER_FACTION_LABEL[next.faction]}`
    wins.push({ row, way, target, gap, repeats: Math.ceil(gap / way.per) })
  }
  wins.sort((a, b) => a.repeats - b.repeats || a.gap - b.gap || a.row.name.localeCompare(b.row.name))
  return wins.slice(0, opts.max)
}
