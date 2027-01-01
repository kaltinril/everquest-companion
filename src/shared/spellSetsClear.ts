// spellSetsClear.ts - CLEAR ALL SPELL SETS OF THE CHARACTERS PICKED: what can be picked, what has to be typed, and what
// is said after (fork #64).
//
// The player: "something with double warnings to clear ALL spell lists across all characters". The owner, 2027-01-01:
// "users will have 2 prompts to verify before they continue, should probalby make them type somtehing like the
// characters name or something". The write is main/spellSetClear.ts, on the editor's own write path.
//
// Pure. Tests: tests/spellSetsClear.test.mts.

import type { SpellSetWriteRefusal } from './spellSetsEdit'
import type { SpellSetFile } from './spellSetsFile'
import { stagedChanges, type StagedSets } from './spellSetStage'

/** What is typed when more than one character is picked. */
export const CLEAR_PHRASE = 'clear spell sets'

/** Most files one request may name: a shape check, far past any real game folder. */
export const CLEAR_FILES_MAX = 500

type Who = Pick<SpellSetFile, 'character' | 'server'>

function whoKey(f: Who): string {
  return `${f.character}_${f.server}`.toLowerCase()
}

/** What the player has to type: the character's name for one character, else the phrase. */
export function clearPhrase(files: readonly Who[]): string {
  const first = files.at(0)
  return first !== undefined && new Set(files.map(whoKey)).size === 1 ? first.character : CLEAR_PHRASE
}

/** True when the phrase was typed. Capitals and spaces at the ends do not matter. */
export function clearTyped(typed: string, phrase: string): boolean {
  return phrase !== '' && typed.trim().toLowerCase() === phrase.toLowerCase()
}

/** One file as the picker lists it; `blocked` says why it has no tick. */
export interface ClearRow {
  file: SpellSetFile
  blocked: 'no-sets' | 'unsent' | null
}

/** One character's files. */
export interface ClearGroup {
  key: string
  character: string
  server: string
  rows: ClearRow[]
}

/**
 * The files by character, in the order given. A file with edits not sent yet has no tick: a clear would make them
 * edits of sets that are gone. The player sends or undoes them first.
 */
export function clearGroups(files: readonly SpellSetFile[], staged: Readonly<Record<string, StagedSets | undefined>>): ClearGroup[] {
  const groups = new Map<string, ClearGroup>()
  for (const file of files) {
    const key = whoKey(file)
    const group = groups.get(key) ?? { key, character: file.character, server: file.server, rows: [] }
    const edits = staged[file.file]
    const unsent = edits !== undefined && stagedChanges(edits).length > 0
    group.rows.push({ file, blocked: unsent ? 'unsent' : file.sets.length === 0 ? 'no-sets' : null })
    groups.set(key, group)
  }
  return [...groups.values()]
}

/** The files of some groups that can be ticked. */
export function clearableFiles(groups: readonly ClearGroup[]): SpellSetFile[] {
  return groups.flatMap((g) => g.rows.filter((r) => r.blocked === null).map((r) => r.file))
}

/** The ticked files, in the picker's order. A tick on a file that can no longer be cleared counts for nothing. */
export function tickedFiles(groups: readonly ClearGroup[], ticks: readonly string[]): SpellSetFile[] {
  return clearableFiles(groups).filter((f) => ticks.includes(f.file))
}

/** The ticks after a box over `names` was pressed: all of them, or none when all were ticked. */
export function toggleTicks(ticks: readonly string[], names: readonly string[]): string[] {
  const rest = ticks.filter((t) => !names.includes(t))
  return names.every((n) => ticks.includes(n)) ? rest : [...rest, ...names]
}

export function setCount(files: readonly Pick<SpellSetFile, 'sets'>[]): number {
  return files.reduce((n, f) => n + f.sets.length, 0)
}

export function setsText(n: number): string {
  return `${String(n)} spell set${n === 1 ? '' : 's'}`
}

/** One file as the renderer asks for it: the name, and the stamp of the read the player was shown. */
export interface SpellSetClearAsk {
  file: string
  expect: string
}

export type SpellSetClearRefusal = SpellSetWriteRefusal | 'not-confirmed'

/** `unsure`: the write went wrong and the file could not be put back. Its copy holds the sets. */
export type SpellSetClearState = 'cleared' | 'not-cleared' | 'unsure'

export interface SpellSetClearedFile {
  file: string
  state: SpellSetClearState
  /** The app's copy of the file as it was just before. */
  backup?: string
}

/** Every file asked for, in order, and the first thing that stopped it (null: nothing did). */
export interface SpellSetClearResult {
  reason: SpellSetClearRefusal | null
  /** The file it stopped at; absent when no one file was the reason. */
  at?: string
  /** `verify-failed` only: the file was put back as it was. */
  putBack?: boolean
  files: SpellSetClearedFile[]
}

export function clearedFiles(r: SpellSetClearResult): string[] {
  return r.files.filter((f) => f.state === 'cleared').map((f) => f.file)
}

/** The result's heading. */
export function clearTitle(r: SpellSetClearResult): string {
  if (r.reason === null) return 'Spell sets cleared'
  return r.files.some((f) => f.state !== 'not-cleared') ? 'Stopped part way' : 'Nothing was cleared'
}

export function clearStateText(state: SpellSetClearState): string {
  if (state === 'cleared') return 'cleared'
  return state === 'unsure' ? 'may be damaged, restore it from Copies' : 'not cleared'
}

/** Why it stopped. Says nothing about the other files: the list beside it does. */
export function clearReasonText(r: SpellSetClearResult): string {
  switch (r.reason) {
    case null:
      return ''
    case 'game-running':
      return 'EverQuest or its launcher is running. Close both fully, then try again.'
    case 'game-unknown':
      return 'The app could not tell whether EverQuest is running, so it did not write.'
    case 'changed-since-read':
      return 'The file changed after this list was read. Open this again to see it as it is now.'
    case 'read-failed':
      return 'The file could not be read.'
    case 'backup-failed':
      return 'The app could not keep a copy of the file first, so it did not write.'
    case 'write-failed':
      return 'The file could not be written. It is as it was.'
    case 'verify-failed':
      return r.putBack === true
        ? 'The file did not read back right, so it was put back as it was.'
        : 'The file did not read back right and could not be put back. Restore it from Copies.'
    case 'not-confirmed':
      return 'The words typed did not match.'
    default:
      return `The app could not do it (${r.reason}).`
  }
}
