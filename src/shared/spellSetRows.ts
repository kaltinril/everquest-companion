// spellSetRows.ts - ANY SPELL AS A ROW OF A SET, FOR THE SETS NOBODY SUGGESTED (fork #64).
//
// A saved set holds spell ids and names. On the one Spell sets screen its gems wear the same row as a suggested
// set's: icon, rank, level, job, figures, tags. So each name is looked up here at the player's level, with the same
// readings the set builder uses: the ranked tables (spellSetSuggest.ts `rankedTables`), the buff's own stats
// (`grantsOf`), the fight's job words (`fightJob`), the rank the log saw and whether the player is known to have it.
//
// NOTHING IS LEFT OUT. A set may hold a spell of another class, one above the level, or one the app has no page for:
// each still has its row, and says why the classes cannot cast it. Nothing here picks or ranks a spell.
//
// Pure: no React, no Electron. Tests: tests/spellPanel.test.mts.

import { TAB_LABEL, TAB_ORDER, type BestSpellTab, type BestSpellsTable } from './bestSpells'
import type { ClassAbbr } from './classCombo'
import type { UnlockSpell } from './levelUnlocks'
import { fightJob } from './spellCombatRoles'
import { foldName } from './spellKey'
import { noGemReason } from './procBuffs'
import { grantsOf } from './spellLoadout'
import { lowestGain, spellLevelWords } from './spellRankLevel'
import type { ObservedSpellRanksSnap } from './spellRanks'
import { buffWhy } from './spellSetBuffSide'
import { withFigures } from './spellSetFigures'
import { isKnown, type KnownSpells } from './spellSetKnown'
import { notCastable } from './spellSetOverrides'
import { seenRank, withRank } from './spellSetRankHints'
import { rankedTables, type SuggestedGem } from './spellSetSuggest'
import { UPGRADE_CATEGORY_LABEL } from './spellUpgrade'

/** One gem of a set as its row reads it. */
export interface SetRow extends SuggestedGem {
  /** why these classes cannot cast it at this level, or that it takes no gem, in a few words */
  cannot?: string
  /** the app has no page for it: the name is all it knows */
  unknown?: true
}

export interface SetRowsQuery {
  classes: readonly ClassAbbr[]
  level: number
  ranks: ObservedSpellRanksSnap | null
  known: KnownSpells | null
  /** Simulate upgrade: figures read at least at this rank */
  simulate?: number
}

type Tables = Readonly<Record<BestSpellTab, BestSpellsTable>>

/** "DD #3": the first table that ranks the spell, and where. */
function tablePlace(name: string, tabs: Tables): string | undefined {
  for (const t of TAB_ORDER) {
    const at = tabs[t].shown.findIndex((r) => r.name === name)
    if (at !== -1) return `${TAB_LABEL[t]} #${String(at + 1)}`
  }
  return undefined
}

/** What the spell does: its table, its job in a fight, a buff's stats, else its kind. */
function whyOf(s: UnlockSpell, q: SetRowsQuery, tabs: Tables, rank: number): string {
  const stats = s.upgradeCategory === 'buff' ? buffWhy(grantsOf(s, q.level, rank)) : ''
  const job = tablePlace(s.name, tabs) ?? fightJob(s) ?? (stats === '' ? UPGRADE_CATEGORY_LABEL[s.upgradeCategory ?? 'other'] : stats)
  return withRank(job, rank)
}

/** "SHM 39, DRU 44": who can cast it, when none of the asked classes can. */
export function castersText(at: UnlockSpell['at']): string {
  return at.map((p) => `${p.cls} ${spellLevelWords(p)}`).join(', ')
}

function cannotCast(s: UnlockSpell, q: SetRowsQuery): string | undefined {
  const never = noGemReason(s.name)
  if (never !== undefined) return never
  const why = notCastable(s, q.classes, q.level)
  if (why === undefined) return undefined
  return s.at.some((p) => q.classes.includes(p.cls)) ? why : `cast by ${castersText(s.at)}`
}

function rowOf(s: UnlockSpell, q: SetRowsQuery, tabs: Tables): SetRow {
  const mine = s.at.filter((p) => q.classes.includes(p.cls))
  const gain = lowestGain(mine.length === 0 ? s.at : mine)
  const rank = seenRank(q.ranks, s.name)
  const cannot = cannotCast(s, q)
  return {
    name: s.name,
    ...(s.iconId === undefined ? {} : { iconId: s.iconId }),
    level: gain.gainedAt,
    ...(gain.loweredAt === undefined ? {} : { loweredAt: gain.loweredAt }),
    ...(s.line === undefined ? {} : { line: s.line }),
    classes: mine.map((p) => p.cls),
    ...(rank > 0 ? { rank } : {}),
    ...(q.known === null ? {} : { seen: isKnown(s.name, q.known) }),
    why: whyOf(s, q, tabs, rank),
    ...(cannot === undefined ? {} : { cannot })
  }
}

/** The rows that hold a spell. */
export function heldRows(rows: readonly (SetRow | null)[]): SetRow[] {
  return rows.filter((r): r is SetRow => r !== null)
}

/** The held spells the app has a page for: what advice can be given about. */
export function knownRows(rows: readonly (SetRow | null)[]): SetRow[] {
  return heldRows(rows).filter((r) => r.unknown !== true)
}

/** One saved set as text: its name, then each gem with its number. */
export function savedSetText(name: string, rows: readonly (SetRow | null)[]): string {
  return [name, ...rows.flatMap((r, i) => (r === null ? [] : [`${String(i + 1)}. ${r.name}`]))].join('\n')
}

/** A row for each name, in the order asked; null stays null (an empty gem). */
export function setRows(names: readonly (string | null)[], spells: readonly UnlockSpell[], q: SetRowsQuery): (SetRow | null)[] {
  const tabs = rankedTables(spells, q.classes, q.level, { ranks: q.ranks, undead: false })
  const figures = (q.simulate ?? 0) > 0 ? rankedTables(spells, q.classes, q.level, { ranks: q.ranks, undead: false, simulate: q.simulate }) : tabs
  const byName = new Map(spells.map((s) => [foldName(s.name), s] as const))
  return names.map((name) => {
    if (name === null) return null
    const s = byName.get(foldName(name))
    if (s === undefined || s.at.length === 0) return { name, level: 0, classes: [], why: '', unknown: true as const }
    return withFigures([rowOf(s, q, tabs)], figures)[0]
  })
}
