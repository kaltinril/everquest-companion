// shared/quests/questAfterGivePlace.ts — WHERE A HAND-IN'S FOLLOW-UP TALK SITS IN THE STEP TREE (owner, 2026-12-08, on the
// Shaman Epic's Tiny Gem hand-in to Bondl Felligan marked Done: "i feel like this needs to be a 2nd step. turn in, and then
// the messages"). The follow-up steps come from questSayChain.ts `questStepsWithAfterGives`; questStepTree.ts calls these
// once its nodes exist (`questAfterNodes`) and once the tree is wired (`questPlaceAfters`). Pure apart from the nodes.

import { addEdge, type TNode } from './questTemplate'
import { questAfterGiveId, type QuestAfterGive } from './questSayChain'

/** `to` is `from` or under it: an edge from `to` down to `from` would close a loop. */
export function reaches(from: TNode, to: TNode): boolean {
  const seen = new Set<TNode>()
  const walk = (t: TNode): boolean => {
    if (t === to) return true
    if (seen.has(t)) return false
    seen.add(t)
    return t.kids.some((e) => walk(e.t))
  }
  return walk(from)
}

/** Each follow-up node gets its say lines in order and the walkthrough's lead-in; it is never a loose step (`parented`). */
export function questAfterNodes(afters: ReadonlyMap<string, QuestAfterGive>, nodes: ReadonlyMap<string, TNode>, parented: Set<string>): void {
  for (const [id, f] of afters) {
    const n = nodes.get(id)
    if (n === undefined) continue
    n.sayChain = f.says
    if (f.lead !== undefined) n.afterLead = f.lead
    // a timed run's "DON'T follow" lines and, on its first talk, how long the run takes (questSayChain.ts `withRun`)
    if (f.warns !== undefined) n.pageWarns = [...new Set([...(n.pageWarns ?? []), ...f.warns])]
    if (f.takes !== undefined) n.waitRun = f.takes
    parented.add(id)
  }
}

/** `p` waits on the follow-up `s` instead of, or beside, the hand-in. */
function waitOnAfter(p: TNode, s: TNode, hand: TNode): void {
  if (p === s || reaches(s, p)) return
  const at = p.kids.findIndex((e) => e.t === hand)
  if (hand.item === undefined && at >= 0) p.kids.splice(at, 1, { t: s, n: p.kids[at].n })
  else addEdge(p, s, 0, false)
}

/**
 * A hand-in's follow-up talk comes right after the hand-in: it waits on the hand-in, and what waited on the hand-in waits
 * on it. A hand-in that yields nothing is an order there, so the follow-up takes its place; one whose item a later step
 * takes keeps that edge and the follow-up joins it as an order (a count of 0). Under the root when the hand-in is the root.
 */
export function questPlaceAfters(afters: ReadonlyMap<string, QuestAfterGive>, nodes: ReadonlyMap<string, TNode>, root: TNode, parentsOf: (t: TNode) => TNode[]): void {
  const mark = questAfterGiveId('').length
  for (const [id, f] of afters) {
    const s = nodes.get(id)
    // after the hand-in, or after the timed run's talk before it
    const hand = nodes.get(f.prev ?? id.slice(0, -mark))
    if (s === undefined || hand === undefined || s === hand) continue
    const parents = hand === root ? [] : parentsOf(hand)
    for (const p of parents) waitOnAfter(p, s, hand)
    if (!reaches(hand, s)) addEdge(s, hand, 1, false)
    if (parents.length === 0 && !reaches(root, s)) addEdge(root, s, 0, false)
  }
}
