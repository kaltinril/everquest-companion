// shared/voidlings.ts — WHERE THE VOIDLINGS ARE (owner, 2026-12-08, Kunark launch: voidlings are the most-asked
// "where is it" of the day; "lets do it, do we have the locations or do we need to somehow gather and add to wiki?").
//
// Two sources, never chat (the owner's rule: app data comes from his own log, the wiki and the game's files):
//   1. THE LOG: the engine's `voidlings` module (`voidlings.rs`): one row per visit, the zone the log last stated,
//      the `/loc` nearest in time (within two minutes), the raid task and instance the game opened after `danger`.
//      Captured and merged across archives (`logArchive/mergeVoidlings.ts`), so the whole history counts.
//   2. THE WIKI: the boss pages that name their voidling's spot in free text, kept as text notes with the page cited
//      (VOIDLING_WIKI_NOTES). Never a coordinate the wiki did not write.
//
// The Maps tab reads `voidlingSpots` (a World map mark per zone, a badge or a pin on the zone map, the list), and
// `voidlingWikiTable` is the "for the wiki" export. Pure, relative imports.

import { zoneBaseName, zoneEntryFor, type ZoneEra } from './zones'
import type { ZoneShort } from './maps'

export const VOIDLINGS_MODULE = 'voidlings'

/** `voidlings.rs VOIDLINGS_CAP`: how many visits are kept. The oldest falls off. */
export const VOIDLINGS_CAP = 500

/** One visit: the voidling lines in one zone with no gap over ten minutes. */
export interface VoidlingVisit {
  /** the zone the log last stated, as the log spells it */
  zone: string
  /** the first and the last voidling line */
  ts: number
  last: number
  /** how many voidling lines */
  n: number
  /** the nearest `/loc` within two minutes, `/loc`'s own order: y, x, z */
  loc?: [number, number, number]
  locTs?: number
  /** the boss of the `Potential of the Void - <Boss> - Weekly` task the game assigned after it */
  raid?: string
  /** `<Instance> is now available to you.` after it */
  instance?: string
  /** the voidling inside a raid instance (`Ah, time to [leave]?`): the way out, not the way in */
  inside?: boolean
}

/** The `voidlings` module's published state, oldest visit first. */
export type VoidlingsSnap = VoidlingVisit[]

/** A wiki page's own words about where a voidling stands. */
export interface VoidlingWikiNote {
  /** the zone, as the log spells it (the key the log rows use) */
  zone: string
  /** the page the words are on, and its id */
  page: string
  pageId: number
  /** the page's words, quoted */
  note: string
  /** the raid it opens, when the page is that boss's own */
  raid?: string
}

/**
 * The wiki's free text about voidling spots, from the cached pages (read 2026-12-08). The Voidling page itself
 * (59491) names no zone. Potential of the Void (59495) lists the start zones The Hole, Kedge Keep, Permafrost,
 * Nagafen's Lair, Oasis of Marr and Feerrott; its The Hole is Master Yael's, whose page puts the voidling outside
 * The Hole, in Paineel.
 */
export const VOIDLING_WIKI_NOTES: readonly VoidlingWikiNote[] = [
  { zone: "Nagafen's Lair", page: 'Lord Nagafen', pageId: 38875, raid: 'Lord Nagafen', note: 'The voidling to begin the raid is right past the little gate where you fight the first fire giants, easily accessible via swimming up the lava river.' },
  { zone: 'Kedge Keep', page: 'Phinigel Autropos', pageId: 39037, raid: 'Phinigel Autropos', note: 'To spawn the instance that has Phinigel in it you must first hail the voidling located at the entrance of the star room. XYZ - (/way -35, 15, -73)' },
  { zone: 'Paineel', page: 'Master Yael', pageId: 39064, raid: 'Master Yael', note: 'voidling is *outside* The Hole in Paineel itself, at the top of the hole that drops to The Hole' },
  { zone: 'Permafrost Keep', page: 'Potential of the Void', pageId: 59495, note: 'Start Zone: Permafrost (the voidling gives the quest).' },
  { zone: 'The Oasis of Marr', page: 'Potential of the Void', pageId: 59495, note: 'Start Zone: Oasis of Marr (the voidling gives the quest).' },
  { zone: 'The Feerrott', page: 'Potential of the Void', pageId: 59495, note: 'Start Zone: Feerrott (the voidling gives the quest).' }
]

/** Everything known about the voidling of one zone. */
export interface VoidlingSpot {
  /** the zone as the log spells it */
  zone: string
  /** its map stem and era, when the zone table knows it */
  short?: ZoneShort
  era?: ZoneEra
  /** from the log: the newest and the first visit, how many visits */
  lastTs?: number
  firstTs?: number
  visits: number
  /** the newest `/loc` read beside it, y, x, z */
  loc?: [number, number, number]
  locTs?: number
  /** the raids and the instances it opened, first seen first */
  raids: string[]
  instances: string[]
  /** the wiki's words */
  wiki: VoidlingWikiNote[]
}

const addOnce = (list: string[], v: string | undefined): void => {
  if (v !== undefined && v !== '' && !list.includes(v)) list.push(v)
}

/** A new spot for `zone`, with its map stem and era when the zone table knows it. */
function newSpot(zone: string): VoidlingSpot {
  const entry = zoneEntryFor(zone)
  return { zone, visits: 0, raids: [], instances: [], wiki: [], ...(entry === null ? {} : { short: entry.short, ...(entry.era === undefined ? {} : { era: entry.era }) }) }
}

/** One visit added to its zone's spot. */
function addVisit(s: VoidlingSpot, v: VoidlingVisit): void {
  s.visits += 1
  s.firstTs = Math.min(s.firstTs ?? v.ts, v.ts)
  s.lastTs = Math.max(s.lastTs ?? v.last, v.last)
  const locTs = v.locTs ?? v.ts
  if (v.loc !== undefined && (s.locTs === undefined || locTs > s.locTs)) {
    s.loc = v.loc
    s.locTs = locTs
  }
  addOnce(s.raids, v.raid)
  addOnce(s.instances, v.instance === undefined ? undefined : zoneBaseName(v.instance))
}

/**
 * One spot per zone (the log's spelling without an instance or tier mark): the log's visits (the inside-the-raid
 * ones left out: that voidling is the way out) and the wiki's notes. Zones the log saw come first, newest first;
 * the wiki-only ones after, A to Z.
 */
export function voidlingSpots(visits: readonly VoidlingVisit[] | null | undefined, wiki: readonly VoidlingWikiNote[] = VOIDLING_WIKI_NOTES): VoidlingSpot[] {
  const by = new Map<string, VoidlingSpot>()
  const spot = (zone: string): VoidlingSpot => {
    const name = zoneBaseName(zone)
    const s = by.get(name) ?? newSpot(name)
    by.set(name, s)
    return s
  }
  for (const v of visits ?? []) if (v.inside !== true && v.zone !== '') addVisit(spot(v.zone), v)
  for (const w of wiki) {
    const s = spot(w.zone)
    s.wiki.push(w)
    addOnce(s.raids, w.raid)
  }
  return [...by.values()].sort((a, b) => (b.lastTs ?? -1) - (a.lastTs ?? -1) || a.zone.localeCompare(b.zone))
}

/** The spots keyed by map stem, for the World map and the zone map. */
export function voidlingsByStem(spots: readonly VoidlingSpot[]): Map<ZoneShort, VoidlingSpot> {
  const out = new Map<ZoneShort, VoidlingSpot>()
  for (const s of spots) if (s.short !== undefined && !out.has(s.short)) out.set(s.short, s)
  return out
}

/** `2026-12-08` in local time. */
export function voidlingDay(ts: number): string {
  const d = new Date(ts)
  const p = (n: number): string => String(n).padStart(2, '0')
  return `${String(d.getFullYear())}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

/** `/loc` as the wiki writes a location: `(y, x)`, rounded. */
export function voidlingLocText(loc: readonly [number, number, number]): string {
  return `(${String(Math.round(loc[0]))}, ${String(Math.round(loc[1]))})`
}

/** One line for a hover or a badge: where it was seen, the loc, what it opens, the wiki's words. */
export function voidlingSummary(s: VoidlingSpot): string {
  const parts: string[] = []
  if (s.lastTs !== undefined) parts.push(`Voidling seen here ${voidlingDay(s.lastTs)} (your log, ${String(s.visits)} visit${s.visits === 1 ? '' : 's'})`)
  else parts.push('Voidling here (the wiki)')
  if (s.loc !== undefined) parts.push(`/loc ${voidlingLocText(s.loc)}`)
  if (s.raids.length > 0) parts.push(`opens ${s.raids.join(', ')}`)
  else if (s.instances.length > 0) parts.push(`opens ${s.instances.join(', ')}`)
  for (const w of s.wiki) parts.push(`wiki, ${w.page}: "${w.note}"`)
  return parts.join(' · ')
}

/** The wiki page the export is meant for, and its edit link. */
export const VOIDLING_WIKI_PAGE = 'Voidling'
export const VOIDLING_WIKI_EDIT = `https://eqlwiki.com/index.php?title=${VOIDLING_WIKI_PAGE}&action=edit`

/**
 * The "Voidling locations" table for the wiki: zone, location, the raid it opens, the source. `zoneName` turns
 * the log's spelling into the wiki's (`gapWikiZone.ts wikiZoneNamer`); `zoneLink` makes the link
 * (`wikiZoneLink`). A spot with no `/loc` leaves the location to the wiki's words or blank: never a guess.
 */
export function voidlingWikiTable(spots: readonly VoidlingSpot[], zoneName: (raw: string) => string = (z) => z, zoneLink: (zone: string) => string = (z) => `[[${z}]]`): string {
  const rows = [...spots].sort((a, b) => zoneName(a.zone).localeCompare(zoneName(b.zone)))
  const out = ['== Voidling locations ==', '{| class="wikitable sortable"', '! Zone !! Location !! Opens !! Source']
  for (const s of rows) {
    const where = s.loc !== undefined ? voidlingLocText(s.loc) : (s.wiki.find((w) => w.raid !== undefined)?.note ?? '')
    const opens = s.raids.length > 0 ? s.raids.map((r) => `[[${r}]]`).join(', ') : s.instances.join(', ')
    const src: string[] = []
    if (s.lastTs !== undefined) src.push(`Seen in a player's log, last ${voidlingDay(s.lastTs)}`)
    for (const w of s.wiki) if (!src.includes(`[[${w.page}]]`)) src.push(`[[${w.page}]]`)
    out.push('|-', `| ${zoneLink(zoneName(s.zone))} || ${where} || ${opens} || ${src.join(', ')}`)
  }
  out.push('|}')
  return out.join('\n')
}
