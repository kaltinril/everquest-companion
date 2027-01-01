// spellSetClasses.ts - THE CLASSES A SAVED SPELL SET IS FOR, KEPT BY THE APP (fork #44).
//
// typical-usual-chaos, 2026-12-19: "Pick classes: up to 3 classes, saved with that spell set file, so each set keeps
// its own build". The game's file has no room for them (and a label guessed from a set's spells was wrong, owner
// 2026-12-01), so the app keeps them beside it, by character file and set name. They are what the player picked, or
// what a suggestion saved as that set was made for; never a guess.
//
// A NAME IS ALL A SET HAS. A rename made in the app carries them along when it is sent; one made in the game loses
// them. Until a set is sent its classes sit with the staged edits (spellSetStageStore.ts), because an unsent set may
// be undone and its name may change with every key.
//
// Pure: no React, no Electron. Tests: tests/spellSetClasses.test.mts.

import { CLASS_ABBRS, MAX_COMBO_SLOTS, type ClassAbbr } from './classCombo'

/** Character file to set name (folded) to classes. */
export type SetClasses = Readonly<Record<string, Readonly<Record<string, readonly ClassAbbr[]>>>>

const fold = (name: string): string => name.trim().toLowerCase()

/** Known classes, each once, at most three. */
export function readClasses(raw: unknown): ClassAbbr[] {
  if (!Array.isArray(raw)) return []
  const known = raw.filter((c): c is ClassAbbr => CLASS_ABBRS.includes(c as ClassAbbr))
  return [...new Set(known)].slice(0, MAX_COMBO_SLOTS)
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/** The stored text read back; what cannot be read is left out, never an error. */
export function parseSetClasses(raw: string | null): SetClasses {
  let o: unknown = null
  try {
    o = raw === null ? null : JSON.parse(raw)
  } catch {
    return {}
  }
  if (!isRecord(o)) return {}
  const files = Object.entries(o).flatMap(([file, sets]) => {
    const kept = isRecord(sets) ? Object.entries(sets).flatMap(([name, c]) => (readClasses(c).length === 0 ? [] : [[fold(name), readClasses(c)] as const])) : []
    return kept.length === 0 ? [] : [[file, Object.fromEntries(kept)] as const]
  })
  return Object.fromEntries(files)
}

/** The classes kept with a set; undefined when there are none. */
export function classesKept(all: SetClasses, file: string, name: string): readonly ClassAbbr[] | undefined {
  return all[file]?.[fold(name)]
}

/** The store with a set's classes changed; an empty list forgets them. */
export function withSetClasses(all: SetClasses, file: string, name: string, classes: readonly ClassAbbr[]): SetClasses {
  const rest = Object.fromEntries(Object.entries(all[file] ?? {}).filter(([n]) => n !== fold(name)))
  return { ...all, [file]: classes.length === 0 ? rest : { ...rest, [fold(name)]: readClasses(classes) } }
}

/** The file's sets as they were sent, each with its classes: what is kept from then on. A set that is gone is forgotten. */
export function classesAsSent(all: SetClasses, file: string, sets: readonly { name: string; classes: readonly ClassAbbr[] | undefined }[]): SetClasses {
  const kept = sets.flatMap((s) => (s.classes === undefined || s.classes.length === 0 ? [] : [[fold(s.name), readClasses(s.classes)] as const]))
  return { ...all, [file]: Object.fromEntries(kept) }
}
