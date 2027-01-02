// spellSetSuggest.ts - A SUGGESTED SPELL SET FOR THE CLASSES AND LEVEL ON THE LINES TAB (fork #13, P1).
//
// The ask (fork #13): "If there's a way to suggest spell sets for the current level". The owner's
// reading of it (2026-11-29): "he wants to be able to say 'givve me the best Reincarnate buff set'
// or something and it give me the best for his level", "and also he wants it to recommend so he can
// manually pick it". So this is a list to memorize by hand. Nothing here, or anywhere in the app,
// writes a game file. Plan: docs/community/plans/BASICALLY_DONE/2026-11-29-spell-sets.md.
//
// NOTHING IS RANKED HERE. Each kind is the shared solvers' answer, asked at the tab's level:
//
//   BUFFS   - `loadoutCandidates` + `buildLoadout` (`spellSetBuffSide.ts`): the best subset of buffs
//   PET       that can all stand at once under the game's stacking rules (the player's own spell
//             file when it answered), best score first. Pet buffs are their own set (Pet): they sit
//             on the pet, not on the bar's owner. The pet's summon is listed before them, outside the
//             solve (`spellPetSummon.ts`).
//   PERMANENT - the buffs that last until death or a zone (Yaulp, Rage, Shielding, the coats; fork
//             #15): the Buffs solve, split, so Buffs spends its gems on timed buffs.
//   HEALS   - `bestSpellsAt` (the Leveling tab's ranking) spent by `combatSet` over heal and HoT,
//   COMBAT    and over DD, DoT and AE: the best of each table before any second pick. Combat's first
//             damage round holds the best DoT of each kind (poison, disease, curse ...), then the
//             other jobs a fight needs (slow, malo, cripple, dispel, cure, haste, regen, heal,
//             then a damage shield if a gem is left; `spellCombatRoles.ts` holds the rule). A short
//             weapon proc buff ranks before a second nuke, and the pet summon takes only a gem
//             nothing else wants (`spellCombatProc.ts`).
//
// Two things are added, both from the Lines tab:
//
//   * CLASSES MERGE. Only a spell the Lines tab lists is offered: a rung any class you play has
//     outgrown is never suggested, even where another class still has it as its top rung (a
//     reincarnated character is one person with one bar).
//   * THE GEM COUNT. The list is trimmed to the gems a set holds (14, `SPELL_SET_GEMS`: the game's
//     file always writes 14, and the owner's level-50 character has 14 usable), and says how many
//     more the ranking had.
//
// The compare (a saved set against the Lines tab) walks the shipped ladders forward: a saved gem
// whose line has a newer rung you can memorize is named with it ("Healing -> Greater Healing").
// `pairSavedWithSuggested` (`spellSetPairing.ts`) lays a saved set beside the suggestion (owner, 2026-11-30): the same
// spell across from each other whatever its gem, an older rung across from its newer one, and what
// only one side has on its own row.
//
// RANKS THE LOG HAS SEEN (built 2026-11-30; plan P1). A spell the log saw at rank N
// (`ObservedSpellRanksSnap`, joined by line) is valued at rank N by the same readers the Leveling
// tab uses: `bestSpellsAt`'s `observed` for heals and damage, `loadoutCandidates`'
// `tierOf` for buffs (`spellScale.ts` holds the arithmetic). The newest rung always takes its line's
// gem (owner, 2026-11-30); an older rung that beats it at its seen rank is an upgrade hint on that
// gem (spellSetRankHints.ts holds the rule). A rank that cannot be read (no figure, a percent stat)
// changes nothing; an observed rank I is base (`normalizeSpellRank`).
//
// UNDEAD (owner, 2026-11-30: "Maybe a checkbox for undead since someone could go to unrest and then
// lower guk right?"). A spell that lands on one kind of creature only (`onlyHits`) is left out by
// default. With `undead`, the undead-only rows come back and compete on their figures like any
// other row (the tables' "after every general row" order is undone for them); other kinds stay out.
//
// THE LOADOUT TAB FOLDED IN (owner, 2026-11-30: "loadout and spell set should be combined into 1").
// This is the one place the app works out a buff, heal or combat set for some classes at a level.
// From the Loadout tab it took the Pet set (pet buffs, solved apart), the group, the stacking tally,
// the left-out list and the totals (`spellSetBuffSide.ts`), and a cast gem's figures (dmg, dps and
// mana, or heal, hps and mana). Simulate upgrade moves the figures and totals, never the picks.
//
// MOTE UP HIGHER SPELLS (owner, 2026-12-08): with `moteDown`, a spell above the level an upgrade makes
// usable now competes as if upgraded (`spellMoteDown.ts`); its gem carries `needs`. Off, nothing changes. One that gives no more than
// what it would displace takes no gem (`spellMoteGain.ts`, `spellMoteCasts.ts`).
//
// Pure: no React, no Electron. Tests: tests/spellSetSuggest.test.mts, tests/spellSetBuffSide.test.mts.

import type { ClassAbbr } from './classCombo'
import type { LevelUnlockData, UnlockSpell } from './levelUnlocks'
import {
  bestSpellsAt,
  defaultSorts,
  sortBestSpells,
  TAB_LABEL,
  TAB_ORDER,
  type BestSpellTab,
  type BestSpellsTable
} from './bestSpells'
import { COMBAT_TABLES, combatSet } from './spellCombatSet'
import { combatGemOrder, combatRoles, dotKind, type RoleGem } from './spellCombatRoles'
import { NO_POOL, lastingProcs, placeLast, stillLeft, type CombatLeftOut, type CombatPool } from './spellCombatProc'
import { DEFAULT_STAT_WEIGHTS, buffWeights, loadoutCandidates } from './spellLoadout'
import { partyCandidates, type PartyMember } from './spellParty'
import { suggestBuffSide, type BuffSideResult, type SuggestedBuffSide, type SuggestedLeftOut } from './spellSetBuffSide'
import { castWorth, ROLE_JOB, tableJobs, wastedCast, type CastJob } from './spellMoteCasts'
import { moteReach, type MoteReach } from './spellMoteGain'
import { isPoison } from './procBuffs'
import { listedSummons } from './spellPetSummon'
import { UPGRADE_CATEGORY_LABEL } from './spellUpgrade'
import { SPELL_SET_GEMS } from './spellSetsFile'
import { forwardLadder } from './spellRungs'
import { gainWords } from './spellRankLevel'
import type { StackSpellView } from './spellStack'
import type { SeenConflicts } from './buffConflictsSeen'
import type { ObservedSpellRanksSnap } from './spellRanks'
import { romanRank } from './spellLines'
import {
  buffBeats,
  castBeats,
  fold,
  hintsByNewer,
  newerListed,
  pickContext,
  seenRank,
  withRank,
  type PickContext,
  type UpgradeHint
} from './spellSetRankHints'
import { withFigures, type GemFigures } from './spellSetFigures'
import { isKnown, type KnownSpells } from './spellSetKnown'
import { excludedNow, lessExcluded, outOfSolve, placePicks, withHandPicks, type HandChanges, type IgnoredPick, type PickContest, type SpellSetOverrides } from './spellSetOverrides'
import { moteDownFor, moteDownText, withNeeds, type MoteDownNeed } from './spellMoteDown'

export { gemFiguresText, gemJobText, gemPlace, type GemFigures } from './spellSetFigures'

export { knownSpells, type KnownSources, type KnownSpells } from './spellSetKnown'

export { upgradeHintText, type UpgradeHint } from './spellSetRankHints'

export { moteDownNeedText, moteDownText, type MoteDownNeed } from './spellMoteDown'

/**
 * The kinds a set can be suggested for, in chip order. `damage` is the Combat set (owner,
 * 2026-11-30: "Damage is really combat mode"): the id stays, as the overlay's stored pick and the
 * chips' test ids read it; every word a player sees says Combat.
 */
export type SuggestKind = 'buff' | 'heal' | 'damage'

export const SUGGEST_KINDS: readonly { kind: SuggestKind; label: string }[] = [
  { kind: 'buff', label: 'Buffs' },
  { kind: 'heal', label: 'Heals' },
  { kind: 'damage', label: 'Combat' }
]

/**
 * The Spell sets tab's chips: Buffs, Permanent (the buffs that last until death or a zone, fork #15;
 * `spellSetBuffSide.ts` holds the split), Heals, Combat, then Pet, your pet's summon and the buffs that
 * land on it (the Loadout tab's Pet pane, owner 2026-11-15; the summon, owner 2026-12-30). Permanent and Pet are the tab's own: the overlay
 * offers the three, so `SuggestKind` (its stored pick) stays three.
 */
export type SuggestPaneKind = SuggestKind | 'permanent' | 'pet'

const PERMANENT_KIND = { kind: 'permanent', label: 'Permanent' } as const
const PET_KIND = { kind: 'pet', label: 'Pet' } as const

export const SUGGEST_PANE_KINDS: readonly { kind: SuggestPaneKind; label: string }[] = [
  SUGGEST_KINDS[0],
  PERMANENT_KIND,
  ...SUGGEST_KINDS.slice(1),
  PET_KIND
]

/**
 * The chips to draw: Pet only when the classes have a pet summon or a pet buff (`hasPetSpells`);
 * Permanent only when they have a permanent buff of their own (`hasPermanentBuffs`).
 */
export function suggestPaneKinds(pet: boolean, permanent = false): readonly { kind: SuggestPaneKind; label: string }[] {
  return SUGGEST_PANE_KINDS.filter((k) => (k.kind !== 'pet' || pet) && (k.kind !== 'permanent' || permanent))
}

/** The kinds the buff solver answers (stacking rows, totals, the left-out list). */
export function isBuffKind(kind: SuggestPaneKind | null): kind is 'buff' | 'permanent' | 'pet' {
  return kind === 'buff' || kind === 'permanent' || kind === 'pet'
}


/** One gem of the suggestion. */
export interface SuggestedGem {
  name: string
  iconId?: number
  /** The lowest level a class you play gains it at. */
  level: number
  /** From Rulers of Kunark: the level the player's rank lowered the stated level to (`spellRankLevel.ts`). */
  loweredAt?: number
  /** The shipped ladder's name for its line; absent for a one-off. */
  line?: string
  classes: readonly ClassAbbr[]
  /**
   * Whether the log or the character's saved sets show the player has it (`knownSpells`). Absent
   * when the app knows nothing of the player's spells: then nothing is flagged.
   */
  seen?: boolean
  /** The rank the log saw it at, when that is above base and its value was read there. */
  rank?: number
  /** An older rung of its line the log saw at a rank where it is worth more: upgrade this one. */
  upgrade?: UpgradeHint
  /** Why it is here, in a few words: the stats a buff gives, or the table a spell tops. */
  why: string
  /** A spell above the level, offered once upgraded (`moteDown`): the rank it needs and the motes. */
  needs?: MoteDownNeed
  /** A cast gem's figures, where its table states them (the Loadout tab's "146 dmg · 32 dps · 99 mana"). */
  figures?: GemFigures
  /** A buff cast on an enemy: what it gives is its recourse on you. */
  enemy?: true
  /** With a group: the others who can cast it too. */
  alsoBy?: string[]
  /** The player's own pick (`spellSetOverrides.ts`): the suggested spell it stands in place of. */
  pickedOver?: string
  /** The player put it in an empty gem of this one set (`spellSetDraft.ts`). */
  added?: true
  /** A picked buff: the buffs of the set it does not stack with, or that the app cannot tell. */
  contests?: PickContest[]
  stackUnknown?: true
}

export interface SuggestedSet extends CombatLeftOut {
  kind: SuggestPaneKind
  label: string
  /** Best first, at most `gemCount`. */
  gems: SuggestedGem[]
  gemCount: number
  /** How many more the ranking had past the gem count, less what `left` names. */
  more: number
  /** How many gems were not seen among the player's spells; absent when none are known. */
  unseen?: number
  /** The buff and pet sets: stacking tally, the group's share, the left-out list, the totals. */
  buffs?: SuggestedBuffSide
  /** Permanent, a Rogue's: the poisons to have on the weapon. Never gems, so no save, copy or count holds them (`noGemReason`). */
  onWeapon?: SuggestedGem[]
  /** The player's picks that do not stand now, each with why; absent when there are none. */
  ignored?: IgnoredPick[]
  /** The spells the player keeps out of this set and could cast now; absent when there are none. */
  excluded?: string[]
}

export interface SuggestQuery {
  kind: SuggestPaneKind
  /** Gems in a set. Default `SPELL_SET_GEMS` (14). */
  gems?: number
  /** The client's stacking rows for the buffs, when the player's own spell file has answered. */
  views?: ReadonlyMap<string, StackSpellView>
  /** The server's level cap, passed to the Lines reference. */
  cap?: number
  /** The spells the player is known to have (`knownSpells`); null or absent when none are known. */
  known?: KnownSpells | null
  /** The ranks the log has seen (`useObservedSpellRanks`); null or absent reads every spell at base. */
  ranks?: ObservedSpellRanksSnap | null
  /** The Undead box: undead-only spells compete for damage gems. Default off. */
  undead?: boolean
  /** The player's own conflict map (buffConflictsSeen.ts): pairs the logs show blocking. */
  seen?: SeenConflicts
  /** The group-mates, for the buff set (`readParty`). Absent or empty: solo. */
  party?: readonly PartyMember[]
  /** Simulate upgrade, 0..11: figures and totals read every spell at least at this rank. Picks do not move. */
  simulate?: number
  /** "Mote up higher spells": a spell an upgrade makes usable now competes as if upgraded. Default off. */
  moteDown?: boolean
  /** The player's own picks and exclusions, per kind (`spellSetOverrides.ts`). Absent or empty: the suggestion as it is. */
  overrides?: SpellSetOverrides
  /** What the player changed in this one set (`spellSetDraft.ts`): figures, stacking and totals read the set with it. */
  hand?: HandChanges
  /** "Hide missing": only spells among `known` are yours to cast (`outOfSolve`, spellSetOverrides.ts). */
  ownedOnly?: boolean
}


// ---- the picks (ranks and the Undead box: the header) ------------------------------------------

/** A gem's line: its Lines tab row's. */
function lineOf(name: string, ctx: PickContext): { line?: string } {
  const line = ctx.rows.get(name)?.line
  return line === undefined ? {} : { line }
}

/** The hint for a gem, spread in only when an older rung beats it. */
function hintOf(name: string, hints: ReadonlyMap<string, UpgradeHint>): { upgrade?: UpgradeHint } {
  const upgrade = hints.get(name)
  return upgrade === undefined ? {} : { upgrade }
}

/** Which one-kind-of-creature rows count: none, or with the Undead box the undead-only ones. */
function admitOnly(undead: boolean): (onlyHits: string | undefined) => boolean {
  return (onlyHits) => onlyHits === undefined || (undead && onlyHits === 'undead')
}

/** `bestSpellsAt` for the classes, every row read at the rank the log saw (base without one). */
export function rankedTables(
  spells: readonly UnlockSpell[],
  classes: readonly ClassAbbr[],
  level: number,
  opts: { ranks: ObservedSpellRanksSnap | null; undead: boolean; simulate?: number }
): Readonly<Record<BestSpellTab, BestSpellsTable>> {
  const combo = { resolved: [...classes], candidates: [], ambiguous: false }
  const sorts = defaultSorts()
  // `bestSpellsAt` reads `spells` alone.
  const view = { sorts, observed: opts.ranks, simulate: opts.simulate ?? 0 }
  const tabs = bestSpellsAt({ spells: [...spells], skills: {} }, combo, level, view).tabs
  if (!opts.undead) return tabs
  // The Undead box: an undead-only row competes on its figure, not after every general row.
  const even = (t: BestSpellTab): BestSpellsTable => ({
    ...tabs[t],
    shown: sortBestSpells(
      tabs[t].shown.map((r) => ({ ...r, onlyHits: undefined, row: r })),
      sorts[t]
    ).map((x) => x.row)
  })
  return { dd: even('dd'), dot: even('dot'), aoe: even('aoe'), heal: even('heal'), hot: even('hot') }
}

/** The ranked tables less every row the Lines tab does not list, and the one-kind rows `only` refuses. */
function onlyListed(
  tabs: Readonly<Record<BestSpellTab, BestSpellsTable>>,
  ctx: PickContext,
  only: (onlyHits: string | undefined) => boolean
): Record<BestSpellTab, { shown: BestSpellsTable['shown'] }> {
  const keep = (t: BestSpellTab): { shown: BestSpellsTable['shown'] } => ({
    shown: tabs[t].shown.filter((r) => ctx.rows.has(r.name) && only(r.onlyHits))
  })
  return { dd: keep('dd'), dot: keep('dot'), aoe: keep('aoe'), heal: keep('heal'), hot: keep('hot') }
}

type CastContext = PickContext & {
  which: readonly BestSpellTab[]
  undead: boolean
  roles: boolean
  gems: number
  /** The client's stacking rows (by name), when passed: a damage shield's SPA 59 and length. */
  views?: ReadonlyMap<string, StackSpellView>
}

/** Gems with their cast figures, read as the suggestion's own are. */
type Figured = (gems: SuggestedGem[]) => SuggestedGem[]

function suggestCasts(
  spells: readonly UnlockSpell[],
  classes: readonly ClassAbbr[],
  level: number,
  ctx: CastContext & { simulate: number; mote: MoteReach }
): { all: SuggestedGem[]; figured: Figured; pool: CombatPool; noGain: SuggestedLeftOut[] } {
  const { picked, noGain } = castsWorthMotes(spells, classes, level, ctx)
  // Simulate upgrade moves the figures only: the picks stay what the ranks the log saw give.
  const figureTabs = ctx.simulate > 0 ? rankedTables(spells, classes, level, ctx) : picked.tabs
  const figured: Figured = (gems) => withFigures(gems, figureTabs)
  return { all: figured(picked.gems), figured, pool: picked.pool, noGain }
}

type CastTables = Readonly<Record<BestSpellTab, BestSpellsTable>>

/** The picks less each spell that needs motes and is no better than one left out of the set (`wastedCast`), and those with why. */
function castsWorthMotes(spells: readonly UnlockSpell[], classes: readonly ClassAbbr[], level: number, ctx: CastContext & { mote: MoteReach }): { picked: CastPicks; noGain: SuggestedLeftOut[] } {
  const { needs, less, back } = ctx.mote
  const tabs = rankedTables(spells, classes, level, { ranks: ctx.ranks, undead: ctx.undead })
  let picked = pickCasts(spells, tabs, level, ctx)
  const noGain: SuggestedLeftOut[] = []
  if (needs.size === 0) return { picked, noGain }
  const only = admitOnly(ctx.undead)
  // No rank seen and every spell simulated at `rank`: all of them read at it.
  const tablesAt = (rank: number): CastTables => rankedTables(spells, classes, level, { ranks: null, undead: ctx.undead, simulate: rank })
  const worth = castWorth(spells, { own: tabs, at: tablesAt, only, level, ...(ctx.views === undefined ? {} : { views: ctx.views }) })
  const gone = new Set<string>()
  let now: CastContext = ctx
  for (;;) {
    const shown = new Map(picked.gems.slice(0, ctx.gems).map((g) => [g.name, picked.jobs.get(g.name) ?? ROLE_JOB] as const))
    const one = wastedCast({ needs, shown, worth, rows: now.rows, back: (name) => back(name, gone) })
    if (one === undefined) return { picked, noGain }
    gone.add(one.name)
    now = { ...ctx, ...less(gone) }
    noGain.push({ name: one.name, score: 0, beatenBy: '', loses: [], certainty: 'exact', reason: one.reason, noGain: true })
    picked = pickCasts(spells, tabs, level, now)
  }
}

/** The ranked gems, each one's job (`castWorth`), the tables they came from and what the last gems may take. */
interface CastPicks {
  gems: SuggestedGem[]
  jobs: ReadonlyMap<string, CastJob>
  tabs: CastTables
  pool: CombatPool
}

function pickCasts(spells: readonly UnlockSpell[], tabs: CastTables, level: number, ctx: CastContext): CastPicks {
  const only = admitOnly(ctx.undead)
  const hints = hintsByNewer(castBeats(tabs, ctx.which, ctx, only))
  const oneKind = new Set(TAB_ORDER.flatMap((t) => tabs[t].shown.filter((r) => r.onlyHits !== undefined).map((r) => r.name)))
  // Every row the ranking has, so `more` can say how many did not fit.
  const set = combatSet(onlyListed(tabs, ctx, only), Number.MAX_SAFE_INTEGER, ctx.which)
  // A DoT's kind (poison, disease, curse ...): round 1 holds the best of each (spellCombatRoles.ts).
  const byName = new Map(spells.map((s) => [s.name, s] as const))
  const kinds = set.picks.map((p) => (p.tab === 'dot' ? dotKind(byName.get(p.name)) : undefined))
  const gems = set.picks.map((p, i) => ({
    name: p.name,
    ...(p.iconId === undefined ? {} : { iconId: p.iconId }),
    level: p.gainedAt,
    ...(p.loweredAt === undefined ? {} : { loweredAt: p.loweredAt }),
    ...lineOf(p.name, ctx),
    classes: p.classes,
    ...(p.rank > 0 ? { rank: p.rank } : {}),
    ...hintOf(p.name, hints),
    why: withRank(
      `${TAB_LABEL[p.tab]} #${String(p.place)}${kinds[i] === undefined ? '' : `, ${kinds[i]}`}${oneKind.has(p.name) ? ', undead only' : ''}`,
      p.rank
    )
  }))
  const tables = tableJobs(set.picks.map((p, i) => ({ name: p.name, tab: p.tab, ...(kinds[i] === undefined ? {} : { kind: kinds[i] }) })), ctx.roles)
  if (!ctx.roles) return { gems, jobs: tables, tabs, pool: NO_POOL }
  // Combat: the other jobs a fight needs, after the first damage round (spellCombatRoles.ts).
  const names = (t: BestSpellTab): string[] => tabs[t].shown.map((r) => r.name)
  const at = { taken: new Set(gems.map((g) => g.name)), level, ...(ctx.views === undefined ? {} : { views: ctx.views }) }
  const roles = combatRoles(spells, ctx.rows, { heal: names('heal'), hot: names('hot') }, at)
  const strip = ({ role: _role, ...g }: RoleGem): SuggestedGem => g
  const placed = set.picks.map((p, i) => ({ gem: gems[i], tab: p.tab, place: p.place, ...(kinds[i] === undefined ? {} : { kind: kinds[i] }) }))
  const order = { first: roles.first.map(strip), low: roles.low.map(strip), later: roles.later.map(strip) }
  // What a weapon proc buff may take a gem from, and what is named when it has none (spellCombatProc.ts).
  const extra = set.picks.filter((p) => p.tab === 'aoe' || (p.tab === 'dd' && p.place > 1))
  const pool: CombatPool = {
    procs: roles.procs.map(strip),
    gives: new Set([...extra, ...roles.later].map((g) => g.name)),
    area: set.picks.find((p) => p.tab === 'aoe' && p.place === 1)?.name,
    cures: [...roles.first.filter((g) => g.role === 'cure'), ...roles.later].map(strip),
    pet: roles.pet.map(strip)
  }
  const jobs = new Map<string, CastJob>([...[...roles.first, ...roles.low, ...roles.later].map((g) => [g.name, ROLE_JOB] as const), ...tables])
  return { gems: combatGemOrder(placed, order, ctx.gems), jobs, tabs, pool }
}

/** Older rung (case folded) -> its hint against the newer listed rung, for each one the log saw beat it. */
function rankedBeats(
  spells: readonly UnlockSpell[],
  classes: readonly ClassAbbr[],
  level: number,
  ctx: PickContext
): Map<string, UpgradeHint> {
  if (ctx.ranks === null) return new Map()
  const tabs = rankedTables(spells, classes, level, { ranks: ctx.ranks, undead: false })
  const casts = castBeats(tabs, TAB_ORDER, ctx, admitOnly(false))
  const tierOf = (name: string): number => seenRank(ctx.ranks, name)
  const cands = loadoutCandidates(spells, classes, buffWeights(classes), { level, tierOf }).filter((c) => c.pet !== true)
  const out = new Map<string, UpgradeHint>()
  for (const b of [...casts, ...buffBeats(cands, ctx)]) {
    if (!out.has(fold(b.older))) out.set(fold(b.older), { older: b.older, rank: b.rank, side: b.side })
  }
  return out
}

/** The Pet set's first gem: the newest lasting summon, where the classes have one. No buff, so the solve never sees it. */
function summonGem(spells: readonly UnlockSpell[], ctx: PickContext): SuggestedGem[] {
  const pick = listedSummons(spells, ctx.rows).lasting.at(0)
  if (pick === undefined) return []
  const { name, iconId, gainedAt: level, loweredAt, classes } = pick
  return [{ name, ...(iconId === undefined ? {} : { iconId }), level, ...(loweredAt === undefined ? {} : { loweredAt }), ...lineOf(name, ctx), classes, why: UPGRADE_CATEGORY_LABEL.pet }]
}

/** Every gem the kind's ranking has, best first, and the buff side's extras on Buffs and Pet. */
function pickAll(
  spells: readonly UnlockSpell[],
  classes: readonly ClassAbbr[],
  level: number,
  query: SuggestQuery & { gems: number; needs: ReadonlyMap<string, MoteDownNeed> }
): { side: BuffSideResult | null; all: SuggestedGem[]; figured: Figured; pool: CombatPool; noGain: readonly SuggestedLeftOut[] } {
  const { kind } = query
  // An excluded spell is no candidate: the lines, tables and roles below never see it. Nor is a missing one, with "Hide missing".
  const excluded = outOfSolve(query, kind)
  const own = lessExcluded(spells, excluded)
  const mote = moteReach(own, query.needs, (these) => pickContext(these, classes, level, { cap: query.cap, ranks: query.ranks }))
  const ctx = mote.less(new Set())
  const simulate = query.simulate ?? 0
  if (isBuffKind(kind)) {
    const side = suggestBuffSide(spells, classes, level, { ...ctx, side: kind === 'buff' ? 'self' : kind, views: query.views, party: query.party, simulate, seen: query.seen, excluded, mote })
    const all = kind === 'pet' ? [...summonGem(own, ctx), ...side.gems] : side.gems
    return { side, all, figured: (gems) => gems, pool: NO_POOL, noGain: [] }
  }
  const casts = suggestCasts(own.filter((s) => !isPoison(s.name)), classes, level, {
    ...ctx,
    which: kind === 'heal' ? COMBAT_TABLES.heals : COMBAT_TABLES.combat,
    undead: query.undead === true,
    roles: kind === 'damage',
    gems: query.gems,
    ...(query.views === undefined ? {} : { views: query.views }),
    simulate,
    mote
  })
  if (kind !== 'damage') return { side: null, ...casts }
  // Read as the Permanent set reads them: with its own exclusions, an older rung may be the one it holds.
  const out = outOfSolve(query, 'permanent')
  const theirs = out === undefined && excluded === undefined ? ctx.rows : pickContext(lessExcluded(spells, out), classes, level, { cap: query.cap, ranks: query.ranks }).rows
  const lasting = lastingProcs(spells, theirs)
  return { side: null, ...casts, pool: { ...casts.pool, lasting } }
}

/** Whether the player is known to have each; as they are when the app knows none of their spells. */
function withSeen(gems: SuggestedGem[], known: KnownSpells | null | undefined): SuggestedGem[] {
  return known === undefined || known === null ? gems : gems.map((g) => ({ ...g, seen: isKnown(g.name, known) }))
}

/** What a buff kind adds beside its gems: the stacking, the left-out list, the totals, and a Rogue's poisons as `read` has them. */
function besideBuffs(side: BuffSideResult | null, names: readonly string[], blocked: ReadonlySet<string>, read: (poisons: SuggestedGem[]) => SuggestedGem[]): Pick<SuggestedSet, 'buffs' | 'onWeapon'> {
  if (side === null) return {}
  const buffs = { ...side.side, left: side.side.left.filter((r) => !names.includes(r.name)), totals: side.totalsFor(names, blocked) }
  return side.onWeapon.length === 0 ? { buffs } : { buffs, onWeapon: read(side.onWeapon) }
}

/**
 * The suggested set of one kind for the classes and level: best first, trimmed to the gem count.
 * Empty with no classes. Read only: a list to memorize by hand.
 */
export function suggestSpellSet(
  data: LevelUnlockData,
  classes: readonly ClassAbbr[],
  level: number,
  query: SuggestQuery
): SuggestedSet {
  const { kind, known } = query
  const gemCount = query.gems ?? SPELL_SET_GEMS
  const label = SUGGEST_PANE_KINDS.find((k) => k.kind === kind)?.label ?? kind
  if (classes.length === 0) return { kind, label, gems: [], gemCount, more: 0 }
  const moted = moteDownFor(data, classes, level, query)
  const picked = pickAll(moted.data.spells, classes, level, { ...query, gems: gemCount, ranks: moted.ranks, needs: moted.needs })
  const { side, pool } = picked
  const at = { kind, overrides: withHandPicks(query.overrides ?? {}, kind, query.hand), spells: moted.data.spells, classes, level, ranks: moted.ranks, gemCount, side }
  const last: CombatPool = { ...pool, procs: withNeeds(pool.procs, moted.needs), pet: withNeeds(pool.pet, moted.needs) }
  const { all, left: unplaced } = placeLast(withNeeds(picked.all, moted.needs), last, { ...at, party: query.party, picked: (gems) => placePicks(gems, at).gems })
  const left = [...unplaced, ...picked.noGain]
  // What is named under "left out" is not counted again.
  const more = all.slice(gemCount).filter((g) => !left.some((r) => r.name === g.name)).length
  const placed = placePicks(all.slice(0, gemCount), query.hand === undefined ? at : { ...at, hand: query.hand })
  const shown = placed.gems.some((g) => g.pickedOver !== undefined || g.added === true) ? withNeeds(picked.figured(placed.gems), moted.needs) : placed.gems
  const names = shown.map((g) => g.name)
  const buffs = besideBuffs(side, names, placed.blocked, (poisons) => withSeen(withNeeds(poisons, moted.needs), known))
  const kept = excludedNow(query.overrides, kind, at)
  const rest = { ...buffs, ...stillLeft(left, names), ...(placed.ignored.length === 0 ? {} : { ignored: placed.ignored }), ...(kept.length === 0 ? {} : { excluded: kept }) }
  if (known === undefined || known === null) return { kind, label, gems: shown, gemCount, more, ...rest }
  const gems = withSeen(shown, known)
  return { kind, label, gems, gemCount, more, unseen: gems.filter((g) => !g.seen).length, ...rest }
}

/** "Frost Shock (rank IV)", or the bare name when no rank above base was seen or ranks are hidden. */
export function gemLabel(g: { name: string; rank?: number }, showRank = true): string {
  return showRank && g.rank !== undefined && g.rank > 0 ? `${g.name} (rank ${romanRank(g.rank)})` : g.name
}

/**
 * The suggestion as text to paste or keep beside the game: one gem a line, in gem order. The seen
 * rank follows a name unless `showRanks` is false; a spell nothing shows the player has is "missing" when an
 * exported spellbook proves it (`exported`), else "not seen" (owner, 2026-11-30: "give them a setting or toggle
 * to hide it"; the setting is shared with the overlay, spellSetOverlay.ts). `say.motes` says a needed upgrade in motes.
 */
export function suggestedSetText(set: SuggestedSet, classes: readonly ClassAbbr[], level: number, say: { showRanks?: boolean; exported?: boolean; motes?: (need: MoteDownNeed) => string; changed?: boolean } = {}): string {
  const { showRanks = true, exported = false } = say
  const which = say.changed === true ? `${set.label} set, changed by you` : `Suggested ${set.label.toLowerCase()} set`
  const head = `${which}, ${classes.join(' / ')} level ${String(level)}`
  const lines = set.gems.map(
    (g, i) =>
      `${String(i + 1)}. ${gemLabel(g, showRanks)} (L${gainWords(g.level, g.loweredAt)})${g.line === undefined ? '' : ` - ${g.line}`}` +
      (g.pickedOver === undefined ? '' : ` (your pick for ${g.pickedOver})`) +
      (g.seen === false ? ` (${exported ? 'missing' : 'not seen'})` : '') +
      (g.needs === undefined ? '' : ` (${moteDownText(g.needs, level, say.motes?.(g.needs))})`)
  )
  return [head, ...lines].join('\n')
}

// =================================================================================================
// COMPARE A SAVED SET
// =================================================================================================

/** One saved gem that a newer rung of its line replaces at this level. */
export interface OlderGem {
  have: string
  newest: string
  newestLevel: number
  line?: string
  /** The log saw `have` at a rank where it is worth more than `newest`: upgrade `newest`. */
  upgrade?: UpgradeHint
}

/** What a saved set holds against the Lines tab. */
export interface SavedSetCompare {
  older: OlderGem[]
  /** Saved gems that are already the newest rung of their line here. */
  current: number
}

/**
 * Which of a saved set's spells are older rungs than the newest you can memorize at this level,
 * each with the rung that replaces it. A spell no ladder places, or one not yours, is not counted.
 * With `ranks`, an older rung the log saw at a rank where it beats its newer rung is still older
 * (the newer rung always wins, owner 2026-11-30), and carries the upgrade hint.
 */
export function compareSavedSet(
  saved: readonly string[],
  spells: readonly UnlockSpell[],
  at: { classes: readonly ClassAbbr[]; level: number; cap?: number; ranks?: ObservedSpellRanksSnap | null }
): SavedSetCompare {
  const { classes, level, cap } = at
  const ctx = pickContext(spells, classes, level, { cap, ranks: at.ranks })
  const rows = new Map([...ctx.rows].map(([name, p]) => [fold(name), p] as const))
  const ladder = forwardLadder(spells)
  const beats = rankedBeats(spells, classes, level, ctx)
  const older: OlderGem[] = []
  let current = 0
  for (const have of saved) {
    if (rows.has(fold(have))) {
      current++
      continue
    }
    const newer = newerListed(have, ladder, rows)
    if (newer === undefined) continue
    const upgrade = beats.get(fold(have))
    older.push({
      have,
      newest: newer.name,
      newestLevel: newer.gainedAt,
      ...(newer.line === undefined ? {} : { line: newer.line }),
      ...(upgrade === undefined ? {} : { upgrade: { ...upgrade, older: have } })
    })
  }
  return { older, current }
}

/**
 * The names the buff suggestion asks the player's spell file about for exact stacking verdicts
 * (`useLoadoutViews`): each candidate's own name, or its recourse's (`stackAs`).
 */
export function suggestStackNames(
  spells: readonly UnlockSpell[],
  classes: readonly ClassAbbr[],
  level: number,
  party: readonly PartyMember[] = []
): string[] {
  if (classes.length === 0) return []
  const pool = partyCandidates(spells, classes, party, { weights: DEFAULT_STAT_WEIGHTS, query: { level } })
  return pool.candidates.map((c) => c.stackAs ?? c.name)
}
