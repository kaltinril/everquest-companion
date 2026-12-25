// THE PLAN'S BRING LIST AND ITS EITHER/OR (plan W11, owner 2026-12-22: "Queue it all and do it all"): what the open steps
// need carried, by zone in the travel plan's order (shared/quests/questBring.ts), and with Optional steps on, the steps
// of a way not picked as one side of a choice (`QuestGraph.orSteps`), not more to do. On a small quest of the Warrior
// Epic's shape: a hand-in to Denk is the other way to the Old Blade (questsOtherWays.test.mts).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildQuestGraph } from '../src/shared/quests/questGraph'
import { questCountKey } from '../src/shared/quests/questEvidence'
import type { QuestGraph } from '../src/shared/quests/questGraphTypes'
import { questBringList, questBringSummary } from '../src/shared/quests/questBring'
import { questOrStepTitle, questPlanStats, questStillToGet, questZoneGroups } from '../src/shared/quests/questPlan'
import { EMPTY_QUEST_EVIDENCE, EMPTY_QUEST_PROGRESS } from '../src/shared/quests/types'
import { detailWith, entry, step } from './questsGraphFixtures.mts'

const WAR = 'War Quest'
const war = entry(WAR, { giver: 'Wen', rewards: [{ name: 'War Sword' }] })
const steps = [
  step({ id: 'heart', kind: 'kill', text: 'Kill a drake for Frost Heart', npc: 'a drake', zone: 'Permafrost', receives: ['Frost Heart'] }),
  step({ id: 'tenal', kind: 'give', text: 'Give Frost Heart to Tenal', npc: 'Tenal', zone: 'East Karana', gives: [{ item: 'Frost Heart' }], receives: ['Totem'] }),
  step({ id: 'denk', part: 'Blade', kind: 'kill', text: 'Kill Denk and loot Old Blade', npc: 'Denk', zone: 'Ocean of Tears', receives: ['Old Blade'] }),
  step({ id: 'trade', part: 'Blade', kind: 'give', text: 'Or give a Keg, a Block and two Rebreathers to Denk', npc: 'Denk', zone: 'Ocean of Tears', optional: true, gives: [{ item: 'Keg' }, { item: 'Block' }, { item: 'Rebreather', count: 2 }], receives: ['Old Blade'] }),
  step({ id: 'make', kind: 'craft', text: 'Combine the Old Blade and the Totem in the Red Scabbard', container: 'Red Scabbard', needs: [{ item: 'Old Blade' }, { item: 'Totem' }], receives: ['Full Scabbard'] }),
  step({ id: 'end', kind: 'give', text: 'Give the Full Scabbard to Wen', npc: 'Wen', gives: [{ item: 'Full Scabbard' }], receives: ['War Sword'] })
]

const graph = (optional: boolean, held: Record<string, number> = {}): QuestGraph =>
  buildQuestGraph({
    quests: [war],
    catalog: () => undefined,
    details: { [WAR]: detailWith(steps) },
    items: {},
    npcs: { Wen: { zones: ['East Freeport'] } },
    inPlan: new Set([WAR]),
    progress: { ...EMPTY_QUEST_PROGRESS, plan: [WAR] },
    evidence: { ...EMPTY_QUEST_EVIDENCE, held },
    options: { countKey: questCountKey, optionalSteps: optional }
  })

test('Bring: the hand-ins and the combine container, by zone in the travel plan order', () => {
  const g = graph(false)
  const bring = questBringList(g)
  const order = questZoneGroups(g).map((z) => z.zone ?? '')
  const zones = bring.map((z) => z.zone ?? '')
  assert.deepEqual(zones, order.filter((z) => zones.includes(z)), 'the travel plan order')
  const tenal = bring.find((z) => z.zone === 'The Eastern Plains of Karana')
  assert.ok(tenal?.lines.some((l) => l.kind === 'hand-in' && l.label === 'Frost Heart' && l.to === 'Tenal'))
  assert.deepEqual(bring.at(-1)?.lines.map((l) => [l.kind, l.label]), [['container', 'Red Scabbard']])
  assert.equal(bring.at(-1)?.zone, undefined, 'no fixed zone last')
  assert.ok(bring.every((z) => z.lines.every((l) => l.or === undefined)), 'one way drawn: no either/or')
  assert.match(questBringSummary(bring), /^\d+ things in \d+ zones$/)
})

test('a thing in hand says so', () => {
  const held = questBringList(graph(false, { 'frost heart': 1 })).flatMap((z) => z.lines).find((l) => l.label === 'Frost Heart')
  assert.equal(held?.done, true)
  const not = questBringList(graph(false)).flatMap((z) => z.lines).find((l) => l.label === 'Frost Heart')
  assert.equal(not?.done, false)
})

test('Optional steps on: the way not picked is one side of an either/or, not more to carry or to do', () => {
  const off = graph(false)
  const on = graph(true)
  assert.equal(off.orSteps, undefined)
  const or = Object.keys(on.orSteps ?? {})
  assert.equal(or.length, 4, 'the hand-in to Denk and the three things it takes')
  assert.ok(Object.values(on.orSteps ?? {}).every((w) => w === 'kill Denk in The Ocean of Tears'))
  // the one hover the List's "· or" and the graph box's "or · " both wear (owner Q31, 2026-12-22)
  assert.equal(questOrStepTitle('kill Denk in The Ocean of Tears'), 'One way of two: you can kill Denk in The Ocean of Tears instead')
  const denken = questBringList(on).flatMap((z) => z.lines).filter((l) => l.to === 'Denk')
  assert.ok(denken.length > 0 && denken.every((l) => l.or !== undefined))
  assert.equal(questBringSummary(questBringList(on)), questBringSummary(questBringList(off)), 'the summary counts no side of a choice')
  // the travel plan's "N to do", the step totals and Still to get count no side of a choice
  const open = (g: QuestGraph): number => questZoneGroups(g).reduce((s, z) => s + z.open, 0)
  assert.equal(open(on), open(off))
  assert.equal(questPlanStats(on, [WAR]).stepsTotal, questPlanStats(off, [WAR]).stepsTotal)
  assert.deepEqual(questStillToGet(on, [WAR], {}).map((r) => r.item).sort(), questStillToGet(off, [WAR], {}).map((r) => r.item).sort())
})
