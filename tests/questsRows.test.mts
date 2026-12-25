// QUESTS ROWS - which row each box of the quest graph stands on (src/shared/quests/questRows.ts, questRowsSolve.ts).
//
// Owner 2026-12-16, on the Monk Epic Quest with Group by zone and Hide complete on: "why stack this step way up at the top
// instead of directly to the left?" The Charred Scale hand-in stood four rows above Kill Gwan, the only step it feeds, in a
// bubble of its own. Pins: a chain is one straight row, a step stands in the middle of what feeds it, a line that skips
// columns runs between the boxes, what is beside the click stays; and the same over every quest of the pack.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildQuestGraph } from '../src/shared/quests/questGraph'
import { questWithEarlier } from '../src/shared/quests/questEarlier'
import { questKeepPlace } from '../src/shared/quests/questGraphView'
import { layoutQuestGraph, type LayoutGraph, type QuestLayout, type QuestLayoutEdge } from '../src/shared/quests/questLayout'
import { solveRows, type RowGap, type RowPull } from '../src/shared/quests/questRowsSolve'
import { hydrateQuestPack, type QuestPackFiles } from '../src/shared/quests/questPackCodec'
import type { QuestGraph } from '../src/shared/quests/questGraphTypes'
import type { QuestEntry } from '../src/shared/types'
import { ZIMEL, details, detailWith, entry, input, step } from './questsGraphFixtures.mts'
import { questEdgePath } from '../src/renderer/src/features/quests/questEdgePath'
import questDetailsJson from '../src/renderer/src/data/eqlegends/questDetails.json'
import questItemsJson from '../src/renderer/src/data/eqlegends/questItems.json'
import questNpcsJson from '../src/renderer/src/data/eqlegends/questNpcs.json'
import questsJson from '../src/renderer/src/data/eqlegends/quests.json'

type Spec = Record<string, { col: number; kids?: string[]; zone?: string }>
const graph = (spec: Spec, roots: string[]): LayoutGraph => ({
  nodes: Object.entries(spec).map(([key, n]) => ({ key, kids: n.kids ?? [], col: n.col, ...(n.zone === undefined ? {} : { zone: n.zone }) })),
  roots,
  maxDepth: Math.max(...Object.values(spec).map((n) => n.col))
})
const must = <T>(v: T | undefined, what: string): T => {
  assert.ok(v !== undefined, what)
  return v
}
const rowOf = (l: QuestLayout) => (key: string): number => must(l.byKey.get(key), key).row

/** Every place the line is level or turns, and points along its curves. */
function pointsOf(e: QuestLayoutEdge): [number, number][] {
  const out: [number, number][] = []
  let [x, y] = [0, 0]
  for (const m of questEdgePath(e).matchAll(/([MCL])([^MCL]*)/g)) {
    const v = (m[2] ?? '').trim().split(/\s+/).map(Number)
    const [x2, y2] = [v.at(-2) ?? 0, v.at(-1) ?? 0]
    const c = m[1] === 'C' ? v : [x, y, x2, y2, x2, y2]
    for (let i = m[1] === 'M' ? 20 : 1; i <= 20; i++) {
      const [t, u] = [i / 20, 1 - i / 20]
      const mix = (a: number, b: number, d: number, f: number): number => u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * d + t * t * t * f
      out.push([mix(x, c[0] ?? 0, c[2] ?? 0, x2), mix(y, c[1] ?? 0, c[3] ?? 0, y2)])
    }
    ;[x, y] = [x2, y2]
  }
  return out
}

/** The lines that run through a box that is at neither of their ends. */
function through(l: QuestLayout): string[] {
  const boxes = [...l.nodes, ...l.usedBy.map((u) => ({ ...u, key: `used:${u.page}` }))]
  return l.edges.flatMap((e) => {
    if (e.via === undefined && e.kind === 'need' && e.x2 - e.x1 < 100) return []
    const p = pointsOf(e)
    return boxes.filter((b) => b.key !== e.from && b.key !== e.to && p.some(([x, y]) => x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h)).map((b) => `${e.from} > ${e.to} through ${b.key}`)
  })
}

/** Links between two steps that have only each other. */
function chainLinks(g: Pick<LayoutGraph, 'nodes'>): [string, string][] {
  const uses = new Map<string, number>()
  for (const n of g.nodes) for (const k of n.kids) uses.set(k, (uses.get(k) ?? 0) + 1)
  return g.nodes.flatMap((n): [string, string][] => (n.kids.length === 1 && uses.get(n.kids[0]) === 1 ? [[n.kids[0], n.key]] : []))
}

// ---- the solver --------------------------------------------------------------------------------------------------------
test('the solver finds the shortest lines there are: the same as trying every position', () => {
  let seed = 7
  const rnd = (n: number): number => {
    seed = (seed * 48271) % 2147483647
    return seed % n
  }
  for (let round = 0; round < 150; round++) {
    // an edge (0) above two columns of two or three things, pulls between the columns
    const [left, right] = [2 + rnd(2), 2 + rnd(2)]
    const n = 1 + left + right
    const gaps: RowGap[] = []
    for (const col of [Array.from({ length: left }, (_, i) => 1 + i), Array.from({ length: right }, (_, i) => 1 + left + i)]) col.forEach((b, i) => gaps.push({ a: i === 0 ? 0 : col[i - 1], b, min: 1 + rnd(2) }))
    const pulls: RowPull[] = []
    for (let i = 0; i < left * right; i++) if (rnd(3) > 0) pulls.push({ a: 1 + (i % left), b: 1 + left + Math.floor(i / left), w: 1 + rnd(5) })
    for (let b = 1; b < n; b++) pulls.push({ a: 0, b, w: 1 })
    const cost = (at: readonly number[]): number => pulls.reduce((s, p) => s + p.w * Math.abs(at[p.a] - at[p.b]), 0)
    const start = new Array<number>(n).fill(0)
    for (const g of gaps) start[g.b] = start[g.a] + g.min
    let least = Number.POSITIVE_INFINITY
    const at = new Array<number>(n).fill(0)
    const tryAll = (k: number): void => {
      if (k === n) {
        least = Math.min(least, cost(at))
        return
      }
      const g = must(gaps.find((x) => x.b === k), 'a gap above every thing')
      for (at[k] = at[g.a] + g.min; at[k] <= 8; at[k]++) tryAll(k + 1)
    }
    tryAll(1)
    const got = solveRows(start, gaps, pulls)
    assert.ok(gaps.every((g) => got.at[g.b] - got.at[g.a] >= g.min), 'every gap holds')
    assert.equal(cost(got.at), least, `round ${String(round)}`)
  }
})

// ---- small graphs ------------------------------------------------------------------------------------------------------
test('a chain is one straight row, level with the one step it feeds, however full the columns are', () => {
  // the owner's shape: the chain c2 > c1 > c0 comes after four boxes of another step, whose own column is all but empty
  const g = graph({ r: { col: 3, kids: ['p', 'c0'] }, p: { col: 2, kids: ['a', 'b', 'c', 'd'] }, a: { col: 1 }, b: { col: 1 }, c: { col: 1 }, d: { col: 1 }, c0: { col: 2, kids: ['c1'] }, c1: { col: 1, kids: ['c2'] }, c2: { col: 0 } }, ['r'])
  for (const grouped of [false, true]) {
    const l = layoutQuestGraph(g, { grouped })
    const row = rowOf(l)
    assert.deepEqual([row('c1'), row('c2')], [row('c0'), row('c0')])
    assert.equal(row('c1'), 4, 'under the four boxes, no lower')
    assert.equal(Math.max(...l.nodes.map((n) => n.row)), 4, 'and no row is wasted')
  }
})

test('a step stands in the middle of the boxes feeding it, two, three or four', () => {
  for (const n of [2, 3, 4]) {
    const kids = Array.from({ length: n }, (_, i) => `k${String(i)}`)
    const l = layoutQuestGraph(graph({ r: { col: 1, kids }, ...Object.fromEntries(kids.map((k) => [k, { col: 0 }])) }, ['r']))
    assert.equal(rowOf(l)('r'), (n - 1) / 2)
    assert.deepEqual(kids.map(rowOf(l)), kids.map((_, i) => i), 'the boxes in page order')
  }
})

test('Group by zone: the step stays level with the feeder of its own zone, the others above and below it, no zone parted', () => {
  const g = graph({ r: { col: 2, kids: ['own', 'x', 'y1', 'y2', 'z'], zone: 'Z' }, own: { col: 1, kids: ['first'], zone: 'Z' }, first: { col: 0, zone: 'Z' }, x: { col: 1, zone: 'A' }, y1: { col: 1, zone: 'B' }, y2: { col: 1, zone: 'B' }, z: { col: 1 } }, ['r'])
  const l = layoutQuestGraph(g, { grouped: true })
  const row = rowOf(l)
  assert.deepEqual([row('own'), row('first')], [row('r'), row('r')])
  assert.equal(l.bubbles.filter((b) => b.zone === 'Z').length, 1)
  assert.equal(l.bubbles.filter((b) => b.zone === 'B').length, 1)
  assert.ok(row('own') > 0 && row('own') < 4, 'in the middle of the column')
})

test('a line that skips columns runs between the boxes there, level, and is drawn through its passing points', () => {
  // r takes a, b and c; c is also taken by b, b by a: both of c's far lines pass other boxes
  const g = graph({ r: { col: 3, kids: ['a', 'b', 'c'] }, a: { col: 2, kids: ['b'] }, b: { col: 1, kids: ['c'] }, c: { col: 0 } }, ['r'])
  for (const grouped of [false, true]) {
    const l = layoutQuestGraph(g, { grouped })
    assert.deepEqual(through(l), [])
    assert.deepEqual(['c', 'b', 'a'].map(rowOf(l)), [0, 0, 0].map(() => rowOf(l)('r')), 'the steps between still stand in one row')
    const far = must(l.edges.find((e) => e.from === 'c' && e.to === 'r'), 'c > r')
    assert.equal(far.via?.length, 2)
    assert.equal(new Set(far.via?.map((v) => v.y)).size, 1, 'one level all the way')
    assert.match(questEdgePath(far), /^M\S+ \S+( C[^CL]+ L[^CL]+){2} C[^CL]+$/)
    assert.ok(l.edges.every((e) => (e.via === undefined) === (must(l.byKey.get(e.to), e.to).col - must(l.byKey.get(e.from), e.from).col === 1)))
  }
})

test('the next quests stand beside the final step; "+N more" opened in place moves nothing', () => {
  const g = graph({ r: { col: 1, kids: ['k'] }, k: { col: 0 } }, ['r'])
  const next = (n: number, more: boolean) => [...Array.from({ length: n }, (_, i) => ({ page: `Q${String(i)}`, from: ['r'], via: ['S'] })), ...(more ? [{ page: '', from: ['r'], via: ['S'], more: 9 }] : [])]
  const one = layoutQuestGraph(g, { next: next(1, false) })
  assert.equal(one.usedBy[0].y, must(one.byKey.get('r'), 'r').y, 'one box: level')
  const three = layoutQuestGraph(g, { next: next(3, false) })
  assert.equal(three.usedBy[1].y, must(three.byKey.get('r'), 'r').y, 'three: the middle one is level')
  const shut = layoutQuestGraph(g, { next: next(5, true) })
  const open = layoutQuestGraph(g, { next: next(14, false) })
  assert.deepEqual(open.nodes, shut.nodes)
  assert.deepEqual(open.usedBy.slice(0, 5).map((u) => u.y), shut.usedBy.slice(0, 5).map((u) => u.y))
})

// ---- the shipped pack --------------------------------------------------------------------------------------------------
const FILES = { details: questDetailsJson, items: questItemsJson, npcs: questNpcsJson, quests: (questsJson as { quests: QuestEntry[] }).quests } as unknown as QuestPackFiles
const REAL = hydrateQuestPack(FILES)
const BY = new Map((questsJson as { quests: QuestEntry[] }).quests.map((q) => [q.page, q]))
const build = (page: string) => (open: Record<string, boolean>): QuestGraph =>
  buildQuestGraph({ quests: [must(BY.get(page), page)], catalog: (p) => BY.get(p), details: REAL.details, items: REAL.items, npcs: REAL.npcs, open, options: { everyWay: true } })
const opened = (page: string): QuestGraph => questWithEarlier(build(page), { open: {}, shut: {}, expand: true }).graph
test('a zone\'s chain into the next step stands level and in one bubble, whichever other steps are hidden', () => {
  // the owner's view: the scale handed in at the Plane of Sky feeds only Gwan, killed there too, who feeds the ogre's hand-in
  const spec: Spec = {
    r: { col: 5, kids: ['book', 'ogre'] },
    book: { col: 4, kids: ['robe', 'band'], zone: 'Lake' },
    robe: { col: 3, kids: ['a', 'b', 'c'] }, a: { col: 2 }, b: { col: 2 }, c: { col: 2 },
    band: { col: 3, kids: ['d', 'e'], zone: 'Lake' }, d: { col: 2 }, e: { col: 2 },
    ogre: { col: 4, kids: ['gwan'], zone: 'Nurga' }, gwan: { col: 3, kids: ['scale'], zone: 'Sky' }, scale: { col: 2, kids: ['loot'], zone: 'Sky' }, loot: { col: 1 }
  }
  for (const hidden of [[], ['loot'], ['loot', 'a', 'b', 'd'], ['robe', 'a', 'b', 'c']]) {
    const shown = Object.fromEntries(Object.entries(spec).filter(([k]) => !hidden.includes(k)).map(([k, n]) => [k, { ...n, kids: n.kids?.filter((c) => !hidden.includes(c)) }]))
    for (const grouped of [true, false]) {
      const l = layoutQuestGraph(graph(shown, ['r']), { grouped, availWidth: 1876 })
      const [a, b, c] = ['scale', 'gwan', 'ogre'].map(rowOf(l))
      assert.deepEqual([a, c], [b, b], `level, hidden: ${hidden.join(', ')}`)
      if (grouped) assert.ok(l.bubbles.some((z) => z.zone === 'Sky' && z.keys.includes('scale') && z.keys.includes('gwan')), 'one bubble')
      assert.deepEqual(through(l), [])
    }
  }
})

test('every quest, folded and with its earlier quests open: chains level, no line through a box, no wasted rows', () => {
  let level = 0
  let links = 0
  const look = (page: string, g: QuestGraph, grouped: boolean): void => {
    const l = layoutQuestGraph(g, { grouped, availWidth: 1876 })
    assert.deepEqual(through(l), [], page)
    assert.equal(Math.min(...l.nodes.map((n) => n.row)), 0, `${page}: the top row is used`)
    const chains = chainLinks(g)
    links += chains.length
    level += chains.filter(([a, b]) => rowOf(l)(a) === rowOf(l)(b)).length
  }
  for (const page of BY.keys()) {
    const shut = build(page)({})
    const all = shut.nodes.some((n) => n.kind === 'quest') ? [shut, opened(page)] : [shut]
    for (const g of all) for (const grouped of [false, true]) look(page, g, grouped)
  }
  assert.ok(links > 2000, String(links))
  // 2026-12-16: all of them in the plain graph, 99.5% with Group by zone, where a zone's own line comes first (before: 78% and 90%)
  assert.ok(level / links > 0.99, `${String(level)} of ${String(links)}`)
})

test('the same graph gives the same picture, and opening a quest box leaves the steps after it where they were', () => {
  // a quest box (Zimel's, of the fixtures) feeding the middle of a chain with steps of its own beside it
  const Q = 'Long Quest'
  const steps = [
    step({ kind: 'kill', text: 'Kill a wolf for a Pelt', npc: 'a wolf', receives: ['Pelt'] }),
    step({ kind: 'give', text: 'Give SoulFire to Ann', npc: 'Ann', gives: [{ item: 'SoulFire' }], receives: ['First Seal'] }),
    step({ kind: 'give', text: 'Give the Rune, the Pelt and First Seal to Bob', npc: 'Bob', gives: [{ item: 'Rune' }, { item: 'Pelt' }, { item: 'First Seal' }], receives: ['Second Seal'] }),
    step({ kind: 'give', text: 'Give Second Seal and the Horn to Cyd', npc: 'Cyd', gives: [{ item: 'Second Seal' }, { item: 'Horn' }], receives: ['Crown'] })
  ]
  const long = (open: Record<string, boolean>): QuestLayout =>
    layoutQuestGraph(buildQuestGraph(input([entry(Q, { giver: 'Cyd', rewards: [{ name: 'Crown' }] })], { details: { ...details, [Q]: detailWith(steps, { prereqQuests: [ZIMEL] }) }, open })), { grouped: true })
  const was = long({})
  assert.deepEqual(long({}), was)
  const held = `q:${ZIMEL}`
  const now = long({ [held]: true })
  assert.ok(now.nodes.length > was.nodes.length, 'the box opened')
  const { dy } = questKeepPlace(was, now, { held, middle: 0 })
  // the boxes in the same order, down every column
  const order = (l: QuestLayout, col: number): string[] => l.nodes.filter((n) => n.col === col && was.byKey.has(n.key)).sort((a, b) => a.y - b.y).map((n) => n.key)
  const shift = must(now.byKey.get(held), held).col - must(was.byKey.get(held), held).col
  for (let c = 0; c <= Math.max(...was.nodes.map((n) => n.col)); c++) assert.deepEqual(order(now, c + shift), order(was, c))
  const moved = was.nodes.map((n) => Math.abs(must(now.byKey.get(n.key), n.key).y - n.y - dy))
  assert.ok(moved.filter((d) => d < 1).length >= was.nodes.length / 2, `${String(moved.filter((d) => d < 1).length)} of ${String(moved.length)} stay`)
})
