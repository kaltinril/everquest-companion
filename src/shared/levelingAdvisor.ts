// levelingAdvisor.ts — WHERE NEXT, FROM YOUR OWN LOG (queue item 9 of
// plans/BASICALLY_DONE/2026-12-22-competitor-features.md; owner, 2026-12-22: "Queue it all and do it all"). Pure.
//
// For a level, every zone the player has leveled in near it, with what the log measured there: levels
// per hour, kills per hour and XP per kill, beside the player's own usual at those levels. Then "where
// next": those zones ranked by that measured rate, followed by the wiki's zones for the level the
// player has not leveled in there (marked as such). Nothing is guessed: every number is the Leveling
// Guide's own level rows (levelingGuideLog.ts `guideFromLog`: only stated percents, only XP earned
// beside a kill in the player's zone, per active hour, the Guide's rate setting), and the kills are
// the experience lines those rows were measured from (one per kill that paid the player XP, solo or
// party: `GuideLog.kills`).
//
// LEVELS. A level row is filed at its ding; the player was one level below while earning it, so a
// ding to 41 is play AT 40. "At level L" is play at L - ADVISOR_SPREAD .. L + ADVISOR_SPREAD.
//
// SOLO AND GROUP ARE NEVER POOLED (owner, 2026-11-29: "solo and group need to be split that's not
// fair"; leveling-zones.md). A zone's solo and group are two sides, each compared with the player's
// usual on the same side; the list shows the better side with its S / G mark.
//
// A SMALL SAMPLE NEVER WINS (owner, 2026-11-29: "A tiny sample must not win a range"): a side with
// under SMALL_HOURS of active time or SMALL_KILLS kills is marked small and ranks after every side
// that is not.

import type { GuideMode, LevelRow } from './levelingGuide'
import type { LevelKillRow } from './levelingGuideLog'
import { zoneBaseName, zoneKey, zoneShortName, zoneShortNameFromCatalog } from './zones'

/** Levels either side of the picked level whose play counts as "at" it. */
export const ADVISOR_SPREAD = 2
/** Under this much active time a side is a small sample. */
export const SMALL_HOURS = 0.5
/** Under this many kills a side is a small sample. */
export const SMALL_KILLS = 30
/** How many picks the first view shows. */
export const NEXT_SHOWN = 5

/** The levels held that count as "at" a level. */
export interface AdvisorBand {
  lo: number
  hi: number
}

export function advisorBand(level: number, cap: number): AdvisorBand {
  return { lo: Math.max(1, level - ADVISOR_SPREAD), hi: Math.min(cap, level + ADVISOR_SPREAD) }
}

/** One side (solo or group) of a zone, or of the player's usual, over the band. */
export interface AdvisorSide {
  mode: GuideMode
  /** levels of XP earned (the Guide's rate setting) */
  levels: number
  /** active hours */
  hours: number
  /** kills that paid XP: experience lines */
  kills: number
  levelsPerHour: number
  killsPerHour: number
  /** percent of a level per kill; null with no kill counted */
  pctPerKill: number | null
  small: boolean
}

export interface AdvisorZone {
  /** the zone as the log printed it */
  zone: string
  /** the side shown: the faster one that is not a small sample, else the faster */
  best: AdvisorSide
  sides: Partial<Record<GuideMode, AdvisorSide>>
  /** best.levelsPerHour over the player's usual on the same side; null with no usual */
  vsUsual: number | null
}

export interface AdvisorResult {
  band: AdvisorBand
  /** measured zones, ranked: not small first, then by levels per hour */
  zones: AdvisorZone[]
  /** the player's usual at the band, every zone pooled, per side */
  usual: Partial<Record<GuideMode, AdvisorSide>>
}

interface Acc {
  levels: number
  hours: number
  kills: number
}

function sideOf(mode: GuideMode, a: Acc): AdvisorSide {
  return {
    mode,
    levels: a.levels,
    hours: a.hours,
    kills: a.kills,
    levelsPerHour: a.hours > 0 ? a.levels / a.hours : 0,
    killsPerHour: a.hours > 0 ? a.kills / a.hours : 0,
    pctPerKill: a.kills > 0 ? (a.levels * 100) / a.kills : null,
    small: a.hours < SMALL_HOURS || a.kills < SMALL_KILLS
  }
}

const rowKey = (zone: string, ding: number, mode: GuideMode): string => `${mode}|${String(ding)}|${zone}`

/** Small samples last, then the faster first. */
function bySample(a: AdvisorSide, b: AdvisorSide): number {
  return Number(a.small) - Number(b.small) || b.levelsPerHour - a.levelsPerHour
}

type Sides<T> = Partial<Record<GuideMode, T>>
const MODES = ['S', 'G'] as const

function sidesOf(acc: Sides<Acc>): Sides<AdvisorSide> {
  const out: Sides<AdvisorSide> = {}
  for (const m of MODES) {
    const a = acc[m]
    if (a) out[m] = sideOf(m, a)
  }
  return out
}

function add(acc: Sides<Acc>, mode: GuideMode, row: Acc): void {
  const a = (acc[mode] ??= { levels: 0, hours: 0, kills: 0 })
  a.levels += row.levels
  a.hours += row.hours
  a.kills += row.kills
}

function zoneOf(zone: string, acc: Sides<Acc>, usual: Sides<AdvisorSide>): AdvisorZone | null {
  const sides = sidesOf(acc)
  const best = Object.values(sides).sort(bySample)[0]
  if (best === undefined) return null
  const u = usual[best.mode]
  return { zone, best, sides, vsUsual: u !== undefined && u.levelsPerHour > 0 ? best.levelsPerHour / u.levelsPerHour : null }
}

/** The measured zones at a band, from the Guide's level rows and the kills beside them. */
export function measuredAt(levels: readonly LevelRow[], kills: readonly LevelKillRow[], band: AdvisorBand): AdvisorResult {
  const killOf = new Map<string, number>()
  for (const [zone, ding, mode, n] of kills) killOf.set(rowKey(zone, ding, mode), (killOf.get(rowKey(zone, ding, mode)) ?? 0) + n)
  const byZone = new Map<string, Sides<Acc>>()
  const usualAcc: Sides<Acc> = {}
  for (const [zone, ding, mode, lv, h] of levels) {
    const held = ding - 1
    if (held < band.lo || held > band.hi || h <= 0) continue
    const row = { levels: lv, hours: h, kills: killOf.get(rowKey(zone, ding, mode)) ?? 0 }
    const z = byZone.get(zone) ?? {}
    byZone.set(zone, z)
    add(z, mode, row)
    add(usualAcc, mode, row)
  }
  const usual = sidesOf(usualAcc)
  const zones = [...byZone].flatMap(([zone, acc]) => zoneOf(zone, acc, usual) ?? [])
  zones.sort((a, b) => bySample(a.best, b.best) || a.zone.localeCompare(b.zone))
  return { band, zones, usual }
}

/** A zone of the wiki's table at the level (Maps > Where to level's own ranking). */
export interface WikiZone {
  zone: string
  lo: number
  hi: number
  open: boolean
  src: 'wiki' | 'mobs'
}

export type NextPick = { kind: 'mine'; zone: AdvisorZone } | { kind: 'untried'; zone: WikiZone }

/** One fold for a zone however it is spelled: its map stem when the zone table knows it, else its key. */
function placeOf(name: string, fromLog: boolean): string {
  const short = fromLog ? zoneShortName(name) : zoneShortNameFromCatalog(name)
  return short ?? zoneKey(zoneBaseName(name))
}

/**
 * Where next: the measured zones in their order, then the wiki's zones for the level in the wiki
 * table's order, leaving out the ones the player has measured at the band (any difficulty version).
 */
export function whereNext(measured: readonly AdvisorZone[], wiki: readonly WikiZone[]): NextPick[] {
  const tried = new Set(measured.map((z) => placeOf(z.zone, true)))
  const out: NextPick[] = measured.map((zone) => ({ kind: 'mine', zone }))
  for (const w of wiki) {
    const p = placeOf(w.zone, false)
    if (tried.has(p)) continue
    tried.add(p)
    out.push({ kind: 'untried', zone: w })
  }
  return out
}

// ---- words --------------------------------------------------------------------------------------

export const fmtLevelsPerHour = (v: number): string => `${v.toFixed(2)} lvl/hr`
export const fmtPctPerKill = (v: number | null): string => (v === null ? '-' : `${v < 1 ? v.toFixed(2) : v.toFixed(1)}%/kill`)

function hoursText(h: number): string {
  return h < 1 ? `${String(Math.round(h * 60))} min` : `${h.toFixed(1)} h`
}

/** The short comparison beside a rate: "1.6x your usual" (solo or group). */
export function vsUsualText(z: AdvisorZone): string | null {
  if (z.vsUsual === null) return null
  const r = z.vsUsual
  if (r >= 0.95 && r <= 1.05) return 'about your usual'
  return `${r.toFixed(1)}x your usual`
}

function sideLine(label: string, s: AdvisorSide): string {
  const small = s.small ? ' (small sample)' : ''
  return `${label}: ${fmtLevelsPerHour(s.levelsPerHour)}, ${s.killsPerHour.toFixed(0)} kills/hr, ${fmtPctPerKill(s.pctPerKill)} - ${hoursText(s.hours)} active, ${String(s.kills)} kills${small}`
}

const SIDE_WORD: Record<GuideMode, string> = { S: 'Solo', G: 'Group' }

/** The hover of a measured zone: each side, and the usual on each side. */
export function mineDetails(z: AdvisorZone, r: AdvisorResult): string[] {
  const lines = [`${z.zone}, levels ${String(r.band.lo)}-${String(r.band.hi)}:`]
  for (const m of ['S', 'G'] as const) {
    const s = z.sides[m]
    if (s) lines.push(sideLine(SIDE_WORD[m], s))
  }
  for (const m of ['S', 'G'] as const) {
    const u = r.usual[m]
    if (u && z.sides[m]) lines.push(sideLine(`Your usual ${SIDE_WORD[m].toLowerCase()}, every zone`, u))
  }
  if (z.best.small) lines.push(`Small sample: under ${String(SMALL_HOURS * 60)} active minutes or ${String(SMALL_KILLS)} kills, so it ranks after the rest.`)
  return lines
}

export function untriedDetails(w: WikiZone, band: AdvisorBand): string[] {
  const range = w.open ? `${String(w.lo)}+` : `${String(w.lo)}-${String(w.hi)}`
  return [
    `${w.zone}: no XP measured here at levels ${String(band.lo)}-${String(band.hi)} in your log.`,
    `${w.src === 'wiki' ? "The wiki's range" : "The zone's mob levels"}: ${range}. Placed by Where to level's order below.`
  ]
}
