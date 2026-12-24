// buffOverlayOptions.ts — the Buffs overlay's two saved options (fork PR #37), one pure step after
// the permanent and allow-list filters (BuffsOverlay.tsx `drawnRows`).
//
// WHOSE BUFFS (`whose`, fork issue #50): You drops every row on another target, You + pets keeps the rows
// on your pets too (`yourPets`), Everyone keeps them all. It goes by the row's TARGET, so every buff on
// one pet is judged alike, whether it landed before or after the engine knew the pet as yours. A row
// whose target is unknown is drawn under Everyone only, and the reminders below follow the same choice.
//
// "Show checked buffs when missing" (`showMissing`) adds a reminder row, red at 0s, for each spell
// line checked on the Buffs tab that is not where it can land. It needs the allow-list's opt-in
// mode: with the mode off nothing is checked, so nothing can be missing.
//
// WHERE A BUFF CAN LAND decides where it is missing from. A buff that can land on you is missing
// when it is not on you (the same buff on your pet does not count). A buff the catalog lands only on
// a pet (`BuffStat.petOnly`, the engine's read of the `Pet` / `Summoned Pet` target: Burnout) is
// missing from each pet of yours that does not have it, drawn in that pet's block; with no pet of
// yours in the model it is not missing from anything, and it is never missing on you. A pet is in the
// model while the engine binds it (`buffs.pets`), so one whose last buff wore off still has a block.
//
// WHERE IT WAS LAST CAST decides it first (owner, 2026-12-17: "it should remember where we cast
// it, unless it was quick buff or group buff right?"; shared/buffCastOn.ts). A buff last cast on
// your pet is missing from your pet (from nothing with no pet), one last cast on another player is
// missing from that player (drawn, like their rows, under Everyone only), one last cast on you
// from you. A group buff, and a buff never seen cast, keep the rule above.
//
// BUFFS I EXPECT, PER CHARACTER (queue item 8, shared/buffExpect.ts): a character that pinned some checked lines gets
// reminders only for those; one that pinned none, one for every checked buff, as before.
//
// Like the permanent and allow-list filters this is DISPLAY only: it reads the model's snapshot and
// never writes to it, so the tracked buffs and the learned durations are untouched.
import { DEFAULT_BUFF_WHOSE, buffAllowAllowed, type BuffAllowPrefs, type BuffWhose } from './buffAllow'
import type { ActiveBuff, BuffsSnap } from './buffTypes'
import { entityKeyOf, timerNameKey, type BuffTimerRow } from './buffTimers'
import type { CastOnMap } from './buffCastOn'
import { expectedLines } from './buffExpect'

/** The spell lines one active instance could be: a family counts for each of its candidates. */
function linesOf(buff: ActiveBuff): string[] {
  return (buff.candidates ?? [buff.spell]).map(timerNameKey)
}

/** On a target bound as your pet, or a pet-only buff you cast (it lands on your own pet alone). */
function isPetBuff(buff: ActiveBuff, petOnly: ReadonlySet<string>): boolean {
  if (buff.disposition === 'summoned' || buff.disposition === 'charmed') return true
  return buff.caster === undefined && linesOf(buff).some((k) => petOnly.has(k))
}

/**
 * Your pets, entity key to name: each one the engine has bound as yours (`buffs.pets`, there whether
 * or not it carries a buff) and every target `isPetBuff` answers for. The one answer for the rows
 * You + pets keeps and for the reminders drawn under a pet.
 */
function yourPets(buffs: BuffsSnap): Map<string, string> {
  const petOnly = new Set(Object.values(buffs.stats).filter((s) => s.petOnly === true).map((s) => timerNameKey(s.spell)))
  const pets = new Map((buffs.pets ?? []).map((pet) => [entityKeyOf(pet.name), pet.name]))
  for (const buff of buffs.active) {
    if (buff.self || buff.target == null || !isPetBuff(buff, petOnly)) continue
    const key = entityKeyOf(buff.target)
    if (!pets.has(key)) pets.set(key, buff.target)
  }
  return pets
}

/** Does this row belong under the choice? Asked of running rows and reminders alike. */
function shownFor(whose: BuffWhose, buffs: BuffsSnap): (row: BuffTimerRow) => boolean {
  if (whose === 'everyone') return () => true
  if (whose === 'you') return (row) => row.group === 'self'
  const pets = yourPets(buffs)
  return (row) => row.group === 'self' || (row.targetKey !== undefined && pets.has(row.targetKey))
}

interface Held {
  self: Set<string>
  /** Every other target's lines, a pet's too, by its entity key. */
  targets: Map<string, Set<string>>
  pets: Map<string, string>
}

/** Who holds what: you, and every other target; and which of those are your pets. */
function holders(buffs: BuffsSnap): Held {
  const self = new Set<string>()
  const targets = new Map<string, Set<string>>()
  for (const buff of buffs.active) {
    const held = buff.self ? self : heldBy(targets, buff.target)
    for (const k of linesOf(buff)) held?.add(k)
  }
  return { self, targets, pets: yourPets(buffs) }
}

/** One target's lines, begun when it is new; null for a buff whose target is unknown. */
function heldBy(targets: Map<string, Set<string>>, target: string | undefined): Set<string> | null {
  if (target == null) return null
  const key = entityKeyOf(target)
  const held = targets.get(key) ?? new Set<string>()
  targets.set(key, held)
  return held
}

function reminder(key: string, name: string, on?: { targetKey: string; target: string }): BuffTimerRow {
  const where = on ? { group: 'target' as const, target: on.target, targetKey: on.targetKey } : { group: 'self' as const }
  return {
    id: `missing:${on?.targetKey ?? 'self'}:${key}`, name, kind: 'buff', ...where,
    missing: true, mode: 'countdown', startedTs: 0, durationMs: 0
  }
}

interface Checked {
  name: string
  petOnly: boolean
  group: boolean
}

/** Where one checked line belongs: its remembered cast (not for a group buff), else pet-only or you. */
function placeOf(key: string, c: Checked, castOn: CastOnMap): 'self' | 'pet' | { other: string } {
  const last = c.group ? undefined : castOn[key]
  if (last?.on === 'other') return { other: last.name }
  if (last) return last.on
  return c.petOnly ? 'pet' : 'self'
}

/** One checked line's reminders at its place: none when it is there. */
function remindersOf(
  key: string,
  name: string,
  place: ReturnType<typeof placeOf>,
  held: Held
): BuffTimerRow[] {
  if (place === 'self') return held.self.has(key) ? [] : [reminder(key, name)]
  if (place === 'pet') {
    return [...held.pets]
      .filter(([targetKey]) => held.targets.get(targetKey)?.has(key) !== true)
      .map(([targetKey, target]) => reminder(key, name, { targetKey, target }))
  }
  const targetKey = entityKeyOf(place.other)
  return held.targets.get(targetKey)?.has(key) ? [] : [reminder(key, name, { targetKey, target: place.other })]
}

/**
 * The reminder rows, one per checked beneficial line of this character's roster (`buffs.stats`) and
 * per place it belongs and is not. Presence is read from the model (`buffs.active`), not from
 * `shown`, so a buff hidden for display (a permanent one, with the perm chip off) is never missing.
 */
function missingRows(buffs: BuffsSnap, prefs: BuffAllowPrefs, castOn: CastOnMap, expected: ReadonlySet<string> | null): BuffTimerRow[] {
  const checked = new Map<string, Checked>()
  for (const stat of Object.values(buffs.stats)) {
    const key = timerNameKey(stat.spell)
    if (stat.cls !== 'buff' || checked.has(key) || !buffAllowAllowed(prefs, key) || (expected !== null && !expected.has(key))) continue
    checked.set(key, { name: stat.spell, petOnly: stat.petOnly === true, group: stat.landsOnGroup === true })
  }
  const held = holders(buffs)
  const out: BuffTimerRow[] = []
  for (const [key, c] of checked) out.push(...remindersOf(key, c.name, placeOf(key, c, castOn), held))
  return out.sort((a, b) => a.name.localeCompare(b.name))
}

/**
 * Put each reminder at the head of its own block: yours ahead of your rows, a pet's ahead of that
 * pet's first row (or after the last target row when the pet has none drawn). A buff that is already
 * gone is the soonest to need a recast, which is where the flat "time left" sort (`compareRows`,
 * ends at 0) puts them too, so both arrangements read the same.
 */
function placeReminders(rows: BuffTimerRow[], missing: BuffTimerRow[]): BuffTimerRow[] {
  const out = [...missing.filter((r) => r.group === 'self'), ...rows]
  for (const r of missing) {
    if (r.group !== 'target') continue
    const at = out.findIndex((row) => row.group === 'target' && row.targetKey === r.targetKey && row.missing !== true)
    if (at < 0) out.push(r)
    else out.splice(at, 0, r)
  }
  return out
}

/**
 * `shown` with the two options applied. Both at their default (the shipped answer) returns `shown` itself.
 * `castOn` (in the last argument, with `character`) is this character's remembered casts (shared/buffCastOn.ts); none keeps the first rule. `character` is the
 * attached character's key (`characterKey`): its pinned lines, when it has any, are the only ones missed.
 */
export function applyBuffOverlayOptions(
  shown: BuffTimerRow[],
  buffs: BuffsSnap,
  prefs: BuffAllowPrefs,
  { castOn = {}, character = null }: { castOn?: CastOnMap; character?: string | null } = {}
): BuffTimerRow[] {
  const whose = prefs.whose ?? DEFAULT_BUFF_WHOSE
  const inView = shownFor(whose, buffs)
  const rows = whose === DEFAULT_BUFF_WHOSE ? shown : shown.filter(inView)
  if (!prefs.optIn || prefs.showMissing !== true) return rows
  const missing = missingRows(buffs, prefs, castOn, expectedLines(prefs.expect, character)).filter(inView)
  if (missing.length === 0) return rows
  return placeReminders(rows, missing)
}

/** The rows that are running: the overlay header's count, which leaves the reminders out. */
export function runningRowCount(rows: readonly BuffTimerRow[]): number {
  return rows.reduce((n, row) => (row.missing === true ? n : n + 1), 0)
}
