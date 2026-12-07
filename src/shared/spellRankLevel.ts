// spellRankLevel.ts — A SPELL'S UPGRADES LOWER THE LEVEL IT NEEDS: the Rulers of Kunark rule
// (2026-12-08 patch notes, "Spells and Abilities"), switched on by date from `KUNARK_LAUNCH`.
//
// The notes: "Spell upgrades lower the required level by 1 for every 2 ranks (rank 10 is 5 levels
// lower). Applies to casting, memorizing, spell sets, loadouts, combat abilities and disciplines. The
// class line shows the reduced level in green, e.g. "SHD(55) (50)", and the "Level:" line shows it
// too." The owner's words: "for every 2 upgrades of a spell, the level requirement to use that spell
// drops by 1 level. So a spell upgraded to +10 can be used 5 levels earlier."
//
// A RANK HERE IS THE UPGRADE COUNT the app already uses (`spellRanks.ts`: the log's numeral, `IV` is
// +4), so floor(rank / 2) is the drop: ranks 0 and 1 nothing, 10 and 11 five. Unknown is rank 0, so a
// spell the log never showed upgraded keeps its stated level.
//
// BEFORE `KUNARK_LAUNCH` NOTHING CHANGES (owner ruling 2026-12-01): a build shipped before Dec 8
// reads every level as it always did and changes over by itself at local midnight.
//
// ONE PLACE FOR THE CATALOG: `rankLoweredUnlocks` lowers the unlock dataset's (class, level) pairs
// once, so every "can I cast it at my level" reader (Leveling, Best spells, Spellbook, Spell sets,
// Loadout, Upgrades, the ding toast) follows with no change of its own. Each lowered pair keeps the
// stated level as `baseLevel`: the readers that order a ladder by its rungs read that
// (`baseLevelOf`), and the surfaces print both, the game's way (`spellLevelWords`).
//
// Pure, relative imports: the renderer and the node test runner load it.

import { KUNARK_LAUNCH } from './planner/statCaps'
import type { LevelUnlockData, SpellClassLevel, UnlockSkill, UnlockSpell } from './levelUnlocks'
import { normalizeObservedRanks, observedRankRow, type ObservedSpellRanksSnap } from './spellRanks'

/** The highest spell rank the rule reads (+11 from Rulers of Kunark); a higher number is a bad read. */
const MAX_RULE_RANK = 11

/** Is the rule in force on `now`? From `KUNARK_LAUNCH` (local midnight) on. */
export function spellRankLevelRuleOn(now: Date): boolean {
  return now.getTime() >= KUNARK_LAUNCH.getTime()
}

/** How many levels `rank` takes off on `now`: floor(rank / 2) from launch, 0 before or for a bad rank. */
export function spellRankLevelDrop(rank: number, now: Date): number {
  if (!spellRankLevelRuleOn(now) || !Number.isFinite(rank)) return 0
  const r = Math.max(0, Math.min(MAX_RULE_RANK, Math.trunc(rank)))
  return Math.floor(r / 2)
}

/**
 * The level a spell (or discipline) stated at `baseLevel` needs at `rank` on `now`:
 * max(1, baseLevel - floor(rank / 2)) from `KUNARK_LAUNCH`, `baseLevel` before it.
 */
export function effectiveSpellLevel(baseLevel: number, rank: number, now: Date): number {
  const drop = spellRankLevelDrop(rank, now)
  return drop === 0 ? baseLevel : Math.max(1, baseLevel - drop)
}

/** The level the catalog states, before any rank lowered it: the rung order of a ladder. */
export function baseLevelOf(p: { level: number; baseLevel?: number }): number {
  return p.baseLevel ?? p.level
}

/**
 * A level as the game prints it: `55 (50)` when a rank lowered it, else `55`. The second number is
 * the one that counts; a surface that colours it uses the theme's good token (`SpellLevelText`).
 */
export function spellLevelWords(p: { level: number; baseLevel?: number }): string {
  return p.baseLevel !== undefined && p.baseLevel !== p.level ? `${String(p.baseLevel)} (${String(p.level)})` : String(p.level)
}

/** The player's own rank for a name, from the observed-rank map (already normalized); 0 when unknown. */
export function ownRankOf(ranks: ObservedSpellRanksSnap | null | undefined, name: string): number {
  return observedRankRow(ranks, name)?.rank ?? 0
}

function lowerPairs(at: readonly SpellClassLevel[], rank: number, now: Date): SpellClassLevel[] | null {
  let moved = false
  const out = at.map((p): SpellClassLevel => {
    const base = baseLevelOf(p)
    const level = effectiveSpellLevel(base, rank, now)
    if (level === p.level) return p
    moved = true
    if (level === base) return { cls: p.cls, level }
    return { cls: p.cls, level, baseLevel: base }
  })
  return moved ? out : null
}

/** A discipline row lowered by its rank; skills, innates and AAs are not upgraded spells. */
function lowerSkill(s: UnlockSkill, rank: number, now: Date): UnlockSkill {
  if (s.kind !== 'disc') return s
  const base = s.baseLevel ?? s.level
  const level = effectiveSpellLevel(base, rank, now)
  return level === base ? s : { ...s, level, baseLevel: base }
}

/**
 * The unlock dataset with every spell's (class, level) pairs, and every discipline's level, lowered
 * by the player's own rank (`rankOf`, 0 when unknown) on `now`. The SAME object when nothing moves
 * (before launch, or no upgraded spell), and an unmoved row is the same object, so memos keep keys.
 */
export function rankLoweredUnlocks(data: LevelUnlockData, rankOf: (name: string) => number, now: Date): LevelUnlockData {
  if (!spellRankLevelRuleOn(now)) return data
  let moved = false
  const spells = data.spells.map((s): UnlockSpell => {
    const rank = rankOf(s.name)
    if (rank < 2) return s
    const at = lowerPairs(s.at, rank, now)
    if (at === null) return s
    moved = true
    return { ...s, at }
  })
  const skills: LevelUnlockData['skills'] = {}
  for (const [cls, rows] of Object.entries(data.skills) as [keyof LevelUnlockData['skills'], UnlockSkill[] | undefined][]) {
    if (rows === undefined) continue
    const next = rows.map((r) => (r.kind === 'disc' ? lowerSkill(r, rankOf(r.name), now) : r))
    if (next.some((r, i) => r !== rows[i])) moved = true
    skills[cls] = next
  }
  return moved ? { ...data, spells, skills } : data
}

let memo: { raw: LevelUnlockData; ranks: ObservedSpellRanksSnap | null; on: boolean; data: LevelUnlockData } | null = null

/**
 * `rankLoweredUnlocks` over the observed-rank module's snapshot (raw, as the module serves it), kept
 * until the dataset, the snapshot or the rule's state moves, so every reader shares one object.
 */
export function rankedUnlocks(raw: LevelUnlockData, ranks: ObservedSpellRanksSnap | null, now: Date): LevelUnlockData {
  const on = spellRankLevelRuleOn(now)
  if (memo?.raw !== raw || memo.ranks !== ranks || memo.on !== on) {
    const own = ranks === null ? null : normalizeObservedRanks(ranks)
    memo = { raw, ranks, on, data: own === null ? raw : rankLoweredUnlocks(raw, (name) => ownRankOf(own, name), now) }
  }
  return memo.data
}

/**
 * The spells with every lowered pair put back at its stated level: for a reader about SOMEBODY ELSE
 * (a group-mate's casting), whose ranks the log does not show. The same array when nothing was lowered.
 */
export function withBaseLevels(spells: readonly UnlockSpell[]): readonly UnlockSpell[] {
  if (!spells.some((s) => s.at.some((p) => p.baseLevel !== undefined))) return spells
  return spells.map((s) => (s.at.some((p) => p.baseLevel !== undefined) ? { ...s, at: s.at.map((p) => ({ cls: p.cls, level: baseLevelOf(p) })) } : s))
}
