// zoneRows.ts - the zone ROW a mob's catalog zone spellings land in, the one fold the Maps tab's bands
// (renderer maps/zoneBands.ts), its wish-list counts and the Where to level table's generator
// (scripts/sources/zoneLevelTableGen.ts) all key by, so their zone names always line up. Moved here
// from zoneBands.ts (2026-12-09) so the generator needs no renderer module.

import { eraNow } from './eraScope'
import { zoneEntryFromCatalog, zoneKey, zoneRetiredSpelling } from './zones'

/** The fold key → the name its row is shown under, filled as the catalog is walked. */
const ROW_NAME = new Map<string, string>()

/** The rows a mob's zones land in - a set, so two spellings of one zone count the mob once. */
export function zoneRowsOf(zones: readonly string[] | undefined): Set<string> {
  const out = new Set<string>()
  const now = eraNow()
  for (const zone of zones ?? []) {
    if (zoneRetiredSpelling(zone, now)) continue
    const entry = zoneEntryFromCatalog(zone)
    // Prefixed so a fold can never land on a stem that happens to read the same.
    const key = entry === null ? `fold:${zoneKey(zone)}` : `map:${entry.short}`
    if (key === 'fold:') continue
    if (!ROW_NAME.has(key)) ROW_NAME.set(key, entry?.name ?? zone)
    out.add(ROW_NAME.get(key) ?? zone)
  }
  return out
}
