// spellSetOverrides.ts - THE PLAYER PUTS THEIR OWN SPELL IN A SUGGESTED SET (fork #57).
//
// SatoriGaming's ask: "be able to override a suggested spell, either globally or just within a particular
// suggested set. Per set may be the better choice." A pick is "in place of OUT put IN", kept per suggested kind
// (Buffs, Permanent, Heals, Combat, Pet).
//
// ONE INPUT, SO EVERY READER AGREES. The picks ride `SuggestQuery.overrides`, which
// useSpellSetSuggestInputs.ts fills for the suggested sets, the spell panel and the overlay's
// feed. With no picks the suggestion is untouched, field for field.
//
// THE PICK IS LAID OVER THE FINISHED SET. The solvers run as they always did; the pick then takes the
// gem of the spell it replaces, in place. The rest of the set does not re-solve around it, so the
// player sees one gem change and no other.
//
// NOTHING IS DROPPED IN SILENCE. A pick that cannot stand comes back in `ignored` with its reason (the
// classes or the level changed, one of its two spells is a poison and takes no gem, the replaced spell is no longer suggested, the spell is already in the
// set), stays stored, and works again when it can. A picked buff that does not stack with another buff
// of the set still stands, says so (`contests`), and the totals leave out what it does not stack with.
//
// EXCLUDE IS THE OTHER HALF (owner, 2026-12-27: "Add an exclude button also, maybe someone doesn't want to use
// the spell in that set or whatever"). An excluded spell is no candidate of its set, so the set re-solves and
// the next best takes the gem. It names one spell, never its line: an older rung may come next. Buffs and
// Permanent are one solve, so both leave out what either excludes. A group-mate may still cast it on you. A
// pick is the later word: picking an excluded spell puts it back, and excluding a spell drops your picks of it.
//
// STORED as the shared per-character marks (renderer `lib/characterMarks.ts`), one `kind>out>in` mark
// a pick and one `kind>name` an exclusion. Marks are lowercase, so names are matched case folded and drawn from the catalog. `>` is
// the separator because spell names hold colons ("Conjuration: Air").
//
// Pure: no React, no Electron. Tests: tests/spellSetOverrides.test.mts.

import type { ClassAbbr } from './classCombo'
import type { UnlockSpell } from './levelUnlocks'
import { baseLevelOf, lowestGain } from './spellRankLevel'
import { noGemReason } from './procBuffs'
import { isPetSummon } from './spellPetSummon'
import type { ObservedSpellRanksSnap } from './spellRanks'
import { buffWhy, type BuffSideResult } from './spellSetBuffSide'
import { buffContest, type LoadoutCandidate } from './spellLoadout'
import { isKnown, type KnownSpells } from './spellSetKnown'
import { fold, seenRank, withRank } from './spellSetRankHints'
import type { SuggestedGem, SuggestPaneKind } from './spellSetSuggest'
import { UPGRADE_CATEGORY_LABEL } from './spellUpgrade'

/** One pick: in place of the suggested `out`, `in`. Both names case folded. */
export interface SpellPick {
  out: string
  in: string
}

/** The spells kept out of each suggested kind, case folded. */
export type ExcludedSpells = Partial<Record<SuggestPaneKind, readonly string[]>>

/** The picks of each suggested kind, in the order they were made, and the spells kept out of each. */
export type SpellSetOverrides = Partial<Record<SuggestPaneKind, readonly SpellPick[]>> & { excluded?: ExcludedSpells }

/**
 * What the player changed in this one set (`spellSetDraft.ts`, fork #64): picks for it alone, spells put in an empty
 * gem, suggested spells taken out. Laid over the finished set like a stored pick; it never reaches the solve.
 */
export interface HandChanges {
  picks: readonly SpellPick[]
  add: readonly string[]
  drop: readonly string[]
}

/** The stored choices with this set's own picks on top. */
export function withHandPicks(all: SpellSetOverrides, kind: SuggestPaneKind, hand: HandChanges | undefined): SpellSetOverrides {
  return (hand?.picks ?? []).reduce((now, p) => ({ ...now, [kind]: [...(withoutPick(now, kind, p.out)[kind] ?? []), { out: fold(p.out), in: fold(p.in) }] }), all)
}

/** A buff of the set a picked one does not stack with. */
export interface PickContest {
  name: string
  /** `exact`: the game's own rules, or a pair seen blocking in play. `flagged`: they state the same stat. */
  certainty: 'exact' | 'flagged'
  /** the group-mate who keeps it up, when it is not yours */
  by?: string
  /** the totals leave it out: an exact verdict, and this pick is the one counted */
  leftOut?: true
}

/** A pick that does not stand now, and why. Kept in store. */
export interface IgnoredPick {
  /** the stored `out`, what Remove takes away */
  key: string
  /** both names as the catalog spells them, or as stored when it has none */
  out: string
  in: string
  why: string
}

const KINDS: readonly SuggestPaneKind[] = ['buff', 'permanent', 'heal', 'damage', 'pet']
const SEP = '>'

// ---- the store's shape --------------------------------------------------------------------------

/** The picks and exclusions read back from marks: a mark of another shape is skipped; an `out` named twice keeps the last. */
export function overridesFromMarks(marks: Iterable<string>): SpellSetOverrides {
  const read = [...marks].flatMap((mark) => {
    const [head, ...names] = mark.split(SEP)
    const kind = KINDS.find((k) => k === head)
    return kind === undefined || names.some((n) => n.trim() === '') ? [] : [{ kind, names }]
  })
  // Exclusions first, so a pick of the same spell wins whatever order the marks are kept in.
  let all: SpellSetOverrides = {}
  for (const { kind, names } of read) if (names.length === 1) all = withExcluded(all, kind, names[0])
  for (const { kind, names } of read) if (names.length === 2) all = withPick(all, kind, names[0], names[1])
  return all
}

/** The picks as marks, one `kind>out>in` each, and the exclusions, one `kind>name` each. */
export function overrideMarks(all: SpellSetOverrides): string[] {
  return KINDS.flatMap((kind) => [
    ...(all[kind] ?? []).map((p) => [kind, p.out, p.in].join(SEP)),
    ...(all.excluded?.[kind] ?? []).map((name) => [kind, name].join(SEP))
  ])
}

/** The picks with `spell` in place of `out`, no longer excluded; putting the suggested spell back is no pick at all. */
export function withPick(all: SpellSetOverrides, kind: SuggestPaneKind, out: string, spell: string): SpellSetOverrides {
  const kept = withoutExcluded(withoutPick(all, kind, out), kind, [spell])
  if (fold(out) === fold(spell)) return kept
  return { ...kept, [kind]: [...(kept[kind] ?? []), { out: fold(out), in: fold(spell) }] }
}

/** The picks without the one in place of `out`. */
export function withoutPick(all: SpellSetOverrides, kind: SuggestPaneKind, out: string): SpellSetOverrides {
  return { ...all, [kind]: (all[kind] ?? []).filter((p) => p.out !== fold(out)) }
}

// ---- the exclusions -------------------------------------------------------------------------------

/** One spell's name whatever its case and apostrophe: the catalog has "Turgur's Insects" and "Turgur`s Insects". */
const sameSpell = (name: string): string => fold(name).replace(/[`’]/g, "'")

/** The choices with `spell` kept out of the kind's set, and your picks of it there dropped. */
export function withExcluded(all: SpellSetOverrides, kind: SuggestPaneKind, spell: string): SpellSetOverrides {
  const kept = withoutExcluded(all, kind, [spell])
  const picks = kept[kind]?.filter((p) => sameSpell(p.in) !== sameSpell(spell))
  return { ...kept, ...(picks === undefined ? {} : { [kind]: picks }), excluded: { ...kept.excluded, [kind]: [...(kept.excluded?.[kind] ?? []), fold(spell)] } }
}

/** The choices with these spells put back in the kind's suggestion. */
export function withoutExcluded(all: SpellSetOverrides, kind: SuggestPaneKind, spells: readonly string[]): SpellSetOverrides {
  const held = all.excluded?.[kind]
  if (held === undefined) return all
  const back = new Set(spells.map(sameSpell))
  return { ...all, excluded: { ...all.excluded, [kind]: held.filter((n) => !back.has(sameSpell(n))) } }
}

/** Whether a spell is kept out of a solve. */
export type ExcludedTest = (name: string) => boolean

/** The test for the kind's solve: its own exclusions, and on Buffs and Permanent the other half's too. Undefined when there are none. */
export function excludedFor(all: SpellSetOverrides | undefined, kind: SuggestPaneKind): ExcludedTest | undefined {
  const kinds: readonly SuggestPaneKind[] = kind === 'buff' || kind === 'permanent' ? ['buff', 'permanent'] : [kind]
  const out = new Set(kinds.flatMap((k) => (all?.excluded?.[k] ?? []).map(sameSpell)))
  return out.size === 0 ? undefined : (name) => out.has(sameSpell(name))
}

/** What `outOfSolve` reads of a suggestion's query. */
export interface SolveLimits {
  overrides?: SpellSetOverrides
  /** "Hide missing" is on, and an exported spellbook was read */
  ownedOnly?: boolean
  known?: KnownSpells | null
}

/**
 * The spells that are not the player's to cast in a kind's solve: the ones they excluded, and with "Hide missing"
 * (owner, 2026-12-27: "maybe spell sets needs a hide missing so it only suggest what they have") the ones nothing shows
 * they have. A group-mate may still cast them. The caller asks for `ownedOnly` only once an exported spellbook was
 * read: the log alone has not seen every spell, and would hide ones the player has. Undefined when there is none.
 */
export function outOfSolve(query: SolveLimits, kind: SuggestPaneKind): ExcludedTest | undefined {
  const excluded = excludedFor(query.overrides, kind)
  const { known } = query
  if (query.ownedOnly !== true || known === undefined || known === null) return excluded
  return (name) => excluded?.(name) === true || !isKnown(name, known)
}

/** The spells less those kept out of the kind's solve; the same array when nothing is. */
export function lessExcluded(spells: readonly UnlockSpell[], out: ExcludedTest | undefined): readonly UnlockSpell[] {
  return out === undefined ? spells : spells.filter((s) => !out(s.name))
}

/**
 * The kind's own exclusions these classes could cast at the level, as the catalog spells them, A to Z. The
 * others are kept and change nothing until the classes or the level bring them back.
 */
export function excludedNow(
  all: SpellSetOverrides | undefined,
  kind: SuggestPaneKind,
  at: { spells: readonly UnlockSpell[]; classes: readonly ClassAbbr[]; level: number }
): string[] {
  const held = new Set((all?.excluded?.[kind] ?? []).map(sameSpell))
  if (held.size === 0) return []
  const names = new Map<string, string>()
  for (const s of at.spells) {
    const key = sameSpell(s.name)
    if (held.has(key) && !names.has(key) && notCastable(s, at.classes, at.level) === undefined) names.set(key, s.name)
  }
  return [...names.values()].sort((a, b) => a.localeCompare(b))
}

// ---- which spells can be picked -----------------------------------------------------------------

/** The spell's class and level pairs these classes can cast at `level`. */
function castable(s: UnlockSpell, classes: readonly ClassAbbr[], level: number): UnlockSpell['at'] {
  return s.at.filter((p) => classes.includes(p.cls) && p.level <= level)
}

/** Why the classes cannot cast it at the level, in a few words; undefined when they can. */
export function notCastable(s: UnlockSpell | undefined, classes: readonly ClassAbbr[], level: number): string | undefined {
  if (s === undefined) return 'the app does not know this spell'
  if (s.outOfEra === true) return 'its expansion is not out'
  const mine = s.at.filter((p) => classes.includes(p.cls))
  if (mine.length === 0) return 'none of these classes casts it'
  if (castable(s, classes, level).length > 0) return undefined
  return `needs level ${String(Math.min(...mine.map((p) => p.level)))}`
}

/** One spell the player can put in a gem. */
export interface PickChoice {
  name: string
  iconId?: number
  /** the lowest level one of the classes gains it at */
  level: number
  /** "Pet summon", "Buff" ... */
  job: string
  /** the same job as the gem being replaced */
  same: boolean
  /** it already has a gem in this set */
  inSet: boolean
  /** you excluded it from this set; picking it puts it back */
  excluded?: true
}

/**
 * Every spell the classes can cast at the level, for the gem of `gem`: the same job first (what the
 * gem's own spell is filed as), then the rest, newest first in each. `spells` are the suggestion's own
 * (with "Mote up higher spells" on, the higher ones an upgrade makes usable too).
 */
export function pickChoices(
  spells: readonly UnlockSpell[],
  at: { classes: readonly ClassAbbr[]; level: number; excluded?: readonly string[] },
  gem: string,
  inSet: readonly string[]
): PickChoice[] {
  const job = spells.find((s) => s.name === gem)?.upgradeCategory ?? 'other'
  const taken = new Set(inSet.map(fold))
  const out = spells.flatMap((s): PickChoice[] => {
    const mine = s.outOfEra === true ? [] : castable(s, at.classes, at.level)
    if (mine.length === 0) return []
    const cat = s.upgradeCategory ?? 'other'
    return [
      {
        name: s.name,
        ...(s.iconId === undefined ? {} : { iconId: s.iconId }),
        level: Math.min(...mine.map((p) => baseLevelOf(p))),
        job: UPGRADE_CATEGORY_LABEL[cat],
        same: cat === job,
        inSet: taken.has(fold(s.name)),
        ...(at.excluded?.includes(s.name) === true ? { excluded: true as const } : {})
      }
    ]
  })
  return out.sort((a, b) => Number(b.same) - Number(a.same) || b.level - a.level || a.name.localeCompare(b.name))
}

// ---- laying the picks over the set --------------------------------------------------------------

/** What `placePicks` reads: the question `suggestSpellSet` was asked and, on a buff kind, the solve's own facts. */
export interface PlaceQuery {
  kind: SuggestPaneKind
  overrides: SpellSetOverrides
  spells: readonly UnlockSpell[]
  classes: readonly ClassAbbr[]
  level: number
  ranks: ObservedSpellRanksSnap | null
  gemCount: number
  side: BuffSideResult | null
  /** this set's own added and dropped spells */
  hand?: HandChanges
}

export interface PlacedSet {
  gems: SuggestedGem[]
  ignored: IgnoredPick[]
  /** the buffs an exact verdict says do not stack with a pick: the totals leave them out */
  blocked: ReadonlySet<string>
}

/** The picked spell as a gem: its own level, line and rank, and what it does. */
function gemFor(s: UnlockSpell, q: PlaceQuery, pickedOver?: string): SuggestedGem {
  const mine = castable(s, q.classes, q.level)
  const gain = lowestGain(mine)
  const rank = seenRank(q.ranks, s.name)
  const buff = q.side?.pool.get(s.name)
  return {
    name: s.name,
    ...(s.iconId === undefined ? {} : { iconId: s.iconId }),
    level: gain.gainedAt,
    ...(gain.loweredAt === undefined ? {} : { loweredAt: gain.loweredAt }),
    ...(s.line === undefined ? {} : { line: s.line }),
    classes: mine.map((p) => p.cls),
    ...(rank > 0 ? { rank } : {}),
    ...(buff?.enemy === true ? { enemy: true as const } : {}),
    why: withRank(buff === undefined ? UPGRADE_CATEGORY_LABEL[s.upgradeCategory ?? 'other'] : buffWhy(buff.grants), rank),
    ...(pickedOver === undefined ? { added: true as const } : { pickedOver })
  }
}

/** The gems with the picks that stand laid over them, and the picks that do not, each with why. */
function layOver(gems: readonly SuggestedGem[], picks: readonly SpellPick[], q: PlaceQuery): Pick<PlacedSet, 'gems' | 'ignored'> {
  const byFold = new Map(q.spells.map((s) => [fold(s.name), s] as const))
  const nameOf = (folded: string): string => byFold.get(folded)?.name ?? folded
  const gone = excludedFor(q.overrides, q.kind)
  const out = [...gems]
  const ignored: IgnoredPick[] = []
  for (const p of picks) {
    const ignore = (why: string): void => void ignored.push({ key: p.out, out: nameOf(p.out), in: nameOf(p.in), why })
    const spell = byFold.get(p.in)
    const at = out.findIndex((g) => g.pickedOver === undefined && fold(g.name) === p.out)
    const cannot = noGemReason(p.in) ?? noGemReason(p.out) ?? notCastable(spell, q.classes, q.level)
    if (spell === undefined || cannot !== undefined) ignore(cannot ?? '')
    else if (out.some((g) => g.name === spell.name)) ignore('it is in the set already')
    else if (at === -1) ignore(gone?.(p.out) === true ? `you excluded ${nameOf(p.out)}` : `${nameOf(p.out)} is not suggested now`)
    else out[at] = gemFor(spell, q, out[at].name)
  }
  return { gems: out, ignored }
}

/** The set less what the player took out of it, with what they put in an empty gem. A spell the classes cannot cast is the caller's to draw. */
function byHand(gems: readonly SuggestedGem[], q: PlaceQuery): SuggestedGem[] {
  const { add, drop } = q.hand ?? { add: [], drop: [] }
  const kept = gems.filter((g) => !drop.some((n) => fold(n) === fold(g.name)))
  const more = add.flatMap((n): SuggestedGem[] => {
    const s = q.spells.find((x) => fold(x.name) === fold(n))
    return s === undefined || noGemReason(s.name) !== undefined || notCastable(s, q.classes, q.level) !== undefined || kept.some((g) => g.name === s.name) ? [] : [gemFor(s, q)]
  })
  return [...kept, ...more]
}

/** Every buff standing beside this set's gems: the other half of the Buffs / Permanent solve with its own picks, and the group's. */
function standingBeside(q: PlaceQuery, side: BuffSideResult): { name: string; by?: string }[] {
  const other: SuggestPaneKind = q.kind === 'buff' ? 'permanent' : 'buff'
  const half = q.kind === 'pet' ? [] : layOver(side.otherHalf.slice(0, q.gemCount), q.overrides[other] ?? [], q).gems
  return [...half.map((g) => ({ name: g.name })), ...side.side.group.flatMap((g) => g.gems.map((x) => ({ name: x.name, by: g.caster })))]
}

/** What one picked buff does not stack with, or that the app cannot tell. */
function contestsOf(gem: SuggestedGem, standing: readonly { name: string; by?: string }[], side: BuffSideResult): Pick<SuggestedGem, 'contests' | 'stackUnknown'> {
  const mine = side.pool.get(gem.name)
  if (mine === undefined) return { stackUnknown: true }
  const contests = standing.flatMap((o): PickContest[] => {
    const theirs: LoadoutCandidate | undefined = o.name === gem.name ? undefined : side.pool.get(o.name)
    const certainty = theirs === undefined ? null : buffContest(mine, theirs, side.rules)
    return certainty === null ? [] : [{ name: o.name, certainty, ...(o.by === undefined ? {} : { by: o.by }) }]
  })
  return contests.length === 0 ? {} : { contests }
}

/**
 * The set with the player's picks laid over it (see the header). The gems come back as they are, and
 * nothing is ignored, when the kind has no pick.
 */
export function placePicks(gems: SuggestedGem[], q: PlaceQuery): PlacedSet {
  const picks = q.overrides[q.kind] ?? []
  if (picks.length === 0 && q.hand === undefined) return { gems, ignored: [], blocked: new Set() }
  const laid = layOver(gems, picks, q)
  const placed = { ...laid, gems: byHand(laid.gems, q) }
  const { side } = q
  if (side === null) return { ...placed, blocked: new Set() }
  const standing = [...placed.gems.map((g) => ({ name: g.name })), ...standingBeside(q, side)]
  // A pet summon is no buff: it stacks with nothing and the totals never read it.
  const summons = new Set(q.spells.filter(isPetSummon).map((s) => s.name))
  const judged = placed.gems.map((g) => ((g.pickedOver === undefined && g.added !== true) || summons.has(g.name) ? g : { ...g, ...contestsOf(g, standing, side) }))
  // A pick is counted and what it does not stack with is not; of two picks that contest, the first gem is counted.
  const blocked = new Set<string>()
  const said = judged.map((g): SuggestedGem => {
    if (g.contests === undefined || blocked.has(g.name)) return g
    const contests = g.contests.map((c) => (c.certainty === 'exact' ? { ...c, leftOut: true as const } : c))
    for (const c of contests) if (c.leftOut === true) blocked.add(c.name)
    return { ...g, contests }
  })
  return { gems: said, ignored: placed.ignored, blocked }
}

// ---- the words ----------------------------------------------------------------------------------

const listed = (names: readonly string[]): string =>
  names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`

/** "Does not stack with Rage, which the totals leave out." / "May not stack with ..."; '' for a gem that stacks. */
export function contestText(g: Pick<SuggestedGem, 'contests' | 'stackUnknown'>): string {
  if (g.stackUnknown === true) return 'The app cannot tell what this stacks with; it is not in the totals.'
  const name = (c: PickContest): string => (c.by === undefined ? c.name : `${c.name} (${c.by})`)
  const of = (keep: (c: PickContest) => boolean): string => listed((g.contests ?? []).filter(keep).map(name))
  const sure = of((c) => c.leftOut === true)
  const beaten = of((c) => c.certainty === 'exact' && c.leftOut !== true)
  const guess = of((c) => c.certainty === 'flagged')
  return [
    ...(sure === '' ? [] : [`Does not stack with ${sure}, which the totals leave out.`]),
    ...(beaten === '' ? [] : [`Does not stack with ${beaten}: the totals leave this one out.`]),
    ...(guess === '' ? [] : [`May not stack with ${guess}: they give the same stat.`])
  ].join(' ')
}

/** "Your pick Emissary of Thule (for Spirit of the Howler) is not used: needs level 59." */
export function ignoredPickText(p: IgnoredPick): string {
  return `Your pick ${p.in} (for ${p.out}) is not used: ${p.why}.`
}
