// A hand-in is matched to its step past how a page writes the NPC (shared/quests/questTalk.ts `questTalkNpcKey`, the
// talk rule's own key): the log prints a backtick where a page types an apostrophe, and a page tells two NPCs of one
// name apart with a bracket the game never prints.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { questCountKey } from '../src/shared/quests/questEvidence'
import { questLoggedHits } from '../src/shared/quests/questFactionToMax'
import { handInVerdict, makeStateCtx } from '../src/shared/quests/questState'
import { EMPTY_QUEST_EVIDENCE, type QuestHandInEvidence } from '../src/shared/quests/types'

const gave = (npc: string, item: string): QuestHandInEvidence => ({ ts: 1000, npc: npc.toLowerCase(), item, count: 1, factions: [{ faction: 'Town', up: true, amount: 5 }] as never })
const state = (stepNpc: string, logNpc: string, item = 'Ruby'): string | undefined =>
  handInVerdict(
    { npc: stepNpc, own: ['Q'], need: 1 },
    [{ item: 'Ruby' }],
    makeStateCtx({ ticks: {}, evidence: { ...EMPTY_QUEST_EVIDENCE, handIns: [gave(logNpc, item)] }, countKey: questCountKey })
  )?.state

test('a hand-in counts for its step past the quote mark and the bracket a page writes', () => {
  assert.equal(state("Draxiz N'Ryt", 'Draxiz N`Ryt'), 'done')
  assert.equal(state('Cazic-Thule (God)', 'Cazic-Thule'), 'done')
  assert.equal(state('An investigator (Qeynos Aqueducts)', 'an investigator'), 'done')
  // another NPC, or another item to the same one, is still no hand-in of it
  assert.equal(state('Cazic-Thule (God)', 'Innoruuk'), undefined)
  assert.equal(state('Cazic-Thule (God)', 'Cazic-Thule', 'Emerald'), undefined)
})

test("the logged faction hit is found past the page's spelling of the NPC too", () => {
  const step = { npc: "Draxiz N'Ryt", gives: [{ item: 'Ruby' }] }
  assert.equal(questLoggedHits([gave('Draxiz N`Ryt', 'Ruby')], step, questCountKey)?.hits, 1)
})
