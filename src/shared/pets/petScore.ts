// pets/petScore.ts: how the Pets tab scores gear FOR A PET. Not the player's role weights (owner,
// 2026-12-04: the mockup scored with them and Damage picked a Rubicite Breastplate, "how does that
// help damage?"). Every weight is in PET_WEIGHTS below.
//
// Damage, from the Pet Guide ("Pet Damage Calculation", Oct 13 2026): a hit is the pet's fist
// damage x (1 + rank/10) plus the weapon's ratio x 28 (one hand) or x 42.5 (two hand). Every
// weapon hit carries the fist part, the off hand's too: the owner's Frenzied Spirit X with Fangol
// +10 tops out at 231 = bonus 11 + 2 x (40 fist + 70.4 weapon), so the fist rides on the weapon
// hit (MEASURED.md "Pet melee"). The off hand swings only with a one-hand weapon in it beside a
// one-hand main hand (the log: ~30,000 swings of pets holding Fangol, not one fist swing), and
// then `dw` times per main-hand swing, each a full hit (measured with two Wu fists: off-hand top
// 173 = 11 + 2 x (40 + 41), 16 off-hand swings per 28 main-hand ones). Every pet also cleaves:
// `ctx.cleave` (0.25, petFacts `petCleave`) more main-hand hits per main-hand swing, at its target,
// with any weapon; the off hand never joins (the owner's log, 2026-12-05, MEASURED.md "Pet melee":
// one cleave about every 4 rounds, a cleave hit the size of a main-hand hit). So the main hand
// counts 1.25 times and a big main hand gains on a pair (owner, 2026-12-05, on counting it: "if we
// know true numbers sure"). Delay is fixed per pet, so only haste speeds it up, cleave included,
// and worn haste does not add up: the highest counts.
// A weapon worn in Hands (Celestial Fists) swings in an empty hand, the pet's too (Malkil, 2026-12-18;
// `petHands`, planner/handsWeapon.ts): with the main hand empty it is the main hand's weapon, with the
// off hand empty beside a one-hander the off hand's. Not measured on a pet: the tester's word.
// Backstab (a pet with Rogue in its pair, the water pet): its top is 8 x its fist, or 8 x the
// main-hand weapon's Backstab when that is higher (Pet Guide "Backstab Damage"; petFacts
// `petBackstab`). The bare pet's own backstab is in every set alike, so only a weapon's Backstab
// above the fist adds: 8 x the excess, `ctx.backstab.perSwing` times per main-hand swing.
// STR, ATK and DEX add a little through the damage roll. Armor adds damage only through those
// stats; AC, HP, STA, AGI, resists and CHA add none. INT, WIS, mana and mana regen add no melee
// damage, so no score counts them, a casting pet's included (owner, 2026-12-05, on Talisman of
// Kejaar Kerrath +10 scoring 6% more pet damage from 12 mana regen: "nah that's silly"). The
// Frenzied Spirit does cast (Ice Spear, Envenomed Breath in the owner's log), but how much more
// it casts with more mana is not measured, so a mana weight would be a guess. The score is damage
// per main-hand round over the bare pet's, so an item that adds no damage scores 0 and the plan
// never takes it in Damage mode.
//
// A weapon's PROC (Malkil's list, 2026-12-22: "Claw of the Spiritual Elder (with Conflag exalt) for
// maximum dps"): `Placed.proc`, its direct damage, times `ctx.proc` a swing (petProcPick.ts picks it; only
// the Best in slot sheet sets it). Haste brings more swings, so more procs; STR, ATK and DEX add none.
//
// Tank: AC, HP, STA, AGI and resists, added up (the guide: "favor STA/AGI" for a pet that tanks;
// pets get HP from STA since the 2026-10-22 patch), plus `hold` per point of the main hand's weapon hit:
// a tank keeps the mob by hitting it (Malkil's list: "Rod of Annihilation + Shield for maximum tanking").
//
// Balanced (the same list: "Dagas for an in-between from shield vs dps"): the tank points plus
// `balancedDamage` a point of damage. There STR, ATK and DEX count on a fixed round (`balancedPctUnit`),
// so every item outside the hands is worth the same whatever is in them.

import type { EquipSlot } from '../planner/types'
import type { GearRow, GearStatKey, GearStats } from '../planner/gear'
import { gearHandedness, isRangedWeapon } from '../planner/roleWeights'
import { gearRatio } from '../planner/gearScale'
import { effectiveHands, type EffectiveHand } from '../planner/handsWeapon'
import { PET_BACKSTAB_TOP_X } from './petFacts'

/**
 * THE PET WEIGHTS: the one place the Pets tab's scores come from.
 * - `oneHand` / `twoHand`: the guide's weapon type modifiers, damage per point of ratio.
 * - `damagePct`: percent more damage per point of the stat. Estimates (no pet measure exists),
 *   small on purpose so a weapon or haste always outweighs a stat item. Set 2026-12-24 from the only
 *   pet parses known (Malkil's list): at the first guess (0.1, 0.15, 0.05) Ragebringer's 40 STR and 40
 *   ATK beat the monk weapons on the epic pet, and at these every pair on the list leads. Only stats that feed the
 *   melee hit: no INT, WIS, mana or mana regen (the header says why).
 * - `tank`: points per point of the stat. AC counts most; STA gives HP, AGI avoidance.
 * - `hold` / `balancedDamage`: chosen so the community's tank and in-between pairs lead (Malkil's list,
 *   2026-12-22), not measured: no log says how a pet's damage holds a mob.
 */
export const PET_WEIGHTS = {
  oneHand: 28,
  twoHand: 42.5,
  damagePct: { STR: 0.03, ATTACK: 0.03, DEX: 0.01 } as Partial<Record<GearStatKey, number>>,
  tank: {
    AC: 4, HP: 1, STA: 1.5, AGI: 1, HP_REGEN: 5,
    SV_FIRE: 0.5, SV_COLD: 0.5, SV_MAGIC: 0.5, SV_DISEASE: 0.5, SV_POISON: 0.5, SV_ALL: 2.5
  } as Partial<Record<GearStatKey, number>>,
  hold: 8,
  balancedDamage: 0.25
} as const

export type PetMode = 'tank' | 'damage' | 'balanced'

/** What the score needs to know about the pet (several pets: their averages, `petScoreContext`). */
export interface PetScoreContext {
  /** fist damage after motes */
  baseHit: number
  /** off-hand swings per main-hand swing, 0..1 */
  dw: number
  /** cleave swings at the target per main-hand swing, each a main-hand hit (petFacts `petCleave`) */
  cleave: number
  /** set only when a picked pet backstabs (Rogue in its pair): backstabs per main-hand swing over every picked pet, and the backstabbers' fist */
  backstab?: { perSwing: number; fist: number }
  /** a weapon's procs that land per swing of its hand (petFacts `petProcPerSwing`); absent: procs are not scored */
  proc?: number
}

/** One item placed in one pet slot. */
export interface Placed {
  slot: EquipSlot
  row: GearRow
  /** the direct damage of the proc it fires in this hand */
  proc?: number
}

const sumWeighted = (stats: GearStats, w: Partial<Record<GearStatKey, number>>): number => {
  let s = 0
  for (const k of Object.keys(w) as GearStatKey[]) s += (stats[k] ?? 0) * (w[k] ?? 0)
  return s
}

/** The percent more damage an item's STR, ATK and DEX add. */
export const damagePercent = (row: GearRow): number => sumWeighted(row.stats, PET_WEIGHTS.damagePct)

/** A melee weapon's ratio, or 0 for a ranged weapon or a non-weapon. */
export function meleeRatio(row: GearRow): number {
  if (isRangedWeapon(row.skill)) return 0
  return gearRatio(row.stats) ?? 0
}

export function isTwoHand(row: GearRow): boolean {
  return gearHandedness(row.skill) === '2h'
}

/**
 * A main-hand round's melee before stats and haste: the main-hand hit (the fist, plus its weapon's
 * ratio part) with its cleave share, plus, when both hands hold one-hand weapons, `dw` off-hand
 * hits, each a FULL hit (fist + ratio x 28). The fist part counted on the off hand is the bare pet's
 * own damage, which the score used to drop: two Wu's Fist of Mastery +10 then scored below Fangol
 * +10 alone (the owner, 2026-12-05: "wouldn't giving my 2 wu fists be better??"). A cleave swings
 * the main hand only, so it does not multiply the off-hand hits.
 */
export function roundHit(set: readonly Placed[], ctx: PetScoreContext): number {
  const hands = petHands(set)
  const main = hands.primary.row
  const r = main !== undefined ? meleeRatio(main) : 0
  const two = main !== undefined && isTwoHand(main)
  const mainHit = ctx.baseHit + r * (two ? PET_WEIGHTS.twoHand : PET_WEIGHTS.oneHand)
  const off = hands.secondary.row
  const offR = off !== undefined && !isTwoHand(off) ? meleeRatio(off) : 0
  const offHits = offR > 0 && r > 0 ? ctx.dw * (ctx.baseHit + offR * PET_WEIGHTS.oneHand) : 0
  return mainHit * (1 + ctx.cleave) + offHits + backstabGain(main, ctx)
}

/**
 * EACH HAND'S EFFECTIVE WEAPON IN A PET SET (Malkil, 2026-12-18: Celestial Fists in Hands swing in an empty
 * hand, "This also applies to pets if they can equip them"): `handsWeapon.effectiveHands` over the set's
 * Primary, Secondary and Hands. The Pets tab's words read the same answer.
 */
export function petHands(set: readonly Placed[]): { primary: EffectiveHand<GearRow>; secondary: EffectiveHand<GearRow> } {
  const at = (slot: EquipSlot): GearRow | undefined => set.find((p) => p.slot === slot)?.row
  return effectiveHands({ primary: at('PRIMARY'), secondary: at('SECONDARY'), hands: at('HANDS') })
}

/** What the main-hand weapon's Backstab adds to a round: only the part above the pet's own (its fist). */
function backstabGain(main: GearRow | undefined, ctx: PetScoreContext): number {
  const bs = main?.stats.BACKSTAB
  if (ctx.backstab === undefined || bs === undefined || bs <= ctx.backstab.fist) return 0
  return ctx.backstab.perSwing * PET_BACKSTAB_TOP_X * (bs - ctx.backstab.fist)
}

/** The bare pet's main-hand round: its fist and the fist's cleave share, the zero every set is scored over. */
export function bareRound(ctx: PetScoreContext): number {
  return ctx.baseHit * (1 + ctx.cleave)
}

/** A main-hand round's proc damage: the main hand's, and the off hand's times its swings when both hands swing. */
export function roundProcs(set: readonly Placed[], ctx: PetScoreContext): number {
  if (ctx.proc === undefined) return 0
  const main = set.find((p) => p.slot === 'PRIMARY')
  if (main === undefined || meleeRatio(main.row) === 0) return 0
  const off = set.find((p) => p.slot === 'SECONDARY')
  const offSwings = off !== undefined && !isTwoHand(main.row) && !isTwoHand(off.row) && meleeRatio(off.row) > 0 ? ctx.dw : 0
  return ctx.proc * ((main.proc ?? 0) + offSwings * (off?.proc ?? 0))
}

/** What the hands do in one main-hand round before stats and haste: the hits, and the procs no stat raises. */
export interface Round {
  hits: number
  procs: number
}

export const roundOf = (set: readonly Placed[], ctx: PetScoreContext): Round => ({ hits: roundHit(set, ctx), procs: roundProcs(set, ctx) })

/** Damage per main-hand round over the bare pet: the round's hits raised by the set's STR, ATK and DEX percent, its procs, and its highest haste over both. */
export function damageOf(round: Round, pct: number, haste: number, ctx: PetScoreContext): number {
  return (round.hits * (1 + pct / 100) + round.procs) * (1 + haste / 100) - bareRound(ctx)
}

/** Damage per main-hand round the set adds over the bare pet. */
export function damageValue(set: readonly Placed[], ctx: PetScoreContext): number {
  let pct = 0
  let haste = 0
  for (const p of set) {
    pct += damagePercent(p.row)
    haste = Math.max(haste, p.row.stats.HASTE ?? 0)
  }
  return damageOf(roundOf(set, ctx), pct, haste, ctx)
}

/** The tank points a main-hand weapon's hit is worth for keeping the mob. None for a two-hander: it closes the shield's hand. */
const holdPoints = (row: GearRow): number => (isTwoHand(row) ? 0 : PET_WEIGHTS.hold * meleeRatio(row) * PET_WEIGHTS.oneHand)

export function tankValue(set: readonly Placed[]): number {
  let s = 0
  for (const p of set) s += sumWeighted(p.row.stats, PET_WEIGHTS.tank) + (p.slot === 'PRIMARY' ? holdPoints(p.row) : 0)
  return s
}

/** Balanced points one percent of STR, ATK and DEX is worth: that share of a fixed round, four bare hits. */
export const balancedPctUnit = (ctx: PetScoreContext): number => (PET_WEIGHTS.balancedDamage * 4 * ctx.baseHit) / 100

/** Balanced points of a set with these hands' round, percent, haste and tank points. */
export function balancedOf(round: Round, sum: { pct: number; haste: number; tank: number }, ctx: PetScoreContext): number {
  return sum.tank + PET_WEIGHTS.balancedDamage * damageOf(round, 0, sum.haste, ctx) + balancedPctUnit(ctx) * sum.pct
}

function balancedValue(set: readonly Placed[], ctx: PetScoreContext): number {
  const pct = set.reduce((s, p) => s + damagePercent(p.row), 0)
  const haste = set.reduce((h, p) => Math.max(h, p.row.stats.HASTE ?? 0), 0)
  return balancedOf(roundOf(set, ctx), { pct, haste, tank: tankValue(set) }, ctx)
}

export function setValue(set: readonly Placed[], mode: PetMode, ctx: PetScoreContext): number {
  if (mode === 'balanced') return balancedValue(set, ctx)
  return mode === 'tank' ? tankValue(set) : damageValue(set, ctx)
}

/** What an item adds outside the hands before haste, the part of a set's score that is plain addition: percent in Damage, points in the others. */
export function besideWorth(row: GearRow, mode: PetMode, ctx: PetScoreContext): number {
  if (mode === 'damage') return damagePercent(row)
  const tank = sumWeighted(row.stats, PET_WEIGHTS.tank)
  return mode === 'tank' ? tank : tank + balancedPctUnit(ctx) * damagePercent(row)
}

/** One item alone in its first slot: the storage table's Tank and Damage columns. */
export function itemValue(row: GearRow, mode: PetMode, ctx: PetScoreContext): number {
  const slot: EquipSlot = row.slots.includes('PRIMARY') ? 'PRIMARY' : row.slots[0]
  return setValue([{ slot, row }], mode, ctx)
}
