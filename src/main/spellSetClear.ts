// spellSetClear.ts - CLEAR ALL SPELL SETS OF THE CHARACTER FILES PICKED (fork #64; words and rules in
// src/shared/spellSetsClear.ts).
//
// Not a second way to write: the guards, the forced copy and the checked write are spellSetSend.ts's. This only puts
// them in an order that is safe for many files:
//   1. check everything: the words typed, each name, the game closed, each file as the player was shown it;
//   2. keep a copy of every file, each read back;
//   3. read every file again, so a change made meanwhile stops it before the first write;
//   4. one file at a time: the game still closed, the file still as copied, write, read back.
// The first failure stops it. Files cleared before that stay cleared and are named: it cannot be all or nothing.
//
// A file with no sets is left alone. No Electron: tests/spellSetsClear.test.mts drives it in a temp folder.

import { join } from 'node:path'
import { pickCharacterFiles } from '../shared/macros/socials'
import { isCharacterFileName } from '../shared/spellSetBackups'
import { CLEAR_FILES_MAX, clearPhrase, clearTyped, type SpellSetClearAsk, type SpellSetClearedFile, type SpellSetClearResult } from '../shared/spellSetsClear'
import { parseSpellSets } from '../shared/spellSetsFile'
import { replaceSpellLoadouts, sameOutsideSpellLoadouts } from '../shared/spellSetsWrite'
import { gameRefusal, isCharacterFileOf, keepCopy, readExpected, type SpellSetWriteDeps, type WriteJob, writeKept } from './spellSetSend'
import { nodeGameFileIo } from './macros/gameFileSend'

export interface SpellSetClearRequest {
  folder: string
  files: readonly SpellSetClearAsk[]
  /** What the player typed in the second question. */
  typed: string
}

/** A run under way: each file's state so far. */
interface Run {
  req: SpellSetClearRequest
  deps: SpellSetWriteDeps
  files: SpellSetClearedFile[]
}

type Stop = Omit<SpellSetClearResult, 'files'>

/** What the renderer asked for, checked; null when it is not a list of different character files. */
export function readClearAsk(raw: unknown): SpellSetClearAsk[] | null {
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > CLEAR_FILES_MAX) return null
  const out: SpellSetClearAsk[] = []
  const seen = new Set<string>()
  for (const item of raw as unknown[]) {
    if (typeof item !== 'object' || item === null) return null
    const { file, expect } = item as Partial<SpellSetClearAsk>
    if (!isCharacterFileName(file) || typeof expect !== 'string' || seen.has(file.toLowerCase())) return null
    seen.add(file.toLowerCase())
    out.push({ file, expect })
  }
  return out
}

/** The write that empties one file's sets, or null when it has none. */
function clearJob(folder: string, file: string, before: Buffer): WriteJob | null {
  // latin1 both ways: every byte the section does not hold comes back as it was.
  const text = before.toString('latin1')
  if (parseSpellSets(text).length === 0) return null
  const next = Buffer.from(replaceSpellLoadouts(text, []), 'latin1')
  const check = (after: string): boolean => parseSpellSets(after).length === 0 && sameOutsideSpellLoadouts(text, after)
  return { folder, file, before, next, check }
}

/** Step 1. The writes to make, or what stopped it. */
async function checkAll({ req, deps }: Run): Promise<WriteJob[] | Stop> {
  if (!clearTyped(req.typed, clearPhrase(pickCharacterFiles(req.files.map((f) => f.file))))) return { reason: 'not-confirmed' }
  const io = deps.io ?? nodeGameFileIo
  for (const { file } of req.files) {
    if (!(await isCharacterFileOf(io, req.folder, file))) return { reason: 'not-a-character-file', at: file }
  }
  const game = await gameRefusal(deps)
  if (game !== null) return { reason: game }
  const jobs: WriteJob[] = []
  for (const { file, expect } of req.files) {
    const before = await readExpected(io, join(req.folder, file), expect)
    if (!Buffer.isBuffer(before)) return { reason: before, at: file }
    const job = clearJob(req.folder, file, before)
    if (job === null) continue
    if (!job.check(job.next.toString('latin1'))) return { reason: 'check-failed', at: file }
    jobs.push(job)
  }
  return jobs
}

/** Steps 2 and 3. A copy of every file, then every file still as copied. */
async function copyAll(run: Run, jobs: readonly WriteJob[]): Promise<Map<string, string> | Stop> {
  const { deps } = run
  const copies = new Map<string, string>()
  for (const job of jobs) {
    const backup = await keepCopy(job.file, job.before, deps)
    if (backup === null) return { reason: 'backup-failed', at: job.file }
    copies.set(job.file, backup)
    mark(run, job.file, { backup })
  }
  const io = deps.io ?? nodeGameFileIo
  for (const job of jobs) {
    const still = await io.read(join(job.folder, job.file)).catch(() => null)
    if (still?.equals(job.before) !== true) return { reason: 'changed-since-read', at: job.file }
  }
  return copies
}

function mark(run: Run, file: string, change: Partial<SpellSetClearedFile>): void {
  run.files = run.files.map((f) => (f.file === file ? { ...f, ...change } : f))
}

async function clear(run: Run): Promise<Stop> {
  const jobs = await checkAll(run)
  if (!Array.isArray(jobs)) return jobs
  const copies = await copyAll(run, jobs)
  if (!(copies instanceof Map)) return copies
  for (const job of jobs) {
    // The game may have been started since the first look.
    const game = await gameRefusal(run.deps)
    if (game !== null) return { reason: game, at: job.file }
    const result = await writeKept(job, copies.get(job.file) ?? '', run.deps)
    if (!result.ok) {
      if (result.reason !== 'verify-failed') return { reason: result.reason, at: job.file }
      const putBack = result.putBack === true
      if (!putBack) mark(run, job.file, { state: 'unsure' })
      return { reason: result.reason, at: job.file, putBack }
    }
    mark(run, job.file, { state: 'cleared' })
  }
  return { reason: null }
}

/** Clear the files' spell sets (steps at the top). Never throws: what was done is always in the answer. */
export async function clearSpellSets(req: SpellSetClearRequest, deps: SpellSetWriteDeps): Promise<SpellSetClearResult> {
  const run: Run = { req, deps, files: req.files.map((f) => ({ file: f.file, state: 'not-cleared' })) }
  try {
    const stop = await clear(run)
    return { ...stop, files: run.files }
  } catch {
    return { reason: 'unexpected', files: run.files }
  }
}
