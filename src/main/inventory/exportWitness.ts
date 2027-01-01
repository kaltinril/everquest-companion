// inventory/exportWitness.ts — WHAT THE LOG SAYS ABOUT AN INVENTORY EXPORT, asked of the engine after the export is read.
//
// Two answers wait for it: what left between two exports (`inventoryStorages.unjudged`, the probably-moved rule) and the
// `/who` before an export (a pending loadout export's `whoUnread`). Both are STORED as waiting by the read itself, so
// the read never waits for the engine and a closed app, a character switch or a dead engine loses nothing: the next
// time this character's log is live they are asked again.
//
// WHEN IT RUNS. After every inventory read, and each time the engine goes live on a log. It does nothing while the
// engine is not live on the active character's log: at a launch and a character switch the export is read before the
// engine has even been told of the new log, and the go-live edge is then the one that asks.
//
// THE ANSWER IS THIS CHARACTER'S, AND UP TO DATE. The `turn` moves with every character switch, reconnect and respawn,
// and an answer that lands in another turn is dropped. The player types `/who`, destroys or sells just before the
// export, so the engine must have folded everything that was in the log when the export was read: its mark is waited for.
//
// A LEAF (no Electron, no store): `exportWitnessNow.ts` hands in the world. session.ts and the engine client call
// `settleExports` through the slot, as `definePush.ts` does for the same import cycle.

import { archivesMatter, coversFrom, outflowBetween, ownWhoBefore, parseExportWitness, type ArchivedSpan, type ExportWitness } from '../../shared/exportWitness'
import type { WhoStated } from '../../shared/loadoutGear'
import type { OutflowSince, UnjudgedWindow } from '../../shared/outputs/storageSnapshots'

/** Whose exports: the store key, the live log, and whether that log is the character's only one. */
export interface WitnessedCharacter {
  charId: string
  logPath: string
  oneLog: boolean
}

/** What is stored as waiting for a character. */
export interface Waiting {
  windows: readonly UnjudgedWindow[]
  /** export times waiting for their `/who` */
  exports: readonly number[]
}

export interface ExportWitnessDeps {
  active: () => WitnessedCharacter | null
  /** the engine is live on the active character's log */
  live: () => boolean
  /** moves whenever the engine's world is replaced */
  turn: () => number
  waiting: (charId: string) => Waiting
  /** the live log's size on disk, or null when it cannot be seen */
  logSize: (logPath: string) => number | null
  /** the end of the last complete line the engine folded */
  mark: () => Promise<number | null>
  /** the `exportWitness` module's state */
  state: () => Promise<unknown>
  archived: (charId: string) => Promise<ArchivedSpan[]>
  stampKey: (ms: number) => string
  rest: (ms: number) => Promise<void>
  /** each waiting window's outflows, null when the log does not cover it */
  judge: (charId: string, outflows: (OutflowSince | null)[]) => void
  answerWho: (charId: string, answers: ReadonlyMap<number, WhoStated | null>) => void
  note: (line: string) => void
}

/** The engine reads a line within 400 ms of it being written; its mark is asked for this often. */
const MARK_EVERY_MS = 100
/** A mark that has not moved for this many asks is not catching up. */
const MARK_STILL = 50
/** The longest half-written last line: the mark waits before one, and nothing in it can be read yet. */
const PART_LINE_BYTES = 4_096

const none = (w: Waiting): boolean => w.windows.length === 0 && w.exports.length === 0
const sameWindows = (a: Waiting, b: Waiting): boolean => a.windows.length === b.windows.length && a.windows.every((w, i) => w.from === b.windows[i].from && w.to === b.windows[i].to)

/** Wait until the engine has folded the log as it is now. False: it did not, or its world was replaced. */
async function caughtUp(deps: ExportWitnessDeps, logPath: string, turn: number): Promise<boolean> {
  const size = deps.logSize(logPath)
  if (size === null) return false
  let last = -1
  for (let still = 0; still < MARK_STILL; still += 1) {
    const mark = await deps.mark()
    if (deps.turn() !== turn || mark === null) return false
    if (mark >= size) return true
    if (mark > last) still = 0
    last = mark
    await deps.rest(MARK_EVERY_MS)
  }
  return size - last < PART_LINE_BYTES
}

async function outflowsOf(deps: ExportWitnessDeps, c: WitnessedCharacter, w: ExportWitness, windows: readonly UnjudgedWindow[]): Promise<(OutflowSince | null)[]> {
  const askable = (win: UnjudgedWindow): boolean => win.from > 0 && win.to >= win.from
  const archives = windows.some((win) => askable(win) && archivesMatter(w, win.from, c.oneLog)) ? await deps.archived(c.charId) : []
  return windows.map((win) => {
    if (!askable(win) || !coversFrom(w, win.from, archives, { one: c.oneLog, key: deps.stampKey })) return null
    const left = outflowBetween(w, win.from, win.to)
    return (k) => left.get(k) ?? 0
  })
}

/** One ask. True when another export was read meanwhile, so there is more to ask. */
async function settleOnce(deps: ExportWitnessDeps): Promise<boolean> {
  const c = deps.active()
  if (c === null || !deps.live()) return false
  const asked = deps.waiting(c.charId)
  if (none(asked)) return false
  const turn = deps.turn()
  if (!(await caughtUp(deps, c.logPath, turn))) return false
  const w = parseExportWitness(await deps.state())
  if (w === null || deps.turn() !== turn) return false
  const outflows = await outflowsOf(deps, c, w, asked.windows)
  if (deps.turn() !== turn) return false
  deps.answerWho(c.charId, new Map(asked.exports.map((at) => [at, ownWhoBefore(w, at)])))
  const now = deps.waiting(c.charId)
  if (!sameWindows(asked, now)) return true
  if (asked.windows.length > 0) deps.judge(c.charId, outflows)
  return now.exports.length > 0
}

/** One run at a time; a call during a run makes it go round once more. */
export function createExportWitness(deps: ExportWitnessDeps): () => Promise<void> {
  let running: Promise<void> | null = null
  let again = false
  const run = async (): Promise<void> => {
    try {
      do {
        again = false
        if (await settleOnce(deps)) again = true
      } while (again)
    } catch (err) {
      // The answers go on waiting in the store; the next read or go-live asks again.
      deps.note(`inventory: the log could not be asked about the export (${err instanceof Error ? err.message : String(err)})`)
    } finally {
      running = null
    }
  }
  return () => {
    again = true
    running ??= run()
    return running
  }
}

let settle: (() => Promise<void>) | null = null

export function installExportWitness(next: (() => Promise<void>) | null): void {
  settle = next
}

/** An inventory export was read, or the engine went live: ask for what waits. Never throws, never waits. */
export function settleExports(): void {
  void settle?.()
}
