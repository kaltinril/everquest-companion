// The quests tests/e2e/quest-earlier.e2e.mts opens, each picked for what it has (questPick.mts), and the export staged for
// the first of them.

import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { QuestGraph, QuestGraphNode } from '../../src/shared/quests/questGraphTypes'
import type { FixtureLog } from './logFixture.mjs'
import { drawnGraph, pack, pickQuest, QUESTS } from './questPick.mjs'

/** An item with no step before it. */
const leaf = (n: QuestGraphNode | undefined): n is QuestGraphNode & { item: string } => n?.item !== undefined && n.kids.length === 0 && (n.kind === 'item' || n.kind === 'kill') && n.yields === undefined

const kidsOf = (g: QuestGraph, n: QuestGraphNode): QuestGraphNode[] => n.kids.flatMap((k) => g.byKey.get(k) ?? [])

interface Before {
  /** the boxes of the quests before it, folded */
  shut: string[]
  /** items of the graph with those open: */
  /** ...several asked, in one of the earlier quests; all but one held */
  half: QuestGraphNode & { item: string }
  /** the box of the quest `half` is in */
  halfBox: string
  /** ...all a hand-in waits for */
  ready: QuestGraphNode & { item: string }
  /** ...two that a hand-in takes with more */
  late: QuestGraphNode & { item: string }
  hoard: QuestGraphNode & { item: string }
  /** a step taking several things, for something later */
  busy: QuestGraphNode
}

function before(page: string): Before | null {
  const folded = drawnGraph(page)
  const shut = folded.earlier?.shut ?? []
  if (shut.length < 2) return null
  const g = drawnGraph(page, { earlier: true })
  const half = g.nodes.filter(leaf).find((n) => n.need > 1 && n.parents.length === 1 && !folded.byKey.has(n.key))
  const halfBox = half && shut.find((k) => !drawnGraph(page, { earlier: true, shut: [k] }).byKey.has(half.key))
  const free = (n: QuestGraphNode): boolean => n !== half && n.parents.length === 1
  const hands = g.nodes.filter((n) => n.kind === 'hand')
  const ready = hands.filter((n) => n.kids.length === 1).flatMap((n) => kidsOf(g, n)).filter(leaf).find(free)
  const group = hands.map((n) => kidsOf(g, n).filter(leaf).filter(free)).find((list) => list.length > 2)
  const busy = g.nodes.find((n) => n.kids.length > 2 && n.parents.length > 0 && !n.key.startsWith('r:'))
  if (half === undefined || halfBox === undefined || ready === undefined || group === undefined || busy === undefined) return null
  const [late, hoard] = group
  return { shut, half, halfBox, ready, late, hoard, busy }
}

/** Two or more quests before it, with something to hold in each of the ways the steps below read. */
export const BIG = pickQuest('two quests before it whose steps take several items', before)

/** The quests with the most boxes once their earlier quests are open, `BIG` first; each with a zone some of its steps are in. */
export const LARGEST: readonly { page: string; zone: string }[] = [
  BIG.page,
  ...QUESTS.filter((p) => p !== BIG.page && (drawnGraph(p).earlier?.shut.length ?? 0) > 0)
    .map((page) => ({ page, boxes: drawnGraph(page, { earlier: true }).nodes.length }))
    .sort((a, b) => b.boxes - a.boxes)
    .slice(0, 4)
    .map((x) => x.page)
].map((page) => ({ page, zone: someZone(drawnGraph(page, { earlier: true })) }))

/** The zone of the most steps that are all in one zone, when that is not every step. */
function someZone(g: QuestGraph): string {
  const count = new Map<string, number>()
  for (const n of g.nodes) if (n.zone !== undefined && n.zones === undefined) count.set(n.zone, (count.get(n.zone) ?? 0) + 1)
  return [...count].sort((a, b) => b[1] - a[1]).find(([, n]) => n < g.nodes.length)?.[0] ?? ''
}

/** A step done one way in place of several others. */
export const WAY = pickQuest('one step that stands in for several', (page) => {
  const n = drawnGraph(page).nodes.find((x) => (x.ways?.replaces ?? 0) > 1 && x.ways?.others.length === 1)
  return n?.ways === undefined ? null : { shown: n.key, other: n.ways.others[0].key }
})

/** A step done one way of three or more. */
export const MANY_WAYS = pickQuest('a step with three ways or more', (page) => {
  const n = drawnGraph(page).nodes.find((x) => (x.ways?.others.length ?? 0) > 1)
  return n?.ways === undefined ? null : { key: n.key, others: n.ways.others.length }
})

/** A quest whose plan does not need another quest of the plan: it only serves a way not shown. */
export const OPTIONAL = pickQuest('another quest as its other way', (page) => {
  for (const n of drawnGraph(page).nodes) {
    for (const o of n.ways?.others ?? []) {
      const other = o.key.startsWith('q:') ? o.key.slice(2) : ''
      if (QUESTS.includes(other) && drawnGraph([page, other]).nodes.some((x) => x.optionalFor?.page === page)) return { other }
    }
  }
  return null
})

/** A step that is the whole of another quest. */
export const FOLDS = pickQuest('a step that is another quest', (page) => {
  const n = drawnGraph(page).nodes.find((x) => x.folds !== undefined)
  return n?.folds === undefined ? null : { key: n.key, quest: n.folds[0] }
})

const warnsOf = (page: string): readonly string[] => pack.details[page]?.warns ?? []
/** A quest whose page warns about the whole quest, and one whose page does not. */
export const WARNED = pickQuest('a warning about the whole quest', (page) => drawnGraph(page).nodes.length > 1 && warnsOf(page).length > 0 && warnsOf(page))
export const PLAIN = pickQuest('no warning', (page) => drawnGraph(page).nodes.length > 1 && warnsOf(page).length === 0).page

/** How many of `BIG`'s banked item the bank has: more than asked. */
export const BANKED = 92

/** An export some of the way through `BIG`: things in the bags, the bank and the Hoard. */
export function stageInventory(log: FixtureLog): void {
  const { half, ready, late, hoard } = BIG.found
  const items: [string, string, number][] = [['General 1', half.item, half.need - 1], ['Bank1-Slot2', ready.item, ready.need], ['Bank4', 'Storage Trunk', 1], ['Bank4-Slot44', late.item, BANKED], ['Hoard 12', hoard.item, hoard.need]]
  writeFileSync(
    join(log.installDir, 'Primitive_freeport-Inventory.txt'),
    [['Location', 'Name', 'ID', 'Count', 'Slots'].join('\t'), ...items.map(([at, name, n], i) => [at, name, String(1000 + i), String(n), '0'].join('\t'))].join('\n')
  )
}
