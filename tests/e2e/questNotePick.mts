// The quest `stepNote` (questsSteps.mts) opens: THE FIRST QUEST, IN CATALOG ORDER, THAT THE TAB LISTS AND WHOSE
// GRAPH CARRIES A STEP NOTE, read from the shipped pack at run time (questPick.mts).
//
// Five quests were pinned there until 2026-12-14, when the wiki had dropped the notes of the first ones and the step
// waited out 5 s on each, every run. A note on a step that draws no node of its own (a `get` folded into its item, a
// `travel` line) is not drawn, so the pick asks the app's own graph.

import { drawnGraph, pack, QUESTS } from './questPick.mjs'

const noted = (page: string): boolean => (pack.details[page]?.steps ?? []).some((s) => (s.note ?? '') !== '') && drawnGraph(page).nodes.some((n) => (n.note ?? '') !== '')

/** The page name, or null when the shipped pack has no such quest. */
export const firstNotedQuest = (): string | null => QUESTS.find(noted) ?? null
