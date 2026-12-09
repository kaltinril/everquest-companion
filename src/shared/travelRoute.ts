// travelRoute.ts — ONE LANDING READ AS A ROUTE: "Port to Toxxulia Forest (Wizard L19/28/37, Druid
// L17/25/32) → walk to Erudin → translocator to Erud's Crossing".
//
// Owner, 2026-12-08, reading the Closest port row `[WIZ 19 28 37] [DRU 17 25 32] lands in Toxxulia
// Forest, then on foot and by translocator via Erudin to Erud's Crossing`: *"can we make this better,
// and somehow put it on the quests page or something when you hover over a zone name?"*. The chips did
// not say what they were. They are the CASTER LEVELS of the port spells that land there, one per spell
// (solo and group alike), read off each spell's class line (`main/zonePorts.ts`, `* Wizard - Level 19`).
// So the line names the class and marks the numbers as levels, and the walk after landing is one arrow
// per seam with the seam's own kind: walk, translocator (the dock NPC) or portal.
//
// WHO CAN TAKE IT. A port spell needs its class; the character runs a combination of classes
// (`classCombo`), so a Wizard or Druid in it casts its own ports, and a character with neither needs a
// caster. An item port needs the item, which the player holds or does not. The ranking puts what the
// player can take by himself first, then what needs a caster, then items he does not hold; within each
// the search's own order (nearest first) stands. With nothing known about the character the order is the
// search's, unchanged.
//
// Pure, shared by the Maps tab's Closest port row and the Quests tab's zone hover card
// (features/maps/TravelRoutes.tsx): one wording, one ranking.

import type { ClassAbbr } from './classCombo'
import type { ExitKind, Landing, RouteStep, ZonePort } from './zoneTravel'

/** What the app knows of the character the route is for. */
export interface RouteReach {
  /** the classes this character runs (`resolvedClasses`); empty when unknown */
  classes: readonly ClassAbbr[]
  /** does the player hold this item (by its page title); absent when nothing is known */
  owned?: (item: string) => boolean
}

/** How the player gets onto a landing's port. */
export type RouteNeed = 'self' | 'held' | 'caster' | 'item' | 'unknown'

export interface RankedLanding {
  landing: Landing
  need: RouteNeed
  /** the item ports the player holds, in table order */
  heldItems: ZonePort[]
}

/** "Wizard L19/28/37": one class's casts into a zone, cheapest first; null when it has none. */
export function casterText(cls: 'Wizard' | 'Druid', ports: readonly ZonePort[]): string | null {
  if (ports.length === 0) return null
  return `${cls} L${ports.map((p) => (p.level === undefined ? '?' : String(p.level))).join('/')}`
}

/** One cast in words, for a hover: "Tox Gate (Wizard level 19, group)". */
export function castTitle(cls: 'Wizard' | 'Druid', p: ZonePort): string {
  return `${p.spell} (${cls} level ${p.level === undefined ? '?' : String(p.level)}${p.group ? ', group' : ', self'})`
}

/** The words for crossing one seam after landing. */
export function seamWord(kind: ExitKind): string {
  return kind === 'translocator' ? 'translocator to' : kind === 'portal' ? 'portal to' : 'walk to'
}

/** The walk after landing as "walk to Erudin → translocator to Erud's Crossing"; '' when it lands here. */
export function walkChain(path: readonly RouteStep[]): string {
  return path.map((s) => `${seamWord(s.kind)} ${s.name}`).join(' → ')
}

/** The ways onto the port, in words: "Wizard L19/28/37, Druid L17/25/32, item: 10 Dose Potion of the Bone Field". */
export function portMeans(landing: Landing): string {
  const parts = [casterText('Wizard', landing.wizard), casterText('Druid', landing.druid)].filter((s): s is string => s !== null)
  const items = landing.items.map((p) => p.item ?? p.spell)
  if (items.length > 0) parts.push(`${items.length === 1 ? 'item' : 'items'}: ${items.join(', ')}`)
  return parts.join(', ')
}

/** The whole row as one line: "Port to Toxxulia Forest (Wizard L19/28/37) → walk to Erudin → ...". */
export function routeLine(landing: Landing): string {
  const means = portMeans(landing)
  const head = `Port to ${landing.zoneName}${means === '' ? '' : ` (${means})`}`
  const walk = walkChain(landing.path)
  return walk === '' ? head : `${head} → ${walk}`
}

/** How the player gets onto this landing's port, by what the app knows of him. */
export function routeNeed(landing: Landing, reach: RouteReach): { need: RouteNeed; heldItems: ZonePort[] } {
  const heldItems = reach.owned === undefined ? [] : landing.items.filter((p) => reach.owned?.(p.item ?? p.spell) === true)
  const casts = landing.wizard.length > 0 || landing.druid.length > 0
  if (reach.classes.length === 0 && reach.owned === undefined) return { need: 'unknown', heldItems }
  const self = (landing.wizard.length > 0 && reach.classes.includes('WIZ')) || (landing.druid.length > 0 && reach.classes.includes('DRU'))
  if (self) return { need: 'self', heldItems }
  if (heldItems.length > 0) return { need: 'held', heldItems }
  return { need: casts ? 'caster' : 'item', heldItems }
}

/** The order of the needs: what the player takes alone first. */
const NEED_RANK: Record<RouteNeed, number> = { self: 0, held: 0, unknown: 1, caster: 1, item: 2 }

/** The landings best first for this character; the search's nearest-first order breaks ties (stable sort). */
export function rankLandings(landings: readonly Landing[], reach: RouteReach): RankedLanding[] {
  return landings
    .map((landing) => ({ landing, ...routeNeed(landing, reach) }))
    .sort((a, b) => NEED_RANK[a.need] - NEED_RANK[b.need])
}

/** The short mark a row wears for its need; null when nothing is known or nothing needs saying. */
export function needLabel(r: RankedLanding): string | null {
  if (r.need === 'self') return 'you cast it'
  if (r.need === 'held') return 'you hold it'
  if (r.need === 'caster') {
    const who = [r.landing.wizard.length > 0 ? 'Wizard' : null, r.landing.druid.length > 0 ? 'Druid' : null].filter((s) => s !== null)
    return `needs a ${who.join(' or ')}`
  }
  if (r.need === 'item') return 'needs the item'
  return null
}
