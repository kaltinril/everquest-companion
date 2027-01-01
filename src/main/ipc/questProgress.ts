// main/ipc/questProgress.ts — the Quests tab's progress doors: get, tick, plan, pin.
//
// Every write answers with the new state (the renderer never refetches to see what it wrote) and is
// pushed to the main window too, so every reader of the held copy agrees. The state is read from
// the store at call time under `activeCharId()`, so after a character switch the answers are the
// new character's; the renderer drops its copy on `onCharacter` the same instant.
// The renderer is untrusted: each argument is checked here and the pure edits sanitize the rest.

import { ipcMain } from 'electron'
import { IPC } from '../../shared/ipc'
import { addToPlan, rekeyQuestProgress, removeFromPlan, setTick, setTicks, startQuestOver, togglePin, togglePlan } from '../../shared/quests/questProgressStore'
import type { QuestProgressState } from '../../shared/quests/types'
import { getQuestProgress, updateQuestProgress } from '../questProgress'
import { activeCharId } from '../session'
import { sendToMain } from '../windows'
import { handleShownWrite } from './shownCharacter'

function write(edit: (s: QuestProgressState) => QuestProgressState): QuestProgressState {
  const next = updateQuestProgress(activeCharId(), edit)
  sendToMain(IPC.onQuestProgress, next)
  return next
}

const isText = (v: unknown): v is string => typeof v === 'string' && v.trim() !== '' && v.length <= 300

/** A `{ from: to }` key map from the renderer: a plain object of text to text, bounded. */
const isKeyMap = (v: unknown): v is Record<string, string> =>
  typeof v === 'object' && v !== null && !Array.isArray(v) && Object.keys(v).length <= 6000 && Object.entries(v).every(([k, t]) => isText(k) && isText(t))

/** A write from the page; one for another character than the active one changes nothing. */
function onWrite(channel: string, run: (...args: never[]) => QuestProgressState, own?: () => boolean): void {
  handleShownWrite(channel, run, () => getQuestProgress(activeCharId()), own)
}

export function registerQuestProgressIpc(): void {
  ipcMain.handle(IPC.questProgressGet, () => getQuestProgress(activeCharId()))
  onWrite(IPC.questProgressTick, (key: unknown, value: unknown) => {
    if (!isText(key) || (value !== null && typeof value !== 'boolean')) return getQuestProgress(activeCharId())
    return write((s) => setTick(s, key, value))
  })
  onWrite(IPC.questProgressTicks, (keys: unknown, value: unknown) => {
    if (!Array.isArray(keys) || keys.length > 50 || !keys.every(isText)) return getQuestProgress(activeCharId())
    if (value !== null && typeof value !== 'boolean') return getQuestProgress(activeCharId())
    return write((s) => setTicks(s, keys, value))
  })
  onWrite(IPC.questProgressPlan, (page: unknown, mode: unknown) => {
    if (!isText(page)) return getQuestProgress(activeCharId())
    if (mode === 'add') return write((s) => addToPlan(s, page))
    return write((s) => (mode === 'remove' ? removeFromPlan(s, page) : togglePlan(s, page)))
  })
  onWrite(IPC.questProgressStartOver, (page: unknown) => {
    if (!isText(page)) return getQuestProgress(activeCharId())
    return write((s) => startQuestOver(s, page, Date.now()))
  })
  onWrite(IPC.questProgressRekey, (mapping: unknown) => {
    if (!isKeyMap(mapping)) return getQuestProgress(activeCharId())
    return write((s) => rekeyQuestProgress(s, mapping))
  }, () => true)
  onWrite(IPC.questProgressPin, (page: unknown) => {
    if (!isText(page)) return getQuestProgress(activeCharId())
    return write((s) => togglePin(s, page))
  })
}
