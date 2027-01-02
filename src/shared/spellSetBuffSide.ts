// spellSetBuffSide.ts - THE BUFF AND PET SIDES OF A SUGGESTED SPELL SET (fork #13).
//
// The owner (2026-11-30), on Spells > Loadout next to Spells > Spell sets: "to me loadout and spell
// set should be combined into 1 no? loadout barely has anything different, so just incorporate
// things from loadout that are missing into the new Spell sets". The Loadout tab is gone; what it
// had that the suggested set did not is here, in the suggestion's own terms:
//
//   * THE PET SIDE (owner, 2026-11-15: "move all pet buffs to a pet chip/tab"). A `Pet` or `Summoned
//     Pet` target buff sits in the pet's slots, so it is solved apart and contests only pet buffs. The
//     pet's summon, which the Pet set lists first, is no buff and is not in this solve (spellPetSummon.ts).
//   * THE GROUP (Garrett, 2026-09-26: buff stacking that "take[s] into account group members"). The
//     pool is your buffs plus what each group-mate can put on you (`partyCandidates`); your gems are
//     the kept buffs you cast, and what a group-mate keeps up on you is listed by caster after them.
//   * HOW SURE THE STACKING IS: the solver's tally of verdicts read from the player's own spell file,
//     and whether the search was exhaustive (`LoadoutSet.certainty`, `read`, `provenOptimal`).
//   * LEFT OUT, AND WHY: every buff that lost its slot, what beat it and what that cost.
//   * THE TOTALS ("From your buffs", owner 2026-09-10): what the shown gems and the group's buffs add
//     up to, read at each spell's rank, or at least the Simulate upgrade rank when that is set.
//
// Only a spell the Spell sets reference lists is one of YOUR gems (an outgrown rung never is), and a
// situational buff (invis, levitate, vision, breath) never takes a gem. A group-mate's buff is not
// on your reference, so it is held only to the situational rule.
//
// THE BUFF SET IS WHAT YOU PUT UP AND KEEP (owner, 2026-12-01, on the WAR/MNK/SHM set at 50: "these
// suggestions are showing buffs are that are not as long lived and are more like combat buffs to
// me"; "form of the bear is also sort of, useless bedcause it only gives 1 hp or whatever"). Three
// rules, Buffs only (the Pet set and the shared candidate pool are untouched), each buff it drops
// listed under "left out" with its reason:
//
//   * SHORT: a buff lasting under `BUFF_KEEP_MINUTES` (20) when cast at the level asked
//     (`durationMsAt`: the client's formula, else the page) is a fight's buff. The Combat set
//     already holds a haste and a regen gem (`spellCombatRoles.ts`). Basis, every class's buff
//     candidates at 50 on the owner's spell file: nothing lasts between 16 minutes (Chloroplast,
//     Swift Like the Wind; Alacrity 11, damage shields 15) and 27 (the Endure line, Boon of the
//     Clear Mind); the stat, AC, HP and resist lines run 36 to 72. Below level 10 the standard long
//     buff (formula 3, `level * 30` ticks) itself runs under 30 minutes, so the floor there is two
//     minutes a level (two-thirds of it): a level-4 Holy Armor's 12 minutes stays a buff.
//   * A SMALL ILLUSION: an illusion takes your form and only one stands at a time, so its stats must
//     be worth a buff on their own: `ILLUSION_MIN_WORTH` (40). Basis, every illusion candidate at
//     any level: the riders score 10 to 32 (Form of the Bear: WIS +5 and 1 HP a tick, 24; the
//     Enchanter's elemental and race illusions), the spells whose purpose is the stats 46 to 300
//     (the wolf forms, Lich, Call of Bones). No value floor for every buff could do it: Agility (22)
//     and the resist buffs (20) score below Form of the Bear and the owner keeps them.
//   * FRAGILE (fork #64): a buff the first attack or cast ends (Scale of Wolf, Spirit of Scale). Casting the
//     next buff of the set would already end it.
//
// THE PERMANENT SET (fork #15, TrukkD 2026-12-02: "a new Suggested Set called "Permanent Buffs" ...
// all the permanent buffs that are usually cast only after a death. Spells like the Damage Shields,
// Attribute buffs (Yaulp, Rage, etc.) Procs (Instrument of Nife, divine might, etc.) Haste (Valor of
// Marr)"; "they are recommended over other non permanent buffs that should be applied in a 14 spell
// slot quick buff blast"). In EQ Legends 62 self buffs last until death or a zone (the page reads
// `Permanent`; the client's formula 50 or 51). The Buffs and Permanent sets are ONE solve: the kept
// set is what stands on you, so a timed buff never takes a gem a permanent one blocks, nor the other
// way round. The kept set is then split: a permanent buff is a Permanent gem, never a Buffs gem, so
// Buffs spends its 14 gems on the timed buffs. Each set's left-out list is its own buffs; each set's
// totals are its own gems (the group's share sits with Buffs).
//
// MOTES ONLY FOR A GAIN (owner, 2027-01-01): with "Mote up higher spells", a buff that needs motes and gives no more than what
// it displaces is taken out before the solve (`withoutGain`, spellMoteGain.ts) and listed under "left out" with why. It stays in
// `pool`, so the player can still pick it by hand.
//
// A ROGUE'S POISONS TAKE NO GEM (fork #64, `noGemReason` in procBuffs.ts). They stack with every buff, so they are solved
// apart, by `poisonSlot` alone, and come back as `onWeapon`: the Permanent set names them beside its gems. They count in
// neither the gems nor the stacking tally, and they have no stats to total.
//
// Pure: no React, no Electron. Tests: tests/spellSetBuffSide.test.mts.

import type { ClassAbbr } from './classCombo'
import type { UnlockSpell } from './levelUnlocks'
import {
  DEFAULT_STAT_WEIGHTS,
  buffTotals,
  buffWeights,
  buildLoadout,
  loadoutCandidates,
  type BuffTotals,
  type LoadoutCandidate,
  type LoadoutCertainty,
  type LoadoutRejection,
  type LoadoutRules,
  type StatWeights
} from './spellLoadout'
import { SELF_CASTER, keepByCaster, partyCandidates, type PartyMember } from './spellParty'
import { withoutGain, type MoteReach } from './spellMoteGain'
import { isPoison } from './procBuffs'
import { isUtilityBuff } from './spellLineRef'
import { durationMsAt } from './spellMetrics'
import { lowestGain } from './spellRankLevel'
import { spellStatText, type SpellStatGrant, type SpellStatKey } from './spellStats'
import type { StackSpellView } from './spellStack'
import type { SeenConflicts } from './buffConflictsSeen'
import { buffBeats, hintsByNewer, seenRank, withRank, type PickContext, type UpgradeHint } from './spellSetRankHints'
import type { SuggestedGem } from './spellSetSuggest'

/** One group-mate's share of what is kept up on you, in their own gems. */
export interface GroupGems {
  caster: string
  gems: SuggestedGem[]
}

/** A buff that lost its slot; with a group, who could have cast it. */
export interface SuggestedLeftOut extends LoadoutRejection {
  casters?: string[]
  /**
   * Why it is not a Buff gem though nothing beat it ("short: 11 min", "illusion, small: WIS +5, HP
   * regen +1", "same DEX as Mortal Deftness"); `beatenBy` is then empty. Absent on a buff that lost a stacking contest.
   */
  reason?: string
  /** it needs motes and gives no more than what it would displace (`withoutGain`) */
  noGain?: true
}

/** What the buff and pet sets carry beside their gems. */
export interface SuggestedBuffSide {
  /** `exact`, `mixed` or `flagged`: how many verdicts came from the player's own spell file. */
  certainty: LoadoutCertainty
  read: { exact: number; total: number }
  /** False when a group of conflicting buffs was too large to search exhaustively. */
  provenOptimal: boolean
  /** What each group-mate keeps up on you, after your own gems. Empty with no group. */
  group: GroupGems[]
  left: SuggestedLeftOut[]
  /** The shown gems and the group's buffs, added up. */
  totals: BuffTotals
}

export interface BuffSideQuery extends PickContext {
  /** `self` is the Buffs set (timed buffs), `permanent` the Permanent set: one solve, split (see the header). */
  side: 'self' | 'pet' | 'permanent'
  views?: ReadonlyMap<string, StackSpellView>
  /** The group-mates (`readParty`); absent or empty for a solo player. The Pet side does not read it. */
  party?: readonly PartyMember[]
  /** Simulate upgrade: the totals read every buff at least at this rank. The picks do not move. */
  simulate?: number
  /** The player's own conflict map (buffConflictsSeen.ts): pairs the logs show blocking, for the set and the left-out list. */
  seen?: SeenConflicts
  /** The spells the player keeps out of this set (`spellSetOverrides.ts excludedFor`): not yours to cast here; a group-mate may. */
  excluded?: (name: string) => boolean
  mote?: MoteReach
}

/** The buff side's gems (best first, untrimmed) and the rest, with totals once the gems are trimmed. */
export interface BuffSideResult {
  gems: SuggestedGem[]
  /** The poisons to have on the weapon: Permanent's, and no gem. Empty on the other sides. */
  onWeapon: SuggestedGem[]
  /** The totals of these gems and the group's buffs, less any in `blocked` (a player's pick does not stack with them). */
  totalsFor: (shown: readonly string[], blocked?: ReadonlySet<string>) => BuffTotals
  side: Omit<SuggestedBuffSide, 'totals'>
  /** Every buff of this side the app can read, by name: what a player's pick is judged by (`spellSetOverrides.ts`). */
  pool: ReadonlyMap<string, LoadoutCandidate>
  /** Your gems of the other half of the solve: Permanent's for Buffs, Buffs' for Permanent. Empty on Pet. */
  otherHalf: SuggestedGem[]
  /** The rules the solve read its pairs by. */
  rules: LoadoutRules
}

/** A Buff gem lasts at least this many minutes when cast at the level asked (level 10 and up; see the header). */
export const BUFF_KEEP_MINUTES = 20

/** The shortest a Buff gem may last when cast at `level`, in ms: 20 minutes, two minutes a level below 10. */
export function buffKeepFloorMs(level: number): number {
  return Math.min(BUFF_KEEP_MINUTES, 2 * Math.max(1, level)) * 60_000
}

/** What an illusion's stats must be worth (`scoreGrants` under the default weights) to take a Buff gem. */
export const ILLUSION_MIN_WORTH = 40

/** The client's illusion effect (SPA 58). */
const SPA_ILLUSION = 58

/** An illusion: the page's flag, or an illusion slot in the client's row. */
function isIllusion(c: LoadoutCandidate, s: UnlockSpell | undefined): boolean {
  return s?.illusion === true || (c.view?.effects.some((e) => e[0] === SPA_ILLUSION) ?? false)
}

/** "11", "16", "2.5": minutes to one decimal, a trailing .0 dropped. */
function minutesText(ms: number): string {
  return String(Math.round(ms / 6000) / 10)
}

/**
 * Whether a buff lasts until death or a zone when cast at `level`: the client's duration formula
 * where a spell file answered (50 and 51 are permanent; a finite formula is not), else the page's
 * `Permanent`. A Rogue's poison always does.
 */
export function isPermanentBuff(c: LoadoutCandidate, s: UnlockSpell | undefined, level: number): boolean {
  if (isPoison(c.name)) return true
  const client = c.view === undefined ? undefined : { formula: c.view.buffDurationFormula, value: c.view.buffDuration }
  const ms = durationMsAt(client, s?.durationMs, level)
  if (ms !== undefined) return ms === Number.POSITIVE_INFINITY
  return s?.permanent === true
}

/** Why a buff may not be a Buff gem though nothing beats it, or undefined when it may (see the header). */
function notKeptUp(c: LoadoutCandidate, s: UnlockSpell | undefined, level: number): string | undefined {
  const client = c.view === undefined ? undefined : { formula: c.view.buffDurationFormula, value: c.view.buffDuration }
  const ms = durationMsAt(client, s?.durationMs, level)
  if (ms !== undefined && ms < buffKeepFloorMs(level)) return `short: ${minutesText(ms)} min`
  if (s?.fragile === true) return 'breaks when you attack or cast'
  if (isIllusion(c, s) && c.score < ILLUSION_MIN_WORTH) return `illusion, small: ${buffWhy(c.grants)}`
  return undefined
}

/**
 * Your buffs that give these classes nothing (owner, 2026-12-27: "Charisma is useless"): no candidates, so they are
 * named with the left-out buffs and the reason, never dropped in silence.
 */
function noUse(at: { spells: readonly UnlockSpell[]; classes: readonly ClassAbbr[]; level: number }, q: BuffSideQuery, scored: readonly LoadoutCandidate[]): SuggestedLeftOut[] {
  // Only the stats the classes' table leaves out are scored here, so with none left out nothing is read again.
  const own = buffWeights(at.classes)
  const unused = Object.fromEntries(Object.entries(DEFAULT_STAT_WEIGHTS).filter(([key]) => own[key as SpellStatKey] === 0)) as StatWeights
  if (q.side === 'pet' || Object.keys(unused).length === 0) return []
  const have = new Set(scored.map((c) => c.name))
  const every = pool({ ...at, weights: unused }, { ...q, party: [] })
  return every.cands
    .filter((c) => !have.has(c.name) && admits(c, q, every.casters))
    .map((c) => ({ name: c.name, score: 0, beatenBy: '', loses: [], certainty: 'exact' as const, reason: `no use to your classes: ${buffWhy(c.grants)}` }))
}

/** The admitted candidates the Buff set may keep, and the rest with their reasons (the Pet set keeps them all). */
function keptUp(
  cands: readonly LoadoutCandidate[],
  at: { spells: readonly UnlockSpell[]; level: number; side: BuffSideQuery['side'] }
): { standing: LoadoutCandidate[]; dropped: SuggestedLeftOut[] } {
  if (at.side === 'pet') return { standing: [...cands], dropped: [] }
  const byName = new Map(at.spells.map((s) => [s.name, s] as const))
  const standing: LoadoutCandidate[] = []
  const dropped: SuggestedLeftOut[] = []
  for (const c of cands) {
    const reason = notKeptUp(c, byName.get(c.name), at.level)
    if (reason === undefined) standing.push(c)
    else dropped.push({ name: c.name, score: c.score, beatenBy: '', loses: [], certainty: 'exact', reason })
  }
  return { standing, dropped }
}

/** At most three of a buff's grants, in words, each once: "STR +20, AC +15, HP +100". */
export function buffWhy(grants: readonly SpellStatGrant[]): string {
  return [...new Set(grants.map(spellStatText))].slice(0, 3).join(', ')
}

/** The pool for one side, read at `tierOf` (base when absent), and who in the group casts each. */
function pool(
  at: { spells: readonly UnlockSpell[]; classes: readonly ClassAbbr[]; level: number; /** in place of the side's own table */ weights?: StatWeights },
  q: BuffSideQuery,
  tierOf?: (name: string) => number
): { cands: LoadoutCandidate[]; casters: ReadonlyMap<string, readonly string[]> } {
  const { spells, classes, level } = at
  const party = q.side === 'pet' ? [] : (q.party ?? [])
  const query = { level, views: q.views, ...(tierOf === undefined ? {} : { tierOf }) }
  const onPet = q.side === 'pet'
  // Your buffs are worth what your classes get from them (`buffWeights`); a pet's are worth the table as it is.
  const weights = at.weights ?? (onPet ? DEFAULT_STAT_WEIGHTS : buffWeights(classes))
  const p = partyCandidates(spells, classes, party, { weights, query, excluded: q.excluded })
  return { cands: p.candidates.filter((c) => (c.pet === true) === onPet), casters: p.casters }
}

/** The buffs that need motes and give no more than what they displace, each with why (`withoutGain`). */
function notWorthMotes(
  at: { spells: readonly UnlockSpell[]; classes: readonly ClassAbbr[]; level: number },
  q: BuffSideQuery,
  rules: LoadoutRules,
  { cands, casters }: { cands: readonly LoadoutCandidate[]; casters: ReadonlyMap<string, readonly string[]> }
): Map<string, string> {
  const { mote } = q
  if (mote === undefined) return new Map()
  const atRank = new Map<number, ReadonlyMap<string, LoadoutCandidate>>()
  const poolAt = (rank: number): ReadonlyMap<string, LoadoutCandidate> => {
    const held = atRank.get(rank) ?? new Map(pool(at, q, () => rank).cands.map((c) => [c.name, c] as const))
    atRank.set(rank, held)
    return held
  }
  const standing = (these: readonly LoadoutCandidate[], rows: PickContext['rows']): LoadoutCandidate[] =>
    keptUp(these.filter((c) => admits(c, { ...q, rows }, casters) && !isPoison(c.name)), { ...at, side: q.side }).standing
  return withoutGain({
    needs: mote.needs,
    standing: (out) => standing(cands, out.size === 0 ? q.rows : mote.less(out).rows),
    back: (name, out) => {
      const rows = mote.back(name, out)
      return standing(cands.filter((c) => rows.has(c.name)), rows)
    },
    rankOf: (name) => seenRank(q.ranks, name),
    readAt: (c, rank) => poolAt(rank).get(c.name) ?? c,
    rules
  })
}

/** Whether a candidate may stand in the set: yours from the reference, a group-mate's if not situational. */
function admits(c: LoadoutCandidate, q: BuffSideQuery, casters: ReadonlyMap<string, readonly string[]>): boolean {
  const mine = (casters.get(c.name)?.[0] ?? SELF_CASTER) === SELF_CASTER
  if (!mine) return !isUtilityBuff(c)
  const row = q.rows.get(c.name)
  return row !== undefined && row.utility !== true
}

/** One kept buff as a gem: its line, its seen rank where that moved its value, its hint. */
function gemOf(
  c: LoadoutCandidate,
  q: BuffSideQuery,
  at: { rank: number; upgrade?: UpgradeHint; also: readonly string[] }
): SuggestedGem {
  const line = q.rows.get(c.name)?.line
  const gain = lowestGain(c.at)
  return {
    name: c.name,
    ...(c.iconId === undefined ? {} : { iconId: c.iconId }),
    level: gain.gainedAt,
    ...(gain.loweredAt === undefined ? {} : { loweredAt: gain.loweredAt }),
    ...(line === undefined ? {} : { line }),
    classes: c.at.map((p) => p.cls),
    ...(at.rank > 0 ? { rank: at.rank } : {}),
    ...(at.upgrade === undefined ? {} : { upgrade: at.upgrade }),
    ...(c.enemy === true ? { enemy: true as const } : {}),
    ...(at.also.length > 0 ? { alsoBy: [...at.also] } : {}),
    why: withRank(buffWhy(c.grants), at.rank)
  }
}

/**
 * The buff (or pet) side of a suggested set: the solver's kept set, your gems first, the group's after,
 * with the stacking tally, the left-out list and a totals reader.
 */
export function suggestBuffSide(
  spells: readonly UnlockSpell[],
  classes: readonly ClassAbbr[],
  level: number,
  asked: BuffSideQuery
): BuffSideResult {
  const tierOf = (name: string): number => seenRank(asked.ranks, name)
  const at = { spells, classes, level }
  const { cands: all, casters } = pool(at, asked, tierOf)
  const rules: LoadoutRules = { worn: level, cast: level, seen: asked.seen }
  const wasted = notWorthMotes(at, asked, rules, { cands: all, casters })
  // Read on without them: the older spells of their lines are listed again.
  const q: BuffSideQuery = wasted.size === 0 ? asked : { ...asked, ...asked.mote?.less(new Set(wasted.keys())) }
  // A rank is named only where it moved the value: a percent stat (haste) has no measured rate.
  const base = q.ranks === null ? null : new Map(pool(at, q).cands.map((c) => [c.name, c.score] as const))
  const hints = hintsByNewer(buffBeats(all, q))
  const admitted = all.filter((c) => admits(c, q, casters))
  const kept = keptUp(admitted.filter((c) => !isPoison(c.name)), { spells, level, side: q.side })
  const standing = kept.standing
  const noGain = all.flatMap((c): SuggestedLeftOut[] => {
    const reason = wasted.get(c.name)
    return reason === undefined ? [] : [{ name: c.name, score: c.score, beatenBy: '', loses: [], certainty: 'exact', reason, noGain: true }]
  })
  const dropped = [...noGain, ...kept.dropped, ...noUse(at, q, all)]
  const set = buildLoadout(standing, rules)
  const poisons = buildLoadout(admitted.filter((c) => isPoison(c.name)), rules)
  const party = q.side === 'pet' ? [] : (q.party ?? [])
  const groups = keepByCaster([...set.keep, ...poisons.keep], casters, party)
  // Buffs and Permanent are one solve, split here (see the header); the Pet set is not split.
  const byName = new Map(spells.map((s) => [s.name, s] as const))
  const permanent = (name: string, c?: LoadoutCandidate): boolean => {
    const cand = c ?? all.find((x) => x.name === name)
    return cand !== undefined && isPermanentBuff(cand, byName.get(name), level)
  }
  const ours = (name: string, c?: LoadoutCandidate): boolean =>
    q.side === 'pet' || permanent(name, c) === (q.side === 'permanent')
  const toGem = (c: LoadoutCandidate, caster: string): SuggestedGem => {
    const rank = base !== null && base.get(c.name) !== c.score ? tierOf(c.name) : 0
    const also = (casters.get(c.name) ?? []).filter((n) => n !== caster && n !== SELF_CASTER)
    return gemOf(c, q, { rank, upgrade: hints.get(c.name), also })
  }
  const own = groups.find((g) => g.caster === SELF_CASTER)?.rows ?? []
  const mine = own.filter((c) => ours(c.name, c) && !isPoison(c.name))
  // A group-mate's buffs on you sit with Buffs: a permanent buff is Self, so no one else casts it.
  const others = q.side === 'permanent' ? [] : groups.filter((g) => g.caster !== SELF_CASTER)
  // Simulate upgrade moves the totals only: the picks stay what the ranks the log saw give.
  const sim = q.simulate ?? 0
  const lifted =
    sim > 0 ? new Map(pool(at, q, (n) => Math.max(tierOf(n), sim)).cands.map((c) => [c.name, c] as const)) : null
  const read = (c: LoadoutCandidate): LoadoutCandidate => lifted?.get(c.name) ?? c
  const groupRows = others.flatMap((g) => g.rows)
  return {
    gems: mine.map((c) => toGem(c, SELF_CASTER)),
    onWeapon: own.filter((c) => ours(c.name, c) && isPoison(c.name)).map((c) => toGem(c, SELF_CASTER)),
    totalsFor: (shown, blocked) => {
      const keep = new Set(shown)
      // The solve's gems, then any the player picked over one (a name the solve did not keep).
      const solved = new Set(mine.map((c) => c.name))
      const rows = [...mine, ...all.filter((c) => !solved.has(c.name))].filter((c) => keep.has(c.name))
      return buffTotals([...rows, ...groupRows].filter((c) => blocked?.has(c.name) !== true).map(read))
    },
    pool: new Map(all.map((c) => [c.name, c] as const)),
    otherHalf: own.filter((c) => !ours(c.name, c) && !isPoison(c.name)).map((c) => toGem(c, SELF_CASTER)),
    rules,
    side: {
      certainty: set.certainty,
      read: set.read,
      provenOptimal: set.provenOptimal,
      group: others.map((g) => ({ caster: g.caster, gems: g.rows.map((c) => toGem(c, g.caster)) })),
      left: [...set.rejected, ...poisons.rejected, ...dropped].filter((r) => ours(r.name)).map((r) => (party.length === 0 ? r : { ...r, casters: [...(casters.get(r.name) ?? [])] }))
    }
  }
}

/**
 * Whether these classes have a permanent buff of their own at this level (not a pet's, not
 * situational): the Permanent chip shows when so. `views` are the client's rows the split reads
 * (the query's): with them the chip and the Buffs / Permanent split use the same rule
 * (isPermanentBuff), so a buff the client file makes permanent and the page gives a finite time
 * (Illusion: Dark Elf) is never left out of Buffs with no Permanent chip to find it under (review
 * 2026-12-03). Without them, the page's word.
 */
export function hasPermanentBuffs(
  spells: readonly UnlockSpell[],
  classes: readonly ClassAbbr[],
  level: number,
  views?: ReadonlyMap<string, StackSpellView>
): boolean {
  if (classes.length === 0) return false
  const byName = new Map(spells.map((s) => [s.name, s] as const))
  return loadoutCandidates(spells, classes, buffWeights(classes), { level, views }).some(
    (c) => c.pet !== true && !isUtilityBuff(c) && isPermanentBuff(c, byName.get(c.name), level)
  )
}

/** Whether these classes have a buff that lands on a pet at this level (the Pet chip also counts a summon: `hasPetSpells`). */
export function hasPetBuffs(spells: readonly UnlockSpell[], classes: readonly ClassAbbr[], level: number): boolean {
  if (classes.length === 0) return false
  return loadoutCandidates(spells, classes, DEFAULT_STAT_WEIGHTS, { level }).some((c) => c.pet === true)
}
