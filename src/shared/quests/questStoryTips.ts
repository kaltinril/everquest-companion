// shared/quests/questStoryTips.ts - WHAT A SET-ASIDE TALK KNEW OF ITS NPC STAYS (review of 2026-12-24): "Lenka ... during the
// daytime only", "it seems you need to be level 20", "He is aggro to non-Iksar" were on the talk, and went with it. The
// tip and the warning move to the next step drawn that goes to the same NPC. An NPC no step goes to any more needs none. Pure.

import type { QuestGraph, QuestGraphNode } from './questGraphTypes'
import { joinNotes, joinWordMarks } from './questStepRole'
import type { QuestDetailIndex } from './types'

/** A tip about the talk itself ("you can skip to the middle of the dialogue"): nothing to know once it is not drawn. */
const OF_THE_TALK = /\bdialogue\b/i

/** The nearest step drawn on the way from `n` to the reward that goes to `n`'s NPC. */
function nextWithNpc(n: QuestGraphNode, full: QuestGraph, g: QuestGraph): QuestGraphNode | undefined {
  const seen = new Set<string>([n.key])
  // grows as it is walked: nearest first
  for (const key of seen) {
    const drawn = g.byKey.get(key)
    if (drawn !== undefined && drawn.npc === n.npc) return drawn
    for (const p of full.byKey.get(key)?.parents ?? []) seen.add(p)
  }
  return undefined
}

/** The tips of the story talks in `off` put on the steps of `g`, the graph drawn without them. */
export function questKeepTips(g: QuestGraph, full: QuestGraph, off: ReadonlySet<string>, details: QuestDetailIndex): void {
  for (const n of full.nodes) {
    if (!off.has(n.key) || n.npc === undefined || n.step === undefined) continue
    const id = n.step.id
    if (details[n.step.page]?.steps?.find((s) => s.id === id)?.story !== true) continue
    const note = [n.note, ...(n.notes ?? []), n.afterLead].filter((t) => t !== undefined && !OF_THE_TALK.test(t)).reduce<string>((a, t) => joinNotes(a, t ?? ''), '')
    const to = nextWithNpc(n, full, g)
    if (to !== undefined) Object.assign(to, joinWordMarks(to, { note, ...(n.warn === undefined ? {} : { warn: n.warn }) }))
  }
}
