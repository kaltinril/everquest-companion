// bosses/raidBoard.ts — the Raid Targets board's layout rules (owner approved the List / Tile redesign,
// 2026-12-11, from the clickable mockup): which way the roster is drawn and how that choice is stored, the
// zone sections of one era in progression order, the zone header's count in the mode's reading, and the
// density (Compact / Comfortable, and Large for Tile since 2026-12-12). Pure, so tests read it; the views
// only draw what it says.

import type { RaidEra } from '@shared/types'
import type { TargetStatus } from './bossStatus'
// RELATIVE value import (node-tested; `@shared` does not resolve there).
import { categoryRank } from './raidEras'

/** LIST: dense rows under zone headers, zones flowing into columns. TILE: portraits in zone boxes with a detail column. */
export type BossLayout = 'list' | 'tile'

/** Stored beside the density (`eq.bossDensity`), and shared in a settings bundle the same way. */
export const BOSS_LAYOUT_KEY = 'eq.bossView'

/**
 * The stored layout. Absent or foreign is TILE: the portrait grid is the look the tab had before the
 * redesign, so an existing user opens on what they knew and chooses List themselves.
 */
export function parseBossLayout(v: string | null): BossLayout {
  return v === 'list' ? 'list' : 'tile'
}

/** One zone section of an era: its category name and its targets in roster order. */
export interface ZoneSection<T> {
  category: string
  rows: T[]
}

/** An era's targets cut into its zone sections, in the era's progression order (an unlisted zone last). */
export function zoneSections<T extends { target: { category: string } }>(era: RaidEra, list: readonly T[]): ZoneSection<T>[] {
  const map = new Map<string, T[]>()
  for (const s of list) {
    const rows = map.get(s.target.category)
    if (rows) rows.push(s)
    else map.set(s.target.category, [s])
  }
  return [...map.entries()]
    .sort((a, b) => categoryRank(era, a[0]) - categoryRank(era, b[0]))
    .map(([category, rows]) => ({ category, rows }))
}

/**
 * A zone header's `(x/n)`: x in the MODE's reading (owner-approved in the mockup, 2026-12-11) - defeated
 * on Overall, locked this week on This Week, the same reading as the era panels and the tally. It used to
 * count all-time kills even on This Week, so a zone header disagreed with the panel above it.
 */
export function zoneCount(rows: readonly TargetStatus[], lockOf?: (s: TargetStatus) => readonly unknown[]): string {
  const n = lockOf ? rows.filter((s) => lockOf(s).length > 0).length : rows.filter((s) => s.killed).length
  return `${String(n)}/${String(rows.length)}`
}

/**
 * How much each boss shows. LARGE (owner, 2026-12-12) is the pre-redesign card, Tile only: List offers
 * Compact and Comfortable and draws a stored Large as Comfortable, so the choice survives a trip to List.
 */
export type BossDensity = 'compact' | 'comfortable' | 'large'

/** Stored as before the redesign, and shared in a settings bundle. */
export const BOSS_DENSITY_KEY = 'eq.bossDensity'

/** The stored density: absent or foreign is Compact, the tab's default. */
export function parseBossDensity(v: string | null): BossDensity {
  return v === 'comfortable' || v === 'large' ? v : 'compact'
}

/** The density a layout draws: List has no Large, so it reads as Comfortable there. */
export function densityFor(layout: BossLayout, d: BossDensity): BossDensity {
  return layout === 'list' && d === 'large' ? 'comfortable' : d
}

/**
 * The detail panel's column on the right, per layout, and the List's column width per density. Measured at
 * 1280 in the app frame (see BRANCH_NOTES "Raid board redesign" for the counts these give).
 */
export const DETAIL_PANEL_WIDTH: Record<BossLayout, number> = { tile: 340, list: 300 }
export const LIST_COLUMN = { compact: 272, comfortable: 470 } as const
