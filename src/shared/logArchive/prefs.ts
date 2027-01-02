// shared/logArchive/prefs.ts — THE SWITCH for keeping log history (docs/plans/log-archive, step 1.0).
//
// OFF FOR EVERY PLAYER, and only the player turns it on (owner ruling, 2026-10-03). While it is off
// the app captures nothing, backs up nothing, moves nothing, and never opens the archive folder:
// every tab shows exactly what the engine served. Turning it off again hides archived history; the
// files stay on disk and come back when it is turned on.
//
// ABSENT MEANS OFF, which is the shipped behaviour, so the stored key is additive and optional
// with no schema bump and no migration (the `buffTrust` precedent in storeShape.ts).
//
// ZERO-IMPORT, so the main-side adapter and the node tests read the same normalizer.

/** The archive refused this log as too large (`tooLarge.ts`): which log, how long, and which app. */
export interface ArchiveRefusal {
  headSha256: string
  bytes: number
  appVersion: string
}

/**
 * The log size, in MB, past which the log is archived automatically (fork #68). 100 is what it was before it
 * could be chosen: a log that reads in about 20 s at launch.
 *
 * The smallest: play writes about 10 MB a day, so less would mean an archive at nearly every start, and every
 * archive stays in memory (about 13 MB each). The largest: the archive cannot summarize a log whose loot reply is
 * over `MAX_MESSAGE_CHARS`, and on the densest log measured that is at 622 MB (docs/community/plans/
 * 2026-11-19-reading-log-robustness.md). A limit above it would be a log that is never archived.
 */
export const ARCHIVE_AT_DEFAULT_MB = 100
export const ARCHIVE_AT_MIN_MB = 10
export const ARCHIVE_AT_MAX_MB = 500

/** A size held to the bounds, in whole MB. */
function boundedMb(mb: number): number {
  return Math.min(ARCHIVE_AT_MAX_MB, Math.max(ARCHIVE_AT_MIN_MB, Math.round(mb)))
}

/** What the player typed as a size, or undefined while it is not a number. */
export function typedArchiveAtMb(text: string): number | undefined {
  const mb = text.trim() === '' ? NaN : Number(text)
  return Number.isFinite(mb) ? boundedMb(mb) : undefined
}

/** The persisted log-archive prefs. A blob so the feature can grow without a second shape. */
export interface LogArchivePrefs {
  /** Summarize and archive log: archive on the player's click, and show archived history on the tabs. */
  enabled: boolean
  /** The player's own size in MB; absent means `ARCHIVE_AT_DEFAULT_MB`. Read it with `archiveAtMb`. */
  archiveAtMb?: number
  /** By character id. Absent when no log was refused. */
  refusedTooLarge?: Record<string, ArchiveRefusal>
}

/** OFF. Nothing turns it on except the player. */
export const DEFAULT_LOG_ARCHIVE_PREFS: LogArchivePrefs = { enabled: false }

function isRefusal(v: unknown): v is ArchiveRefusal {
  if (v === null || typeof v !== 'object') return false
  const r = v as Partial<ArchiveRefusal>
  return typeof r.headSha256 === 'string' && typeof r.appVersion === 'string' && Number.isFinite(r.bytes)
}

/** Only well-formed records survive; a damaged one means the archive simply tries again. */
function refusalsIn(raw: unknown): Record<string, ArchiveRefusal> {
  if (raw === null || typeof raw !== 'object') return {}
  return Object.fromEntries(Object.entries(raw).filter((entry): entry is [string, ArchiveRefusal] => isRefusal(entry[1])))
}

/** A stored size; a damaged one (not a number, zero or less) is dropped, so the default holds. */
function storedMb(raw: unknown): { archiveAtMb?: number } {
  return typeof raw === 'number' && Number.isFinite(raw) && raw > 0 ? { archiveAtMb: boundedMb(raw) } : {}
}

/** The size in force, in MB. */
export function archiveAtMb(prefs: LogArchivePrefs): number {
  return prefs.archiveAtMb ?? ARCHIVE_AT_DEFAULT_MB
}

/** Defaulted from `unknown`. Anything but a literal `true` reads as off. */
export function normalizeLogArchivePrefs(raw: unknown): LogArchivePrefs {
  if (raw === null || typeof raw !== 'object') return { ...DEFAULT_LOG_ARCHIVE_PREFS }
  const stored = raw as { enabled?: unknown; archiveAtMb?: unknown; refusedTooLarge?: unknown }
  const refused = refusalsIn(stored.refusedTooLarge)
  return {
    enabled: stored.enabled === true,
    ...storedMb(stored.archiveAtMb),
    ...(Object.keys(refused).length === 0 ? {} : { refusedTooLarge: refused })
  }
}
