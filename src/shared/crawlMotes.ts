// shared/crawlMotes.ts — WHICH DUNGEON CRAWL PAYS THE MOST MOTES, from your own finished runs: motes and fragments a run
// and an hour, for each zone and tier (owner, 2026-12-29; requirements/dungeon-crawl-kills.md).
//
// - An hour is the runs' own time, zone line to completion, as the runs table shows it. The motes are the run's
//   (`crawlGains.ts`), its reward chest included. A run whose gains are unknown is in neither.
// - FEW RUNS ARE AN ANECDOTE. Under `RANKED_RUNS` a place shows its numbers dimmed and stands after the ranked ones when a
//   mote or fragment column sorts, as a short visit does in `zoneHistory.ts`.
// - RUNS BEFORE THE 2026-11-10 PATCH ARE LEFT OUT unless asked for: it moved the reward chest from motes to fragments
//   (MEASURED.md, "What a Dungeon Crawl gives"), so they promise motes a run no longer pays. Fragments never average over
//   such a run: there were none to find.
// - A MOTE IS NOT A MOTE: an Infinitesimal is worth a small part of a Major. So a place says which grade it gives, and one
//   grade can be picked, which then counts alone.
//
// Pure, relative imports; tests/crawlGains.test.mts.

import { gainedFragments, gainedMotes, gradeOf, gradeRank } from './crawlGains'
import { crawlPlace, type CrawlRun } from './crawlKills'
import { sortByColumn, type ColumnSort } from './tableSort'
import { isMote } from './xpOverlay'

/** The patch that brought Fragments of Potential and moved the reward chest to them. */
export const CHEST_PATCH_MS = Date.UTC(2026, 10, 10, 12)
/** Fewer finished runs than this and a place's rates are not ranked. */
export const RANKED_RUNS = 3

const HOUR = 3_600_000

/** One zone and tier. */
export interface CrawlPlaceRow {
  key: string
  zone: string
  tier: string
  runs: number
  /** a run */
  motes: number
  motesPerHour: number
  /** `Major`, `mostly Major` when there were others; null with none */
  grade: string | null
  /** null when no run could have found one */
  fragments: number | null
  fragmentsPerHour: number | null
  /** the average run */
  durationMs: number
  /** too few runs to rank */
  few: boolean
}

type Finished = CrawlRun & { doneTs: number; gains: NonNullable<CrawlRun['gains']> }

const measured = (r: CrawlRun): r is Finished => r.doneTs !== undefined && r.gains !== undefined && r.doneTs > r.startTs
const old = (r: Finished): boolean => r.doneTs < CHEST_PATCH_MS

const total = (runs: readonly Finished[], of: (r: Finished) => number): number => runs.reduce((n, r) => n + of(r), 0)

function gradeWord(runs: readonly Finished[]): string | null {
  const by = new Map<string, number>()
  for (const r of runs) for (const p of r.gains.potential) if (isMote(p.n)) by.set(gradeOf(p.n), (by.get(gradeOf(p.n)) ?? 0) + p.c)
  const top = [...by].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]
  if (top === undefined) return null
  return by.size === 1 ? top[0] : `mostly ${top[0]}`
}

function placeRow(zoneLine: string, runs: readonly Finished[], grade: string | null): CrawlPlaceRow {
  const p = crawlPlace(zoneLine)
  const ms = total(runs, (r) => r.doneTs - r.startTs)
  const motes = total(runs, (r) => gainedMotes(r.gains, grade))
  const since = runs.filter((r) => !old(r))
  const fragments = total(since, (r) => gainedFragments(r.gains, grade))
  return {
    key: zoneLine,
    zone: p.zone,
    tier: p.group ? `${p.tier}, group` : p.tier,
    runs: runs.length,
    motes: motes / runs.length,
    motesPerHour: (motes * HOUR) / ms,
    grade: gradeWord(runs),
    fragments: since.length === 0 ? null : fragments / since.length,
    fragmentsPerHour: since.length === 0 ? null : (fragments * HOUR) / total(since, (r) => r.doneTs - r.startTs),
    durationMs: ms / runs.length,
    few: runs.length < RANKED_RUNS
  }
}

export interface CrawlPlaces {
  rows: CrawlPlaceRow[]
  /** finished runs from before the patch, counted in or not */
  older: number
  /** finished runs whose gains the log does not settle */
  unknown: number
  /** the grades the counted runs gave, low to high */
  grades: string[]
}

export interface CrawlPlacesAsk {
  /** count the runs from before the patch too */
  withOlder?: boolean
  /** only this grade's motes and fragments; null for all */
  grade?: string | null
}

/** Your finished runs by zone and tier. */
export function crawlPlaces(runs: readonly CrawlRun[], { withOlder = false, grade = null }: CrawlPlacesAsk = {}): CrawlPlaces {
  const known = runs.filter(measured)
  const grades = new Set<string>()
  const by = new Map<string, Finished[]>()
  for (const r of known) {
    if (!withOlder && old(r)) continue
    for (const p of r.gains.potential) grades.add(gradeOf(p.n))
    const list = by.get(r.zone)
    if (list === undefined) by.set(r.zone, [r])
    else list.push(r)
  }
  return {
    rows: [...by].map(([zone, list]) => placeRow(zone, list, grade)),
    older: known.filter(old).length,
    unknown: runs.filter((r) => r.doneTs !== undefined).length - known.length,
    grades: [...grades].sort((a, b) => gradeRank(a) - gradeRank(b))
  }
}

export type CrawlPlaceSortKey = 'zone' | 'tier' | 'runs' | 'motes' | 'motesPerHour' | 'grade' | 'fragments' | 'fragmentsPerHour' | 'durationMs'

export const CRAWL_PLACE_SORT_KEYS: readonly CrawlPlaceSortKey[] = ['zone', 'tier', 'runs', 'motes', 'motesPerHour', 'grade', 'fragments', 'fragmentsPerHour', 'durationMs']

const RATES: ReadonlySet<CrawlPlaceSortKey> = new Set(['motes', 'motesPerHour', 'fragments', 'fragmentsPerHour'])

/** One column, either way. By a rate, the places with too few runs stand last in both directions. */
export function sortCrawlPlaces(rows: readonly CrawlPlaceRow[], sort: ColumnSort<CrawlPlaceSortKey>): CrawlPlaceRow[] {
  const by = (list: readonly CrawlPlaceRow[]): CrawlPlaceRow[] => sortByColumn(list, sort, (r, key) => r[key], (r) => `${r.zone} ${r.tier}`)
  if (!RATES.has(sort.key)) return by(rows)
  return [...by(rows.filter((r) => !r.few)), ...by(rows.filter((r) => r.few))]
}
