// pets/petBisText.ts: what the Pet Den's Best in slot cards say: the numbers the pets' score reads
// from an item (petScore.ts PET_WEIGHTS), on the card and in the hover's table.

import type { GearRow, GearStatKey } from '../../../../shared/planner/gear'
import type { EquipSlot } from '../../../../shared/planner/types'
import { diffText } from '../gear/bisText'
import { isHandsWeapon } from '../../../../shared/planner/handsWeapon'
import type { PetCandidate } from '../../../../shared/pets/petPlan'
import { isTwoHand, meleeRatio, type PetMode, type PetScoreContext } from '../../../../shared/pets/petScore'

/** One number the score reads. */
export interface PetStat {
  key: string
  label: string
  n: number
}

type Plain = readonly (readonly [GearStatKey, string])[]
const DAMAGE: Plain = [['STR', 'STR'], ['ATTACK', 'ATK'], ['DEX', 'DEX']]
const TANK: Plain = [['AC', 'AC'], ['HP', 'HP'], ['STA', 'STA'], ['AGI', 'AGI'], ['HP_REGEN', 'HP regen']]
const PLAIN: Readonly<Record<PetMode, Plain>> = { damage: DAMAGE, tank: TANK, balanced: [...TANK, ...DAMAGE] }
const SAVES: readonly GearStatKey[] = ['SV_FIRE', 'SV_COLD', 'SV_MAGIC', 'SV_DISEASE', 'SV_POISON']

/** The ratio line's words for a weapon worn in Hands: it swings only in a hand left empty (handsWeapon.ts). */
export const HANDS_RATIO_LABEL = '1H ratio, in an empty hand'

/** The hover line under a weapon worn in Hands (Malkil, 2026-12-18): why a set may leave a hand empty. */
export const HANDS_WEAPON_WORDS = 'Worn in Hands, it swings in each hand the set leaves empty, the pet\'s main hand and its off hand beside a one-hander, with its own DMG and delay.'

/** The weapon part: the ratio where the item swings, and Backstab for pets that backstab. */
function weaponStats(row: GearRow, slot: EquipSlot, ctx: PetScoreContext): PetStat[] {
  const fists = slot === 'HANDS' && isHandsWeapon(row)
  const swings = slot === 'PRIMARY' || slot === 'SECONDARY' || fists
  const backstab = slot === 'PRIMARY' && ctx.backstab !== undefined ? (row.stats.BACKSTAB ?? 0) : 0
  return [
    { key: 'RATIO', label: fists ? HANDS_RATIO_LABEL : isTwoHand(row) ? '2H ratio' : '1H ratio', n: swings ? meleeRatio(row) : 0 },
    { key: 'HASTE', label: 'Haste', n: row.stats.HASTE ?? 0 },
    { key: 'BACKSTAB', label: 'Backstab', n: backstab }
  ]
}

/** The numbers the score reads from an item in this wear slot, the ones it lacks left out. */
export function petStats(row: GearRow, slot: EquipSlot, mode: PetMode, ctx: PetScoreContext): PetStat[] {
  const plain = PLAIN[mode].map(([k, label]) => ({ key: k, label, n: row.stats[k] ?? 0 }))
  const saves = SAVES.reduce((s, k) => s + (row.stats[k] ?? 0), 0) + SAVES.length * (row.stats.SV_ALL ?? 0)
  // Tank reads only the main hand's ratio (petScore.ts `hold`); no haste, no backstab.
  const weapon = mode === 'tank' ? (slot === 'PRIMARY' ? weaponStats(row, slot, ctx).filter((s) => s.key === 'RATIO') : []) : weaponStats(row, slot, ctx)
  const resists = mode === 'damage' ? [] : [{ key: 'RESISTS', label: 'Resists, all five', n: saves }]
  const all = [...weapon, ...plain, ...resists]
  return all.filter((s) => s.n !== 0)
}

export function petStatText(s: PetStat): string {
  if (s.key === 'RATIO') return s.n.toFixed(2)
  if (s.key === 'HASTE') return `${String(Math.round(s.n))}%`
  return `${s.n > 0 ? '+' : ''}${String(Math.round(s.n))}`
}

/** The hover's table: every number either item has, the change and who holds more. Ratios of different hands stand on their own lines. */
export function petStatPairs(best: readonly PetStat[], worn: readonly PetStat[]): { chip: string; label: string; best: string; worn: string; diff: string; ahead: 'best' | 'worn' | 'same' }[] {
  const idOf = (s: PetStat): string => `${s.key}:${s.label}`
  const byId = new Map(worn.map((s) => [idOf(s), s]))
  const ids = new Set(best.map(idOf))
  const rows = [...best.map((b) => ({ s: b, b, w: byId.get(idOf(b)) })), ...worn.filter((w) => !ids.has(idOf(w))).map((w) => ({ s: w, b: undefined, w }))]
  return rows.map(({ s, b, w }) => {
    const gap = (b?.n ?? 0) - (w?.n ?? 0)
    return { chip: idOf(s), label: s.label, best: b ? petStatText(b) : '-', worn: w ? petStatText(w) : '-', diff: diffText(gap, s.key === 'RATIO' ? { places: 2 } : { unit: s.key === 'HASTE' ? '%' : '' }), ahead: Math.abs(gap) < 0.005 ? 'same' : gap > 0 ? 'best' : 'worn' }
  })
}

/** The proc a weapon is scored with, and where it comes from; undefined where it has none or the mode counts none. */
export function procWords(item: { row: GearRow; handProcs?: PetCandidate['handProcs'] }, slot: EquipSlot, mode: PetMode): string | undefined {
  const p = mode === 'tank' ? undefined : item.handProcs?.[slot]
  if (p === undefined) return undefined
  const from = p.donor === item.row.name ? 'its own proc' : `${p.donor} (Exaltation)`
  return `Proc: ${p.effect}, ${String(Math.round(p.damage))} damage (${from})`
}
