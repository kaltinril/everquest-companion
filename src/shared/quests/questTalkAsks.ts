// shared/quests/questTalkAsks.ts - A TALK THAT SENDS THE PLAYER FOR THINGS COMES BEFORE THOSE THINGS (Malkil, 2026-12-24,
// on the Claw of the Spiritual Elder: "Even when the dialogue isn't required, it should still be appropriately placed in
// the flow chart. For example, "I will help aid in our cause" leads to a response that directs the player to collect and
// turn in the Sarnak Raider Brain, Froglok Bounder Javelin, Iksar Bandit Mask, and Mandible"). Called once the tree is
// wired and its loose steps have their places. Pure apart from the nodes.
//
// THE PAGE'S ORDER SAYS IT: a talk to an NPC, then steps getting things, then the hand-in of them to that same NPC (or
// the combine in the container the talk gave). The talk stood beside those things, on the hand-in; it now leads to the
// first of them. A step written before the talk, or feeding something else, is not moved.
//
// AN ORDER, NEVER A LOCK (`TNode.asks`): a thing can be got before the talk, so the talk holds no such step back, and
// Next still offers it (questState.ts `readyPass`, questNext.ts).

import { reaches } from './questAfterGivePlace'
import { addEdge, type TNode } from './questTemplate'
import type { QuestStep } from './types'

/** Steps got in the field. A hand-in or another talk is a turn of its own: never moved under a talk. */
const FIELD = new Set<TNode['kind']>(['item', 'kill', 'combine'])

/** A step that gets something: an item, or a kill or combine its page says gives one. A bare kill or a line of travel is nothing the talk sent for. */
const gets = (tree: QuestAskTree, t: TNode): boolean => FIELD.has(t.kind) && (t.kind === 'item' || (tree.stepOf(t)?.receives?.length ?? 0) > 0)

export interface QuestAskTree {
  steps: readonly QuestStep[]
  nodeOf: (s: QuestStep) => TNode | undefined
  /** the step a node was drawn from, a bare item's own line included */
  stepOf: (t: TNode) => QuestStep | undefined
  parentsOf: (t: TNode) => TNode[]
  /** a hand-in's follow-up talk, placed by its own rule */
  isAfter: (s: QuestStep) => boolean
}

const same = (a: string | undefined, b: string | undefined): boolean => a !== undefined && a.toLowerCase() === b?.toLowerCase()

/** `h` ends what talk `s` asked for: the hand-in to its NPC, or the combine in what the talk gave. */
function endsAsk(s: QuestStep, h: QuestStep | undefined): boolean {
  if (h === undefined || h.order <= s.order) return false
  if (h.kind === 'give') return same(s.npc, h.npc)
  return h.kind === 'craft' && (h.needs ?? []).some((g) => (s.receives ?? []).some((r) => same(r, g.item)))
}

/** The steps under `end` the page writes between the talk and it, less those another of them leads to. */
function firstBetween(tree: QuestAskTree, s: QuestStep, talk: TNode, end: TNode): TNode[] {
  const last = tree.stepOf(end)?.order ?? 0
  const between = new Set<TNode>()
  const seen = new Set<TNode>([talk])
  const visit = (t: TNode): void => {
    if (seen.has(t)) return
    seen.add(t)
    const at = tree.stepOf(t)
    if (t !== end && at !== undefined && at.order > s.order && at.order < last) between.add(t)
    for (const e of t.kids) visit(e.t)
  }
  visit(end)
  return [...between].filter((t) => ![...between].some((o) => o !== t && reaches(t, o)))
}

/** Every talk that sends the player for things, put before them; its place on the hand-in goes where a path leads there. */
export function questPlaceAsks(tree: QuestAskTree): void {
  // the last talk first: "What missing member?" then leads to finding Welgaz, not to the noodles he asks for
  for (const s of [...tree.steps].reverse()) {
    const talk = tree.nodeOf(s)
    if (s.kind !== 'talk' || s.npc === undefined || talk?.kind !== 'talk' || tree.isAfter(s) || (talk.spawns?.length ?? 0) > 0) continue
    for (const end of tree.parentsOf(talk)) {
      const h = tree.stepOf(end)
      if (!endsAsk(s, h)) continue
      const first = firstBetween(tree, s, talk, end).filter((t) => gets(tree, t) && !reaches(talk, t))
      for (const t of first) addEdge(t, talk, 0, false)
      if (first.length === 0) continue
      talk.asks = true
      // what the talk gave is still handed over there; a talk giving nothing leaves the hand-in
      if ((s.receives?.length ?? 0) === 0) end.kids = end.kids.filter((e) => e.t !== talk)
    }
  }
}
