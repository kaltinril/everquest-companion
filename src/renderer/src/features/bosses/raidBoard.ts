// bosses/raidBoard.ts — the Raid Targets board's layout rules (owner approved the List / Tile redesign,
// 2026-12-11, from the clickable mockup): which way the roster is drawn and how that choice is stored, the
// zone sections of one era in progression order, the zone header's count in the mode's reading, and which
// side the List's detail overlay docks on. Pure, so tests read it; the views only draw what it says.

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

/** The List's overlay docks AWAY from the pointer, so it never covers the i being hovered. */
export function overlaySide(clientX: number, width: number): 'left' | 'right' {
  return clientX > width * 0.55 ? 'left' : 'right'
}
