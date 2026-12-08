// shared/factionWays.ts — the Faction Planner's WAYS list (Malkil's idea, owner-approved 2026-12-07): every quest and
// every mob that raises one faction, on one list, fewest repeats to max first. Pure; the Factions tab's opened row
// draws it (FactionWaysList.tsx) and each line opens the planner page (FactionPlannerPage.tsx).
//
// THE INPUTS are what the tab already reads, never a second reading: the quests that raise the faction
// (factionQuests.ts `FactionWork.raise`, after the tab's quest filters) and its kills (shared/factionKills.ts
// `factionKillRows`, one row per mob name, after the tab's kill filters).
//
//   per       a quest: the page's stated change for THIS faction on its receipt (else the row's `amount`);
//             a mob: the low end of the page's stated gain (`gainRank`), the same number the Kills table ranks by
//   repeats   ceil(points to max / per): the points are the live standing to the faction's own cap (the export's
//             PointsToMax, corrected by the log), never a hard 2000. Unknown when the page states no amount.
//   once      a quest that does not repeat: it raises the faction once, so it has no repeat count
//   also      every other faction the turn-in or the kill moves, gains then losses, as the page states them
//
// THE ORDER: the fewest repeats first; then the one-time quests, the biggest raise first; then what states no
// amount; ties by name.

import { factionSquash } from './quests/questMarks'
import type { SortValue } from './tableSort'

/** One faction a quest's receipt names (factionQuests.ts `ReceiptHit`). */
export interface WayQuestHit {
  name: string
  key: string
  up: boolean
  amount?: number
}

/** A quest that raises the faction, as the Factions tab projects it (factionQuests.ts `FactionQuestRef`). */
export interface WayQuestIn {
  name: string
  page: string
  giver?: string
  startZone?: string
  amount?: number
  repeatable?: true
  hits: readonly WayQuestHit[]
}

/** A mob whose kill raises the faction (shared/factionKills.ts `FactionKill`). */
export interface WayKillIn {
  mob: string
  page: string
  zone?: string
  /** "+5", "+5..+10", "+?" */
  gain: string
  /** the low end of the stated gain; -1 when the page states none */
  gainRank: number
  sides: readonly { faction: string; key: string; words: string; tone: 'gain' | 'loss' | 'mute'; span?: { lo: number; hi: number } }[]
}

/** One other faction a way moves. */
export interface WayAlso {
  faction: string
  key: string
  up: boolean
  /** "+5", "−1", "−30..−10", "+?" when the page states no amount */
  words: string
  /** a loss the player does not feel (Ignored, not in the export, at the floor): drawn dim */
  mute?: true
}

export interface FactionWay {
  kind: 'quest' | 'mob'
  name: string
  page: string
  /** who and where: "Niola Impholder, Southern Felwithe" for a quest, the zone for a mob; '' when unknown */
  where: string
  /** the change per turn-in or kill used for the count; absent when the page states none */
  per?: number
  /** the change in words: "+5", "+5..+10", "+?" */
  perWords: string
  /** turn-ins or kills to max; absent when `per` is, or for a one-time quest */
  repeats?: number
  /** a quest that does not repeat */
  once?: true
  also: WayAlso[]
}

const signed = (n: number): string => (n > 0 ? `+${String(n)}` : n < 0 ? `−${String(-n)}` : '0')

/** Turn-ins (or kills) from `toMax` points short of the cap at `per` each; 0 at max; undefined when `per` is unknown. */
export function repeatsToMax(toMax: number, per: number | undefined): number | undefined {
  if (per === undefined || per <= 0) return undefined
  return toMax <= 0 ? 0 : Math.ceil(toMax / per)
}

/** The quest's hit on the faction being raised (matched past spelling). */
function selfHit(q: WayQuestIn, faction: string): WayQuestHit | undefined {
  const sq = factionSquash(faction)
  return q.hits.find((h) => h.up && factionSquash(h.name) === sq)
}

function questWay(q: WayQuestIn, faction: string, toMax: number): FactionWay {
  const self = selfHit(q, faction)
  const per = self?.amount ?? q.amount
  const once = q.repeatable !== true
  const repeats = once ? undefined : repeatsToMax(toMax, per)
  return {
    kind: 'quest',
    name: q.name,
    page: q.page,
    where: [q.giver, q.startZone].filter((w): w is string => w !== undefined && w !== '').join(', '),
    ...(per === undefined ? {} : { per }),
    perWords: per === undefined ? '+' : signed(per),
    ...(repeats === undefined ? {} : { repeats }),
    ...(once ? { once: true as const } : {}),
    also: q.hits
      .filter((h) => h !== self)
      .map((h) => ({ faction: h.name, key: h.key, up: h.up, words: h.amount === undefined ? (h.up ? '+?' : '−?') : signed(h.amount) }))
  }
}

function killWay(k: WayKillIn, toMax: number): FactionWay {
  const per = k.gainRank > 0 ? k.gainRank : undefined
  const repeats = repeatsToMax(toMax, per)
  return {
    kind: 'mob',
    name: k.mob,
    page: k.page,
    where: k.zone ?? '',
    ...(per === undefined ? {} : { per }),
    perWords: k.gain,
    ...(repeats === undefined ? {} : { repeats }),
    also: k.sides.map((s) => ({ faction: s.faction, key: s.key, up: s.tone === 'gain', words: s.words, ...(s.tone === 'mute' ? { mute: true as const } : {}) }))
  }
}

/** Where a way sorts: 0 a repeat count, 1 a one-time quest, 2 no stated amount. */
function band(w: FactionWay): number {
  if (w.repeats !== undefined) return 0
  return w.once === true && w.per !== undefined ? 1 : 2
}

/** The order: fewest repeats, then the biggest one-time raise, then the rest; ties by name. */
export function byFewestRepeats(a: FactionWay, b: FactionWay): number {
  const ba = band(a)
  const bb = band(b)
  if (ba !== bb) return ba - bb
  if (ba === 0 && a.repeats !== b.repeats) return (a.repeats ?? 0) - (b.repeats ?? 0)
  if (ba === 1 && a.per !== b.per) return (b.per ?? 0) - (a.per ?? 0)
  return a.name.localeCompare(b.name)
}

/** Every quest and mob that raises `faction`, `toMax` points short of its cap, fewest repeats first. */
export function factionWays(x: { faction: string; toMax: number; quests: readonly WayQuestIn[]; kills: readonly WayKillIn[] }): FactionWay[] {
  return [...x.quests.map((q) => questWay(q, x.faction, x.toMax)), ...x.kills.map((k) => killWay(k, x.toMax))].sort(byFewestRepeats)
}

/** "412", "412 kills", "once", "?" */
export function repeatsWords(w: FactionWay): string {
  if (w.once === true) return 'once'
  if (w.repeats === undefined) return '?'
  const n = w.repeats.toLocaleString('en-US')
  return w.kind === 'mob' ? `${n} kill${w.repeats === 1 ? '' : 's'}` : n
}

/** The Ways table's columns; with no header clicked it keeps `factionWays`' own order (fewest repeats first). */
export type WayColumn = 'way' | 'per' | 'repeats' | 'also'

/** A way's value under a column: an unknown change or repeat count sorts last either way. */
export function waySortValue(w: FactionWay, col: WayColumn): SortValue {
  if (col === 'way') return w.name
  if (col === 'per') return w.per ?? null
  if (col === 'repeats') return w.repeats ?? null
  return w.also.length
}
