// shared/quests/questGraphBoxes.ts - ONE BOX PER USE, on the drawn graph only (Malkil and the owner, 2026-12-24, on the
// Claw of the Spiritual Elder's "Water Flask x2" and "Bottle x2", each feeding Legion Lager and Heady Kiola far apart: "a
// bill of materials (list of quantities of items) is different than the steps in a graph"). Pure.
//
// THE GRAPH ITSELF KEEPS ONE NODE PER ITEM: the item tables, the Keep list, the Sell warnings, the List and the step count
// read that one sum (questPlan.ts). Only the chart asks for these boxes, after Hide complete and This zone have cut it.
//
// A plain item two or more steps each use up is a box beside each of them, with that step's own count. What is held goes
// to the boxes in turn, a ready step's first, and a box is done when its own step is. The first box keeps the node's key; the others name it in
// `boxOf`, so the panel and the Done box are the one item's. Not split: an item asked once however many steps want it (a
// list of options, a tool used again: its need is less than their sum), one with steps of its own under it, and one a
// hand-in takes from several steps (`sameItemNeed`).

import type { QuestGraph, QuestGraphNode } from './questGraphTypes'
import { questNeedLeft } from './questHeld'
import { settles } from './questState'

type ByKey = ReadonlyMap<string, QuestGraphNode>

/** The key of the box of item `key` beside step `parent`. */
export const questBoxKey = (key: string, parent: string): string => `${key}~for~${parent}`

const asks = (n: QuestGraphNode, p: QuestGraphNode, times: number): number => (p.kidCounts[p.kids.indexOf(n.key)] ?? 1) * times

/** The steps drawn that each use up their own copies of `n`; none when it stays one box. `full`: the graph before any step
 *  was hidden, whose counts `n.need` sums. */
function usersOf(n: QuestGraphNode, byKey: ByKey, full: ByKey): QuestGraphNode[] {
  if (n.kind !== 'item' || n.item === undefined || n.kids.length > 0 || n.parents.length < 2 || (n.sameItemNeed ?? 0) > 1) return []
  const all = (full.get(n.key) ?? n).parents.flatMap((k) => full.get(k) ?? [])
  const each = all.map((p) => asks(full.get(n.key) ?? n, p, p.need))
  if (each.some((c) => c <= 0) || each.reduce((a, b) => a + b, 0) !== n.need) return []
  return n.parents.flatMap((k) => byKey.get(k) ?? [])
}

/** "Water Flask x2" with this box's own count. */
const counted = (line: string, need: number): string => line.replace(/ ×\d+$/, '') + (need > 1 ? ` ×${String(need)}` : '')

/** One box of `n` for step `p`; `have`: how many of the held copies are left for it. */
function boxFor(n: QuestGraphNode, p: QuestGraphNode, i: number, have: number): QuestGraphNode {
  const need = asks(n, p, p.need)
  const still = asks(n, p, questNeedLeft(p))
  const { needLeft: _needLeft, away: _away, ...rest } = n
  const box: QuestGraphNode = { ...rest, key: i === 0 ? n.key : questBoxKey(n.key, p.key), ...(i === 0 ? {} : { boxOf: n.key }), parents: [p.key], need, ...(still > 0 && still < need ? { needLeft: still } : {}), have, col: Math.max(0, p.col - 1), depth: p.depth + 1, lines: [n.lines[0], counted(n.lines[1], need), n.lines[2]] }
  // the item's own state is said by a tick, or by all its steps
  if (n.state === 'done' || n.undone === true) return box
  if (settles(p)) return { ...box, state: 'done', why: 'parent' }
  const held = have >= still
  return { ...box, state: held ? 'held' : 'todo', ...(held && n.away !== undefined ? { away: n.away } : {}) }
}

/** The boxes of one item, the held copies given to its open steps in turn: a ready step has them all, so it is first. */
function boxesOf(n: QuestGraphNode, users: readonly QuestGraphNode[]): QuestGraphNode[] {
  let left = n.have
  const mine = new Map<string, number>()
  for (const p of [...users].sort((a, b) => Number(b.state === 'ready') - Number(a.state === 'ready'))) {
    const got = settles(p) ? 0 : Math.min(left, asks(n, p, questNeedLeft(p)))
    left -= got
    mine.set(p.key, got)
  }
  return users.map((p, i) => boxFor(n, p, i, mine.get(p.key) ?? 0))
}

/** How many items the chart splits: whether "One step per source" has anything to say here. */
export const questSharedItems = (g: Pick<QuestGraph, 'nodes' | 'byKey'>): number => g.nodes.filter((n) => usersOf(n, g.byKey, g.byKey).length > 1).length

/** The graph as the chart draws it. `full`: the same graph before Hide complete and This zone. */
export function questGraphBoxes(g: QuestGraph, full: Pick<QuestGraph, 'byKey'> = g): QuestGraph {
  const split = new Map<string, QuestGraphNode[]>()
  for (const n of g.nodes) {
    const users = usersOf(n, g.byKey, full.byKey)
    if (users.length > 1) split.set(n.key, boxesOf(n, users))
  }
  if (split.size === 0) return g
  const kidFor = (kid: string, parent: string): string => split.get(kid)?.find((b) => b.parents[0] === parent)?.key ?? kid
  const nodes = g.nodes.flatMap((n) => split.get(n.key) ?? [{ ...n, kids: n.kids.map((k) => kidFor(k, n.key)) }])
  return { ...g, nodes, byKey: new Map(nodes.map((n) => [n.key, n])) }
}
