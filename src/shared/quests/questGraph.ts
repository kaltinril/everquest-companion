// shared/quests/questGraph.ts — one DAG for a single quest or a plan of several (the mockup's buildDag).
//
// Each quest's step tree (questStepTree.ts) is walked from its root; nodes merge by key (an item by name,
// a gate by faction + standing, a quest by page), so a step two quests share appears once with its count
// summed over every parent edge. A sub-quest node expands in place when open, or merges inline when that
// quest is in the plan. Guards: a cycle stops at the node already on the path; nested sub-quest / recipe
// expansions stop at the depth limit (marked `more`); a node shows at most `fanOut` kids.

import type { QuestEntry } from '../types'
import type { QuestGraph, QuestGraphInput, QuestGraphNode, QuestNodeMore } from './questGraphTypes'
import { pinLogHits } from './questLogHits'
import { questTickKey } from './questProgressStore'
import { markAway, markFetch } from './questAway'
import { gateReading, heldCount, makeStateCtx, nodeVerdict, readyPass, type StateCtx } from './questState'
import { questGateYouLine } from './questFactionCon'
import { questKillSources } from './questKillSources'
import { questRaidMobs } from './questRaidMark'
import { questTemplate } from './questStepTree'
import { gateMerged, itemKey, leafNode, type TEdge, type TemplateCtx, type TNode } from './questTemplate'
import { parentsNeed, pieceOf, StandIns, takenBy } from './questGraphStandIn'
import { optionAsked, optionOwners } from './questGraphOptions'
import { itemSourceWords, nodeLines, nodeVerb } from './questText'
import { questTakes } from './questTakes'
import { assignZones } from './questZone'
import { EMPTY_QUEST_EVIDENCE, EMPTY_QUEST_PROGRESS } from './types'
import type { QuestItemIndex, QuestItemNeed, QuestNpcIndex } from './types'
import { questYieldsNeed } from './questYieldSplit'

export const DEFAULT_DEPTH_LIMIT = 3
export const DEFAULT_FAN_OUT = 16

/** The renderer's `itemCountKey` rule (lower-cased, a trailing ` +N` variant folded); pass the real one. */
export const defaultCountKey = (name: string): string => name.replace(/ \+\d+$/, '').toLowerCase()

interface Acc {
  key: string
  t: TNode
  kidKeys: string[]
  kidCounts: number[]
  parentKeys: string[]
  own: Set<string>
  /** `<page>|q:<quest>` tick keys of the sub-quest nodes this planned quest's root stands in for */
  alsoTicks: Set<string>
  /** parent key -> the page whose step reached this node through a stand-in, and which: a quest node (`mergedRoot`)
   *  or a copied hand-in (`plannedRootFor`) */
  mergedFrom: Map<string, { page: string; via: 'quest' | 'hand' }>
  /** parent key -> the items that parent takes from this node, when it yields several (`TEdge.items`) */
  takes: Map<string, QuestItemNeed[]>
  need: number
  more?: QuestNodeMore
}

const rich = (t: TNode): boolean => t.kind !== 'item' || t.kids.length > 0


class Walker {
  readonly map = new Map<string, Acc>()
  readonly stack = new Set<string>()
  readonly templates = new Map<string, TNode | undefined>()
  /** item key -> the step in view yielding that item among others (`collectYieldSteps`) */
  readonly yieldSteps = new Map<string, TNode>()
  readonly standIns: StandIns
  readonly ctx: TemplateCtx
  readonly open: Partial<Record<string, boolean>>
  readonly inPlan: ReadonlySet<string>
  readonly depthLimit: number
  readonly fanOut: number

  constructor(readonly input: QuestGraphInput) {
    const rewardPages = new Map<string, string>()
    for (const q of input.quests) for (const r of q.rewards ?? []) rewardPages.set(r.name.toLowerCase(), q.page)
    this.ctx = { items: input.items, catalog: input.catalog, rewardPages, combine: input.options?.combineYields === true }
    this.open = input.open ?? {}
    this.inPlan = input.inPlan ?? new Set()
    this.standIns = new StandIns(this.inPlan, (page) => this.template(page))
    this.depthLimit = input.options?.depthLimit ?? DEFAULT_DEPTH_LIMIT
    this.fanOut = input.options?.fanOut ?? DEFAULT_FAN_OUT
  }

  template(page: string, entry?: QuestEntry): TNode | undefined {
    if (!this.templates.has(page)) {
      const q = entry ?? this.input.quests.find((x) => x.page === page) ?? this.input.catalog(page)
      this.templates.set(page, q ? questTemplate(q, this.input.details[page], this.ctx) : undefined)
    }
    return this.templates.get(page)
  }

  /**
   * A step that yields several items is the node for all of them (owner 2026-12-03, The Fiery Avenger: "why is
   * head and robe split"): a plain item leaf any tree in view names is walked as the step of a quest in view
   * that yields it, unless some step is keyed by that item itself. Built once, before the walk.
   */
  collectYieldSteps(roots: readonly TNode[]): void {
    const steps = new Map<string, TNode>()
    const keyed = new Set<string>()
    const seen = new Set<TNode>()
    const visit = (t: TNode): void => {
      if (seen.has(t)) return
      seen.add(t)
      if (rich(t) || t.stepId !== undefined) keyed.add(t.key)
      if (t.yields && t.yields.length > 1) for (const y of t.yields) if (!steps.has(itemKey(y))) steps.set(itemKey(y), t)
      for (const e of t.kids) visit(e.t)
      for (const r of t.alsoRoots ?? []) visit(r)
    }
    roots.forEach(visit)
    for (const [k, t] of steps) if (k !== t.key && !keyed.has(k)) this.yieldSteps.set(k, t)
  }

  /** The step a plain item leaf stands for when a step in view yields its item among others. */
  yieldStep(t: TNode): TNode | undefined {
    if (t.kind !== 'item' || t.kids.length > 0 || t.stepId !== undefined) return undefined
    const s = this.yieldSteps.get(t.key)
    return s === t ? undefined : s
  }

  /** The root of an in-plan quest a quest node stands for: the piece yielding its item, else the first. */
  mergedRoot(t: TNode): TNode | undefined {
    const root = t.kind === 'quest' && t.quest && this.inPlan.has(t.quest) ? this.template(t.quest) : undefined
    return root && pieceOf(root, t.item)
  }

  /** The planned quest's own final hand-in a copied hand-in stands for (questGraphStandIn.ts). */
  plannedRootFor(t: TNode): TNode | undefined {
    return this.standIns.rootFor(t)
  }

  /** A quest's final hand-in (its tree's root, the piece yielding `item`): what a sub-quest node's log check reads. */
  finalHandIn(page: string, item: string | undefined): Pick<TNode, 'npc' | 'gives'> | undefined {
    const root = this.template(page)
    const r = root && pieceOf(root, item)
    return r?.kind === 'hand' ? { npc: r.npc, gives: r.gives } : undefined
  }

  /**
   * After a copied hand-in gave way to the planned quest's own (`plannedRootFor`), the copy's kids:
   *  - an item the planned hand-in takes is the planned page's (its name, its step). Named bare there while the
   *    copy says how to make it, it keeps the copy's steps (the Monk Epic combines the Robe of the Lost Circle;
   *    the Lost Circle page only names it). A bare kill of the copy is no richer, and its name may be the copy's
   *    mistake (its "A Metal Pipe (Fi)").
   *  - anything else (the copying quest's own chain before the hand-in: Armor of Ro's mold asks and faction gates
   *    hang under its Soil of Underfoot hand-in) is still needed: it hangs under the planned hand-in instead.
   */
  adoptCopyKids(copy: TNode, root: Acc, sub: number): void {
    const taken = takenBy(root.t)
    for (const e of copy.kids) {
      const item = e.t.item?.toLowerCase()
      if (item !== undefined && taken.has(item)) {
        const known = this.map.get(e.t.key)
        if (known && !rich(known.t) && e.t.kids.length > 0) this.walk(e.t, sub)
        continue
      }
      const kn = this.walk(e.t, sub)
      if (!kn || kn === root) continue
      if (!root.kidKeys.includes(kn.key)) {
        root.kidKeys.push(kn.key)
        root.kidCounts.push(e.n)
        kn.parentKeys.push(root.key)
      }
      kn.need += e.n
    }
  }

  /** A node a planned quest's root stands for, walked as that root; undefined when nothing stands in. */
  walkStandIn(t: TNode, sub: number): Acc | null | undefined {
    const asked = this.mergedRoot(t)
    const stood = asked === undefined ? this.plannedRootFor(t) : undefined
    const merged = asked ?? stood
    if (!merged) return undefined
    // the sub-quest node is gone from the plan graph: its tick (`<page>|q:<quest>`) rides on the root
    const m = this.walk(merged, sub)
    m?.alsoTicks.add(questTickKey(t.page, t.key))
    if (stood && m) this.adoptCopyKids(t, m, sub)
    return m
  }

  walk(t: TNode, sub: number): Acc | null {
    const standIn = this.walkStandIn(t, sub)
    if (standIn !== undefined) return standIn
    const step = this.yieldStep(t)
    // a leaf the step itself takes (handed over and handed back) stays a leaf: the step is on the path
    const made = step === undefined ? null : this.walk(step, sub)
    if (made) return made
    if (this.stack.has(t.key)) return null
    let n = this.map.get(t.key)
    let expand = false
    if (!n) {
      n = { key: t.key, t, kidKeys: [], kidCounts: [], parentKeys: [], own: new Set(), alsoTicks: new Set(), mergedFrom: new Map(), takes: new Map(), need: 0 }
      this.map.set(t.key, n)
      expand = true
    } else if (!rich(n.t) && rich(t)) {
      n.t = t
      expand = true
    } else if (n.t.kind === 'gate' && t !== n.t) {
      // one gate node for a faction and standing, whichever quest or line named it: keep the weaker source
      n.t = { ...n.t, ...gateMerged(n.t, t) }
    }
    n.own.add(t.page)
    if (expand) {
      this.stack.add(t.key)
      this.expand(n, sub)
      this.stack.delete(t.key)
    }
    return n
  }

  expand(n: Acc, sub: number): void {
    const [edges, next] = this.kidsOf(n, sub)
    let list = edges
    if (list.length > this.fanOut) {
      n.more = { reason: 'fanOut', hidden: list.length - this.fanOut }
      list = list.slice(0, this.fanOut)
    }
    for (const e of list) {
      const via = this.mergedRoot(e.t) !== undefined ? 'quest' : this.plannedRootFor(e.t) !== undefined ? 'hand' : undefined
      const kn = this.walk(e.t, next)
      if (!kn) continue
      if (via !== undefined) kn.mergedFrom.set(n.key, { page: e.t.page, via })
      if (!n.kidKeys.includes(kn.key)) {
        n.kidKeys.push(kn.key)
        n.kidCounts.push(e.n)
        kn.parentKeys.push(n.key)
        if (e.items !== undefined && e.items.length > 0) kn.takes.set(n.key, e.items)
      }
      kn.need += e.n
    }
  }

  /** A node's kids: its step tree's, an open sub-quest's root, or an open crafted item's one recipe level. */
  kidsOf(n: Acc, sub: number): [readonly TEdge[], number] {
    const t = n.t
    if (t.kind === 'quest') {
      if (!this.open[n.key] || !t.quest) return [[], sub]
      if (sub >= this.depthLimit) return this.cut(n, sub)
      const root = this.template(t.quest)
      return [root ? [{ t: root, n: 1 }] : [], sub + 1]
    }
    const recipe = t.kind === 'item' && t.item && this.open[n.key] ? this.input.items[t.item]?.recipe : undefined
    if (!recipe?.ingredients.length) return [t.kids, sub]
    if (sub >= this.depthLimit) return this.cut(n, sub)
    return [recipe.ingredients.map((g) => ({ t: leafNode(g.item, t.page, this.ctx), n: g.count ?? 1 })), sub + 1]
  }

  cut(n: Acc, sub: number): [readonly TEdge[], number] {
    n.more = { reason: 'depth', hidden: 0 }
    return [[], sub]
  }
}

/** A key the graph itself produced; missing means a builder bug, not bad data. */
export function must<T>(map: ReadonlyMap<string, T>, key: string): T {
  const v = map.get(key)
  if (v === undefined) throw new Error('quest graph: no node ' + key)
  return v
}

/** Reverse post-order from the roots: every parent before its kids. */
function parentsFirst(roots: readonly Acc[], map: Map<string, Acc>): Acc[] {
  const post: Acc[] = []
  const seen = new Set<string>()
  const visit = (n: Acc): void => {
    if (seen.has(n.key)) return
    seen.add(n.key)
    for (const k of n.kidKeys) visit(must(map, k))
    post.push(n)
  }
  roots.forEach(visit)
  return post.reverse()
}

/** Whom the step spawns, and the steps spawning its NPC (by key, read once the tree is keyed). */
function spawnFields(t: TNode): Pick<QuestGraphNode, 'spawns' | 'spawnedBy'> {
  return { ...(t.spawns === undefined ? {} : { spawns: t.spawns }), ...(t.spawnedBy === undefined ? {} : { spawnedBy: t.spawnedBy.map((x) => x.key) }) }
}

/** A step yielding several items: what split or combined mode left on its nodes (questYieldSplit.ts); a step whose item
 *  has another form, all held together (questSwap.ts). */
function yieldSplitFields(t: TNode): Pick<QuestGraphNode, 'tickWith' | 'splitOf' | 'splitInto' | 'swapWith'> {
  return {
    ...(t.tickWith === undefined ? {} : { tickWith: t.tickWith }),
    ...(t.splitOf === undefined ? {} : { splitOf: t.splitOf }),
    ...(t.splitInto === undefined ? {} : { splitInto: t.splitInto }),
    ...(t.swapWith === undefined ? {} : { swapWith: t.swapWith })
  }
}

/** Each one-item kill's droppers (questKillSources.ts), once the nodes' zones are known; then the raid targets the
 *  step fights (questRaidMark.ts), which read those droppers. */
function addKillSources(nodes: readonly QuestGraphNode[], input: QuestGraphInput): void {
  for (const n of nodes) {
    const sources = questKillSources(n, input.items, input.npcs)
    if (sources !== undefined) n.sources = sources
    const raid = questRaidMobs(n, input.npcs)
    if (raid.length > 0) n.raid = raid
  }
}

/** A talk's sub-quests it starts, NPCs it hails (questTalk.ts) and the page's say lines (questSayChain.ts), when it has them. */
function talkFields(t: TNode): Pick<QuestGraphNode, 'starts' | 'hails' | 'sayChain' | 'afterLead' | 'pageWarns' | 'waitRun' | 'observed'> {
  return {
    ...(t.starts === undefined ? {} : { starts: t.starts }),
    ...(t.hails === undefined ? {} : { hails: t.hails }),
    ...(t.sayChain === undefined ? {} : { sayChain: t.sayChain }),
    ...(t.afterLead === undefined ? {} : { afterLead: t.afterLead }),
    ...(t.pageWarns === undefined ? {} : { pageWarns: t.pageWarns }),
    ...(t.waitRun === undefined ? {} : { waitRun: t.waitRun }),
    ...(t.observed === undefined ? {} : { observed: t.observed })
  }
}

function toNode(a: Acc, w: Walker): QuestGraphNode {
  const t = a.t
  const recipe = t.kind === 'item' && !!t.item && !!w.input.items[t.item]?.recipe?.ingredients.length
  return {
    key: a.key,
    kind: t.kind,
    item: t.item,
    npc: t.npc,
    quest: t.quest,
    faction: t.faction,
    standing: t.standing,
    ...(t.factionFrom === undefined ? {} : { factionFrom: t.factionFrom }),
    ...(t.factionNpc === undefined ? {} : { factionNpc: t.factionNpc }),
    coin: t.coin,
    container: t.container,
    say: t.say,
    text: t.text,
    gives: t.gives,
    rewards: t.rewards,
    notes: t.notes,
    yields: t.yields,
    ...yieldSplitFields(t),
    factions: t.factions,
    warn: t.warn,
    ...(t.note === undefined ? {} : { note: t.note }),
    ...(t.group === undefined ? {} : { group: t.group }),
    ...spawnFields(t),
    ...talkFields(t),
    step: t.stepId ? { page: t.page, id: t.stepId } : undefined,
    optional: t.optional,
    state: 'todo',
    depth: 0,
    col: 0,
    need: Math.max(1, a.need),
    have: 0,
    zone: t.zone,
    how: t.how,
    from: t.from,
    qs: [],
    own: [...a.own],
    ...(a.alsoTicks.size ? { alsoTicks: [...a.alsoTicks] } : {}),
    ...(a.mergedFrom.size ? { mergedParents: [...a.mergedFrom].map(([parent, m]) => ({ parent, ...m })) } : {}),
    kids: a.kidKeys,
    kidCounts: a.kidCounts,
    parents: a.parentKeys,
    missing: 0,
    more: a.more,
    expandable: t.kind === 'quest' || recipe,
    open: !!w.open[a.key],
    sparse: t.sparse,
    lines: ['', '', ''],
    verb: ''
  }
}

function orderQs(qs: Set<string>, order: readonly string[]): string[] {
  const rank = (p: string): number => (order.includes(p) ? order.indexOf(p) : order.length)
  return [...qs].sort((a, b) => rank(a) - rank(b))
}

/**
 * Needs multiplied down the graph, parents first: a kid's need is, over every parent edge, the edge's
 * count times that parent's need (SoulFire x2 in a plan makes Drom's Champagne 4 x 2 = 8). A step yielding several
 * items is run as often as its most-asked item needs (questYieldSplit.ts `questYieldsNeed`), not once per consumer.
 */
function multiplyNeeds(nodes: readonly QuestGraphNode[], byKey: ReadonlyMap<string, QuestGraphNode>, takes: (key: string) => ReadonlyMap<string, QuestItemNeed[]> | undefined, optionRoots: ReadonlySet<string> = new Set()): void {
  const optionOf = optionOwners(optionRoots, byKey)
  for (const n of nodes) {
    // a standing or a coin cost is one requirement however many steps ask for it
    if (!n.parents.length || n.kind === 'gate' || n.kind === 'coin') continue
    // a quest's link to a planned quest and its copied hand-in ask once (questGraphStandIn.ts parentsNeed)
    // only options ask it (a list of options, owner 2026-12-11): one need, the most any one option asks (all its steps summed), not the options' sum
    const asked = optionAsked(n, byKey, optionOf)
    n.need = Math.max(1, questYieldsNeed(n, byKey, takes(n.key)) ?? asked ?? parentsNeed(n, byKey))
  }
}

/**
 * Two or more steps a hand-in takes the same item from (Monk Epic Quest: Brother Balatin takes A Metal Pipe from the
 * iksar betrayer's kill and from the drolvarg pawbuster's, owner 2026-12-08): the held count is by name and cannot tell
 * the copies apart, so each of those steps reads held only at the hand-in's whole count (`sameItemNeed`). An edge of 0
 * (another way to the one copy, questStepTree `sources`) adds no copy.
 */
function shareSameItem(nodes: readonly QuestGraphNode[], byKey: ReadonlyMap<string, QuestGraphNode>): void {
  for (const p of nodes) {
    const given = new Set((p.gives ?? []).map((g) => g.item.toLowerCase()))
    if (given.size === 0) continue
    const by = new Map<string, { k: QuestGraphNode; n: number }[]>()
    p.kids.forEach((key, i) => {
      const k = byKey.get(key)
      const item = k?.item?.toLowerCase()
      if (k === undefined || item === undefined || k.kind === 'coin' || k.kind === 'gate' || !given.has(item)) return
      by.set(item, [...(by.get(item) ?? []), { k, n: (p.kidCounts[i] ?? 1) * p.need }])
    })
    for (const list of by.values()) {
      if (list.length < 2) continue
      const total = list.reduce((t, e) => t + e.n, 0)
      for (const { k } of list) k.sameItemNeed = Math.max(k.sameItemNeed ?? 0, total)
    }
  }
}

/** Depth, columns, quests served, states (parents first), then ready (kids first). */
function settle(nodes: QuestGraphNode[], byKey: Map<string, QuestGraphNode>, w: Walker, sc: StateCtx): number {
  const order = w.input.quests.map((q) => q.page)
  const get = (k: string): QuestGraphNode => must(byKey, k)
  for (const n of nodes) {
    const parents = n.parents.map(get)
    n.depth = parents.length ? Math.max(...parents.map((p) => p.depth)) + 1 : 0
    n.qs = orderQs(new Set([...n.own, ...parents.flatMap((p) => p.qs)]), order)
    n.have = heldCount(n.item, sc)
    if (n.yields) n.yieldsHave = n.yields.map((y) => heldCount(y, sc))
    if (n.swapWith) n.swapHave = n.swapWith.map((y) => heldCount(y, sc))
    const v = nodeVerdict(n, parents, w.map.get(n.key)?.t.gives, sc)
    n.state = v.state
    n.why = v.why
    n.evidence = v.evidence
  }
  // an NPC step waits on the step that spawns its NPC too, even past a step between them (questSpawn.ts)
  for (let i = nodes.length - 1; i >= 0; i--) readyPass(nodes[i], nodes[i].kids.map(get), (nodes[i].spawnedBy ?? []).flatMap((k) => byKey.get(k) ?? []))
  return Math.max(0, ...nodes.map((n) => n.depth))
}

/** Every crafted node's recipe ingredients (and theirs), as the tick keys an open recipe's nodes would carry. */
function recipeTickKeys(nodes: readonly QuestGraphNode[], w: Walker): Set<string> {
  const out = new Set<string>()
  const visit = (item: string, page: string, qs: readonly string[], seen: Set<string>): void => {
    for (const g of w.input.items[item]?.recipe?.ingredients ?? []) {
      const leaf = leafNode(g.item, page, w.ctx)
      for (const p of qs) out.add(questTickKey(p, leaf.key))
      if (leaf.kind === 'item' && !seen.has(leaf.key)) {
        seen.add(leaf.key)
        visit(g.item, page, qs, seen)
      }
    }
  }
  for (const n of nodes) {
    const t = w.map.get(n.key)?.t
    if (n.kind === 'item' && n.item !== undefined && t !== undefined) visit(n.item, t.page, n.qs, new Set([n.key]))
  }
  return out
}

/** A get step's hover words for its other sources ("Dropped by X and 123 other mobs", questText.ts). */
function setSourceWords(n: QuestGraphNode, items: QuestItemIndex, npcs: QuestNpcIndex): void {
  const words = n.kind === 'item' ? itemSourceWords(n, items, npcs) : undefined
  if (words !== undefined) n.sourceWords = words
}

/** The quests in view whose page is a list of options (`QuestDetail.options`) and that have roots. */
function optionQuests(input: QuestGraphInput, rootKeys: Record<string, string[]>): string[] {
  return input.quests.filter((q) => input.details[q.page]?.options === true && rootKeys[q.page] !== undefined).map((q) => q.page)
}

/** Build the graph for the quests in view. */
export function buildQuestGraph(input: QuestGraphInput): QuestGraph {
  const w = new Walker(input)
  const questRoots: Record<string, string> = {}
  const questRootKeys: Record<string, string[]> = {}
  w.collectYieldSteps(input.quests.flatMap((q) => w.template(q.page, q) ?? []))
  for (const q of input.quests) {
    const root = w.template(q.page, q)
    const accs = root ? [root, ...(root.alsoRoots ?? [])].map((r) => w.walk(r, 0)) : []
    const keys = accs.flatMap((a) => (a ? [a.key] : []))
    if (keys.length) {
      questRoots[q.page] = keys[0]
      questRootKeys[q.page] = keys
    }
  }
  const rootAccs = [...w.map.values()].filter((a) => !a.parentKeys.length)
  const order = parentsFirst(rootAccs, w.map)
  const nodes = order.map((a) => toNode(a, w))
  const byKey = new Map(nodes.map((n) => [n.key, n]))
  const questOptions = optionQuests(input, questRootKeys)
  multiplyNeeds(nodes, byKey, (key) => w.map.get(key)?.takes, new Set(questOptions.flatMap((p) => questRootKeys[p])))
  shareSameItem(nodes, byKey)
  const progress = input.progress ?? EMPTY_QUEST_PROGRESS
  const sc = makeStateCtx({
    ticks: progress.ticks,
    evidence: input.evidence ?? EMPTY_QUEST_EVIDENCE,
    countKey: input.options?.countKey ?? defaultCountKey,
    items: input.items,
    rootOf: new Map(Object.entries(questRootKeys).flatMap(([page, keys]) => keys.map((key) => [key, page] as const))),
    since: progress.since ?? {},
    subQuestFinal: (page, item) => w.finalHandIn(page, item),
    talkLines: (page) => input.details[page]?.sayLines
  })
  const maxDepth = settle(nodes, byKey, w, sc)
  // held but not on you (owner 2026-12-08: "It's not in my hand it's in my bank"): the place, and a ready step's fetch
  markAway(nodes, sc.countKey, sc.evidence.inventory?.where)
  markFetch(nodes, byKey)
  pinLogHits(nodes, (page) => input.quests.find((q) => q.page === page) ?? input.catalog(page), input.details)
  assignZones(nodes, input.items, input.npcs)
  addKillSources(nodes, input)
  // a gate's "You:" line reads the same reading as its state (questFactionCon.ts, rule 21)
  const textCtx = { items: input.items, npcs: input.npcs, gateYou: (n: QuestGraphNode) => questGateYouLine(gateReading(n, n.parents.map((k) => must(byKey, k)), sc)) }
  for (const n of nodes) {
    n.col = maxDepth - n.depth
    const kids = n.kids.map((k) => must(byKey, k))
    n.lines = nodeLines(n, textCtx, kids)
    setSourceWords(n, input.items, input.npcs)
    n.verb = nodeVerb(n, kids, n.parents.map((k) => must(byKey, k)), input.items)
    const takes = questTakes(n, byKey)
    if (takes.length > 1) n.takes = takes
  }
  const sparseQuests = input.quests.filter((q) => w.template(q.page)?.sparse).map((q) => q.page)
  return {
    nodes,
    byKey,
    roots: rootAccs.map((a) => a.key),
    questRoots,
    questRootKeys,
    questOptions,
    maxDepth,
    sparse: sparseQuests.length > 0,
    sparseQuests,
    recipeTicks: recipeTickKeys(nodes, w),
    combinable: nodes.filter((n) => n.tickWith !== undefined || n.splitInto !== undefined).length
  }
}
