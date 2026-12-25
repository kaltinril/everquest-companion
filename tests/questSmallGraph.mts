// A quest written in the test itself, drawn as the app draws it. For tests of a rule: the few steps that show it, never a
// wiki page, which its editors may rewrite any day.

import assert from 'node:assert/strict'
import { buildQuestEvidence, questCountKey } from '../src/shared/quests/questEvidence'
import { buildQuestGraph } from '../src/shared/quests/questGraph'
import type { QuestGraph, QuestGraphNode, QuestGraphOptions } from '../src/shared/quests/questGraphTypes'
import type { QuestDetail, QuestEvidence, QuestItemIndex, QuestStep } from '../src/shared/quests/types'
import type { QuestEntry } from '../src/shared/types'
import { detailWith, entry } from './questsGraphFixtures.mts'

export const SMALL = 'A Small Quest'

export interface SmallQuest {
  steps: QuestStep[]
  /** the rest of the page: its say lines, the owner's observations */
  detail?: Partial<QuestDetail>
  entry?: Partial<QuestEntry>
  items?: QuestItemIndex
  /** other quests of the catalog, by page */
  others?: Record<string, { entry?: Partial<QuestEntry>; detail?: QuestDetail }>
  ticks?: Record<string, boolean>
  since?: number
  evidence?: QuestEvidence
  options?: Partial<QuestGraphOptions>
}

export const noEvidence = (): QuestEvidence => buildQuestEvidence({ held: {}, turnIns: [], loot: [], standings: {}, itemKey: questCountKey })

export function smallGraph(q: SmallQuest): QuestGraph {
  const own = entry(SMALL, q.entry)
  const others = Object.entries(q.others ?? {})
  const catalog = new Map<string, QuestEntry>([[SMALL, own], ...others.map(([p, x]): [string, QuestEntry] => [p, entry(p, x.entry)])])
  return buildQuestGraph({
    quests: [own],
    catalog: (p) => catalog.get(p),
    details: { [SMALL]: detailWith(q.steps, q.detail), ...Object.fromEntries(others.map(([p, x]) => [p, x.detail ?? {}])) },
    items: q.items ?? {},
    npcs: {},
    inPlan: new Set([SMALL]),
    progress: { ticks: q.ticks ?? {}, plan: [SMALL], pins: [], since: q.since === undefined ? {} : { [SMALL]: q.since } },
    evidence: q.evidence ?? noEvidence(),
    options: { countKey: questCountKey, ...q.options }
  })
}

/** The one box drawn for a step, by the step's id. */
export function boxOf(g: QuestGraph, id: string): QuestGraphNode {
  const n = g.nodes.find((x) => x.step?.id === id)
  assert.ok(n, `a box for step ${id}`)
  return n
}

/** Step `after` cannot be done before step `first`: the graph leads from it down to `first`. */
export function comesAfter(g: QuestGraph, after: string, first: string): boolean {
  const goal = boxOf(g, first).key
  const seen = new Set<string>()
  const walk = (key: string): boolean => {
    if (seen.has(key)) return false
    seen.add(key)
    return (g.byKey.get(key)?.kids ?? []).some((k) => k === goal || walk(k))
  }
  return walk(boxOf(g, after).key)
}
