// loadoutPins.ts - YOUR OWN PICKED CLASSES ON THE SPELL SETS TAB, and how long a pick lasts.
//
// A pick is filed under the character it was made on, with the loadout the app detected at the time.
// It stands while that loadout stands. When the log shows another one the pick ends and the tab
// follows detection again (owner, 2027-01-01, fork #64): a trio picked weeks ago was still planning
// sets for classes the player no longer had.
//
// WHAT ENDS A PICK IS EVIDENCE OF ANOTHER LOADOUT, never the lack of evidence. Detection is empty at
// launch, on a character switch and while the log is read, and partly known for a while after a class
// swap. None of those ends a pick by itself (`stepClassPin`).
//
// Pure: no React, no storage. LoadoutClasses.tsx keeps the text; this file reads it back.

import { isClassAbbr, MAX_COMBO_SLOTS, type ClassAbbr } from './classCombo'

/** One character's pick. `classes` empty: that character cleared the picker and follows detection. */
export interface ClassPin {
  classes: ClassAbbr[]
  /** The detected classes it was made on, as far as they were known; null for a pick from before they were kept. */
  on: ClassAbbr[] | null
  /** `on` is the whole loadout, not the part known so far. */
  full: boolean
}

/** The picks by character name (`'*'` while no character is attached, and read only then). */
export type OwnClassPins = Record<string, ClassPin>

/** What the log says now: the classes it is sure of, and whether those are all of them. */
export interface DetectedLoadout {
  classes: readonly ClassAbbr[]
  full: boolean
}

/** The classes of one stored row: deduped, closed-set, capped at a loadout's three. */
export function loadoutClassList(raw: unknown): ClassAbbr[] {
  if (!Array.isArray(raw)) return []
  const out: ClassAbbr[] = []
  for (const c of raw) {
    if (isClassAbbr(c) && !out.includes(c) && out.length < MAX_COMBO_SLOTS) out.push(c)
  }
  return out
}

/** Are these the same classes, in any order? */
export function sameClassSet(a: readonly ClassAbbr[], b: readonly ClassAbbr[]): boolean {
  return a.length === b.length && a.every((c) => b.includes(c))
}

const following = (): ClassPin => ({ classes: [], on: null, full: false })

/** One stored pick. A bare list is the older shape: the pick with no word of the loadout it was made on. */
function pinOf(raw: unknown): ClassPin | null {
  if (Array.isArray(raw)) return { classes: loadoutClassList(raw), on: null, full: false }
  if (typeof raw !== 'object' || raw === null) return null
  const row = raw as { classes?: unknown; on?: unknown; full?: unknown }
  if (!Array.isArray(row.classes)) return null
  const on = Array.isArray(row.on) ? loadoutClassList(row.on) : null
  return { classes: loadoutClassList(row.classes), on, full: row.full === true && on !== null && on.length > 0 }
}

/** The picks out of their stored text. Unreadable text is no picks, never a throw. */
export function readOwnClassPins(text: string | null): OwnClassPins {
  if (text === null || text === '') return {}
  try {
    const raw = JSON.parse(text) as unknown
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return {}
    const out: [string, ClassPin][] = []
    for (const [who, entry] of Object.entries(raw)) {
      const pin = pinOf(entry)
      if (pin !== null) out.push([who, pin])
    }
    return Object.fromEntries(out)
  } catch {
    return {}
  }
}

/**
 * This character's pick, or null while it follows detection. Its OWN only: a pick made with no
 * character attached, and the one pick there was before picks were per character, applied to every
 * character that had none (fork #64).
 */
export function ownClassPin(pins: OwnClassPins, me: string): ClassPin | null {
  if (!Object.prototype.hasOwnProperty.call(pins, me)) return null
  return pins[me].classes.length === 0 ? null : pins[me]
}

/** The picks with this character's set, made on `now` (null: the log is not read yet). Empty clears it. */
export function withOwnClassPin(pins: OwnClassPins, me: string, next: readonly ClassAbbr[], now: DetectedLoadout | null): OwnClassPins {
  const classes = loadoutClassList(next)
  const pin = classes.length === 0 ? following() : { classes, on: [...(now?.classes ?? [])], full: now !== null && now.full && now.classes.length > 0 }
  return { ...pins, [me]: pin }
}

/** Does `now` show a loadout other than the one `on` was? */
function changed(on: readonly ClassAbbr[], full: boolean, now: DetectedLoadout): boolean {
  if (full) return now.full ? !sameClassSet(on, now.classes) : now.classes.some((c) => !on.includes(c))
  if (now.full) return on.some((c) => !now.classes.includes(c))
  return new Set([...on, ...now.classes]).size > MAX_COMBO_SLOTS
}

/**
 * THE PICK AFTER THE LOG HAS SPOKEN: the same object while nothing changed, the pick with more of
 * its loadout known, or null once the loadout is another one.
 *
 * Call it only with a detection the log has settled on (read to its end), never one still loading.
 * A pick from before the loadout was kept ends at the first whole loadout that is not the pick: it
 * cannot say what it was made on, and those old picks are the ones that were reported.
 */
export function stepClassPin(pin: ClassPin, now: DetectedLoadout): ClassPin | null {
  if (now.classes.length === 0) return pin
  if (pin.on === null) {
    if (!now.full) return pin
    return sameClassSet(pin.classes, now.classes) ? { ...pin, on: [...now.classes], full: true } : null
  }
  if (changed(pin.on, pin.full, now)) return null
  if (pin.full) return pin
  const on = [...new Set([...pin.on, ...now.classes])]
  return now.full || on.length > pin.on.length ? { ...pin, on, full: now.full } : pin
}

/** Every pick after `me`'s has been stepped; the same object when nothing changed. An ended pick stays ended. */
export function stepOwnClassPins(pins: OwnClassPins, me: string, saved: string, now: DetectedLoadout): OwnClassPins {
  const pin = ownClassPin(pins, saved)
  if (pin === null) return pins
  const next = stepClassPin(pin, now)
  return next === pin ? pins : { ...pins, [me]: next ?? following() }
}
