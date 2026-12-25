// shared/quests/questWayQuests.ts - the quests a quest names only as another way to an item ("Or earn the Robe of the Lost
// Circle through the Monks of The Whistling Fist quest"), each built as its own plan would build it. Pure.
//
// WHY. A way whose steps the page writes out is in the whole graph (`QuestGraph.full`), so what it takes keeps its Sell
// warnings while it is not shown. A way that is a quest of its own is one shut box there, and nothing its steps take was
// protected: when the Monk epic's page stopped writing those steps out (wiki, 2026-12-24) seven items could be sold with no
// word (owner 2026-12-25, asked whether to warn about them: "Sure do it"). Only what must never be sold reads these graphs
// (questLootWarn.ts `questPlanSellNeeds`, `questPlanItemKeys`): nothing is asked for, counted or drawn from them.
//
// WHICH. A quest's box is another way when no final step reaches it once every way to an item is cut, the way shown too:
// neither a pick nor what is held moves the list. A quest to do first, whatever way is taken, is none, and neither is one
// already in view. A quest named so may name one of its own, so a graph here can hold more of them.

import type { QuestGraph, QuestGraphInput, QuestGraphNode } from './questGraphTypes'
import { QuestLinks } from './questGraphTrim'
import { questWaysCut } from './questOtherWays'

/** The boxes of the quests that are a way to an item, or serve only one. */
export function questWayBoxes(g: QuestGraph): QuestGraphNode[] {
  const whole = g.full ?? g
  if (!whole.nodes.some((n) => n.kind === 'quest')) return []
  const roots = Object.values(whole.questRootKeys).flat()
  const links = new QuestLinks(whole.byKey, roots)
  questWaysCut(whole, links)
  return whole.nodes.filter((n) => n.kind === 'quest' && n.quest !== undefined && !links.drawn(n.key))
}

/** The graph with every quest that is another way built beside it, by page. */
export function questWithWayQuests(g: QuestGraph, input: QuestGraphInput, build: (input: QuestGraphInput) => QuestGraph): QuestGraph {
  if (input.options?.everyWay === true) return g
  const seen = new Set([...(input.wayOf ?? []), ...input.quests.map((q) => q.page)])
  const out: NonNullable<QuestGraph['wayQuests']> = {}
  for (const box of questWayBoxes(g)) {
    const quest = seen.has(box.quest ?? '') ? undefined : input.catalog(box.quest ?? '')
    if (quest !== undefined) out[quest.page] = { box: box.key, graph: build({ ...input, quests: [quest], open: {}, inPlan: new Set([quest.page]), wayOf: seen }) }
  }
  return Object.keys(out).length === 0 ? g : { ...g, wayQuests: out }
}

/** `g` and every graph built beside it: what the sale words may read of the evidence. */
export function questGraphsRead(g: QuestGraph): QuestGraph[] {
  return [g.full ?? g, ...Object.values(g.wayQuests ?? {}).flatMap((w) => questGraphsRead(w.graph))]
}
