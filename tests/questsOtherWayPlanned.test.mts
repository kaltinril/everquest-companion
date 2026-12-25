// A planned quest that is only the other way to an item another planned quest can get by a kill (owner 2026-12-16: "we just
// wasted time questing for the robe of the lost circle, only to find out, it's optional and we could have just killed some
// dude for it"): the plan says so on that quest, and the kill offers it. Found 2026-12-25: with the other way's quest in
// the plan its own last step stands there, whose line does not say "or", and both ways were asked for.

import test from 'node:test'
import assert from 'node:assert/strict'
import { questCountKey } from '../src/shared/quests/questEvidence'
import { buildQuestGraph } from '../src/shared/quests/questGraph'
import type { QuestDetailIndex, QuestStep } from '../src/shared/quests/types'
import { entry, step } from './questsGraphFixtures.mts'
import { noEvidence } from './questSmallGraph.mts'

const EPIC = 'Old Fists'
const ROBE = 'The Robe Maker'
const CHOICE = `Kill Brother Zed and loot Lost Robe OR do the ${ROBE} quest`
const steps: QuestStep[] = [
  step({ id: 'kill', kind: 'kill', part: CHOICE, text: 'Kill Brother Zed and loot the Lost Robe', npc: 'Brother Zed', receives: ['Lost Robe'] }),
  step({ id: 'sub', kind: 'get', part: CHOICE, text: `Or earn the Lost Robe through the ${ROBE} quest`, receives: ['Lost Robe'] }),
  step({ id: 'end', kind: 'give', part: 'Last', text: 'Give the Lost Robe to Balin', npc: 'Balin', gives: [{ item: 'Lost Robe' }], receives: ['Old Fists'] })
]
const own = [
  step({ id: 'silk', kind: 'kill', text: 'Kill a spider and loot Silk', npc: 'a spider', receives: ['Silk'] }),
  step({ id: 'sew', kind: 'give', text: 'Give Silk to Tay', npc: 'Tay', gives: [{ item: 'Silk' }], receives: ['Lost Robe'] })
]

function plan(): ReturnType<typeof buildQuestGraph> {
  const quests = [entry(EPIC, { rewards: [{ name: 'Old Fists' }] }), entry(ROBE, { rewards: [{ name: 'Lost Robe' }] })]
  const details: QuestDetailIndex = { [EPIC]: { steps: steps, prereqQuests: [ROBE] }, [ROBE]: { steps: own } }
  return buildQuestGraph({
    quests,
    catalog: (p) => quests.find((q) => q.page === p),
    details,
    items: { 'Lost Robe': { sources: [{ kind: 'questReward', from: ROBE }, { kind: 'dropped', from: 'Brother Zed' }] } },
    npcs: {},
    inPlan: new Set([EPIC, ROBE]),
    progress: { ticks: {}, plan: [EPIC, ROBE], pins: [] },
    evidence: noEvidence(),
    options: { countKey: questCountKey }
  })
}

test('a planned quest that is the other way to a kill says what it is optional for, and the kill offers it', () => {
  const g = plan()
  const root = g.byKey.get(g.questRoots[ROBE])
  assert.equal(root?.optionalFor?.page, EPIC, JSON.stringify(g.nodes.map((n) => [n.key, n.kids])))
  assert.match(root.optionalFor.instead, /Brother Zed/)
  assert.ok(g.nodes.some((n) => n.npc === 'Brother Zed' && n.ways?.others.length === 1))
})
