// spellMoteGain.ts - NO MOTES FOR A BUFF THAT GIVES NO MORE THAN ONE YOU ALREADY CAST.
//
// Owner, 2027-01-01, on Talisman of the Raptor (L59, +8 to use at 55) suggested over the Mortal Deftness VI they cast, both
// DEX +60 at base: "why would i waste time moting up a group spell that has the exact same stats as the single target?"
// "Mote up higher spells" (`spellMoteDown.ts`) reads each higher spell at the rank it needs, and the solver then set Raptor at
// VIII (74) against Deftness at VI (67). The same motes on Deftness give the same 74.
//
// THE RULE. A buff that needs motes first keeps its gem only when the set is worth more with it than without it, its rivals
// read at the rank it needs (or their own, when that is higher). Equal is not more, and nothing but the solver's score counts:
// a group target or a longer time is no gain. What it displaces then keeps the gem, read at its own rank.
//
//   * A RIVAL is what its gem pushes out: a buff it does not stack with, and an older spell of its line that the newer one
//     hides. Only one that costs fewer motes: a buff you can cast now costs none, so of two that both need motes the cheaper
//     one wins a tie. A spell you lack is a rival too, as it is a suggestion too; "Hide missing" takes it out of both.
//   * WHOLE SETS ARE COMPARED, not pairs, so a buff that pushes out two must beat the two together, and one better in one stat
//     and worse in another is judged by the sum.
//
// Pure: no React, no Electron. Tests: tests/spellMoteGain.test.mts.

import { andList } from './andList'
import { buffContest, buildLoadout, candidateOrder, sameProcSlot, type LoadoutCandidate, type LoadoutRules } from './spellLoadout'
import type { UnlockSpell } from './levelUnlocks'
import type { MoteDownNeed } from './spellMoteDown'
import type { PickContext } from './spellSetRankHints'
import { spellStatLabel, type SpellStatGrant } from './spellStats'

type Rows = PickContext['rows']

/** "Mote up higher spells": the spells read at a rank they still need, and the Lines reference without some of them. */
export interface MoteReach {
  needs: ReadonlyMap<string, MoteDownNeed>
  /** the reference with these spells left out */
  less: (out: ReadonlySet<string>) => PickContext
  /** the older spells listed again once `name` goes too, by name */
  back: (name: string, out: ReadonlySet<string>) => Rows
}

/** The family of a spell: every spell its line or a `replaces` joins it to, near or far. Nothing outside it can hide it. */
function familyReader(spells: readonly UnlockSpell[]): (name: string) => readonly UnlockSpell[] {
  const byName = new Map<string, UnlockSpell[]>()
  const byLine = new Map<string, UnlockSpell[]>()
  const file = (into: Map<string, UnlockSpell[]>, key: string, s: UnlockSpell): void => void (into.get(key)?.push(s) ?? into.set(key, [s]))
  for (const s of spells) {
    file(byName, s.name, s)
    if (s.line !== undefined) file(byLine, s.line, s)
    for (const r of s.replaces ?? []) file(byName, r.name, s)
  }
  const near = (s: UnlockSpell): UnlockSpell[] => [...[s.name, ...(s.replaces ?? []).map((r) => r.name)].flatMap((n) => byName.get(n) ?? []), ...(byLine.get(s.line ?? '') ?? [])]
  return (name) => {
    const family = new Set((byName.get(name) ?? []).filter((s) => s.name === name))
    // A set grows while it is walked, so this ends when nothing new joins.
    for (const s of family) for (const other of near(s)) family.add(other)
    return [...family]
  }
}

/** The reach of one question: `less` is the caller's reference over `spells`. */
export function moteReach(spells: readonly UnlockSpell[], needs: MoteReach['needs'], less: (spells: readonly UnlockSpell[]) => PickContext): MoteReach {
  let familyOf: ReturnType<typeof familyReader> | undefined
  const rowsOf = (family: readonly UnlockSpell[], out: ReadonlySet<string>): Rows => less(family.filter((s) => !out.has(s.name))).rows
  return {
    needs,
    less: (out) => less(out.size === 0 ? spells : spells.filter((s) => !out.has(s.name))),
    back: (name, out) => {
      familyOf ??= familyReader(spells)
      const family = familyOf(name)
      const now = rowsOf(family, out)
      return new Map([...rowsOf(family, new Set([...out, name]))].filter(([other]) => !now.has(other)))
    }
  }
}

/** One solve, as the rule asks it. */
export interface MoteGainQuery {
  needs: ReadonlyMap<string, MoteDownNeed>
  /** the solve's candidates with these spells left out, the older spells they hid back among them */
  standing: (out: ReadonlySet<string>) => readonly LoadoutCandidate[]
  /** the candidates that come back once `name` goes too */
  back: (name: string, out: ReadonlySet<string>) => readonly LoadoutCandidate[]
  /** the rank a spell of the solve is read at */
  rankOf: (name: string) => number
  /** the candidate read at `rank` */
  readAt: (c: LoadoutCandidate, rank: number) => LoadoutCandidate
  rules: LoadoutRules
}

/** Two scores this close are one: sums of the same numbers in another order. */
const SAME = 1e-6

/** A buff's stats as one comparable text. */
const statKey = (grants: readonly SpellStatGrant[]): string => grants.map((g) => `${g.key} ${String(g.amount)}${g.percent ? '%' : ''}`).sort().join()

/** "same DEX as Mortal Deftness", or "no better than Strength and Agility at the same rank"; all read at one rank. */
function noGainText(c: LoadoutCandidate, rivals: readonly LoadoutCandidate[]): string {
  const than = andList(rivals.map((r) => r.name))
  if (rivals.length !== 1 || statKey(c.grants) !== statKey(rivals[0].grants)) return `no better than ${than} at the same rank`
  // HP when cast is the buff's own HP again.
  const labels = [...new Set(c.grants.filter((g) => g.key !== 'HP_ON_CAST').map((g) => spellStatLabel(g.key)))]
  return `same ${labels.length > 2 ? 'stats' : andList(labels)} as ${than}`
}

/** Why `c`, which needs motes, is not worth them in this pool; undefined when it is a real gain or displaces nothing. */
function wasted(c: LoadoutCandidate, need: MoteDownNeed, at: { pool: readonly LoadoutCandidate[]; back: readonly LoadoutCandidate[] }, q: MoteGainQuery): string | undefined {
  const beside: LoadoutCandidate[] = []
  const pushedOut = [...at.back]
  for (const x of at.pool) if (x.name !== c.name) (buffContest(c, x, q.rules) === null ? beside : pushedOut).push(x)
  const cheaper = (x: LoadoutCandidate): boolean => (q.needs.get(x.name)?.motes ?? 0) < need.motes
  // Two weapon procs of one slot score the same whatever they do, so the score cannot call the newer one no gain.
  const rivals = pushedOut.filter((x) => cheaper(x) && !sameProcSlot(c, x))
  if (rivals.length === 0) return undefined
  const withIt = buildLoadout(beside, q.rules).score + c.score
  const upgraded = rivals.map((x) => q.readAt(x, Math.max(need.rank, q.rankOf(x.name))))
  const instead = buildLoadout([...beside, ...upgraded].sort(candidateOrder), q.rules)
  if (withIt > instead.score + SAME) return undefined
  return noGainText(c, rivals.filter((r) => instead.keep.some((k) => k.name === r.name)).map((r) => q.readAt(r, need.rank)))
}

/**
 * The buffs that need motes and give nothing for them, each with why. The dearest is judged first, and the set is solved
 * again after each one that goes: what takes its gem may need motes too.
 */
export function withoutGain(q: MoteGainQuery): Map<string, string> {
  const out = new Map<string, string>()
  const next = (): [string, string] | undefined => {
    const gone = new Set(out.keys())
    const pool = q.standing(gone)
    const kept = new Set(buildLoadout(pool, q.rules).keep.map((c) => c.name))
    const asks = pool.flatMap((c) => (kept.has(c.name) ? [{ c, need: q.needs.get(c.name) }] : []))
    for (const { c, need } of asks.sort((a, b) => (b.need?.motes ?? 0) - (a.need?.motes ?? 0))) {
      if (need === undefined) continue
      const why = wasted(c, need, { pool, back: q.back(c.name, gone) }, q)
      if (why !== undefined) return [c.name, why]
    }
    return undefined
  }
  if (q.needs.size === 0) return out
  for (let one = next(); one !== undefined; one = next()) out.set(...one)
  return out
}
