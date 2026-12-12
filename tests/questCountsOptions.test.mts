// Owner 2026-12-11. COUNTS: "if a single step says 'give 2 ABC to NPC' then a single step [count 2]; if it says 'Give ABC
// to NPC 1' and later 'Give ABC to NPC 2' that's 2 steps." An item obtained and then used is ONE item: Ranger Epic's four
// foraged items read x2 (the forage line and the combine both asked for them). OPTIONS: Bard Lambent Gems is a list of
// recipes ("For the X, give ... to Y"), not steps: four independent options, no Lambent Stone total of four.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import questDetailsJson from '../src/renderer/src/data/eqlegends/questDetails.json'
import questItemsJson from '../src/renderer/src/data/eqlegends/questItems.json'
import questNpcsJson from '../src/renderer/src/data/eqlegends/questNpcs.json'
import questsJson from '../src/renderer/src/data/eqlegends/quests.json'
import { buildQuestGraph, must } from '../src/shared/quests/questGraph'
import { buildQuestEvidence, questCountKey } from '../src/shared/quests/questEvidence'
import { hydrateQuestPack, type QuestPackFiles } from '../src/shared/quests/questPackCodec'
import type { QuestEntry } from '../src/shared/types'
import type { QuestDetail } from '../src/shared/quests/types'
import { detailWith, entry, step } from './questsGraphFixtures.mts'

const REAL: QuestPackFiles = { details: questDetailsJson as never, items: questItemsJson as never, npcs: questNpcsJson as never, quests: questsJson.quests }
const FULL = hydrateQuestPack(REAL)
const CAT = new Map<string, QuestEntry>(REAL.quests.map((x) => [x.page, x as QuestEntry]))

function realGraph(page: string) {
  const evidence = buildQuestEvidence({ held: {}, turnIns: [], loot: [], standings: {}, itemKey: questCountKey })
  return buildQuestGraph({ quests: [must(CAT, page)], catalog: (p) => CAT.get(p), details: FULL.details, items: FULL.items, npcs: FULL.npcs, inPlan: new Set([page]), progress: { ticks: {}, plan: [page], pins: [] }, evidence, options: { countKey: questCountKey } })
}

function fakeGraph(page: string, detail: QuestDetail) {
  const q = entry(page, { giver: 'Giver', rewards: [{ name: 'Prize' }] })
  return buildQuestGraph({ quests: [q], catalog: (p) => (p === page ? q : undefined), details: { [page]: detail }, items: {}, npcs: {}, inPlan: new Set([page]) })
}

test('Ranger Epic Quest: each foraged item is one item, forage line and combine together', () => {
  const g = realGraph('Ranger Epic Quest')
  for (const k of ['i:chilled tundra root', 'i:ripened heartfruit', 'i:speckled molded mushroom', 'i:sweetened mudroot']) assert.equal(must(g.byKey, k).need, 1, k)
})

test('an obtain line then a step using the item: the larger count stands, once', () => {
  const g = fakeGraph('Obtain Quest', detailWith([
    step({ kind: 'loot', text: 'Loot 4 Gnoll Pelt', needs: [{ item: 'Gnoll Pelt', count: 4 }] }),
    step({ kind: 'craft', text: 'Combine 3 Gnoll Pelt in the Loom', needs: [{ item: 'Gnoll Pelt', count: 3 }], receives: ['Cloth'] }),
    step({ kind: 'give', text: 'Give the Cloth to Giver', npc: 'Giver', gives: [{ item: 'Cloth' }], receives: ['Prize'] })
  ]))
  assert.equal(must(g.byKey, 'i:gnoll pelt').need, 4)
})

test('two separate hand-ins of the same item to different NPCs still add up', () => {
  const g = fakeGraph('Two Hand Quest', detailWith([
    step({ kind: 'get', text: 'Get a Bone Chip', needs: [{ item: 'Bone Chip' }] }),
    step({ kind: 'give', text: 'Give a Bone Chip to Arga', npc: 'Arga', gives: [{ item: 'Bone Chip' }], receives: ['Left Token'] }),
    step({ kind: 'get', text: 'Get a Bone Chip', needs: [{ item: 'Bone Chip' }] }),
    step({ kind: 'craft', text: 'Combine a Bone Chip and the Left Token', needs: [{ item: 'Bone Chip' }, { item: 'Left Token' }], receives: ['Prize'] })
  ]))
  assert.equal(must(g.byKey, 'i:bone chip').need, 2)
})

test('Bard Lambent Gems: four independent options, no summed Lambent Stone, the Fire Opal buy feeds one only', () => {
  const g = realGraph('Bard Lambent Gems')
  const roots = ['r:Bard Lambent Gems', ...['lambent fire opal', 'lambent star ruby', 'lambent sapphire'].map((x) => 'r:Bard Lambent Gems#' + x)]
  for (const r of roots) assert.equal(must(g.byKey, r).kids.some((k) => g.byKey.get(k)?.kind === 'hand' && !k.startsWith('i:fire opal')), false, r + ' hangs on no other gem')
  assert.equal(must(g.byKey, 'i:lambent stone').need, 1, 'not one stone per gem')
  const fire = must(g.byKey, 'r:Bard Lambent Gems#lambent fire opal')
  assert.ok(fire.kids.includes('i:fire opal'))
  assert.deepEqual(must(g.byKey, 'i:fire opal').kids, ['c:Bard Lambent Gems:550 gold'])
  for (const r of roots.filter((x) => x !== fire.key)) assert.ok(!must(g.byKey, r).kids.includes('i:fire opal'), r)
})
