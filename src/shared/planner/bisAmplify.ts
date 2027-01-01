// planner/bisAmplify.ts: THE BEST AMPLIFICATION EXALTATION FOR AN ITEM ON THE BEST IN SLOT SHEET (Malkil, 2027-01-01: *"add
// Amplification Exaltations to each item in the Best in Slot tab. For most items, the Amplification Exaltation that the item
// creates at +11 will be its BiS, but for some items, especially weapons, it might be different"*; requirements/bis-sheet.md).
//
// The item is read at +11 with each exaltation it can take (`scaleGearRow`, itemUpgrade.ts "THE DONOR") and scored in its
// cell by the sheet's own score (`cellScore`, damage first where the board ranks damage first), beside the sheet's other
// picks. Its own exaltation stands unless another scores higher.
//
// WHAT A DONOR ADDS IN DAMAGE IS SET BY THE HOST'S DELAY: 10% of the donor's +10 DMG / its delay x the host's delay
// (MEASURED.md, "The Amplification slot at +11"; 16 game windows). So the best weapon donor is the one with the best ratio, not the
// biggest DMG: Windstriker's adds 9 to Windstriker and 3 to Wind Saber, as many as Wind Saber's own.
//
// IT CHANGES NO SCORE AND NO TOTAL, like every exaltation from another item (owner, 2026-12-28): it is advice on the card.
//
// WHICH EXALTATIONS: an item the sheet may use (`bisAdmits`: era, class, deity, Owned only, Obtainable, excluded), that can
// reach +11, shares a slot, and leaves a class of the player's (planner/rules.ts). One item may be named for two cells: no
// rule against it is known, and its Lore flag does not count (a window shows two Windstriker exaltations in one bow).
//
// PURE, relative value imports (the shared/planner house rule).

import { CLASS_ABBRS, type ClassAbbr } from '../classCombo'
import { amplifiedShare, donorClassFit, isAmmoOnly, scaleDamage, type ItemUpgradeState } from '../itemUpgrade'
import { bisAdmits, cellScore, damageFirst, type BisCell, type BisPick, type BisPlan } from './bisSheet'
import { GEAR_STAT_KEYS, type GearRow } from './gear'
import { normalizeClasses } from './normalize'
import { scaleGearRow } from './gearScale'
import { isHandsWeapon } from './handsWeapon'
import { racesClash, slotFits } from './rules'
import { equipSlotOf, type EquipSlot } from './types'
import { withoutWorn } from './wornEffect'

const AMPLIFIED: ItemUpgradeState = { full: 11, fraction: 0, amplified: true }

/** Less than this in score is not worth another item: the card shows one decimal. */
const LEAST_GAIN = 0.05

/** The best exaltation for one item in one cell. */
export interface BestAmplification {
  /** the item at +0 and the item whose exaltation it is, for the words; `donor` absent = the item's own is best */
  host: GearRow
  donor?: GearRow
  /** the item's score in the cell with it, less the score with its own (0 for its own) */
  gain: number
  /** the weapon ratio the cell ranks by first, with its own and with this one, when that is what decided */
  ratio?: { own: number; best: number }
}

/** Asks for the best exaltation of `pick`'s item in `cell`; undefined where none can go or none counts (Ammo, an item that cannot be upgraded). */
export type Amplifier = (cell: BisCell, pick: Pick<BisPick, 'row' | 'wornElsewhere'>) => BestAmplification | undefined

interface Reading {
  prio: number
  score: number
  dmg: number
}

/** What an exaltation adds, one number a stat; its DMG as the ratio it adds on any host's delay. */
interface Shares {
  row: GearRow
  adds: number[]
  /** all of `adds` together: a donor that covers another has more */
  sum: number
  /** its classes, a bit each; 0 = the page states none */
  classes: number
  anyRace: boolean
}

const TEN: ItemUpgradeState = { full: 10, fraction: 0 }
/** The stats an exaltation can add to, DMG apart. */
const ADDED = GEAR_STAT_KEYS.filter((k) => k !== 'DMG' && amplifiedShare(k, 1000, AMPLIFIED) !== 0)

/** Worked out once a row: the rows at +0 stay the same for the window. */
const SHARES = new WeakMap<GearRow, Shares>()

function sharesOf(row: GearRow): Shares {
  const known = SHARES.get(row)
  if (known !== undefined) return known
  const { DMG = 0, DELAY = 0 } = row.stats
  const grows = row.penaltiesGrow === true
  const adds = [DMG > 0 && DELAY > 0 ? scaleDamage(DMG, TEN) / DELAY : 0, ...ADDED.map((k) => amplifiedShare(k, row.stats[k] ?? 0, AMPLIFIED, grows))]
  const classes = normalizeClasses([...row.classes]).reduce((bits, c) => bits | (1 << CLASS_ABBRS.indexOf(c)), 0)
  const made: Shares = { row, adds, sum: adds.reduce((t, v) => t + v, 0), classes, anyRace: row.races.length === 0 || row.races.includes('ALL') }
  SHARES.set(row, made)
  return made
}

/** Does `a` give at least as much of everything, more in all, and fit every item `b` fits? Then `b` is never the best. */
function covers(a: Shares, b: Shares): boolean {
  if (!a.anyRace || a.sum <= b.sum) return false
  if (a.classes !== 0 && (b.classes === 0 || (b.classes & ~a.classes) !== 0)) return false
  return a.adds.every((v, i) => v >= b.adds[i])
}

/** A slot's donors without those another covers: the few worth scoring, so a sheet's cards cost little. Biggest first, so what covers a donor comes before it. */
function worthScoring(donors: Shares[]): GearRow[] {
  const kept: Shares[] = []
  for (const s of donors.sort((a, b) => b.sum - a.sum)) if (!kept.some((k) => covers(k, s))) kept.push(s)
  return kept.map((s) => s.row)
}

/**
 * Every item whose exaltation the sheet may suggest, by the slots it fits. What the sheet may use is what it offered an Any
 * slot, which takes every item it admits; an item there by a lock alone is asked again, because a lock is for its own cell.
 */
function donorsBySlot(base: ReadonlyMap<string, GearRow>, { opts, candidates }: BisPlan): Map<EquipSlot, GearRow[]> {
  const all = new Map<EquipSlot, Shares[]>()
  const locked = new Set(Object.values(opts.locked ?? {}))
  for (const { key } of candidates.lists[candidates.order.indexOf('ANY1')]) {
    const row = base.get(key)
    if (row === undefined || row.notUpgradeable === true || (locked.has(key) && !bisAdmits(row, opts))) continue
    const shares = sharesOf(row)
    for (const slot of new Set(row.slots)) {
      const at = all.get(slot)
      if (at === undefined) all.set(slot, [shares])
      else at.push(shares)
    }
  }
  return new Map([...all].map(([slot, at]) => [slot, worthScoring(at)]))
}

/** The donors that fit this item in this cell: a shared slot, a shared race, and a class of the player's left. */
function fitting(host: GearRow, cell: BisCell['cell'], donors: ReadonlyMap<EquipSlot, readonly GearRow[]>, classes: readonly ClassAbbr[]): GearRow[] {
  const at = equipSlotOf(cell)
  const near = new Set(host.slots.flatMap((s) => donors.get(s) ?? []))
  return [...near].filter((d) => d.key !== host.key && slotFits(d.slots, host.slots, at) && !racesClash(d.races, host.races) && donorClassFit(host.classes, d.classes, classes).fit !== 'none')
}

interface Index {
  base: Map<string, GearRow>
  donors: Map<EquipSlot, GearRow[]>
}

function indexOf(rows: readonly GearRow[], plan: BisPlan): Index {
  const base = new Map(rows.map((r) => [r.key, r]))
  return { base, donors: donorsBySlot(base, plan) }
}

/** Is `a` the better reading? Damage first where the cell ranks by it, then the score. */
const beats = (a: Reading, b: Reading): boolean => a.prio > b.prio || (a.prio === b.prio && a.score > b.score + 1e-6)

/** An item at +0 read at +11 with an exaltation (none given: its own), as its cell scores it. */
type Read = (donor?: GearRow) => Reading

function readerIn(copy: GearRow, cell: BisCell, opts: BisPlan['opts']): Read {
  return (donor) => {
    const row = scaleGearRow(copy, AMPLIFIED, donor)
    return { prio: damageFirst(row, cell.cell, opts), score: cellScore(row, cell.cell, cell, opts).score, dmg: row.stats.DMG ?? 0 }
  }
}

/** The best of `donors` by the score, `before` between two that tie; `least` is the DMG the item must keep. */
function bestOf(donors: readonly GearRow[], read: Read, least: number, before: (a: GearRow, b: GearRow) => boolean): { donor: GearRow; at: Reading } | undefined {
  let best: { donor: GearRow; at: Reading } | undefined
  for (const donor of donors) {
    const at = read(donor)
    if (at.dmg < least) continue
    if (best === undefined || beats(at, best.at) || (!beats(best.at, at) && before(donor, best.donor))) best = { donor, at }
  }
  return best
}

/** The best donor against the item's own exaltation, which stands on a tie or for less than the card can show. */
function verdict(host: GearRow, own: Reading, best: { donor: GearRow; at: Reading } | undefined): BestAmplification {
  if (best === undefined || !beats(best.at, own)) return { host, gain: 0 }
  const gain = best.at.score - own.score
  if (best.at.prio > own.prio) return { host, donor: best.donor, gain, ratio: { own: own.prio, best: best.at.prio } }
  return gain < LEAST_GAIN ? { host, gain: 0 } : { host, donor: best.donor, gain }
}

/**
 * The sheet's amplifier: `rows` are the items at +0 (the sheet's own are at the slider), `plan` the search the sheet was
 * read from, `swings` whether an empty hand swings the weapon in Hands. Each answer is worked out once, when it is asked for.
 */
export function amplifierFor(rows: readonly GearRow[], plan: BisPlan, swings: boolean): Amplifier {
  const { opts } = plan
  let index: Index | undefined
  const said = new Map<string, BestAmplification | undefined>()

  const work: Amplifier = (cell, pick) => {
    index ??= indexOf(rows, plan)
    const host = index.base.get(pick.row.key)
    if (host === undefined || cell.cell === 'AMMO' || host.notUpgradeable === true) return undefined
    if (isAmmoOnly(host.slots)) return { host, gain: 0 }
    // The sheet's copy at +0: its worn effect as the card reads it (emptied, or given by another pick).
    const copy: GearRow = { ...(pick.wornElsewhere === true ? withoutWorn(pick.row) : pick.row), stats: host.stats }
    const read = readerIn(copy, cell, opts)
    const own = read()
    // A Hands weapon an empty hand swings: its damage counts there and not in this cell's score, so none that lowers it.
    const least = swings && cell.cell === 'HANDS' && isHandsWeapon(host) ? own.dmg : 0
    return verdict(host, own, bestOf(fitting(host, cell.cell, index.donors, opts.classes), read, least, (a, b) => closer(a, b, host, opts)))
  }

  return (cell, pick) => {
    const key = `${cell.cell} ${pick.row.key}`
    if (!said.has(key)) said.set(key, work(cell, pick))
    return said.get(key)
  }
}

/** Of two that score the same: the one that keeps the item's classes, then one the character holds, then by name. */
function closer(a: GearRow, b: GearRow, host: GearRow, opts: BisPlan['opts']): boolean {
  const narrows = (d: GearRow): number => Number(donorClassFit(host.classes, d.classes, opts.classes).fit === 'narrows')
  const free = (d: GearRow): number => Number((opts.held?.get(d.key) ?? 0) <= 0)
  return (narrows(a) - narrows(b) || free(a) - free(b) || a.name.localeCompare(b.name)) < 0
}
