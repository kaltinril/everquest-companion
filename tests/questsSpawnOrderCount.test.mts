// A step that spawns an NPC comes before the steps acting on it (questStepTree.ts linkSpawns). That edge is an order,
// not an input: with a count of 1 it doubled the spawner's need wherever the spawner also feeds another step. Qeynos
// Badge Quests: Guard Helminth hands the Seal of Vegalys back (the final hand-in takes it) and turns into Corrupt Guard
// Helminth (whose kill waits on him), so the whole Badge 1-4 chain read "x2". Ranger Epic: the Hammer of the Ancients,
// the Swirling Sphere of Color and the mithril read x2 the same way. Like linkGiveThenKill, the spawn edge counts 0.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import questDetailsJson from '../src/renderer/src/data/eqlegends/questDetails.json'
import questItemsJson from '../src/renderer/src/data/eqlegends/questItems.json'
import questNpcsJson from '../src/renderer/src/data/eqlegends/questNpcs.json'
import questsJson from '../src/renderer/src/data/eqlegends/quests.json'
import { buildQuestGraph, must } from '../src/shared/quests/questGraph'
import type { QuestGraph } from '../src/shared/quests/questGraphTypes'
import { buildQuestEvidence, questCountKey } from '../src/shared/quests/questEvidence'
import { hydrateQuestPack, type QuestPackFiles } from '../src/shared/quests/questPackCodec'
import type { QuestEntry } from '../src/shared/types'

const REAL: QuestPackFiles = { details: questDetailsJson as never, items: questItemsJson as never, npcs: questNpcsJson as never, quests: questsJson.quests }
const FULL = hydrateQuestPack(REAL)
const RCAT = new Map<string, QuestEntry>(REAL.quests.map((x) => [x.page, x as QuestEntry]))
function real(page: string, optionalSteps = false): QuestGraph {
  const evidence = buildQuestEvidence({ held: {}, turnIns: [], loot: [], standings: {}, itemKey: questCountKey })
  return buildQuestGraph({ quests: [must(RCAT, page)], catalog: (p) => RCAT.get(p), details: FULL.details, items: FULL.items, npcs: FULL.npcs, inPlan: new Set([page]), progress: { ticks: {}, plan: [page], pins: [] }, evidence, options: { countKey: questCountKey, optionalSteps } })
}

test('Qeynos Badge Quests: every step is needed once (the spawn order doubles nothing)', () => {
  const g = real('Qeynos Badge Quests')
  const twice = g.nodes.filter((n) => n.need > 1).map((n) => `${n.key} x${String(n.need)}`)
  assert.deepEqual(twice, [])
})

test('Ranger Epic: the Hammer of the Ancients and the Swirling Sphere of Color are needed once', () => {
  const g = real('Ranger Epic Quest')
  for (const key of ['i:hammer of the ancients', 'i:swirling sphere of color', 'i:small bit of mithril ore']) assert.equal(must(g.byKey, key).need, 1, key)
})

// Malkil, 2026-12-23: "the steps in this image take place before handing the Noodles and Legion Lager to Welgaz (Welgaz
// is the real name of an injured traveler)". The talks are the last of their part ("Find Welgaz") and hung on the
// quest's final hand-in (questStepTree.ts laterHandIn). They only tell the story, so they are drawn with Optional steps on
// (owner, 2026-12-24); the trip to him is not optional, and leads to the hand-in either way.
test('Claw of the Spiritual Elder: finding Welgaz and offering help come before his Noodles and Lager', () => {
  const g = real('Claw of the Spiritual Elder Quest', true)
  const say = (s: string) => {
    const n = g.nodes.find((x) => x.say?.includes(s))
    assert.ok(n, s)
    return n
  }
  const give = g.nodes.find((n) => n.kind === 'hand' && n.text?.startsWith('Give the Noodles and Legion Lager'))
  assert.ok(give)
  assert.equal(give.npc, 'an injured traveller')
  assert.deepEqual(say('I can try to help you').parents, [give.key])
  assert.deepEqual(say('sent me to find you').parents, [say('I can try to help you').key])
  const short = real('Claw of the Spiritual Elder Quest')
  assert.ok(must(short.byKey, give.key).kids.some((k) => short.byKey.get(k)?.text?.startsWith('Travel to Warsliks Woods')))
})
