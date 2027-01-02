// spellMoteCasts.ts - NO MOTES FOR A HEAL, A DAMAGE SPELL OR A DEBUFF THAT IS NO BETTER THAN ONE YOU ALREADY CAST.
//
// The Heals and Combat half of spellMoteGain.ts (owner, 2027-01-01). The same raised ranks gave the same wrong picks there:
// Bane of Nife at +2 (35 dps) hid the Envenomed Bolt a shaman casts at 55 (58 dps at that rank), Blizzard Blast at +8 took a
// gem from Dementia, which hits harder at any equal rank, and Boon of Immolation asked for +6 to return the same 25 a hit as
// Shield of Lava.
//
// THE RULE. A spell that needs motes first keeps its gem only when no spell left out of the set does the same job as well,
// read at the rank it needs (or its own, when that is higher), for fewer motes. The job is the table or the role the gem was
// given for, and the figure is the one that table or role already ranks by. Only a spell OUTSIDE the set is a rival: one that
// has a gem beside it lost nothing.
//
//   * The best DoT of each kind has its gem for its kind, so only a DoT of that kind is its rival.
//   * A dispel, a weapon proc and a pet state no strength the app can read. There the newer one stays, as it does for spells
//     that need no motes.
//
// Pure: no React, no Electron. Tests: tests/spellMoteCasts.test.mts.

import { columnValue, TAB_RANK_COLUMN, type BestSpellTab, type BestSpellsTable } from './bestSpells'
import { dotKind, roleFigure, type CombatRolesAt } from './spellCombatRoles'
import type { UnlockSpell } from './levelUnlocks'
import type { MoteDownNeed } from './spellMoteDown'

/** What a gem is there to do: a table ("dd"), the DoTs of one kind ("dot:poison"), or the spell's own role in a fight. */
export type CastJob = BestSpellTab | `dot:${string}` | typeof ROLE_JOB

/** The gem is there for the spell's role in a fight (`roleFigure`), not for a table. */
export const ROLE_JOB = 'role'

/** The damage and heal picks' jobs, best first: in Combat the first DoT of a kind is there for its kind, one with no kind too (`combatGemOrder`). */
export function tableJobs(picks: readonly { name: string; tab: BestSpellTab; kind?: string }[], combat: boolean): Map<string, CastJob> {
  const kinds = new Set<string>()
  return new Map(
    picks.map((p): [string, CastJob] => {
      const kind = p.kind ?? ''
      if (!combat || p.tab !== 'dot' || kinds.has(kind)) return [p.name, p.tab]
      kinds.add(kind)
      return [p.name, `dot:${kind}`]
    })
  )
}

type Tables = Readonly<Record<BestSpellTab, BestSpellsTable>>

/** What a job's figures are read from. */
export interface CastFigures extends Pick<CombatRolesAt, 'level' | 'views'> {
  /** the tables with each spell at its own rank */
  own: Tables
  /** the tables with every spell at one rank */
  at: (rank: number) => Tables
  /** which one-kind-of-creature rows count */
  only: (onlyHits: string | undefined) => boolean
}

/** The reader of `CastGainQuery.worth`: a table's own figure, or a role's. */
export function castWorth(spells: readonly UnlockSpell[], f: CastFigures): CastGainQuery['worth'] {
  const byName = new Map(spells.map((s) => [s.name, s] as const))
  const read = new Map<string, ReadonlyMap<string, number>>()
  const figures = (tab: BestSpellTab, rank: number | 'own'): ReadonlyMap<string, number> => {
    const key = `${tab} ${String(rank)}`
    const held = read.get(key)
    if (held !== undefined) return held
    const rows = (rank === 'own' ? f.own : tablesAt(rank))[tab].shown.filter((r) => f.only(r.onlyHits))
    const now = new Map(rows.flatMap((r) => [[r.name, columnValue(r, TAB_RANK_COLUMN[tab]) ?? 0] as const]))
    read.set(key, now)
    return now
  }
  const ranked = new Map<number, Tables>()
  const tablesAt = (rank: number): Tables => {
    const held = ranked.get(rank) ?? f.at(rank)
    ranked.set(rank, held)
    return held
  }
  const inTable = (name: string, tab: BestSpellTab, rank: number): number | undefined => {
    const own = figures(tab, 'own').get(name)
    return own === undefined ? undefined : Math.max(own, figures(tab, rank).get(name) ?? 0)
  }
  const roles = new Map<string, ReturnType<typeof roleFigure>>()
  const roleOf = (name: string): ReturnType<typeof roleFigure> => {
    const s = byName.get(name)
    if (!roles.has(name)) roles.set(name, s === undefined ? undefined : roleFigure(s, { level: f.level, ...(f.views === undefined ? {} : { views: f.views }) }))
    return roles.get(name)
  }
  return (name, job, rank, as) => {
    if (job !== ROLE_JOB) {
      const [tab, kind] = job.split(':') as [BestSpellTab, string | undefined]
      return kind !== undefined && (dotKind(byName.get(name)) ?? '') !== kind ? undefined : inTable(name, tab, rank)
    }
    const role = roleOf(name)
    if (role === undefined || role.job !== roleOf(as)?.job) return undefined
    return role.table === undefined ? role.figure : inTable(name, role.table, rank)
  }
}

/** The cast side of a suggestion, as the rule asks it. */
export interface CastGainQuery {
  needs: ReadonlyMap<string, MoteDownNeed>
  /** the spells with a gem, each with its job */
  shown: ReadonlyMap<string, CastJob>
  /** the spells that could have a gem, by name */
  rows: ReadonlyMap<string, unknown>
  /** the older spells that could have one too if `name` were gone */
  back: (name: string) => ReadonlyMap<string, unknown>
  /** how well a spell does the job of `as`, read at `rank` or at its own rank when that is higher; undefined when it does not, or no figure says */
  worth: (name: string, job: CastJob, rank: number, as: string) => number | undefined
}

/** The best spell outside the set that does `ask`'s job at least as well for fewer motes, and `ask`'s share of it with both at `topRank`. */
function betterOutside(ask: { name: string; job: CastJob; need: MoteDownNeed }, topRank: number, q: CastGainQuery): { name: string; share: number } | undefined {
  const { name, job, need } = ask
  const mine = q.worth(name, job, need.rank, name)
  if (mine === undefined) return undefined
  const cheaper = (other: string): boolean => (q.needs.get(other)?.motes ?? 0) < need.motes
  let best: { name: string; worth: number } | undefined
  for (const other of [...q.rows.keys(), ...q.back(name).keys()].filter((n) => !q.shown.has(n) && cheaper(n))) {
    const worth = q.worth(other, job, need.rank, name)
    if (worth !== undefined && worth >= mine && worth > (best?.worth ?? -Infinity)) best = { name: other, worth }
  }
  if (best === undefined) return undefined
  const own = q.worth(name, job, topRank, name) ?? 0
  const rival = q.worth(best.name, job, topRank, name) ?? 0
  return { name: best.name, share: rival === 0 ? own : own / rival }
}

/**
 * The spell of the set that is least worth its motes, with why; undefined when all of them are. The one furthest below its
 * rival goes first, so the gem the rival gets is the one the set misses least; of two as far below, the dearer. How far is read
 * with every spell at one rank, or the one that needs the most ranks would look the strongest.
 */
export function wastedCast(q: CastGainQuery): { name: string; reason: string } | undefined {
  const topRank = Math.max(0, ...[...q.shown.keys()].map((name) => q.needs.get(name)?.rank ?? 0))
  const wasted = [...q.shown].flatMap(([name, job]) => {
    const need = q.needs.get(name)
    const rival = need === undefined ? undefined : betterOutside({ name, job, need }, topRank, q)
    return need === undefined || rival === undefined ? [] : [{ name, motes: need.motes, rival }]
  })
  const worst = wasted.sort((a, b) => a.rival.share - b.rival.share || b.motes - a.motes).at(0)
  return worst === undefined ? undefined : { name: worst.name, reason: `no better than ${worst.rival.name} at the same rank` }
}
