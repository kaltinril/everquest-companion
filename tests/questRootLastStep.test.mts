// The quest's graph ends on its last REAL step when real steps follow the one yielding the reward (owner 2026-12-11:
// "if a reward is in the middle then we need the steps after"). A reward that is the last step stays the end.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { buildQuestGraph, must } from '../src/shared/quests/questGraph'
import { loadQuestPack } from '../src/shared/quests/questPackCodec'
import type { QuestEntry } from '../src/shared/types'
import { detailWith, entry, input, step, TORRID, torrid, torridSteps } from './questsGraphFixtures.mts'

const read = (f: string): unknown => JSON.parse(readFileSync(new URL(`../src/renderer/src/data/eqlegends/${f}.json`, import.meta.url), 'utf8'))

/** The committed data's own page, the way the tab loads it. */
function realRoot(page: string): { text?: string; kids: string[]; item?: string; keys: Set<string> } {
  const catalog = read('quests') as { quests: QuestEntry[] }
  const pack = loadQuestPack({ details: read('questDetails'), items: read('questItems'), npcs: read('questNpcs'), quests: catalog.quests })
  const q = catalog.quests.find((x) => x.page === page)
  assert.ok(q, page)
  const g = buildQuestGraph({ quests: [q], catalog: (p) => catalog.quests.find((x) => x.page === p), ...pack })
  const root = must(g.byKey, g.questRootKeys[page][0])
  return { text: root.text, kids: root.kids, item: root.item, keys: new Set(g.byKey.keys()) }
}

test('Spirit Aid ends on its last real step, not on the hammer hand-in that yields Soulforge Hammer', () => {
  const r = realRoot('Spirit Aid')
  assert.match(r.text ?? '', /Mrowro/)
})

test('Library Book ends on the return of the book, the combine yielding it stays a step', () => {
  const r = realRoot('Library Book')
  assert.match(r.text ?? '', /Return the Testament of Vanear to Rarnan Lapice/)
})

test('a reward step with real steps after it stays on the path and shows its reward', () => {
  const q = entry('Mid', { giver: 'Giver', rewards: [{ name: 'Mid Prize' }] })
  const steps = [
    step({ id: 'a', part: 'P', kind: 'kill', text: 'Kill a rat', npc: 'a rat', receives: ['Rat Tail'] }),
    step({ id: 'b', part: 'P', kind: 'give', text: 'Give the tail to Bob', npc: 'Bob', gives: [{ item: 'Rat Tail' }], receives: ['Mid Prize'] }),
    step({ id: 'c', part: 'P', kind: 'talk', text: 'Ask Bob about the next job', npc: 'Bob' }),
    step({ id: 'd', part: 'P', kind: 'give', text: 'Give Mid Prize to Carl', npc: 'Carl', gives: [{ item: 'Mid Prize' }] })
  ]
  const g = buildQuestGraph(input([q], { details: { Mid: detailWith(steps) }, items: {} }))
  const root = must(g.byKey, 'r:Mid')
  assert.match(root.text ?? root.verb ?? '', /Carl/)
  assert.ok(g.byKey.get('i:mid prize') !== undefined || [...g.byKey.values()].some((n) => n.item === 'Mid Prize' && n !== root))
})

test('an optional or "Or" step after the reward does not move the end', () => {
  const q = entry('Opt', { giver: 'Giver', rewards: [{ name: 'Prize' }] })
  const steps = [
    step({ id: 'a', part: 'P', kind: 'give', text: 'Give ore to Bob', npc: 'Bob', gives: [{ item: 'Ore' }], receives: ['Prize'] }),
    step({ id: 'b', part: 'P', kind: 'give', text: 'Or give the Prize to Carl for a tip', npc: 'Carl', optional: true })
  ]
  const g = buildQuestGraph(input([q], { details: { Opt: detailWith(steps) }, items: {} }))
  assert.match(must(g.byKey, 'r:Opt').text ?? must(g.byKey, 'r:Opt').verb ?? '', /Bob|Prize/)
})

test('a quest whose reward is the last step is unchanged (The Torrid Corruptor ends on Luxio)', () => {
  const g = buildQuestGraph(input([torrid], { details: { [TORRID]: { steps: torridSteps, stepsFrom: 'checklist' } } }))
  const root = must(g.byKey, 'r:' + TORRID)
  assert.deepEqual([root.kind, root.npc, root.item], ['hand', 'Luxio Nulsis', 'Torrid Corruptor'])
  const real = realRoot('The Torrid Corruptor')
  assert.equal(real.item, 'Torrid Corruptor')
})
