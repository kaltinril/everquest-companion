// spells/spellSetStageStore.ts - THE STAGED SPELL SET CHANGES, ONE VALUE FOR THE WINDOW (fork #13).
//
// Owner, 2026-12-01: every edit to a saved set, and every "Save as new set" or "Overwrite" of a suggestion, stays in
// the app with Undo until Send. The view unmounts on every app tab switch (AGENTS.md), so `useState` would lose the
// edits: they live here, per character file, in memory (a restart starts from the file again).
//
// Also held here: the names learned for spell ids (picked from the spell panel, saved from a suggestion), the picked
// set and gem per file, the last send's answer, the sets a suggestion was saved into (fork #64), and the classes the
// player gave a set that is not sent yet (fork #44). Those marks are checked at every change of the staged sets, so
// none outlives its set, its undo or its send.
//
// The rules are src/shared/spellSetStage.ts. Relative imports and no MUI: node-tested in
// tests/spellSetStageStore.test.mts.

import { useEffect, useMemo, useSyncExternalStore } from 'react'
import type { ClassAbbr } from '../../../../shared/classCombo'
import type { SpellSetDraft } from '../../../../shared/spellSetsEdit'
import type { SpellSetFile } from '../../../../shared/spellSetsFile'
import { liveMarks, marksAfterUndo, type SavedMark, stageEdit, stageOf, stageRebase, stageUndo, stageUndoAll, type StagedSets, withMark } from '../../../../shared/spellSetStage'

/** The pick in one file: a set (by draft key) and a gem (0-based); no gem picked is null. */
export interface StagePick {
  key: string | null
  gem: number | null
}

export interface StageState {
  files: Readonly<Record<string, StagedSets>>
  /** Spell id to name, learned in the app; the file reply's names cover the rest. */
  names: Readonly<Record<string, string>>
  picks: Readonly<Record<string, StagePick>>
  /** The last send's (or restore's) answer per file. */
  said: Readonly<Record<string, string>>
  /** The sets a suggestion was saved into per file, the latest last. */
  saved: Readonly<Record<string, readonly SavedMark[]>>
  /** The classes picked for a set since the file was read, per file and draft key; sent or dropped with the sets. */
  classes: Readonly<Record<string, Readonly<Record<string, readonly ClassAbbr[]>>>>
}

const EMPTY: StageState = { files: {}, names: {}, picks: {}, said: {}, saved: {}, classes: {} }
let state: StageState = EMPTY
const listeners = new Set<() => void>()

function subscribe(l: () => void): () => void {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

function put(next: StageState): void {
  if (next === state) return
  state = next
  for (const l of listeners) l()
}

function without<T>(record: Readonly<Record<string, T>>, key: string): Record<string, T> {
  return Object.fromEntries(Object.entries(record).filter(([k]) => k !== key))
}

/** The file's staged sets put in, with the marks that are still true of them. */
function withFile(file: SpellSetFile, staged: StagedSets, marksNow: typeof liveMarks = liveMarks): StageState {
  const was = state.files[file.file]
  if (was === staged) return state
  // Other sets under the same keys (the file was read afresh), or a set that is gone: its picked classes go with it.
  const held = was !== undefined && was.base !== staged.base && was.sets !== staged.sets ? {} : (state.classes[file.file] ?? {})
  const classes = Object.fromEntries(Object.entries(held).filter(([key]) => staged.sets.some((s) => s.key === key)))
  const next = { ...state, files: { ...state.files, [file.file]: staged }, classes: { ...state.classes, [file.file]: classes } }
  const marks = state.saved[file.file]
  return marks === undefined ? next : { ...next, saved: { ...state.saved, [file.file]: marksNow(marks, was, staged) } }
}

/** The file's staged sets now, met with this read of it (stageRebase). */
function entryFor(file: SpellSetFile): StagedSets {
  return stageRebase(state.files[file.file], file)
}

/** A read of the file reached a pane: keep the staged sets in step with it. */
export function syncStagedFile(file: SpellSetFile): void {
  put(withFile(file, entryFor(file)))
}

/** One pure edit to the file's staged sets (`tag`: a run of edits that is one Undo step). */
export function editStaged(file: SpellSetFile, change: (sets: SpellSetDraft[]) => SpellSetDraft[], tag: string | null = null): void {
  put(withFile(file, stageEdit(entryFor(file), change, tag)))
}

export function undoStaged(file: SpellSetFile): void {
  const was = entryFor(file)
  put(withFile(file, stageUndo(was), (marks, _, now) => marksAfterUndo(marks, was, now)))
}

export function undoAllStaged(file: SpellSetFile): void {
  put(withFile(file, stageUndoAll(entryFor(file))))
}

/** After a good send or restore: nothing staged; the next read starts the file over. */
export function dropStaged(fileName: string): void {
  if (state.files[fileName] === undefined) return
  put({ ...state, files: without(state.files, fileName), saved: without(state.saved, fileName), classes: without(state.classes, fileName) })
}

export function learnSpellNames(names: Readonly<Record<string, string>>): void {
  const fresh = Object.keys(names).some((id) => state.names[id] !== names[id])
  if (fresh) put({ ...state, names: { ...state.names, ...names } })
}

export function pickStaged(fileName: string, pick: StagePick): void {
  const was = state.picks[fileName]
  if (was?.key === pick.key && was.gem === pick.gem) return
  put({ ...state, picks: { ...state.picks, [fileName]: pick } })
}

/** The last answer for a file; null clears it. */
export function sayStaged(fileName: string, text: string | null): void {
  put({ ...state, said: text === null ? without(state.said, fileName) : { ...state.said, [fileName]: text } })
}

/**
 * A suggestion was saved into a set: after the edit itself, which would drop a mark with no set. It also clears the
 * last send's "Sent.", which would read as if this set were sent.
 */
export function markSaved(fileName: string, mark: SavedMark): void {
  const classes = { ...state.classes, [fileName]: without(state.classes[fileName] ?? {}, mark.key) }
  put({ ...state, said: without(state.said, fileName), classes, saved: { ...state.saved, [fileName]: withMark(state.saved[fileName] ?? [], mark) } })
}

/** The classes the player says a set is for; kept for good with the next send (useSetClasses.ts). */
export function pickSetClasses(fileName: string, key: string, classes: readonly ClassAbbr[]): void {
  put({ ...state, classes: { ...state.classes, [fileName]: { ...state.classes[fileName], [key]: classes } } })
}

/** The state now, outside React (tests, handlers). */
export function stageNow(): StageState {
  return state
}

export function resetStageForTest(): void {
  state = EMPTY
}

export function useStageState(): StageState {
  return useSyncExternalStore(subscribe, () => state)
}

/**
 * A file's staged sets for a pane: kept in step with the read the pane holds, and the file's own
 * sets (nothing staged) until the store has an entry. Null with no file.
 */
export function useStagedFile(file: SpellSetFile | undefined): StagedSets | null {
  const held = useStageState().files
  useEffect(() => {
    if (file !== undefined) syncStagedFile(file)
  }, [file])
  const fallback = useMemo(() => (file === undefined ? null : stageOf(file)), [file])
  if (file === undefined) return null
  return held[file.file] ?? fallback
}
