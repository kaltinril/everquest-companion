// bosses/raidEras.ts — the Raid Targets tab's era tabs (Classic, Rulers of Kunark): which era a target is in,
// the stored choice, each era's section order, and the voidling line a card shows. Pure, so tests read it.

import type { RaidEra, RaidTarget, RaidVoidling } from '@shared/types'

export const RAID_ERAS: readonly RaidEra[] = ['classic', 'kunark']

/** A target's era: absent is Classic, the roster this tab had before Kunark. */
export const targetEra = (t: RaidTarget): RaidEra => t.era ?? 'classic'

export const ERA_KEY = 'eq.bosses.era'

/** The stored era; anything else reads as Classic. */
export function parseEra(v: string | null): RaidEra {
  return v === 'kunark' ? 'kunark' : 'classic'
}

/** Each era's sections in progression order; an unlisted section sorts last. */
export const CATEGORY_ORDER: Record<RaidEra, readonly string[]> = {
  classic: ['Open World', 'Plane of Fear', 'Plane of Hate', 'Plane of Sky'],
  kunark: ['Lake of Ill Omen', "Karnor's Castle", 'Guardians of the Peak', 'Sebilis', 'Chardok']
}

export function categoryRank(era: RaidEra, category: string): number {
  return CATEGORY_ORDER[era].indexOf(category) + 1 || 99
}

/** `Voidling: The Dreadlands /loc 484, -1854` — the loc in `/loc` order (y, x), rounded; no loc, the zone alone. */
export function voidlingLine(v: RaidVoidling): string {
  const at = v.loc === undefined ? '' : ` /loc ${String(Math.round(v.loc[0]))}, ${String(Math.round(v.loc[1]))}`
  return `Voidling: ${v.zone}${at}`
}
