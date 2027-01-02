// shared/crawlGains.ts — WHAT ONE DUNGEON CRAWL RUN GAVE YOU: motes, fragments, loot, coin, kill experience, ability
// points and deaths (owner, 2026-12-29; requirements/dungeon-crawl-kills.md).
//
// The engine folds it onto each run as `gains` (`crawl_gains.rs`, which says what belongs to a run). A run without it is
// UNKNOWN, never zero: the log did not settle where you stood, or an archive has not been read again yet.
//
// Pure, relative imports; tests/crawlGains.test.mts.

import { MOTE_GRADES } from './moteCalc'
import { fragmentTier, isFragment, isMote, moteTier } from './xpOverlay'

/** One item name and how many of it, stacks summed. */
export interface CrawlNamed {
  n: string
  c: number
}

/** `crawl_gains.rs Gains`. */
export interface CrawlGains {
  /** Motes and fragments, by the item's name. */
  potential: CrawlNamed[]
  /** The other loot you kept, by name: on the live run and the newest finished one only. */
  items?: CrawlNamed[]
  /** The other loot, stacks summed: kept, and sold as it dropped. */
  kept: number
  sold: number
  /** Corpse coin and loot sold as it dropped. */
  copper: number
  /** Percent of a level, from the kills that stated one; the crawl's own reward states none. */
  xpPct: number
  /** Kills that paid experience and printed no amount (at the level cap). */
  xpUnstated: number
  aa: number
  deaths: number
}

/** The grade word of a mote or a fragment: `Major`; `Potential` for the plain one. */
export const gradeOf = (item: string): string => (isMote(item) ? moteTier(item) : fragmentTier(item))

/** Low to high; a grade the app does not know comes first. */
export const gradeRank = (grade: string): number => (MOTE_GRADES as readonly string[]).indexOf(grade === 'Potential' ? 'Plain' : grade)

const countOf = (g: CrawlGains, is: (item: string) => boolean, grade: string | null): number =>
  g.potential.reduce((n, p) => (is(p.n) && (grade === null || gradeOf(p.n) === grade) ? n + p.c : n), 0)

/** Every grade, or one. */
export const gainedMotes = (g: CrawlGains, grade: string | null = null): number => countOf(g, isMote, grade)
export const gainedFragments = (g: CrawlGains, grade: string | null = null): number => countOf(g, isFragment, grade)

/** `2 Major, 1 Lesser`, the most first; '' for none. */
function grades(g: CrawlGains, is: (item: string) => boolean): string {
  const rows = g.potential.filter((p) => is(p.n)).sort((a, b) => b.c - a.c || a.n.localeCompare(b.n))
  return rows.map((p) => `${String(p.c)} ${gradeOf(p.n)}`).join(', ')
}

export const moteGrades = (g: CrawlGains): string => grades(g, isMote)
export const fragmentGrades = (g: CrawlGains): string => grades(g, isFragment)

/** `0.84 levels`, `at least 0.84 levels` when some kills printed no amount, `unknown` when none did. */
export function gainedXp(g: CrawlGains): string {
  const levels = `${(g.xpPct / 100).toFixed(2)} levels`
  if (g.xpUnstated === 0) return levels
  return g.xpPct > 0 ? `at least ${levels}` : 'unknown'
}

/** The kept loot's names for a hover, the most first: `6 Bone Chips, Raw-Hide Boots +4`. */
export function keptNames(g: CrawlGains, shown = 20): string {
  const items = [...(g.items ?? [])].sort((a, b) => b.c - a.c || a.n.localeCompare(b.n))
  const names = items.slice(0, shown).map((i) => (i.c > 1 ? `${String(i.c)} ${i.n}` : i.n))
  if (items.length > shown) names.push(`and ${String(items.length - shown)} more`)
  return names.join(', ')
}

const counted = (n: number, one: string): string => `${n.toLocaleString()} ${one}${n === 1 ? '' : 's'}`

/** One line of the overlay: `3 motes`, and its kinds `2 Lesser`, `1 Major`. */
export interface PotentialLine {
  id: 'motes' | 'fragments'
  total: string
  /** Empty for none, and when the log does not settle it. */
  kinds: string[]
}

/**
 * The motes and the fragments with their kinds, for the overlay, during a run and after it. Always the two lines, so a
 * drop adds no row, and the kinds stand by grade, not by count, so they never change places as more drop.
 */
export function potentialLines(g: CrawlGains | undefined): PotentialLine[] {
  const line = (id: PotentialLine['id'], one: string, is: (item: string) => boolean): PotentialLine => {
    if (g === undefined) return { id, total: `${one}s unknown`, kinds: [] }
    const rows = g.potential.filter((p) => is(p.n)).sort((a, b) => gradeRank(gradeOf(a.n)) - gradeRank(gradeOf(b.n)) || a.n.localeCompare(b.n))
    return { id, total: counted(countOf(g, is, null), one.toLowerCase()), kinds: rows.map((p) => `${p.c.toLocaleString()} ${gradeOf(p.n)}`) }
  }
  return [line('motes', 'Mote', isMote), line('fragments', 'Fragment', isFragment)]
}

/** The rest of a finished run in one line, for the overlay (no hover there). `coin` words the copper. */
export function gainShortLine(g: CrawlGains, coin: (copper: number) => string): string {
  return [coin(g.copper), `XP ${gainedXp(g)}`, `${String(g.aa)} AA`, `${(g.kept + g.sold).toLocaleString()} loot`, counted(g.deaths, 'death')].join(' · ')
}

/** The run as labelled lines, for a hover. */
export function gainRows(g: CrawlGains, coin: (copper: number) => string): { label: string; value: string }[] {
  const withGrades = (n: number, list: string): string => (n === 0 ? '0' : `${n.toLocaleString()} (${list})`)
  return [
    { label: 'Motes', value: withGrades(gainedMotes(g), moteGrades(g)) },
    { label: 'Fragments', value: withGrades(gainedFragments(g), fragmentGrades(g)) },
    { label: 'Coin', value: coin(g.copper) },
    { label: 'Kill XP', value: gainedXp(g) },
    { label: 'AA points', value: String(g.aa) },
    { label: 'Loot', value: `${g.kept.toLocaleString()} kept, ${g.sold.toLocaleString()} sold` },
    { label: 'Deaths', value: String(g.deaths) }
  ]
}
