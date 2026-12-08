// main/logArchive/autoArchive.ts — WITH THE SWITCH ON, THE LOG IS KEPT SMALL WITHOUT THE PLAYER.
//
// Owner, 2026-10-06: once Summarize and archive log is on, the player should never have to come
// back to the card. So the switch is the consent, and this archives the log whenever it passes
// AUTO_ARCHIVE_BYTES. It does the same thing the card's button does (`rotateNow`), so every
// preflight rule still holds: it waits while the engine is still reading the log, and it archives
// at most once per app run. One log it leaves alone: the log the player put back, which waits for
// Archive now (`autoArchiveDue`).
//
// When: once at launch, as soon as the engine has caught up on the log, then once a day. A month
// of play wrote ~300 MB (owner, 2026-10-06), so anything more often buys nothing. The check is a
// stat of the live log; the folder is read only once the log is over the limit.

import { statSync } from 'node:fs'
import { engineServeReadiness } from '../dataServer/engineClientHost'
import { logInfo } from '../errorLog'
import { characterId } from '../log/config'
import { getActiveCharacter } from '../session'
import { logArchiveOn } from '../storeLogArchive'
import type { LogArchiveReply } from '../../shared/logArchive/panel'
import { AUTO_ARCHIVE_BYTES, autoArchiveDue } from '../../shared/logArchive/preflight'
import { attachedFoldsSeveralLogs, attachedLogPutBack, learnEngineModules, refreshLackingHistories, rotateAutomatically } from './actions'
import { liveTooLarge } from './liveTooLarge'

const WAIT_FOR_ENGINE_MS = 30_000
const CHECK_EVERY_MS = 24 * 3600_000

let running = false

function liveBytes(): number {
  const c = getActiveCharacter()
  if (c === null) return 0
  try {
    return statSync(c.logPath).size
  } catch {
    return 0
  }
}

/** Archive now if the switch is on and the log is over the limit; null when there was nothing to do. */
export async function autoArchiveCheck(): Promise<LogArchiveReply | null> {
  const on = logArchiveOn()
  const bytes = liveBytes()
  // The folder is read only once the log is over the limit.
  const putBack = on && bytes >= AUTO_ARCHIVE_BYTES && attachedLogPutBack()
  if (putBack) logInfo('[everquest-companion] log archive (automatic): this log was put back, so it is left until Archive now')
  const c = getActiveCharacter()
  // A log already refused as too large is not captured again: that read costs up to a minute.
  const tooLarge = c !== null && (await liveTooLarge.check({ character: characterId(c), logPath: c.logPath }))
  if (on && tooLarge) logInfo('[everquest-companion] log archive (automatic): this log was refused as too large, so it is left alone')
  // One character with several names: the engine folds all their logs as one, so no capture of it
  // is one log's (actions.ts `attachedFoldsSeveralLogs`). Said once per check, and nothing is moved.
  const merged = on && bytes >= AUTO_ARCHIVE_BYTES && attachedFoldsSeveralLogs()
  if (merged) logInfo('[everquest-companion] log archive (automatic): this character has several names and the app reads all their logs as one history, so the automatic archive is off for it (a merged capture is never written as the archive of one log)')
  if (running || merged || !autoArchiveDue({ on, liveBytes: bytes, putBack, tooLarge })) return null
  running = true
  try {
    const r = await rotateAutomatically()
    logInfo(`[everquest-companion] log archive (automatic): ${r.message}`)
    return r
  } finally {
    running = false
  }
}

/** Called once at launch, after the session has started tailing. */
export function startAutoArchive(): void {
  const waiting = setInterval(() => {
    if (!engineServeReadiness().ok) return
    clearInterval(waiting)
    // Archives made before a module existed are filled in first, then the log is checked.
    void learnEngineModules()
      .then(() => refreshLackingHistories((line) => logInfo(`[everquest-companion] ${line}`)))
      .then(() => autoArchiveCheck())
      .catch((err: unknown) => logInfo(`[everquest-companion] log archive: launch check failed: ${(err as Error).message}`))
    setInterval(() => void autoArchiveCheck(), CHECK_EVERY_MS).unref()
  }, WAIT_FOR_ENGINE_MS)
  waiting.unref()
}
