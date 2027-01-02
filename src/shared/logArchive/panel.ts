// shared/logArchive/panel.ts — what the Log archive card draws, and the words it uses.
//
// Main assembles a `LogArchiveStatus` after every action and hands it back with the outcome, so
// the card never has to piece state together from separate calls.

import type { HeldReason } from './eligible'
import type { SegmentState } from './segment'

export interface SegmentRow {
  id: string
  state: SegmentState
  firstStamp: string
  lastStamp: string
  logBytes: number
  /** Archive size on disk, once backed up. */
  gzBytes: number | null
  archivePath: string | null
  /** Lines in the archive that the stored totals do not count (phase 3's capture window). */
  gapLines: number
  /** The app version that captured it (step 5.3). */
  app: string
  /** True when a different engine build than the running one produced its totals. */
  olderEngine: boolean
}

export interface DumpAdvice {
  inventoryMs: number | null
  factionsMs: number | null
  /** True when either dump is missing or older than the log's last write. */
  stale: boolean
}

export interface LogArchiveStatus {
  enabled: boolean
  /** The size, in MB, past which the log is archived automatically (prefs.ts `archiveAtMb`). */
  archiveAtMb: number
  /** Where segments and archives are kept. */
  dir: string
  live: { path: string; bytes: number; modifiedMs: number } | null
  segments: SegmentRow[]
  /** The kept ones among `segments`: the archived logs the card lists. `segments` keeps every
   *  state, because the trial scripts read a fresh backup's id from it. */
  archived: SegmentRow[]
  /** The newest kept segment: the only one that can be put back. */
  newestSealedId: string | null
  /** Sealed segments not being shown, with the reason in plain words. */
  held: { id: string; text: string }[]
  /** Files in the folder that could not be read. */
  skipped: { file: string; reason: string }[]
  dumps: DumpAdvice | null
  /** Why archiving the log is not possible right now; empty when it is. */
  rotateBlockers: string[]
  /** The player put this log back, so the automatic archive leaves it until Archive now. */
  autoPaused: boolean
  /** Why the last automatic archive of this log stopped, or that the launch put the log back after
   *  an archive it could not finish, until an archive succeeds. Kept in memory. */
  autoFailed: string | null
  /** An action in progress, if any. */
  busy: string | null
}

export interface LogArchiveReply {
  ok: boolean
  /** What happened, or why not, in plain words. */
  message: string
  status: LogArchiveStatus
}

/** What the switch does right now. A log the player put back is left alone until Archive now. */
export function switchCaption(st: Pick<LogArchiveStatus, 'enabled' | 'archiveAtMb' | 'autoPaused'>): string {
  const limit = `${String(st.archiveAtMb)} MB`
  if (!st.enabled) return `Off. Keeps your log small: past ${limit}, it is archived and a fresh one starts, and your kills, loot and levels keep showing.`
  if (st.autoPaused) return 'On. You put this log back, so it stays whole until you press Archive now.'
  return `On. Past ${limit}, your log is archived and a fresh one starts.`
}

/**
 * The log is over the size and no check has run since: the player just chose a smaller one, or it grew past it while
 * playing. Changing the size never archives by itself, so the card says when it will. Null when that is not so, or
 * when another line of the card already says why the log waits.
 */
export function pastLimitNote(
  st: Pick<LogArchiveStatus, 'enabled' | 'archiveAtMb' | 'autoPaused' | 'autoFailed' | 'rotateBlockers'> & { live: { bytes: number } | null }
): string | null {
  const waits = st.enabled && !st.autoPaused && st.autoFailed === null && st.rotateBlockers.length === 0
  if (!waits || st.live === null || st.live.bytes < st.archiveAtMb * 1024 ** 2) return null
  return `Your log is already past ${String(st.archiveAtMb)} MB. The app archives it at its next start or daily check.`
}

/** The held reasons in the player's words. */
export const HELD_TEXT: Readonly<Record<HeldReason, string>> = {
  'live-log-contains-it': 'Your current log still contains this stretch, so it is already counted.',
  'overlaps-live-log':
    'Your current log starts before this stretch ends, so the two may overlap. It is held back so nothing is counted twice.',
  'sealed-this-attach': 'Kept during this session. It is shown from the next launch.',
  'contained-in-a-later-archive': 'A later backup of the same log covers this one.',
  'overlaps-another-archive': 'Overlaps another archive in time, so it is held back so nothing is counted twice.'
}
