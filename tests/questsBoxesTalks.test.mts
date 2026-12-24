// THE CHART'S BOXES AND TALKS, on the real Claw of the Spiritual Elder (Malkil and the owner, 2026-12-24): an item two
// steps use up is a box beside each (questGraphBoxes.ts), and a talk that only tells the player what to do is left out.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import questDetailsJson from '../src/renderer/src/data/eqlegends/questDetails.json'
import questItemsJson from '../src/renderer/src/data/eqlegends/questItems.json'
import questNpcsJson from '../src/renderer/src/data/eqlegends/questNpcs.json'
import questsJson from '../src/renderer/src/data/eqlegends/quests.json'
import { buildQuestGraph, must } from '../src/shared/quests/questGraph'
import { questGraphBoxes, questSharedItems } from '../src/shared/quests/questGraphBoxes'
import type { QuestGraph, QuestGraphNode } from '../src/shared/quests/questGraphTypes'
import { buildQuestEvidence, questCountKey } from '../src/shared/quests/questEvidence'
import { hydrateQuestPack, type QuestPackFiles } from '../src/shared/quests/questPackCodec'
import type { QuestEntry } from '../src/shared/types'

const REAL: QuestPackFiles = { details: questDetailsJson as never, items: questItemsJson as never, npcs: questNpcsJson as never, quests: questsJson.quests }
const FULL = hydrateQuestPack(REAL)
const RCAT = new Map<string, QuestEntry>(REAL.quests.map((x) => [x.page, x as QuestEntry]))
const PAGE = 'Claw of the Spiritual Elder Quest'

function claw(held: Record<string, number> = {}): QuestGraph {
  const evidence = buildQuestEvidence({ held, turnIns: [], loot: [], standings: {}, itemKey: questCountKey })
  return buildQuestGraph({ quests: [must(RCAT, PAGE)], catalog: (p) => RCAT.get(p), details: FULL.details, items: FULL.items, npcs: FULL.npcs, inPlan: new Set([PAGE]), progress: { ticks: {}, plan: [PAGE], pins: [] }, evidence, options: { countKey: questCountKey } })
}
const boxes = (g: QuestGraph, item: string): QuestGraphNode[] => g.nodes.filter((n) => (n.boxOf ?? n.key) === item)

test('AN ITEM TWO STEPS USE UP IS A BOX BESIDE EACH, one copy each; the graph itself keeps the one sum', () => {
  const g = claw()
  assert.equal(must(g.byKey, 'i:water flask').need, 2)
  assert.equal(questSharedItems(g), 2, 'Water Flask and Bottle')
  const drawn = questGraphBoxes(g)
  for (const item of ['i:water flask', 'i:bottle']) {
    const two = boxes(drawn, item)
    assert.deepEqual(two.map((n) => n.need), [1, 1], item)
    assert.ok(two.every((n) => n.parents.length === 1 && !n.lines[1].includes('×')), item)
    for (const n of two) assert.ok(must(drawn.byKey, n.parents[0]).kids.includes(n.key), `${n.key} is a kid of its own step`)
  }
  assert.equal(must(g.byKey, 'i:water flask').need, 2, 'the graph handed in is not changed')
})

test('WHAT IS HELD FILLS THE BOXES IN TURN: one Water Flask held is one box held, two are both', () => {
  const states = (n: number): string[] => boxes(questGraphBoxes(claw({ [questCountKey('Water Flask')]: n })), 'i:water flask').map((b) => b.state)
  assert.deepEqual(states(0), ['todo', 'todo'])
  assert.deepEqual(states(1), ['held', 'todo'])
  assert.deepEqual(states(2), ['held', 'held'])
})

test('A TALK THAT ONLY TELLS THE PLAYER WHAT TO DO IS NOT DRAWN; one that hands something over is', () => {
  const says = claw().nodes.flatMap((n) => n.say ?? [])
  assert.ok(!says.includes('I will help aid in our cause'))
  assert.ok(says.includes('I wish to aid the cause.'))
  assert.ok(says.includes('I am capable of finding the pieces of the seal.'))
})

test('every claw comes from the hand-in before it: none has "No source data"', () => {
  const g = claw()
  for (const c of ['cub', 'scout', 'apprentice', 'young patriarch', 'mature patriarch']) assert.match(must(g.byKey, `i:claw of the ${c}`).lines[0], /^Give to /, c)
})

test('A TALK NOT NEEDED STAYS when a faction, a coin or a warning stands on it', () => {
  const graph = (page: string): QuestGraph => buildQuestGraph({ quests: [must(RCAT, page)], catalog: (p) => RCAT.get(p), details: FULL.details, items: FULL.items, npcs: FULL.npcs, inPlan: new Set([page]), progress: { ticks: {}, plan: [page], pins: [] }, evidence: buildQuestEvidence({ held: {}, turnIns: [], loot: [], standings: {}, itemKey: questCountKey }), options: { countKey: questCountKey } })
  assert.equal(graph('Armor of Ro Quests').nodes.filter((n) => n.kind === 'gate').length >= 6, true)
  assert.ok(graph('Erudin Cures').nodes.some((n) => n.kind === 'coin'))
})
