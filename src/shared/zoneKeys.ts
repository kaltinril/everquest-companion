// shared/zoneKeys.ts — the app's lookup of the zones that need a key to enter: the key's name and how to get it
// (owner, 2026-12-08). The table is src/shared/zoneKeys.json, written by scripts/gen-zone-keys.mts from the
// wiki's own key pages (shared/zoneKeysParse.ts says what is read and what is not). Pure.

import type { ZoneKeySeller } from './zoneKeysParse'
import DATA from './zoneKeys.json'

/** A quest that gives the key: its wiki page, and whether the Quests tab has it. */
export interface ZoneKeyQuest {
  page: string
  /** the Quests tab's catalog holds this page, so a link can open it there */
  catalog: boolean
}

/** One zone that needs a key. */
export interface ZoneKey {
  /** the zone's wiki page title */
  zone: string
  /** the zone's map stem (`shared/zones.ts`) */
  stem: string
  /** the key item's name */
  key: string
  quests: ZoneKeyQuest[]
  soldBy: ZoneKeySeller[]
}

export interface ZoneKeysFile {
  keys: ZoneKey[]
}

const BY_STEM: ReadonlyMap<string, ZoneKey> = new Map((DATA as ZoneKeysFile).keys.map((k) => [k.stem, k]))

/** The key a zone needs, by its map stem, or null when the wiki states none. */
export function zoneKeyFor(stem: string | null | undefined): ZoneKey | null {
  if (stem == null) return null
  return BY_STEM.get(stem) ?? null
}
