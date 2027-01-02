// shared/mapMarkers.ts — THE APP'S OWN MARKS ON A ZONE'S MAP, one source for both places that draw them: the Maps tab's
// Zone view (MapSuccorMark, MapVoidlingMark, MapPortMarks) and the in-game map pack (`main/maps/communityPack.ts`; owner,
// 2026-12-27: "in game they could select a map that has all our stuff that would be on a zone map").
//
// A MARK HAS A PLACE THE APP REALLY KNOWS, OR IT IS NOT MADE. Nothing here falls back to a zone's middle: a voidling with
// no /loc and a port whose spell states no landing give null, and the pack counts them.
//
// Pure, relative imports: main, the renderer and the node tests all read it.

import type { MapBounds, MapLayer, ZoneShort } from './maps'
import type { MapLook } from './mapInk'
import { mapFromLoc, onMap } from './mapLoc'
import { succorPointOf, succorSpot } from './succor'
import { CONSTRUCT, CONSTRUCT_SPOTS } from './townServices'
import type { VoidlingSpot } from './voidlings'
import type { PackLevels } from './packLevels'
import type { ZonePort } from './zoneTravel'

/** `zoneline` is the game's own label, kept or taken off; every other kind is a mark the app adds. */
export type MarkerKind =
  | 'zoneline'
  | 'succor'
  | 'druidPort'
  | 'wizardPort'
  | 'itemPort'
  | 'voidling'
  | 'named'
  | 'other'
  | 'unnamed'
  | 'quest'
  | 'merchant'
  | 'banker'
  | 'parcel'
  | 'construct'
  | 'guildmaster'
  | 'guard'
  | 'townsfolk'
  | 'pick'

export interface MapMarker {
  kind: MarkerKind
  /** the other kinds one mark stands for: a landing a druid and an item share */
  also?: readonly MarkerKind[]
  /** map-file coordinates (`mapFromLoc`) */
  x: number
  y: number
  /** the height, only when the source states one */
  z?: number
  /** plain words, spaces and all; the pack's writer turns them into a map label */
  label: string
}

/** The game's three layer buttons, and the base map under them. */
export type PackLayer = Exclude<MapLayer, 0>
export const PACK_LAYERS: readonly PackLayer[] = [1, 2, 3]
export const PACK_LAYER_WORDS: Readonly<Record<PackLayer, string>> = { 1: 'Getting around and services', 2: 'Mobs', 3: 'People' }

/** A kind of mark: how the in-game pack writes it, and how the player switches it (the Cartographer tab). */
export interface PackStyle {
  layer: PackLayer
  rgb: readonly [number, number, number]
  size: 1 | 2 | 3
  /** drawn round the mark's spot when symbols are on; the rest are words only */
  shape?: MarkShape
  /** two whose symbols would touch share the first one's: several bankers stand in one bank */
  shares?: true
  /** the switch's name */
  name: string
  /** the switch's hover: what the kind holds, when the name does not say */
  title?: string
  /** off until the player turns it on */
  off?: true
  /** behind "More choices": only a kind that starts off, so nothing is on out of sight (owner, 2027-01-01) */
  fine?: true
  /** what the app calls it when it says how many it wrote, one and many */
  words: readonly [string, string]
}

/** One stroke of a symbol, corner to corner; a closed one ends where it began. */
export type MarkStroke = readonly (readonly [number, number])[]
/** A symbol round (0, 0): its outline first, one unit from the middle to its furthest corner, then what stands inside it. */
export type MarkShape = readonly MarkStroke[]

const closed = (corners: MarkStroke): MarkStroke => [...corners, corners[0]]

/** Corners at these distances from the middle, evenly round it, the first straight up. */
const round = (radii: readonly number[]): MarkStroke =>
  closed(
    radii.map((r, i) => {
      const a = (2 * Math.PI * i) / radii.length
      return [r * Math.sin(a), -r * Math.cos(a)] as const
    })
  )

const CIRCLE = round(Array.from({ length: 12 }, () => 1))
const RING: MarkShape = [CIRCLE]
const STAR: MarkShape = [round(Array.from({ length: 10 }, (_, i) => (i % 2 === 0 ? 1 : 0.42)))]
const DIAMOND: MarkShape = [round([1, 0.65, 1, 0.65])]
const TRIANGLE: MarkShape = [round([1, 1, 1])]
/** A coin with a "$". Of the designs tried at 15 px only the sign said money: a second ring or a bar in the circle read as one more ring. */
const COIN: MarkShape = [
  CIRCLE,
  [[0.42, -0.38], [0, -0.55], [-0.42, -0.3], [0.42, 0.3], [0, 0.55], [-0.42, 0.38]],
  [[0, -0.78], [0, 0.78]]
]
/** An envelope: half again as wide as tall, with the flap's V. (A sheet with three lines, tried first, did "not look like an envelope" in
 *  game: owner, 2026-12-27.) */
const [WIDE, TALL] = [0.83, Math.sqrt(1 - 0.83 * 0.83)]
const ENVELOPE: MarkShape = [closed([[-WIDE, -TALL], [WIDE, -TALL], [WIDE, TALL], [-WIDE, TALL]]), [[-WIDE, -TALL], [0, 0.12], [WIDE, -TALL]]]
/** A cube seen from a corner, for the thing that presses motes together. */
const CUBE: MarkShape = [round([1, 1, 1, 1, 1, 1]), ...[1, 3, 5].map((i): MarkStroke => [[0, 0], [0.88 * Math.sin((Math.PI * i) / 3), -0.88 * Math.cos((Math.PI * i) / 3)]])]
/** An outlined plus: the game marks every label with a bare "+", which two crossed lines would look like. */
const ARM = 0.28
const REACH = Math.sqrt(1 - ARM * ARM)
const CROSS: MarkShape = [closed([
  [-ARM, -REACH],
  [ARM, -REACH],
  [ARM, -ARM],
  [REACH, -ARM],
  [REACH, ARM],
  [ARM, ARM],
  [ARM, REACH],
  [-ARM, REACH],
  [-ARM, ARM],
  [-REACH, ARM],
  [-REACH, -ARM],
  [-ARM, -ARM]
])]

const PORT = { layer: 1, rgb: [40, 80, 230], size: 2 } as const
const MOB = { layer: 2, rgb: [160, 70, 0], size: 2 } as const
const TRAINER = { layer: 3, rgb: [90, 90, 90], size: 1 } as const

/**
 * THE ONE LIST OF KINDS: the writer, the switches and the counts all read it. A new kind goes here.
 *
 * THE COLOURS ARE MID-TONES ON PURPOSE: the game draws its map on a light or a dark ground by UI skin, and each of these
 * keeps a contrast of 2.5 or more against both (tests/communityPack.test.mts). Purple is the game's own zone lines'.
 */
export const PACK_STYLES: Readonly<Record<MarkerKind, PackStyle>> = {
  zoneline: { layer: 1, rgb: [150, 0, 200], size: 3, name: 'Zone lines', title: "The game's own labels on button 1, like \"to West Commonlands\". The few it has on Base stay.", words: ['zone line', 'zone lines'] },
  succor: { layer: 1, rgb: [0, 105, 110], size: 3, shape: CROSS, name: 'Succor points', title: 'Where Pick Difficulty, Succor and Evacuate put you', words: ['succor point', 'succor points'] },
  druidPort: { ...PORT, shape: RING, name: 'Druid ports', title: 'Where a druid port puts you', words: ['druid port', 'druid ports'] },
  wizardPort: { ...PORT, shape: STAR, name: 'Wizard ports', title: 'Where a wizard port puts you', words: ['wizard port', 'wizard ports'] },
  itemPort: { ...PORT, name: 'Item ports', title: 'Where an item that ports puts you', words: ['item port', 'item ports'] },
  voidling: { layer: 1, rgb: [190, 0, 60], size: 3, shape: DIAMOND, name: 'Voidlings', title: 'Only where a /loc is known', words: ['voidling', 'voidlings'] },
  named: { ...MOB, name: 'Named mobs', title: 'A name of its own and loot, or a raid target', words: ['named mob spot', 'named mob spots'] },
  other: { ...MOB, name: 'Other mobs', title: 'Loot, but a common name with no "a": orc hatchetman', words: ['other mob spot', 'other mob spots'] },
  unnamed: { layer: 2, rgb: [130, 85, 85], size: 1, name: 'Unnamed mobs', title: 'Names that start with "a" or "an", like a skeleton, and no shop, quest or raid known', off: true, words: ['unnamed mob spot', 'unnamed mob spots'] },
  quest: { layer: 3, rgb: [110, 90, 0], size: 2, name: 'Quest NPCs', words: ['quest NPC spot', 'quest NPC spots'] },
  merchant: { layer: 3, rgb: [0, 110, 0], size: 1, name: 'Merchants', words: ['merchant spot', 'merchant spots'] },
  // THE SERVICES ARE ON BUTTON 1, away from the crowd: a town's merchants and trainers fill button 3 (owner, 2026-12-27: "i did get a
  // whole lot more names when i turned on layer 3"). Few, and what people look for on their own, so one size up too.
  banker: { layer: 1, rgb: [90, 90, 90], size: 2, shape: COIN, shares: true, name: 'Bankers', words: ['banker spot', 'banker spots'] },
  // Off until asked for, as on the Zone map. Not every one is confirmed in this game (parcelVendors.ts), and its label says so.
  parcel: { layer: 1, rgb: [0, 100, 150], size: 2, shape: ENVELOPE, shares: true, off: true, name: 'Parcel vendors', title: 'Parcels and Auction House', words: ['parcel vendor spot', 'parcel vendor spots'] },
  construct: { layer: 1, rgb: [140, 75, 0], size: 2, shape: CUBE, name: CONSTRUCT, title: 'Trades two motes or fragments for one of the next tier. Only where a /loc is known.', words: ['Constructed Potential', 'Constructed Potentials'] },
  guildmaster: { ...TRAINER, name: 'Guildmasters', words: ['guildmaster spot', 'guildmaster spots'] },
  guard: { layer: 3, rgb: [70, 90, 140], size: 1, name: 'Guards', fine: true, off: true, words: ['guard spot', 'guard spots'] },
  townsfolk: { layer: 3, rgb: [120, 80, 130], size: 1, name: 'Townsfolk and others', title: 'No shop, quest or loot known. Some may be mobs.', fine: true, off: true, words: ['townsfolk spot', 'townsfolk spots'] },
  // On button 1, the least crowded, so picks can be seen with every mob and every NPC off.
  pick: { layer: 1, rgb: [195, 0, 120], size: 3, shape: TRIANGLE, name: 'Your picks', title: 'Single mobs, NPCs and quests you add by name', words: ['pick', 'picks'] }
}

/** A map this long or longer gives a symbol its full share. */
const LONG = 4500

/**
 * How far a symbol reaches from its middle, in map units. Lines are drawn in map units, so ONE SIZE HAS TO DO FOR EVERY ZOOM: a share
 * that shows with the whole zone in view (1.2% of the longer side) filled the window in New Sebilis Expedition (1,551 long) zoomed in
 * to one room (owner, 2026-12-27: "way too big"). People zoom in on a small zone and look at a large one whole, so the share grows
 * with the length up to LONG. A label can be read at any zoom, so a symbol too small to see costs little.
 *
 * `gap` is how far apart the marks stand (packLabels.ts): a symbol takes less than half of it, but never under a third of its share,
 * 3 units (a doorway is about 10) or over 200.
 */
export function symbolReach(b: MapBounds, gap = Infinity): number {
  const long = Math.max(b.maxX - b.minX, b.maxY - b.minY)
  const share = 0.012 * long * Math.min(1, long / LONG)
  return Math.min(200, Math.max(3, 0.004 * long, Math.min(share, 0.4 * gap)))
}

export const MARKER_KINDS = Object.keys(PACK_STYLES) as MarkerKind[]
export const DEFAULT_KINDS: readonly MarkerKind[] = MARKER_KINDS.filter((k) => PACK_STYLES[k].off !== true)
export const isMarkerKind = (k: unknown): k is MarkerKind => typeof k === 'string' && (MARKER_KINDS as string[]).includes(k)

/** The zone's succor point, or null when the wiki states none. */
export function succorMarker(zone: ZoneShort): MapMarker | null {
  const p = succorPointOf(zone)
  if (p === undefined) return null
  return { kind: 'succor', ...succorSpot(p), ...(p.loc[2] === undefined ? {} : { z: p.loc[2] }), label: 'Succor' }
}

/** The zone's voidling at the best /loc known (your log, the wiki, the shipped seed), or null when none has one. */
export function voidlingMarker(spot: VoidlingSpot | undefined): MapMarker | null {
  if (spot?.loc === undefined) return null
  const [ns, ew, z] = spot.loc
  return { kind: 'voidling', ...mapFromLoc({ ns, ew, z }), label: spot.raids.length === 1 ? `Voidling: ${spot.raids[0]}` : 'Voidling' }
}

/** The zone's Constructed Potential, where a /loc was taken beside it (townServices.ts). */
export const constructMarkers = (zone: ZoneShort): MapMarker[] =>
  (CONSTRUCT_SPOTS[zone] ?? []).map((loc) => ({ kind: 'construct', ...mapFromLoc(loc), label: `${CONSTRUCT} (motes)` }))

/** One spot a zone's ports land on, with the ports that do. */
export interface PortLanding {
  marker: MapMarker
  ports: ZonePort[]
}

const VIA_WORD = { druid: 'Druid', wizard: 'Wizard', item: 'Item' } as const
export const PORT_KIND = { druid: 'druidPort', wizard: 'wizardPort', item: 'itemPort' } as const satisfies Record<ZonePort['via'], MarkerKind>

/** Landings this close are one place: two of South Ro's druid spells state it 3 units apart. No two others are within 200. */
const SAME_LANDING = 10

/** Where the zone's ports land, one per spot: "Druid port", "Druid / Wizard port". A port that states no spot is left out,
 *  and with `bounds` one outside the zone's drawing. */
export function portLandings(ports: readonly ZonePort[], zone: ZoneShort, bounds?: MapBounds): PortLanding[] {
  const by: ZonePort[][] = []
  for (const p of ports) {
    if (p.zone !== zone || p.at === undefined || (bounds !== undefined && !onMap(p.at, bounds))) continue
    const { x, y } = p.at
    const near = by.find(([{ at }]) => at !== undefined && Math.hypot(at.x - x, at.y - y) <= SAME_LANDING)
    if (near === undefined) by.push([p])
    else near.push(p)
  }
  return by.flatMap((here) => {
    const at = here[0].at
    if (at === undefined) return []
    const vias = (['druid', 'wizard', 'item'] as const).filter((v) => here.some((p) => p.via === v))
    const [kind, ...also] = vias.map((v) => PORT_KIND[v])
    return [{ marker: { kind, ...(also.length === 0 ? {} : { also }), ...at, label: `${vias.map((v) => VIA_WORD[v]).join(' / ')} port` }, ports: here }]
  })
}

// ---- the pack request and its answer (maps:generatePack) -------------------------------------------

/** One zone's marks, as the renderer sends them. */
export interface PackZone {
  zone: ZoneShort
  markers: MapMarker[]
}

/** What the window asks for. */
export interface PackRequest {
  zones: PackZone[]
  /** the kinds the player has on in all zones */
  kinds: MarkerKind[]
  /** what Towns and single zones have apart from that; absent for nothing */
  levels?: PackLevels
  /** draw the symbols of the kinds that have one */
  symbols: boolean
  /** which of the two sets to write; absent for the light one */
  look?: MapLook
  /** a short stamp of the marks (`packKey`), kept with the pack, so the app can tell when it knows other marks */
  key: string
}

/** Every reason a pack is not written, for the player's words (`packWords.ts`). */
export type PackRefusal =
  | 'bad-request'
  | 'busy'
  | 'no-maps-folder'
  | 'no-game-maps'
  | 'foreign-folder'
  | 'no-permission'
  | 'write-failed'

export type PackCounts = Record<MarkerKind, number>

export type PackResult =
  | {
      ok: true
      /** the folder's name in the game's map list, and its full path */
      name: string
      dir: string
      /** an earlier pack was there and was replaced */
      again: boolean
      zones: number
      /** marks written, by kind */
      counts: PackCounts
      /** marks left out: outside the zone's drawing, or in a zone the game has no map for */
      offMap: number
      noMap: number
      /** files in the folder the player changed (or put there), left as they are */
      kept: string[]
      /** files that could not be written */
      failed: string[]
      /** zones whose default map was empty just now, so their earlier files stay */
      emptyBase: string[]
    }
  | { ok: false; reason: PackRefusal; dir?: string }

/** What the last finished run wrote, as the pack's own mark file keeps it. */
export interface PackMade {
  /** epoch ms */
  at: number
  kinds: MarkerKind[]
  levels?: PackLevels
  symbols: boolean
  /** absent on a pack from before these were kept */
  key?: string
  /** the stamp of the game's own maps it was made from */
  base?: string
  zones?: number
  counts?: PackCounts
  /** on disk */
  bytes?: number
  /** files the player changed, left as they are */
  kept?: string[]
}

/** The pack on disk now: none, ours (`made` absent when a run was cut short), somebody else's folder, one whose mark another program
 *  holds, or no maps folder. */
export interface PackStatus {
  state: 'none' | 'ours' | 'foreign' | 'locked' | 'no-maps'
  name: string
  dir: string
  made?: PackMade
  /** how many zone lines the game's own maps label on buttons 1 to 3, by zone; one with none is not here */
  zoneLines: Readonly<Record<ZoneShort, number>>
  /** the game's own maps now: their stamp, and their size, which a pack is close to */
  base: string
  baseBytes: number
  /** a run is writing a pack now, this one or the other */
  running: boolean
}

/** The two sets on disk, each a folder of its own: the light one and the one for the game's dark map window. */
export type PackStatuses = Readonly<Record<MapLook, PackStatus>>

export const noCounts = (): PackCounts => Object.fromEntries(MARKER_KINDS.map((k) => [k, 0])) as PackCounts
