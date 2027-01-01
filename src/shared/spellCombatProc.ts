// spellCombatProc.ts - THE LAST GEMS OF THE SUGGESTED COMBAT SET: A SHORT WEAPON PROC BUFF, THEN THE PET.
//
// THE PROC BUFF (fork #64). LeBigNasty, on a shaman's set: "it wasn't recommending spirit of the puma for combat". Spirit of
// the Puma lasts a minute, so the Buffs set refuses it, and no Combat role took it. It was in neither set and named nowhere.
//
// WHERE ITS GEM COMES FROM. The Combat order (spellCombatRoles.ts) is settled first. The buff ranks after the roles and
// before the spells that only add more of the same: a second direct damage spell, a second area spell, a second cure. So:
//
//   * a gem is free: the buff takes it.
//   * the set is full: it takes the lowest ranked gem among those (`gives`), which then heads the spells that did not
//     fit. The best area spell is above them all, so it gives way only when none of them holds a gem. Never a DoT's
//     gem (owner, 2026-11-30: "for DOT's you want to put all the highest ones you have from different lines"), never the
//     best direct damage spell's and never a role's.
//   * no such gem: the set stays as it is.
//
// One gem at most, for the newest of the lines.
//
// THE PET COMES LAST (owner, 2026-12-30: "See the pet spell to me is useless, unless it dies why would I waste a spell
// slot?"): the summon takes a gem only when one is left after everything else, the other cures and the proc buff too. A summon that lasts seconds or one fight (`SHORT_SUMMONS`) comes after the pet.
//
// WHAT IS NAMED UNDER "LEFT OUT", each with why: a proc buff with no gem, the best area spell that gave way to one, the
// pet summon, and the best cure of each kind that has no gem (owner, 2026-12-30: "it's ok to not match mine but it should
// at least give you a suggestion"). A second damage spell is not: "N more did not fit" counts it.
//
// A LASTING PROC BUFF IS THE PERMANENT SET'S, AND COMBAT SAYS SO (fork #64). LeBigNasty, on SHD/DRU/WIZ: "it doesn't put a
// lifetap proc in there". Permanent held two, and Combat named neither. So Combat names each one the classes have, what its
// proc does and where it is. It is no gem here: it is cast once and stays on. A Rogue's poisons are not named, they have no
// place in a fight's set.
//
// THE PLAYER'S CHOICES WIN. A gem the player put their own spell in is not taken, a proc buff they
// placed themselves is not placed again, and an excluded one was never a candidate (spellSetOverrides.ts).
//
// SOMEBODY MUST SWING A WEAPON. The buff does nothing for a character who only casts. The classes are taken to melee
// when one of them has disciplines (`CLASS_FACTS` endurance: the melee and hybrids), or when none is a pure caster
// (`isPureCaster`): a shaman or a cleric alone may fight, a Wizard / Necromancer / Shaman does not. A group-mate who
// melees counts when the spell can be cast on others.
//
// Pure. Tests: tests/spellCombatProc.test.mts.

import type { ClassAbbr } from './classCombo'
import type { UnlockSpell } from './levelUnlocks'
import { CLASS_FACTS, isPureCaster } from './planner/roleWeights'
import { isPoison, procDoes } from './procBuffs'
import type { LineRefPick } from './spellLineRef'
import { SHORT_SUMMONS } from './spellPetSummon'
import { landsOnOthers, type PartyMember } from './spellParty'
import type { SuggestedLeftOut } from './spellSetBuffSide'
import type { SuggestedGem } from './spellSetSuggest'
import { procText } from './spellStats'

/** What Combat's ranking hands over beside its order, spells by name. */
export interface CombatPool {
  /** the short weapon proc buffs, newest first */
  procs: SuggestedGem[]
  /** the spells whose gem a proc buff may take: the area spells, each direct damage spell past the best, the other cures */
  gives: ReadonlySet<string>
  /** the best area spell: named under "left out" when it gave its gem */
  area?: string
  /** the best cure of each kind: named under "left out" when it has no gem */
  cures: readonly SuggestedGem[]
  /** the pet summon if any, then the short summons */
  pet: SuggestedGem[]
  /** the weapon proc buffs that last until death, by name, newest first: the Permanent set's */
  lasting?: readonly string[]
}

/** Every other kind of set. */
export const NO_POOL: CombatPool = { procs: [], gives: new Set(), cures: [], pet: [] }

/** Combat only: the spells named under "left out" (see the header), each with why. */
export interface CombatLeftOut {
  left?: SuggestedLeftOut[]
}

export interface ProcAt extends Pick<CombatPool, 'procs' | 'gives' | 'area'> {
  classes: readonly ClassAbbr[]
  spells: readonly UnlockSpell[]
  gemCount: number
  party?: readonly PartyMember[]
  /** The gems with the player's own picks laid over them. */
  picked: (gems: SuggestedGem[]) => SuggestedGem[]
}

/** Whether a character of these classes is taken to fight with a weapon (see the header). */
export function fightsInMelee(classes: readonly ClassAbbr[]): boolean {
  return classes.some((c) => CLASS_FACTS[c].endurance) || (classes.length > 0 && !classes.some(isPureCaster))
}

const leftOut = (name: string, reason: string): SuggestedLeftOut => ({ name, score: 0, beatenBy: '', loses: [], certainty: 'exact', reason })

/** Whether anyone this buff can be cast on swings a weapon. */
function hasFighter(name: string, at: ProcAt): boolean {
  if (fightsInMelee(at.classes)) return true
  const spell = at.spells.find((s) => s.name === name)
  return spell !== undefined && landsOnOthers(spell) && at.party?.some((m) => fightsInMelee(m.classes)) === true
}

/** The weapon proc buffs that last until death, the newest of each line, newest first: what the Permanent set has to offer. */
export function lastingProcs(spells: readonly UnlockSpell[], rows: ReadonlyMap<string, LineRefPick>): string[] {
  const picks = spells.filter((s) => s.proc === true && s.permanent === true && !isPoison(s.name)).flatMap((s) => rows.get(s.name) ?? [])
  return picks.sort((a, b) => b.gainedAt - a.gainedAt || a.name.localeCompare(b.name)).map((p) => p.name)
}

/** The ranked gems with the newest useful proc buff in one of them, and what has no gem, each with why. */
export function placeProc(ranked: SuggestedGem[], at: ProcAt): { all: SuggestedGem[]; left: SuggestedLeftOut[] } {
  const { procs } = at
  if (procs.length === 0) return { all: ranked, left: [] }
  // The set as the player's picks leave it: what they placed themselves, and the gems they changed.
  const theirs = at.picked(ranked.slice(0, at.gemCount))
  const held = new Set(theirs.map((g) => g.name))
  const open = procs.filter((g) => !held.has(g.name))
  const useful = open.filter((g) => hasFighter(g.name, at))
  const left = open.filter((g) => !useful.includes(g)).map((g) => leftOut(g.name, 'a weapon proc, and nobody here fights in melee'))
  if (useful.length === 0) return { all: ranked, left }
  const placedByHand = procs.find((g) => held.has(g.name))
  if (placedByHand !== undefined) return { all: ranked, left: [...left, ...useful.map((g) => leftOut(g.name, `${placedByHand.name} is the weapon proc here`))] }
  const [proc, ...others] = useful
  const rest = [...others.map((g) => leftOut(g.name, `${proc.name} is the weapon proc here`)), ...left]
  if (ranked.length < at.gemCount) return { all: [...ranked, proc], left: rest }
  const from = theirs.reduce((last, g, i) => (g.pickedOver === undefined && at.gives.has(g.name) ? i : last), -1)
  if (from === -1) return { all: ranked, left: [leftOut(proc.name, 'no free gem, and no spell that can spare one'), ...rest] }
  const gave = ranked[from]
  const all = [...ranked.slice(0, from), proc, ...ranked.slice(from + 1, at.gemCount), gave, ...ranked.slice(at.gemCount)]
  return { all, left: gave.name === at.area ? [leftOut(gave.name, `gave its gem to ${proc.name}`), ...rest] : rest }
}

/** The ranked gems with the proc buff placed and the pet after everything, and what Combat names as left out. */
export function placeLast(ranked: SuggestedGem[], pool: CombatPool, at: Omit<ProcAt, keyof CombatPool>): { all: SuggestedGem[]; left: SuggestedLeftOut[] } {
  const proc = placeProc(ranked, { ...at, ...pool })
  const all = [...proc.all, ...pool.pet]
  const past = new Set(all.slice(at.gemCount).map((g) => g.name))
  const out = pool.pet.filter((g) => past.has(g.name))
  const pet = out.filter((g) => !SHORT_SUMMONS.has(g.name)).map((g) => leftOut(g.name, 'summon it before the fight'))
  const short = out.filter((g) => SHORT_SUMMONS.has(g.name)).map((g) => leftOut(g.name, 'short summon, no free gem'))
  const cures = pool.cures.filter((g) => past.has(g.name)).map((g) => leftOut(g.name, `${g.why.toLowerCase()}: no free gem, swap it in when you need it`))
  const lasting = (pool.lasting ?? [])
    .filter((name) => hasFighter(name, { ...at, ...pool }))
    .map((name) => leftOut(name, `${procText(procDoes(name)).toLowerCase()}: cast it from the Permanent set`))
  return { all, left: [...pet, ...cures, ...short, ...lasting, ...proc.left] }
}

/** The left-out list less what the finished set holds, the player's own picks laid over it; absent when empty. */
export function stillLeft(left: readonly SuggestedLeftOut[], names: readonly string[]): CombatLeftOut {
  const now = left.filter((r) => !names.includes(r.name))
  return now.length === 0 ? {} : { left: now }
}
