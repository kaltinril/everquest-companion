// shared/quests/questGraphStandIn.ts - where a planned quest's own tree stands in for another quest's step
// (questGraph.ts walks the plan; split out of it at the file and complexity ceilings). Pure.
//
// A quest page often writes a sub-quest out again inside its own steps. With both quests planned, the plan drew
// that sub-quest twice (owner 2026-12-09, the Monk Epic 4/41: its page copies the Lost Circle sub-quest and names
// both pipes "A Metal Pipe"; the Lost Circle page names them as the item pages do, "Metal Pipe" (Fi, an iksar
// betrayer) and "A Metal Pipe" (Zan, a drolvarg pawbuster), two Lore items. The plan showed "Kill an iksar
// betrayer for A Metal Pipe (Fi)" beside "Loot Metal Pipe from an iksar betrayer", each pipe asked twice).
// One path, the planned sub-quest's own: its page is the one that names its pieces.

import type { QuestGraphNode } from './questGraphTypes'
import { rootKey, type TNode } from './questTemplate'

/** Of a quest's roots (an armour set has one per piece), the one yielding `item`, else the first. */
export function pieceOf(root: TNode, item: string | undefined): TNode {
  if (item === undefined) return root
  const want = item.toLowerCase()
  return [root, ...(root.alsoRoots ?? [])].find((r) => r.item?.toLowerCase() === want) ?? root
}

const same = (x: string | undefined, y: string | undefined): boolean => x !== undefined && x.toLowerCase() === y?.toLowerCase()

/** The same hand-in as `copy`: the planned quest's hand-in of that item to that NPC, not the copy itself. */
const sameHandIn = (piece: TNode | undefined, copy: TNode): piece is TNode =>
  piece !== undefined && piece !== copy && piece.kind === 'hand' && same(piece.item, copy.item) && same(piece.npc, copy.npc)

/** A hand-in step inside a page's tree (not its root) that names its item and NPC. */
const copyable = (t: TNode): t is TNode & { item: string; npc: string } =>
  t.kind === 'hand' && t.item !== undefined && t.npc !== undefined && !t.key.startsWith(rootKey(''))

export class StandIns {
  /** `<page>|<item>|<npc>` -> how many hand-ins of that item to that NPC the page's own tree makes */
  private readonly handIns = new Map<string, number>()

  constructor(
    private readonly inPlan: ReadonlySet<string>,
    private readonly template: (page: string) => TNode | undefined
  ) {}

  /**
   * The planned quest's final hand-in a copied hand-in stands for, or undefined. Only the SAME hand-in: a step
   * inside the page's tree (never its own final hand-in: 48 rewards are shared between quests), made once on
   * that page (Trueshot's two Dwarven Wire spools are two hand-ins, not a copy), to the NPC another planned
   * quest's final hand-in goes to, for the item that root yields. Every planned quest is asked, not the reward
   * map: a quest lists its pieces as rewards too (the Monk Epic names the robe), and the map keeps the last.
   */
  rootFor(t: TNode): TNode | undefined {
    if (!copyable(t) || this.handInsOf(t.page, t.item, t.npc) !== 1) return undefined
    for (const page of this.inPlan) {
      if (page === t.page) continue
      const root = this.template(page)
      const piece = root && pieceOf(root, t.item)
      if (sameHandIn(piece, t)) return piece
    }
    return undefined
  }

  private handInsOf(page: string, item: string, npc: string): number {
    const key = `${page}|${item.toLowerCase()}|${npc.toLowerCase()}`
    const known = this.handIns.get(key)
    if (known !== undefined) return known
    const seen = new Set<TNode>()
    let count = 0
    const visit = (x: TNode): void => {
      if (seen.has(x)) return
      seen.add(x)
      if (x.kind === 'hand' && same(x.item, item) && same(x.npc, npc)) count++
      for (const e of x.kids) visit(e.t)
      for (const r of x.alsoRoots ?? []) visit(r)
    }
    const root = this.template(page)
    if (root) visit(root)
    this.handIns.set(key, count)
    return count
  }
}

/** The items a planned hand-in takes: what it gives and what its own kids are. */
export function takenBy(stood: TNode): Set<string> {
  return new Set([...(stood.gives ?? []).map((g) => g.item.toLowerCase()), ...stood.kids.flatMap((e) => (e.t.item ? [e.t.item.toLowerCase()] : []))])
}

/**
 * A node's need over its parent edges, each the edge's count times that parent's need. A quest's link to a
 * planned quest ("do The Lost Circle") and that quest's copied hand-ins for its reward ask for the same
 * completions: per page, the hand-ins' sum or the link, whichever is more (Monk Epic: one Lost Circle). Plain
 * edges and different quests add up (Fiery Avenger and Torrid Corruptor each take a SoulFire).
 */
export function parentsNeed(n: QuestGraphNode, byKey: ReadonlyMap<string, QuestGraphNode>): number {
  const merged = new Map((n.mergedParents ?? []).map((m) => [m.parent, m]))
  let need = 0
  const perPage = new Map<string, { link: number; hands: number }>()
  for (const pk of n.parents) {
    const p = byKey.get(pk)
    if (p === undefined) throw new Error(`questGraph: no node ${pk}`)
    const asks = (p.kidCounts[p.kids.indexOf(n.key)] ?? 1) * p.need
    const m = merged.get(pk)
    if (m === undefined) {
      need += asks
      continue
    }
    const at = perPage.get(m.page) ?? { link: 0, hands: 0 }
    if (m.via === 'quest') at.link = Math.max(at.link, asks)
    else at.hands += asks
    perPage.set(m.page, at)
  }
  for (const { link, hands } of perPage.values()) need += Math.max(link, hands)
  return need
}
