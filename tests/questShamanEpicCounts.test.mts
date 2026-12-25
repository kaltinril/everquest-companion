// A step is asked as often as it is done, not once per path that leads to it. The owner's Shaman Epic (2026-12-10) read x2
// and x3 all down its chain (A Small Gem x3, Envy + Woe 0/3, Black Fur Boots 0/2), three double counts, none the page's:
//  1. "Combine the 6 pages in the booklet", then "Give the completed booklet": the booklet was taken twice from the hand-in
//     that gives it. The combine only lends it (questSameItem.ts `questContainerLent`); the give waits on the combine.
//  2. A talk no step takes anything from hung under the root as a loose step and again under the follow-up talk after it
//     (questAfterGivePlace.ts): its whole run read x2.
//  3. With "One step per source" on (combineYields), a hand-in yielding two items was summed over the steps taking one each.
//     A step run once yields every item: the most runs any one item asks (questYieldSplit.ts `questYieldsNeed`).
// And a fourth (2026-12-25): a required step that stood under an optional one was hung on what the optional one fed, beside
// the path that led to it already (questOptionalSteps.ts `stepOver`).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import questDetailsJson from '../src/renderer/src/data/eqlegends/questDetails.json'
import questItemsJson from '../src/renderer/src/data/eqlegends/questItems.json'
import questNpcsJson from '../src/renderer/src/data/eqlegends/questNpcs.json'
import questsJson from '../src/renderer/src/data/eqlegends/quests.json'
import { buildQuestGraph } from '../src/shared/quests/questGraph'
import type { QuestGraph } from '../src/shared/quests/questGraphTypes'
import { questCountKey } from '../src/shared/quests/questEvidence'
import { hydrateQuestPack, type QuestPackFiles } from '../src/shared/quests/questPackCodec'
import { questContainerLent } from '../src/shared/quests/questSameItem'
import { questYieldsNeed } from '../src/shared/quests/questYieldSplit'
import type { QuestStep } from '../src/shared/quests/types'
import type { QuestEntry } from '../src/shared/types'
import { step } from './questsGraphFixtures.mts'
import { boxOf, comesAfter, noEvidence, smallGraph } from './questSmallGraph.mts'

/** Every box asked more than once, gates aside (a standing is one requirement whatever its count). */
const repeated = (g: QuestGraph): string[] => g.nodes.filter((n) => n.kind !== 'gate' && n.need > 1).map((n) => `${n.key} x${String(n.need)}`)

for (const combineYields of [false, true]) {
  const mode = combineYields ? 'combined' : 'split'

  test(`a booklet filled by a combine and then handed in is one booklet, handed in after the combine (${mode})`, () => {
    const g = smallGraph({
      entry: { rewards: [{ name: 'Spear' }] },
      options: { combineYields },
      steps: [
        step({ id: 'pelt', kind: 'kill', text: 'Kill the wolf', npc: 'a wolf', receives: ['Pelt'] }),
        step({ id: 'trade', kind: 'give', text: 'Give the Pelt to the Sentinel', npc: 'Sentinel', gives: [{ item: 'Pelt' }], receives: ['Boots', 'booklet'] }),
        step({ id: 'page', kind: 'kill', text: 'Kill the courier', npc: 'a courier', receives: ['Torn Page'] }),
        step({ id: 'fill', kind: 'craft', text: 'Combine the pages in the booklet', needs: [{ item: 'booklet' }, { item: 'Torn Page' }] }),
        step({ id: 'give', kind: 'give', text: 'Give the completed booklet to the Sentinel', npc: 'Sentinel', gives: [{ item: 'booklet' }], receives: ['Spear'] })
      ]
    })
    assert.deepEqual(repeated(g), [])
    assert.ok(comesAfter(g, 'give', 'fill'), 'the give waits on the combine')
    assert.ok(comesAfter(g, 'fill', 'trade'), 'the combine waits on the hand-in that gives the booklet')
  })

  test(`a hand-in yielding two items, each taken by its own step, is done once (${mode})`, () => {
    const g = smallGraph({
      entry: { rewards: [{ name: 'Spear' }] },
      options: { combineYields },
      steps: [
        step({ id: 'envy', kind: 'kill', text: 'Kill Glaron', npc: 'Glaron', receives: ['Envy'] }),
        step({ id: 'trade', kind: 'give', text: 'Give Envy to the spirit', npc: 'a spirit', gives: [{ item: 'Envy' }], receives: ['Shield', 'Gem'] }),
        step({ id: 'gem', kind: 'give', text: 'Give the Gem to the Sentinel', npc: 'Sentinel', gives: [{ item: 'Gem' }], receives: ['Token'] }),
        step({ id: 'end', kind: 'give', text: 'Give the Shield and the Token to Kirn', npc: 'Kirn', gives: [{ item: 'Shield' }, { item: 'Token' }], receives: ['Spear'] })
      ]
    })
    assert.deepEqual(repeated(g), [])
  })

  test(`a talk after a hand-in's follow-up, giving an item no step takes, is done once and before what comes after it (${mode})`, () => {
    const g = smallGraph({
      entry: { rewards: [{ name: 'Spear' }] },
      options: { combineYields },
      steps: [
        step({ id: 'gem', kind: 'give', text: 'Give the Opaque Gem to Ooglyn', npc: 'Ooglyn', gives: [{ item: 'Opaque Gem' }] }),
        step({ id: 'abe', kind: 'talk', text: 'Talk to Abe', npc: 'Abe', say: 'I will give them the arrow.', receives: ['Arrow'] }),
        step({ id: 'spirit', kind: 'talk', text: 'Hail the greater spirit after the wait', npc: 'a greater spirit', receives: ['Small Gem'] }),
        step({ id: 'end', kind: 'give', text: 'Give the Small Gem to Kirn', npc: 'Kirn', gives: [{ item: 'Small Gem' }], receives: ['Spear'] })
      ],
      detail: {
        sayLines: [
          { npc: 'Srafen', say: 'Hail, Srafen', gave: 'Give her the gem.', go: 'Follow Ooglyn.', wait: ['Four minutes later, Srafen will appear.'] },
          { npc: 'Abe', say: 'I will give them the arrow.', wait: ['5 minutes later, Abe will appear.'] },
          { say: 'Hail a greater spirit', wait: ['3-4 minutes later a greater spirit will spawn.'] }
        ]
      }
    })
    assert.deepEqual(repeated(g), [])
    assert.ok(comesAfter(g, 'spirit', 'abe'))
    assert.ok(comesAfter(g, 'abe', 'gem'))
  })

  test(`several combines in one box take the box once (${mode})`, () => {
    const g = smallGraph({
      entry: { rewards: [{ name: 'Sword' }] },
      options: { combineYields },
      steps: [
        step({ id: 'box', kind: 'give', text: 'Give the Note to Tenal', npc: 'Tenal', gives: [{ item: 'Note' }], receives: ['Red Scabbard'] }),
        step({ id: 'one', kind: 'craft', text: 'Combine the Hilt in the Red Scabbard', needs: [{ item: 'Hilt' }, { item: 'Red Scabbard' }], receives: ['Half Sword'] }),
        step({ id: 'two', kind: 'craft', text: 'Combine the Half Sword and the Blade in the Red Scabbard', needs: [{ item: 'Half Sword' }, { item: 'Blade' }, { item: 'Red Scabbard' }], receives: ['Sword'] })
      ]
    })
    assert.deepEqual(repeated(g), [])
  })
}

test('a required step under an optional one is asked once when the optional step is left out, and keeps its place', () => {
  const steps = [
    step({ id: 'gem', kind: 'give', text: 'Give the Gem to Ooglyn', npc: 'Ooglyn', gives: [{ item: 'Gem' }] }),
    step({ id: 'wait', kind: 'talk', text: 'Wait on the sea floor to spawn Abe', npc: 'Srafen', say: 'Who else?' }),
    step({ id: 'chat', kind: 'talk', text: 'Talk to Srafen again (optional)', npc: 'Srafen', say: 'I am no illusion.', optional: true }),
    step({ id: 'abe', kind: 'talk', text: 'Talk to Abe', npc: 'Abe', say: 'I will give them the arrow.', receives: ['Arrow'] }),
    step({ id: 'end', part: 'The end', kind: 'give', text: 'Give the Arrow to Kirn', npc: 'Kirn', gives: [{ item: 'Arrow' }], receives: ['Spear'] })
  ]
  const g = smallGraph({ steps, entry: { rewards: [{ name: 'Spear' }] } })
  assert.ok(!g.nodes.some((n) => n.step?.id === 'chat'), 'the optional talk is left out')
  assert.deepEqual(repeated(g), [])
  assert.ok(comesAfter(g, 'abe', 'wait'))
  assert.equal(boxOf(g, 'wait').parents.length, 1, 'under Abe only, no second line from the final hand-in')
})

// The Shaman Epic's lesser spirit comes at the corpse of any one of four mobs (owner, 2026-12-16).
test('of several kills that each bring the same NPC, one is asked, whichever way the line says so; "and" asks them all', () => {
  const kills = (text: string): number => {
    const g = smallGraph({
      entry: { rewards: [{ name: 'Spear' }] },
      steps: [
        step({ kind: 'kill', text: 'Kill Peg Leg', npc: 'Peg Leg' }),
        step({ kind: 'kill', text: 'Kill Blinde', npc: 'Blinde' }),
        step({ kind: 'kill', text: 'Kill an iksar manslayer', npc: 'an iksar manslayer' }),
        step({ id: 'spirit', kind: 'talk', text, npc: 'a lesser spirit', say: 'Yes', receives: ['Gem'] }),
        step({ id: 'end', kind: 'give', text: 'Give the Gem to Kirn', npc: 'Kirn', gives: [{ item: 'Gem' }], receives: ['Spear'] })
      ]
    })
    return g.nodes.filter((n) => n.kind === 'kill').length
  }
  assert.equal(kills('Talk to a lesser spirit after killing one of these mobs'), 1)
  assert.equal(kills('Talk to a lesser spirit, which appears at the corpse of Peg Leg, Blinde or an iksar manslayer'), 1)
  assert.equal(kills('Talk to a lesser spirit once Peg Leg, Blinde and an iksar manslayer are dead'), 3)
})

// A copy of an item can be needed twice; a step that gives nothing (a talk, a journey, a kill for its own sake) never is.
test('every quest: a step that gives no item is asked once, however many steps wait on it', () => {
  const files: QuestPackFiles = { details: questDetailsJson as never, items: questItemsJson as never, npcs: questNpcsJson as never, quests: questsJson.quests }
  const pack = hydrateQuestPack(files)
  const catalog = new Map<string, QuestEntry>(files.quests.map((x) => [x.page, x as QuestEntry]))
  const twice: string[] = []
  for (const [page, q] of catalog) {
    for (const combineYields of [false, true]) {
      const g = buildQuestGraph({ quests: [q], catalog: (p) => catalog.get(p), details: pack.details, items: pack.items, npcs: pack.npcs, inPlan: new Set([page]), progress: { ticks: {}, plan: [page], pins: [] }, evidence: noEvidence(), options: { countKey: questCountKey, combineYields } })
      const again = g.nodes.filter((n) => n.need > 1 && n.kind !== 'gate' && n.kind !== 'coin' && n.item === undefined && (n.yields ?? []).length === 0)
      twice.push(...again.map((n) => `${page}: ${n.text ?? n.key} x${String(n.need)}`))
    }
  }
  assert.deepEqual(twice, [])
})

test('questYieldsNeed: a step yielding two items runs as often as its most-asked item, not once per consumer', () => {
  const kids = (k: string, n: number, need: number) => ({ kids: [k], kidCounts: [n], need })
  const byKey = new Map([
    ['a', kids('x', 1, 2)],
    ['b', kids('x', 1, 1)],
    ['c', kids('x', 1, 1)]
  ])
  const n = { key: 'x', yields: ['Gem', 'Shield'], parents: ['a', 'b'] }
  const takes = new Map([
    ['a', [{ item: 'Gem' }]],
    ['b', [{ item: 'Shield' }]]
  ])
  assert.equal(questYieldsNeed(n, byKey, takes), 2)
  // two steps taking the same item add up; an order edge (no item) is its own count
  assert.equal(questYieldsNeed({ ...n, parents: ['a', 'b', 'c'] }, byKey, new Map([...takes, ['c', [{ item: 'Shield' }]]])), 2)
  assert.equal(questYieldsNeed({ ...n, parents: ['b', 'c'] }, byKey, new Map([['b', [{ item: 'Shield' }]], ['c', [{ item: 'Shield' }]]])), 2)
  // an item count on one edge is not a run ("a Pick and two Dwarven Ales" from one buy)
  assert.equal(questYieldsNeed({ ...n, parents: ['b'] }, byKey, new Map([['b', [{ item: 'Gem' }, { item: 'Shield', count: 2 }]]])), 1)
  // one item, or a planned quest's stand-in: the plain sum stands
  assert.equal(questYieldsNeed({ ...n, yields: ['Gem'] }, byKey, takes), undefined)
  assert.equal(questYieldsNeed({ ...n, mergedParents: [{ parent: 'a', page: 'P', via: 'hand' }] }, byKey, takes), undefined)
})

test('questContainerLent: a combine lends its container to a later step taking it, not to another combine in it', () => {
  const s = (order: number, kind: QuestStep['kind'], text: string, x: Partial<QuestStep> = {}): QuestStep => ({ id: String(order), order, kind, text, ...x }) as QuestStep
  const made = s(1, 'give', 'Turn in the pelt', { receives: ['Boots', 'booklet'] })
  const combine = s(2, 'craft', 'Combine the 6 pages in the booklet', { needs: [{ item: 'booklet' }] })
  const give = s(3, 'give', 'Give the completed booklet to the Sentinel', { gives: [{ item: 'booklet' }] })
  assert.equal(questContainerLent([made, combine, give], 'booklet', combine), true)
  assert.equal(questContainerLent([made, combine], 'booklet', combine), false)
  // a second combine in it keeps the first one's copy (Warrior Epic's Red Scabbard): nothing is lent
  const again = s(3, 'craft', 'Combine more in the booklet', { needs: [{ item: 'booklet' }, { item: 'Page' }] })
  assert.equal(questContainerLent([made, combine, again], 'booklet', combine), false)
  // a fresh one got between: that step takes the fresh copy
  const fresh = s(3, 'get', 'Get another booklet', { receives: ['booklet'] })
  assert.equal(questContainerLent([made, combine, fresh, { ...give, order: 4 }], 'booklet', combine), false)
})
