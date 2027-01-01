// inventory/exportWitnessNow.ts — exportWitness.ts wired to the app: the active character, the engine client, the store
// and the archive folder. Installed once at boot (index.ts).

import { statSync } from 'node:fs'
import { IPC } from '../../shared/ipc'
import { EXPORT_WITNESS_MODULE, type ArchivedSpan } from '../../shared/exportWitness'
import { stampKeyOf } from '../../shared/gapsAllCharacters'
import { answerWho, unreadExports } from '../../shared/loadoutGear'
import { flattenStorageSnapshots, judgeMoved, type OutflowSince } from '../../shared/outputs/storageSnapshots'
import { pushAppKnowledge } from '../dataServer/definePush'
import { engineRequest, engineServeReadiness, engineTurn } from '../dataServer/engineClientHost'
import { logInfo } from '../errorLog'
import { getLoadoutGear, updateLoadoutGear } from '../loadoutGear'
import { characterId } from '../log/config'
import { logArchiveDir } from '../logArchive/liveHistory'
import { listSegments, prewarmSegments } from '../logArchive/segmentStore'
import { getActiveCharacter } from '../session'
import { getProgress, readProgress, setProgress } from '../store'
import { sendToMain } from '../windows'
import { createExportWitness, installExportWitness } from './exportWitness'
import { isQuestItem } from './questItem'

/** Store the judged counts and send them on, as an inventory read does. */
function judge(charId: string, outflows: (OutflowSince | null)[]): void {
  const p = getProgress(charId)
  if (p.inventoryStorages === undefined) return
  const storages = judgeMoved(p.inventoryStorages, outflows, isQuestItem)
  setProgress(charId, { ...p, inventory: flattenStorageSnapshots(storages), inventoryStorages: storages })
  pushAppKnowledge('buffTrust.define')
  sendToMain(IPC.onProgress, getProgress(charId))
}

/** The character's archived logs' first and last lines. The files are parsed once per launch (segmentStore.ts). */
async function archivedSpans(charId: string): Promise<ArchivedSpan[]> {
  const dir = logArchiveDir()
  await prewarmSegments(dir)
  return listSegments(dir, charId).segments.map((s) => s.log)
}

export function startExportWitness(): void {
  installExportWitness(
    createExportWitness({
      active: () => {
        const c = getActiveCharacter()
        return c === null ? null : { charId: characterId(c), logPath: c.logPath, oneLog: (c.aliases?.length ?? 1) <= 1 }
      },
      live: () => engineServeReadiness().ok,
      turn: engineTurn,
      waiting: (charId) => ({ windows: readProgress(charId).inventoryStorages?.unjudged?.windows ?? [], exports: unreadExports(getLoadoutGear(charId)) }),
      logSize: (logPath) => statSync(logPath, { throwIfNoEntry: false })?.size ?? null,
      mark: async () => (await engineRequest('session.health', {})).mark?.offset ?? null,
      state: async () => (await engineRequest('module.snapshot', { module: EXPORT_WITNESS_MODULE })).state,
      archived: archivedSpans,
      stampKey: (ms) => stampKeyOf(new Date(ms)),
      rest: (ms) => new Promise((resolve) => setTimeout(resolve, ms).unref()),
      judge,
      answerWho: (charId, answers) => {
        updateLoadoutGear(charId, (s) => answerWho(s, answers))
      },
      note: (line) => {
        logInfo(`[everquest-companion] ${line}`)
      }
    })
  )
}
