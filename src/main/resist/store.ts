// Where the resist ledger lives: the shipped baseline, plus this user's own logs (JOS-382).
//
// TWO SOURCES, MERGED AT READ, AND THIS APP WRITES NEITHER:
//
//   1. THE COMMITTED BASELINE — `resistBaseline.json`, mined by `scripts/gen-resist-baseline.ts`
//      and shipped as a file beside the main bundle, read on first use (data/corpusFiles.ts says
//      how the bundle finds its copy).
//   2. THIS USER'S OWN LOGS — `<userData>/resist-ledger.json` and its journal, one bucket per
//      character. THE ENGINE FOLDS THE LOG AND IS THE ONE WRITER (engined/src/state.rs). This file
//      reads it once per launch; what the engine files after that arrives row by row (`live.ts`).
//
// The file is a REGISTER: counts filed under the source that produced them, no verdicts. Every R,
// every interval and every "nearly immune" is derived on demand in `profile.ts`.
//
// AND THE FILE HALF IS NOT HERE (JOS-419). Surviving a torn read — the salvage that keeps the
// corrupt bytes beside themselves — lives in `ledgerFile.ts`, which imports no Electron and is
// therefore drivable by a node test. This module knows the paths and owns the logger.

import { app } from 'electron'
import { join } from 'node:path'
import { logError } from '../errorLog'
import { readJsonChunked } from '../jsonChunkRead'
import type { ResistLedger, ResistRow } from '../../shared/resistTypes'
import { ResistLedgerStore } from './ledger'
import { LiveResistLedger } from './liveLedger'
import { isLedgerSource, loadUserLedgerFile, type LedgerSource } from './ledgerFile'
import { wasMovedThisRun } from '../logArchive/engineBuckets'
import { LEDGER_SHAPE, readEngineState } from '../dataServer/stateJournal'
// The committed baseline: a file shipped beside the main build, read on first use (corpusFiles.ts).
import { readCorpus } from '../data/corpusFiles'
import { unpackBaseline, type PackedResistBaseline } from './baselineFile'

/**
 * Bump to invalidate every user ledger in the field. The baseline carries its own schema.
 *
 * VERSION 2 (JOS-397): rows carry the ISO week they were observed in. A version-1 row pooled its
 * counts ACROSS weeks and no migration can un-pool them — the honest upgrade is the re-fold this app
 * does from the log on every launch.
 *
 * VERSION 3 (JOS-400) IS A DELETION, and it is a bump precisely because the thing deleted was ON
 * DISK. Version 2 also wrote the run detector's per-(mob, spell) outcome rings beside the rows; the
 * detector is gone, nothing reads a ring any more, and a field ledger written by version 2 would
 * otherwise keep carrying kilobytes of them forward forever. Rows are unaffected in shape — they are
 * simply re-folded from the log, as they are on every launch.
 */
export const RESIST_LEDGER_VERSION = 3

let baseline: ResistLedger | null = null

/** The committed baseline, typed. Read-only, re-seeded from the bundle on every launch. The file is
 *  packed as tuples (baselineFile.ts); it is unpacked once and the one ledger is shared after. */
export function baselineLedger(): ResistLedger {
  baseline ??= unpackBaseline(readCorpus('resistBaseline') as PackedResistBaseline)
  return baseline
}

function userLedgerPath(): string {
  return join(app.getPath('userData'), 'resist-ledger.json')
}

/**
 * The user's buckets, and a line in `errors.log` when the file was anything other than ordinary.
 * A torn file is salvaged and PRESERVED beside itself rather than lost — `ledgerFile.ts` holds the
 * mechanics and the argument; this is the half that knows where the log is.
 *
 * THE FILE AS THE ENGINE HOLDS IT: amended by the journal beside it (`dataServer/stateJournal.ts`),
 * which since 2026-12-05 spans launches and is folded in only once it passes half the file, so the
 * file alone can be sessions behind. A file that is missing, unreadable or not JSON goes on to
 * `loadUserLedgerFile`, which owns those cases. A torn file it put back is read again the same way:
 * when its own text came back whole, its journal applies to it.
 */
function loadUserSources(): LedgerSource[] {
  const path = userLedgerPath()
  const inFile = (): LedgerSource[] | null => {
    const read = readEngineState(path, LEDGER_SHAPE)
    if (read === null) return null
    return read.doc.version === RESIST_LEDGER_VERSION ? (read.doc.sources as unknown[]).filter(isLedgerSource) : []
  }
  const whole = inFile()
  if (whole !== null) return whole
  const load = loadUserLedgerFile(path, RESIST_LEDGER_VERSION)
  if (load.notice !== undefined) logError('main:resistLedger', { message: load.notice })
  return inFile() ?? load.sources
}

let live: LiveResistLedger | null = null

/** The ledger once it has been read, or null. */
export function loadedResistLedger(): LiveResistLedger | null {
  return live
}

/** The merged ledger, read now when nothing has read it yet. */
export function liveResistLedger(): LiveResistLedger {
  if (live !== null) return live
  const created = new ResistLedgerStore()
  created.seed(baselineLedger())
  for (const src of loadUserSources()) created.bucket(src.key).seed(src.rows)
  return install(created)
}

function install(store: ResistLedgerStore): LiveResistLedger {
  live = new LiveResistLedger(store, wasMovedThisRun)
  return live
}

let loading: Promise<void> | null = null

/**
 * THE SAME READ, OFF THE MAIN THREAD (audit item 2), and the door every caller that can wait uses.
 * The owner's ledger is 24 MB (2027-01-01) and reading it above holds main for about 450 ms. This
 * reads the file on a worker and seeds each bucket from ~512 KB slices as they arrive
 * (jsonChunkRead.ts), then installs the ledger if nothing beat it to it. Every failure falls back to
 * the synchronous read, which owns the salvage and the quarantine, so nothing is handled twice.
 */
export function loadResistLedger(): Promise<void> {
  if (live !== null) return Promise.resolve()
  loading ??= readLedger().finally(() => {
    loading = null
  })
  return loading
}

async function readLedger(): Promise<void> {
  const created = new ResistLedgerStore()
  created.seed(baselineLedger())
  const accepted = new Map<number, string>()
  const res = await readJsonChunked(
    userLedgerPath(),
    // `journal`: the worker applies the engine's journal before it slices (loadUserSources above).
    { key: 'sources', each: 'rows', expectHead: { version: RESIST_LEDGER_VERSION }, journal: LEDGER_SHAPE },
    {
      item: (index, item) => {
        if (isLedgerSource({ ...item, rows: [] })) accepted.set(index, item.key as string)
      },
      chunk: (rows, index) => {
        const key = index === undefined ? undefined : accepted.get(index)
        if (key !== undefined) created.bucket(key).seed(rows as ResistRow[])
      }
    }
  )
  if (live !== null) return
  if (res.ok) install(created)
  else liveResistLedger()
}

/** When the shipped data was mined, for the UI's "differs from shipped data" wording. */
export function baselineFrozenAt(): string | null {
  return baselineLedger().frozenAt ?? null
}
