// spells/useSetClasses.ts - THE CLASSES A SAVED SET IS FOR, READ AND KEPT (fork #44).
//
// Three places can say it, the latest first: what the player picked for the set since the file was read, the classes
// of the suggestion saved into it (its mark, which an Undo takes away), and what the app kept under the set's name in
// the game file (src/shared/spellSetClasses.ts). A pick on a set the file holds is kept at once; everything else with
// the next good Send, under the names as sent.
//
// Relative imports and no MUI: node-tested in tests/spellSetClasses.test.mts.

import { useSyncExternalStore } from 'react'
import type { ClassAbbr } from '../../../../shared/classCombo'
import type { SpellSetDraft } from '../../../../shared/spellSetsEdit'
import type { SpellSetFile } from '../../../../shared/spellSetsFile'
import { classesAsSent, classesKept, parseSetClasses, type SetClasses, withSetClasses } from '../../../../shared/spellSetClasses'
import { readKey, writeKey } from './spellSetParty'
import { pickSetClasses, stageNow, type StageState, useStageState } from './spellSetStageStore'

export const SET_CLASSES_KEY = 'eq.spells.setClasses'

let stored: SetClasses | null = null
const listeners = new Set<() => void>()

function storedNow(): SetClasses {
  stored ??= parseSetClasses(readKey(SET_CLASSES_KEY))
  return stored
}

function subscribe(l: () => void): () => void {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

function keep(next: SetClasses): void {
  stored = next
  writeKey(SET_CLASSES_KEY, JSON.stringify(next))
  for (const l of listeners) l()
}

/** The name the game file holds for a set, which what is kept goes by; undefined for a set it does not hold. */
const fileName = (file: SpellSetFile, key: string): string | undefined => file.sets.find((s) => `slot:${String(s.slot)}` === key)?.name

/** A set's classes: picked now, the saved suggestion's, or kept. Undefined when nothing says. */
export function classesOfSet(file: SpellSetFile, key: string, from: { stage: StageState; kept: SetClasses }): readonly ClassAbbr[] | undefined {
  const picked = from.stage.classes[file.file]?.[key]
  if (picked !== undefined) return picked.length === 0 ? undefined : picked
  const mark = from.stage.saved[file.file]?.find((m) => m.key === key)
  const name = fileName(file, key)
  return mark?.classes ?? (name === undefined ? undefined : classesKept(from.kept, file.file, name))
}

/** The player says which classes a set is for. */
export function setClassesFor(file: SpellSetFile, key: string, classes: readonly ClassAbbr[]): void {
  pickSetClasses(file.file, key, classes)
  const name = fileName(file, key)
  if (name !== undefined) keep(withSetClasses(storedNow(), file.file, name, classes))
}

/** A good send: the sets' classes are kept under the names they were sent with. Before the staged sets are dropped. */
export function keepClassesAsSent(file: SpellSetFile, sets: readonly SpellSetDraft[]): void {
  const from = { stage: stageNow(), kept: storedNow() }
  const named = sets.map((s) => ({ name: s.name, classes: classesOfSet(file, s.key, from) }))
  if (named.some((s) => s.classes !== undefined) || from.kept[file.file] !== undefined) keep(classesAsSent(from.kept, file.file, named))
}

/** The classes kept for a set of any character file, by its name there (Copy in). */
export function classesInFile(file: string, name: string): readonly ClassAbbr[] | undefined {
  return classesKept(storedNow(), file, name)
}

export function useSetClassesOf(): (file: SpellSetFile, key: string) => readonly ClassAbbr[] | undefined {
  const stage = useStageState()
  const kept = useSyncExternalStore(subscribe, storedNow)
  return (file, key) => classesOfSet(file, key, { stage, kept })
}

export function resetSetClassesForTest(): void {
  stored = null
}
