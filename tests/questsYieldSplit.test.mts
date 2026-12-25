// One step, several items: one node per item (the default) or one node for all ("One step per source"). Owner,
// 2026-12-06, on the Magician Epic's "Kill A Magician" node titled with all four Torn Pages of Mastery: "when a single
// mob can drop more than 1 item, we need to track those separately. Give a toggle to combine them ... Malkil wants it
// split, but I want it combined, so show it split, and have a toggle where someone can combine items from single
// npc/source". shared/quests/questYieldSplit.ts, questProgressStore.ts `nodeTickOf` / `nodeTickKeys` (`tickWith`),
// questGraphView.ts `questOldSteps`; the drop sources (owner, the same day: the item page lists more mobs than the
// guide; "we don't want to see 500 ways to get an item in that little node or the side panel") questKillSources.ts.
// On a small quest of that shape; the shipped pack for the rule.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import questDetailsJson from '../src/renderer/src/data/eqlegends/questDetails.json'
import questItemsJson from '../src/renderer/src/data/eqlegends/questItems.json'
import questNpcsJson from '../src/renderer/src/data/eqlegends/questNpcs.json'
import questsJson from '../src/renderer/src/data/eqlegends/quests.json'
import { buildQuestGraph, must } from '../src/shared/quests/questGraph'
import type { QuestGraph } from '../src/shared/quests/questGraphTypes'
import { questNodeTitle, questOldSteps } from '../src/shared/quests/questGraphView'
import { buildQuestEvidence, questCountKey } from '../src/shared/quests/questEvidence'
import { QUEST_SOURCES_MAX, levelMid, questSourcesLine, questSourcesRest } from '../src/shared/quests/questKillSources'
import { questDoneBox } from '../src/shared/quests/questNodeLog'
import { questOverlayRows } from '../src/shared/quests/questOverlay'
import { hydrateQuestPack, type QuestPackFiles } from '../src/shared/quests/questPackCodec'
import { nodeTickKeys, nodeTickOf, setTicks } from '../src/shared/quests/questProgressStore'
import type { QuestProgressState } from '../src/shared/quests/types'
import type { QuestEntry } from '../src/shared/types'
import { detailWith, entry, step } from './questsGraphFixtures.mts'

const REAL: QuestPackFiles = {
  details: questDetailsJson as unknown as QuestPackFiles['details'],
  items: questItemsJson as unknown as QuestPackFiles['items'],
  npcs: questNpcsJson as unknown as QuestPackFiles['npcs'],
  quests: questsJson.quests
}
const full = hydrateQuestPack(REAL)
const cat = new Map<string, QuestEntry>(REAL.quests.map((x) => [x.page, x as QuestEntry]))

const MAGE = 'Mage Quest'
const PAGES = ['Earth', 'Fire', 'Water', 'Wind'].map((e) => `Torn Page of Mastery ${e}`)
const KEYS = PAGES.map((p) => 'i:' + p.toLowerCase())
const AKKSSTAFF = 'i:words of mastery'
const DROPPERS = ['A Rat', 'An alligator', 'A Magician', 'A Bat', 'A Goblin Magician', 'A Snake', 'A Wisp']
const smallCat = new Map<string, QuestEntry>([[MAGE, entry(MAGE, { giver: 'Rykas', rewards: [{ name: 'Orb' }] })]])
const small = {
  details: {
    [MAGE]: detailWith([
      step({ id: 'kill', kind: 'kill', text: 'Kill A Magician, A Goblin Magician or An alligator until you have the four pages', npc: 'A Magician', zone: 'Najena', receives: PAGES }),
      step({ id: 'akk', kind: 'give', text: 'Give the four pages to Akksstaff', npc: 'Akksstaff', gives: PAGES.map((item) => ({ item })), receives: ['Words of Mastery'] }),
      step({ id: 'end', kind: 'give', text: 'Give the Words of Mastery to Rykas', npc: 'Rykas', gives: [{ item: 'Words of Mastery' }], receives: ['Orb'] })
    ])
  },
  items: { [PAGES[0]]: { sources: DROPPERS.map((from) => ({ kind: 'dropped' as const, from, zone: from === 'A Rat' ? 'Qeynos Hills' : 'Najena' })) } },
  npcs: {}
}
const NO_PROGRESS: QuestProgressState = { ticks: {}, plan: [], pins: [] }

function graph(page: string, combineYields: boolean, progress: QuestProgressState = NO_PROGRESS, held: Record<string, number> = {}): QuestGraph {
  const [entries, data] = page === MAGE ? [smallCat, small] : [cat, full]
  const q = must(entries, page)
  const evidence = buildQuestEvidence({ held, turnIns: [], loot: [], standings: {}, itemKey: questCountKey })
  return buildQuestGraph({ quests: [q], catalog: (p) => entries.get(p), details: data.details, items: data.items, npcs: data.npcs, progress, evidence, options: { fanOut: 1000, countKey: questCountKey, combineYields } })
}

const tick = (p: QuestProgressState, g: QuestGraph, key: string, value: boolean | null): QuestProgressState => setTicks(p, nodeTickKeys(must(g.byKey, key)), value)
const ticked = (g: QuestGraph, p: QuestProgressState, key: string): boolean | undefined => nodeTickOf(must(g.byKey, key), p.ticks)

test('split (the default): Kill A Magician is four nodes, one per Torn Page, each fed to Akksstaff', () => {
  const g = graph(MAGE, false)
  const nodes = KEYS.map((k) => must(g.byKey, k))
  assert.deepEqual(nodes.map((n) => [n.kind, n.npc, n.item, n.yields]), PAGES.map((p) => ['kill', 'A Magician', p, undefined]))
  // one step: the same step id on each, so the panel shows the page's own line
  assert.equal(new Set(nodes.map((n) => n.step?.id)).size, 1)
  assert.deepEqual(nodes.map((n) => n.lines[1]), PAGES)
  assert.deepEqual(must(g.byKey, AKKSSTAFF).kids, KEYS, 'the hand-in takes each page from its own node')
  for (const n of nodes) assert.deepEqual(n.parents, [AKKSSTAFF])
  assert.deepEqual(nodes[0].splitInto, KEYS.slice(1))
  assert.deepEqual(nodes.slice(1).map((n) => n.splitOf), [KEYS[0], KEYS[0], KEYS[0]])
  assert.equal(g.combinable, 1)
})

test('combined: one node titled with the four pages, as before', () => {
  const g = graph(MAGE, true)
  const kill = must(g.byKey, KEYS[0])
  assert.deepEqual(kill.yields, PAGES)
  assert.deepEqual(kill.tickWith, KEYS.slice(1))
  for (const k of KEYS.slice(1)) assert.equal(g.byKey.has(k), false)
  assert.deepEqual(must(g.byKey, AKKSSTAFF).kids, [KEYS[0]])
  assert.equal(g.combinable, 1)
  assert.equal(graph(MAGE, false).nodes.length - g.nodes.length, 3)
})

test('each page has its own held count and state in split mode; combined is held only with all four', () => {
  const held = { [questCountKey(PAGES[1])]: 1 }
  const split = graph(MAGE, false, NO_PROGRESS, held)
  assert.deepEqual(KEYS.map((k) => must(split.byKey, k).have), [0, 1, 0, 0])
  assert.equal(must(split.byKey, KEYS[1]).state, 'held')
  assert.notEqual(must(split.byKey, KEYS[0]).state, 'held')
  assert.notEqual(must(graph(MAGE, true, NO_PROGRESS, held).byKey, KEYS[0]).state, 'held')
})

test('ticks never move: a combined tick ticks every page in split mode, and back', () => {
  const comb = graph(MAGE, true)
  const p = tick(NO_PROGRESS, comb, KEYS[0], true)
  assert.deepEqual(Object.keys(p.ticks).sort(), KEYS.map((k) => `${MAGE}|${k}`).sort(), 'one tick per page key')
  const split = graph(MAGE, false, p)
  assert.deepEqual(KEYS.map((k) => must(split.byKey, k).state), ['done', 'done', 'done', 'done'])
  assert.equal(must(graph(MAGE, true, p).byKey, KEYS[0]).state, 'done')
  // switching wrote nothing; clearing it in combined clears every page
  const cleared = tick(p, comb, KEYS[0], null)
  assert.deepEqual(cleared.ticks, {})
  assert.deepEqual(questOldSteps(p, split, [MAGE]), [])
  assert.deepEqual(questOldSteps(p, comb, [MAGE]), [])
})

test('ticks never move: one page ticked in split mode does not finish the combined step, stays its own, is no Old step', () => {
  const split = graph(MAGE, false)
  for (const k of [KEYS[0], KEYS[2]]) {
    const p = tick(NO_PROGRESS, split, k, true)
    assert.deepEqual(Object.keys(p.ticks), [`${MAGE}|${k}`])
    const comb = graph(MAGE, true, p)
    assert.equal(ticked(comb, p, KEYS[0]), undefined, `${k}: the combined node is not ticked by one page`)
    assert.notEqual(must(comb.byKey, KEYS[0]).state, 'done')
    assert.deepEqual(questOldSteps(p, comb, [MAGE]), [], 'the page tick is kept for split mode, not an Old step')
    assert.equal(ticked(graph(MAGE, false, p), p, k), true, 'back in split mode the tick is where it was')
  }
  // all four ticked one by one: the combined step reads done
  let all = NO_PROGRESS
  for (const k of KEYS) all = tick(all, split, k, true)
  assert.equal(must(graph(MAGE, true, all).byKey, KEYS[0]).state, 'done')
  // a page taken back in split mode is no longer all four
  const back = tick(all, split, KEYS[3], null)
  assert.notEqual(must(graph(MAGE, true, back).byKey, KEYS[0]).state, 'done')
})

test('the Done box and the overlay row follow the switch: one row per page split, one for the step combined', () => {
  const rows = (g: QuestGraph) => questOverlayRows({ graph: g, standings: {}, ticks: {}, full: false, loading: false, npcs: {}, recent: [] })
  const split = rows(graph(MAGE, false)).filter((r) => KEYS.includes(r.key))
  assert.deepEqual(split.map((r) => r.key).sort(), [...KEYS].sort())
  assert.deepEqual(split.find((r) => r.key === KEYS[1])?.box?.keys, [`${MAGE}|${KEYS[1]}`])
  const comb = rows(graph(MAGE, true)).filter((r) => KEYS.includes(r.key))
  assert.deepEqual(comb.map((r) => r.key), [KEYS[0]])
  const n = must(graph(MAGE, true).byKey, KEYS[0])
  assert.deepEqual(questDoneBox(n, {}, { full: false, loading: false })?.keys, KEYS.map((k) => `${MAGE}|${k}`))
})

test('the shipped pack: split and combined keep every node key; the extra split keys are the combined nodes\' tickWith', () => {
  let pages = 0
  let steps = 0
  for (const q of cat.values()) {
    const s = graph(q.page, false)
    const c = graph(q.page, true)
    assert.equal(s.combinable, c.combinable, q.page)
    if (c.combinable === 0) {
      assert.deepEqual(s.nodes.map((n) => n.key), c.nodes.map((n) => n.key), q.page)
      continue
    }
    pages++
    steps += c.combinable
    const apart = new Set(c.nodes.flatMap((n) => n.tickWith ?? []))
    for (const n of c.nodes) assert.ok(s.byKey.has(n.key), `${q.page}: ${n.key} kept in split mode`)
    for (const n of s.nodes) assert.ok(c.byKey.has(n.key) || apart.has(n.key), `${q.page}: ${n.key} is a combined node or one it ticks with`)
    for (const k of apart) assert.equal(must(s.byKey, k).splitOf !== undefined, true, `${q.page}: ${k}`)
    // a step's own node keeps its key, so its tick stands in both modes
    for (const n of c.nodes.filter((x) => x.tickWith !== undefined)) assert.deepEqual(must(s.byKey, n.key).splitInto, n.tickWith, q.page)
  }
  // 2026-12-06: 41 pages, 47 steps
  assert.ok(pages >= 30 && steps >= pages, `${String(pages)} pages, ${String(steps)} steps`)
})

test('an item more mobs drop than the page names: the node says one and "+N more", the panel at most five, the page\'s own first', () => {
  const n = must(graph(MAGE, false).byKey, KEYS[0])
  const s = n.sources
  assert.ok(s !== undefined)
  assert.equal(s.total, DROPPERS.length)
  assert.equal(n.lines[0], `Kill A Magician · ${String(DROPPERS.length - 1)} more`)
  assert.ok(s.shown.length <= QUEST_SOURCES_MAX && s.shown.length < DROPPERS.length)
  // the page's own first (its NPC, then the mobs its line names, in its order), then the rest: the step's zone first
  assert.deepEqual(s.shown.filter((x) => x.named).map((x) => x.name), ['A Magician', 'A Goblin Magician', 'An alligator'])
  assert.deepEqual(s.shown.map((x) => x.named === true), s.shown.map((_, i) => i < 3))
  assert.ok(s.shown.every((x) => x.zone === 'Najena'), 'the rat of another zone waits')
  assert.equal(questSourcesRest(s), DROPPERS.length - s.shown.length)
  const line = questSourcesLine(s) ?? ''
  assert.ok(line.startsWith('Drops from: A Magician') && line.endsWith(` and ${String(questSourcesRest(s))} more`), line)
  assert.ok(questNodeTitle(n).includes(line), 'the hover lists them, capped as the panel is')
  // combined mode keeps its title: no source line on a node yielding several items
  assert.equal(must(graph(MAGE, true).byKey, KEYS[0]).sources, undefined)
})

test('a level text reads as its middle', () => {
  assert.equal(levelMid('17-19'), 18)
  assert.equal(levelMid('26'), 26)
  assert.equal(levelMid("17 (Entrance), 24 (Interior), 29 (Najena's disciples)"), 17)
  assert.ok(Number.isNaN(levelMid(undefined)))
})
