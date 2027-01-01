// shared/quests/questHandShare.ts - the hand-ins the log shows, shared among a quest's hand steps that take the same item
// to the same NPC: one Brass Earring given to an elven slave is one of Taskmaster Earring's three, not all three. Pure.
//
// Each copy counts for one step, in the page's step order; a step the player ticked or unticked takes none: its tick
// answers for it. An earlier step keeps the copies it has so far (one canine of Drolvarg Teeth's first three is not the
// fourth). A step taking more things goes first, since its other items prove it, and so does one that takes exactly what
// one trade gave where another step takes fewer (The Fishslayers: a trade of four teeth is the rapier's, never the
// one-tooth step's). LEFT OUT, each such step read on its own as before:
//   - a list of options, and another way to an item a sibling gives (`questOtherWayKeys`): the log cannot tell which;
//   - another way to finish the quest: its last hand-in, and one that takes the same things under another heading of the
//     page (The Emissary's Slayer and Captain Necklaces, both a Frog Eye Necklace; Mining Caps' two skeletons);
//   - an item the NPC hands back: the same copy goes to the next step.
// A step drawn as one node per item it gives (the Lottery Ticket) is one hand-in.

import type { QuestGraphNode } from './questGraphTypes'
import { nodeTickOf } from './questProgressStore'
import { handInKey, questOtherWayKeys, sinceOf, type StateCtx } from './questState'
import { questTalkNpcKey } from './questTalk'
import type { QuestStep } from './types'

export interface HandShareInput {
  sc: StateCtx
  /** the pages that are a list of options */
  options: ReadonlySet<string>
  /** the page's step a node was built from */
  stepOf: (n: QuestGraphNode) => QuestStep | undefined
}

/** One hand-in of a page: its nodes (several when it is drawn apart), its place there and what it takes. */
interface Hand {
  nodes: QuestGraphNode[]
  order: number
  takes: Map<string, number>
}

/** One item of one logged trade. */
interface Given {
  key: string
  count: number
}

/** A page's hand steps to one NPC (its name in lower case). */
interface PageNpc {
  page: string
  npc: string
  nodes: QuestGraphNode[]
}

const stepKey = (n: QuestGraphNode): string => (n.step === undefined ? n.key : `${n.step.page}|${n.step.id}`)

/** What a node hands over in all, by item key. */
function asks(n: QuestGraphNode, sc: StateCtx): Map<string, number> {
  const out = new Map<string, number>()
  for (const g of n.gives ?? []) {
    const key = handInKey(g.item, sc)
    out.set(key, (out.get(key) ?? 0) + (g.count ?? 1) * Math.max(1, n.need))
  }
  return out
}

/** The items the NPC hands back in `nodes`: one the step gives and yields, or one a step takes from an earlier hand-in
 *  with no step that gets it another copy (questCameBack.ts). */
function handedBack(nodes: readonly QuestGraphNode[], byKey: ReadonlyMap<string, QuestGraphNode>, sc: StateCtx): Set<string> {
  const out = new Set<string>()
  for (const n of nodes) {
    const kids = n.kids.flatMap((k) => byKey.get(k) ?? [])
    const got = (x: QuestGraphNode): string[] => (x.yields ?? [x.item ?? '']).map((i) => handInKey(i, sc))
    for (const key of asks(n, sc).keys()) {
      const again = kids.some((k) => k.kind === 'hand' && asks(k, sc).has(key)) && !kids.some((k) => got(k).includes(key))
      if (again || got(n).includes(key)) out.add(key)
    }
  }
  return out
}

/** The steps left out as another way to finish the quest: its last hand-in, and each under another heading of the page
 *  that takes the same things. The log cannot tell which was done. */
function otherEndings(p: PageNpc, x: HandShareInput): Set<QuestGraphNode> {
  const words = (n: QuestGraphNode): string => JSON.stringify([...asks(n, x.sc)].sort())
  const out = new Set<QuestGraphNode>()
  for (const end of p.nodes.filter((n) => x.sc.rootOf.get(n.key) === p.page)) {
    const part = x.stepOf(end)?.part
    const same = p.nodes.filter((n) => x.stepOf(n)?.part !== part && words(n) === words(end))
    if (part !== undefined && same.length > 0) for (const n of [end, ...same]) out.add(n)
  }
  return out
}

/** One NPC's hand-ins of one page, the one with more items first, then in step order. What is handed back is no part. */
function handsOf(nodes: readonly QuestGraphNode[], back: ReadonlySet<string>, x: HandShareInput): Hand[] {
  const by = new Map<string, Hand>()
  for (const n of nodes) {
    const key = stepKey(n)
    const h = by.get(key) ?? { nodes: [], order: x.stepOf(n)?.order ?? Infinity, takes: new Map<string, number>() }
    by.set(key, h)
    h.nodes.push(n)
    for (const [item, count] of asks(n, x.sc)) if (!back.has(item)) h.takes.set(item, Math.max(h.takes.get(item) ?? 0, count))
  }
  return [...by.values()].sort((a, b) => b.takes.size - a.takes.size || a.order - b.order)
}

/** The hands with those of one item first that take exactly what one trade gave, where another takes fewer of it. */
function wholeTradesFirst(hands: readonly Hand[], given: readonly Given[]): Hand[] {
  const free = [...given]
  const whole = hands.filter((h) => {
    if (h.takes.size !== 1) return false
    const [key, count] = [...h.takes][0]
    if (!hands.some((o) => (o.takes.get(key) ?? count) < count)) return false
    const at = free.findIndex((g) => g.key === key && g.count === count)
    if (at >= 0) free.splice(at, 1)
    return at >= 0
  })
  return [...whole, ...hands.filter((h) => !whole.includes(h))]
}

/** What the log shows given to the page's NPC since its last Start over, one row per trade and item. */
function givenTo({ page, npc }: PageNpc, back: ReadonlySet<string>, sc: StateCtx): Given[] {
  const after = sinceOf([page], sc)
  const rows = sc.evidence.handIns.filter((h) => h.ts > after && questTalkNpcKey(h.npc) === npc)
  return rows.map((h) => ({ key: handInKey(h.item, sc), count: h.count })).filter((g) => !back.has(g.key))
}

/** One NPC's hand steps on one page: the keys of those the log has too few copies left for. */
function shortAt(p: PageNpc, byKey: ReadonlyMap<string, QuestGraphNode>, x: HandShareInput): string[] {
  const { sc } = x
  const back = handedBack(p.nodes, byKey, sc)
  const others = otherEndings(p, x)
  const hands = handsOf(p.nodes.filter((n) => !others.has(n) && nodeTickOf(n, sc.ticks) === undefined), back, x)
  if (hands.length < 2) return []
  const given = givenTo(p, back, sc)
  const left = new Map<string, number>()
  for (const g of given) left.set(g.key, (left.get(g.key) ?? 0) + g.count)
  // an item one hand alone takes is that step's own reading (`handInVerdict`)
  const shared = (key: string): boolean => hands.filter((h) => h.takes.has(key)).length > 1
  const short: string[] = []
  for (const h of wholeTradesFirst(hands, given)) {
    const has = (key: string): number => left.get(key) ?? 0
    short.push(...h.nodes.filter((n) => [...asks(n, sc)].some(([key, count]) => shared(key) && has(key) < count)).map((n) => n.key))
    // nothing of one of its items left: the copies of the others went to another step
    if ([...h.takes.keys()].some((key) => has(key) <= 0)) continue
    for (const [key, count] of h.takes) left.set(key, Math.max(0, has(key) - count))
  }
  return short
}

/** The hand steps the log has no copies left for, once the steps before them took theirs. */
export function questHandsShort(nodes: readonly QuestGraphNode[], byKey: ReadonlyMap<string, QuestGraphNode>, x: HandShareInput): Set<string> {
  if (x.sc.evidence.handIns.length === 0) return new Set()
  const otherWays = new Set(nodes.flatMap((n) => [...questOtherWayKeys(n, (key) => byKey.get(key))]))
  const groups = new Map<string, PageNpc>()
  for (const n of nodes) {
    if (n.kind !== 'hand' || !n.npc || !n.gives?.length || otherWays.has(n.key)) continue
    const npc = questTalkNpcKey(n.npc)
    for (const page of n.own.filter((p) => !x.options.has(p))) {
      const key = `${page}|${npc}`
      const g = groups.get(key)
      if (g === undefined) groups.set(key, { page, npc, nodes: [n] })
      else g.nodes.push(n)
    }
  }
  return new Set([...groups.values()].flatMap((g) => shortAt(g, byKey, x)))
}
