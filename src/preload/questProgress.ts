// preload/questProgress.ts — the Quests tab's stored-progress slice of `window.eq`, spread into the
// bridge (index.ts is at its line ceiling; planner.ts's arrangement). Every write resolves to the
// new state of the active character, and main also pushes it through `onQuestProgress`.

import { ipcRenderer } from 'electron'
import { invokeForShown } from './shownCharacter'
import { push } from './subscribe'
import { IPC } from '../shared/ipc'
import type { QuestProgressState } from '../shared/quests/types'
import type { QuestMerchantOffer, QuestSale } from '../shared/quests/questLootLines'

export const questProgressBridge = {
  /** The active character's Quests progress (empty when it has none). */
  getQuestProgress: (): Promise<QuestProgressState> => ipcRenderer.invoke(IPC.questProgressGet),
  /** Mark a step: true = done by hand, false = a detected mark taken back, null = clear. */
  setQuestTick: (key: string, value: boolean | null): Promise<QuestProgressState> =>
    invokeForShown(IPC.questProgressTick, key, value),
  /** Mark several steps at once (a node serving several quest pages): same values as `setQuestTick`. */
  setQuestTicks: (keys: readonly string[], value: boolean | null): Promise<QuestProgressState> =>
    invokeForShown(IPC.questProgressTicks, [...keys], value),
  /** Add a quest page to the plan (or take it off when it is there). */
  toggleQuestPlan: (page: string): Promise<QuestProgressState> => invokeForShown(IPC.questProgressPlan, page, 'toggle'),
  /** Add a quest page to the plan; one already there stays (never a toggle). */
  addQuestToPlan: (page: string): Promise<QuestProgressState> => invokeForShown(IPC.questProgressPlan, page, 'add'),
  /** Start a quest over: older hand-ins stop counting for its steps and its ticks clear. */
  startQuestOver: (page: string): Promise<QuestProgressState> => invokeForShown(IPC.questProgressStartOver, page),
  /** Rewrite stored keys through a `{ from: to }` map (title keys to page-id keys, plan D19). */
  rekeyQuestProgress: (mapping: Readonly<Record<string, string>>): Promise<QuestProgressState> =>
    invokeForShown(IPC.questProgressRekey, { ...mapping }),
  /** Take a quest page off the plan. */
  removeQuestFromPlan: (page: string): Promise<QuestProgressState> =>
    invokeForShown(IPC.questProgressPlan, page, 'remove'),
  /** Pin a quest page to the top of the list, or unpin it. */
  toggleQuestPin: (page: string): Promise<QuestProgressState> => invokeForShown(IPC.questProgressPin, page),
  /** This launch's sales to merchants for the active character (plan D31, main/questLootWatch.ts). */
  getQuestSales: (): Promise<QuestSale[]> => ipcRenderer.invoke(IPC.questSalesGet),
  /** A new sale was booked; the whole list. Returns the unsubscribe. */
  onQuestSales: push<QuestSale[]>(IPC.onQuestSales),
  /** A merchant named a price for an item, live. Returns the unsubscribe. */
  onQuestOffer: push<QuestMerchantOffer>(IPC.onQuestOffer),
  /** The state changed (a write from any window); returns the unsubscribe. */
  onQuestProgress: push<QuestProgressState>(IPC.onQuestProgress)
}
