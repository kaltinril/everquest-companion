// The quest item warning did not fire for two Shaman Epic items the owner offered a merchant (2026-12-10, his live log):
//   [Thu Dec 10 19:46:13 2026] Klok Koglin told you, 'I'll give you absolutely nothing for the Small Gem.'
//   [Thu Dec 10 19:46:19 2026] Klok Koglin told you, 'I'll give you absolutely nothing for the Broken Arrow.'
// Two causes, each kept here on a small quest with those two items:
//  1. THE NAMES. The game's are "Small Gem" and "Broken Arrow"; the quest page wrote "A Small Gem" and "A Broken Arrow".
//     questCountKey keeps a leading article (A Ruby and Ruby are two items), so neither the warning nor the step boxes met
//     the game's names. A name with no record (`noPage`) that leads with an article answers to the game's spelling without
//     it; one whose record the pack found under another page (`page`) answers to that page's name (questItemSpelling.ts,
//     questLootWarn.ts `questItemAliases`), and the evidence the tab reads files the game's copies under the quest's key
//     too (questEvidenceAlias.ts).
//  2. A TICKED GET STEP. He ticked the arrow's own step: questPlanItemNeeds left every done node out, though the step that
//     takes the arrow was still open. An item stays protected while a step that takes it is not done; ticking that step
//     ends it.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { QuestGraph } from '../src/shared/quests/questGraphTypes'
import { buildQuestEvidence, questCountKey } from '../src/shared/quests/questEvidence'
import { questEvidenceAliased } from '../src/shared/quests/questEvidenceAlias'
import { itemNeedOf, NO_EPIC_KEEP } from '../src/shared/quests/questEpicKeep'
import { parseMerchantLine } from '../src/shared/quests/questLootLines'
import { questItemAliases, questItemWarning, questPlanItemNeeds } from '../src/shared/quests/questLootWarn'
import { questArticleSpelling, questItemGameSpelling } from '../src/shared/quests/questItemSpelling'
import type { QuestEvidence, QuestItemIndex } from '../src/shared/quests/types'
import { step } from './questsGraphFixtures.mts'
import { boxOf, SMALL, smallGraph } from './questSmallGraph.mts'

/** The arrow has no item page; the gem's was found under the game's name. */
const ITEMS: QuestItemIndex = { 'A Broken Arrow': { sources: [], noPage: true }, 'A Small Gem': { sources: [], page: 'Small Gem' } }
const ALIASES = questItemAliases(ITEMS, questCountKey)
const STEPS = [
  step({ id: 'arrow', kind: 'talk', text: 'Talk to Abe', npc: 'Abe', say: 'I will give them the arrow.', receives: ['A Broken Arrow'] }),
  step({ id: 'gem', kind: 'give', text: 'Give the arrow to the greater spirit', npc: 'a greater spirit', gives: [{ item: 'A Broken Arrow' }], receives: ['A Small Gem'] }),
  step({ id: 'end', kind: 'give', text: 'Give the gem to the wandering spirit', npc: 'a wandering spirit', gives: [{ item: 'A Small Gem' }], receives: ['Spear'] })
]

/** The player holds one of each, under the game's names. */
const RAW = buildQuestEvidence({ held: { 'small gem': 1, 'broken arrow': 1 }, heldFrom: { 'small gem': 'inventory', 'broken arrow': 'inventory' }, turnIns: [], loot: [], standings: {}, itemKey: questCountKey })
/** The evidence as the tab and the item warning read it (quests/questProgressSeam.ts `questTabEvidenceOf`). */
const FOLDED = questEvidenceAliased(RAW, ALIASES)

/** The quest with these steps ticked. */
function planned(ticked: readonly string[], combineYields: boolean, evidence: QuestEvidence = FOLDED): QuestGraph {
  const q = { steps: STEPS, items: ITEMS, entry: { rewards: [{ name: 'Spear' }] }, evidence, options: { combineYields } }
  const keys = ticked.map((id) => `${SMALL}|${boxOf(smallGraph(q), id).key}`)
  return smallGraph({ ...q, ticks: Object.fromEntries(keys.map((k) => [k, true])) })
}

/** What the item warning raises when a merchant is offered `item`, as QuestItemWatcher.tsx `needsFor` and `warn` judge it. */
function offering(item: string, g: QuestGraph) {
  const offer = parseMerchantLine(`[Thu Dec 10 19:46:13 2026] Klok Koglin told you, 'I'll give you absolutely nothing for the ${item}.'`)
  assert.equal(offer?.kind, 'offer')
  const needs = questPlanItemNeeds(g, [SMALL], ITEMS, questCountKey)
  return questItemWarning({ kind: 'offered', item: offer.item, merchant: offer.merchant }, itemNeedOf(offer.item, needs, NO_EPIC_KEEP, { aliases: ALIASES, held: FOLDED.held }))
}

test('a no-record name leading with an article answers to the game spelling without it; a name with a record keeps its own', () => {
  assert.equal(questArticleSpelling('A Broken Arrow', { noPage: true }), 'Broken Arrow')
  assert.equal(questArticleSpelling('An Ornate Bottle', { noPage: true }), 'Ornate Bottle')
  assert.equal(questArticleSpelling('the message', { noPage: true }), 'message')
  assert.equal(questArticleSpelling('Small Gem', { noPage: true }), undefined, 'no article, nothing to take off')
  assert.equal(questArticleSpelling('A Ruby', {}), undefined, 'a record of its own')
  assert.equal(questItemGameSpelling('A Small Gem', { page: 'Small Gem' }), 'Small Gem', 'the record it was found under')
})

test('A Ruby and Ruby, two items with a record each, are never read as one', () => {
  const aliases = questItemAliases({ 'A Ruby': { sources: [] }, Ruby: { sources: [] } }, questCountKey)
  assert.equal(aliases.get(questCountKey('Ruby')), undefined)
})

for (const combine of [false, true]) {
  const mode = combine ? 'combined' : 'split'

  test(`offering a merchant an item an open step takes warns, though the page writes its name with an article (${mode})`, () => {
    const g = planned([], combine)
    for (const item of ['Small Gem', 'Broken Arrow']) {
      const w = offering(item, g)
      assert.equal(w?.signal, 'questItemOffer', item)
      assert.ok(w.text.includes(item) && w.text.includes(SMALL), `${w.text}: names the item and its quest`)
    }
    assert.equal(offering('Rusty Dagger', g), null, 'an item no quest wants')
  })

  test(`an item stays protected with its own step ticked, until the step that takes it is done (${mode})`, () => {
    const got = planned(['arrow'], combine)
    assert.equal(boxOf(got, 'arrow').state, 'done')
    assert.equal(offering('Broken Arrow', got)?.signal, 'questItemOffer')
    const given = planned(['arrow', 'gem'], combine)
    assert.equal(offering('Broken Arrow', given), null, 'handed in: free to sell')
    assert.equal(offering('Small Gem', given)?.signal, 'questItemOffer', 'the gem is still to hand in')
  })

  test(`the step boxes count what the player holds under the game's names (${mode})`, () => {
    const g = planned([], combine)
    assert.equal(boxOf(g, 'gem').state, 'held')
    assert.equal(boxOf(g, 'gem').have, 1)
    assert.equal(boxOf(planned([], combine, RAW), 'gem').have, 0, 'only by the fold')
  })
}

test("the evidence fold: the game spelling's count, witness, newest loot, export count and storages also under the quest key", () => {
  const aliases = new Map([['small gem', ['a small gem']]])
  const where = new Map([
    ['small gem', [{ storage: 'bank' as const, count: 1, at: 5 }]],
    ['a small gem', [{ storage: 'bank' as const, count: 1, at: 9 }]]
  ])
  const ev: QuestEvidence = {
    held: { 'small gem': 1, 'a small gem': 1, 'bat wing': 2 },
    heldFrom: { 'small gem': 'loot', 'a small gem': 'inventory' },
    handIns: [],
    looted: { 'small gem': { ts: 20, count: 2, zone: 'Oggok' }, 'a small gem': { ts: 10, count: 1 } },
    standings: {},
    inventory: { counted: true, counts: { 'small gem': 1 }, where }
  }
  const out = questEvidenceAliased(ev, aliases)
  assert.deepEqual(out.held, { 'small gem': 1, 'a small gem': 2, 'bat wing': 2 }, 'the two spellings summed; the game key keeps its own')
  assert.equal(out.heldFrom?.['a small gem'], 'loot', 'the log stands behind the sum when it stands behind either')
  assert.deepEqual(out.looted['a small gem'], { ts: 20, count: 3, zone: 'Oggok' }, 'the newest loot, both counts')
  assert.equal(out.inventory?.counts['a small gem'], 1)
  assert.deepEqual(out.inventory?.where?.get('a small gem'), [{ storage: 'bank', count: 2, at: 9 }])
  assert.equal(out.handIns, ev.handIns, 'hand-ins keep their identity')
  assert.equal(questEvidenceAliased(ev, aliases), out, 'one answer per evidence and alias map')
  // the storages index keeps its identity across evidence objects that share it (the graph's reuse compares it so)
  assert.equal(questEvidenceAliased({ ...ev, held: { ...ev.held } }, aliases).inventory?.where, out.inventory?.where)
  const none: QuestEvidence = { held: { 'bat wing': 2 }, handIns: [], looted: {}, standings: {} }
  assert.equal(questEvidenceAliased(none, aliases), none, 'no game spelling in it: the evidence itself')
})
