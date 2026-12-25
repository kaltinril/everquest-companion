// Two steps getting the SAME item are side by side, never one before the other (owner, 2026-12-08, Monk Epic Quest:
// "i think there is a parsing issue. why do i need to kill [an iksar betrayer, Chardok, loot A Metal Pipe] before i can
// kill [a drolvarg pawbuster, Karnor's Castle, loot A Metal Pipe]?"). The page: "Kill an iksar betrayer in Chardok and
// loot A Metal Pipe (Fi). Kill a drolvarg pawbuster in Karnor's Castle and loot A Metal Pipe (Zan). Turn in the two pipes
// and Robe of the Lost Circle to Brother Balatin". The step tree chained them (`linked`: an item both name) and the
// hand-in took the pipe from the pawbuster's kill only. Now each kill is one copy for the hand-in, the held count (by
// name, it cannot tell Fi from Zan) proves neither kill until both pipes are held. The hand-in takes three things, each pipe named with its mob (2026-12-16).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildQuestGraph, must } from '../src/shared/quests/questGraph'
import { questFocus } from '../src/shared/quests/questFocus'
import { questNodeHave } from '../src/shared/quests/questHeld'
import { questStepLacks } from '../src/shared/quests/questReady'
import { questInHand } from '../src/shared/quests/questTakes'
import { EMPTY_QUEST_EVIDENCE } from '../src/shared/quests/types'
import { detailWith, entry, input, step } from './questsGraphFixtures.mts'

const Q = 'Pipes Q'
const PIPE = 'A Metal Pipe'
const pipes = (handIn: string, second = 'Kill a drolvarg pawbuster and loot A Metal Pipe (Zan).') => [
  step({ id: 'fi', part: 'Robe', kind: 'kill', text: 'Kill an iksar betrayer and loot A Metal Pipe (Fi).', npc: 'an iksar betrayer', receives: [PIPE] }),
  step({ id: 'zan', part: 'Robe', kind: 'kill', text: second, npc: 'a drolvarg pawbuster', receives: [PIPE] }),
  step({ id: 'give', part: 'Robe', kind: 'give', text: handIn, npc: 'Brother Balatin', gives: [{ item: PIPE }, { item: 'Robe of the Lost Circle' }], receives: ['Robe of the Whistling Fists'] })
]
const q = entry(Q, { rewards: [{ name: 'Robe of the Whistling Fists' }] })
const build = (steps: ReturnType<typeof pipes>, held: Record<string, number> = {}) =>
  buildQuestGraph(input([q], { details: { [Q]: detailWith(steps) }, evidence: { ...EMPTY_QUEST_EVIDENCE, held }, options: { everyWay: true } }))
const TWO = 'Turn in the two pipes and Robe of the Lost Circle to Brother Balatin'
const stepNode = (g: ReturnType<typeof build>, id: string) => {
  const n = g.nodes.find((x) => x.step?.id === id)
  assert.ok(n !== undefined, 'no node for step ' + id)
  return n
}

test('two kills looting the same item: side by side under the hand-in, neither waits on the other', () => {
  const g = build(pipes(TWO))
  const fi = stepNode(g, 'fi')
  const zan = stepNode(g, 'zan')
  assert.deepEqual(zan.kids, [], 'the pawbuster needs nothing first')
  assert.deepEqual(fi.kids, [])
  const give = must(g.byKey, 'r:' + Q)
  assert.deepEqual(
    [fi.key, zan.key].map((k) => give.kidCounts[give.kids.indexOf(k)]),
    [1, 1],
    'one pipe from each kill'
  )
  assert.deepEqual(give.takes?.map((t) => [t.label, t.done]), [[PIPE + ' from an iksar betrayer', false], [PIPE + ' from a drolvarg pawbuster', false], ['Robe of the Lost Circle', false]])
  assert.equal(questInHand(give), '0 of 3 in hand')
})

test('the held count cannot tell the pipes apart: one pipe proves neither kill, two prove both', () => {
  const one = build(pipes(TWO), { 'a metal pipe': 1 })
  for (const id of ['fi', 'zan']) {
    const n = stepNode(one, id)
    assert.notEqual(n.state, 'held', id + ' is not done on one pipe')
    assert.equal(n.sameItemNeed, 2)
    assert.equal(questNodeHave(n), '1 / 2')
  }
  const give = must(one.byKey, 'r:' + Q)
  assert.equal(questInHand(give), '0 of 3 in hand')
  const f = questFocus(give, { byKey: one.byKey, standings: {} })
  assert.deepEqual(f.inputs.map((i) => [i.name, i.tally, i.done]), [[PIPE + ' ×2', '1 of 2', false], ['Robe of the Lost Circle', '0 of 1', false]])
  const two = build(pipes(TWO), { 'a metal pipe': 2 })
  assert.deepEqual(['fi', 'zan'].map((id) => stepNode(two, id).state), ['held', 'held'])
  assert.equal(questInHand(must(two.byKey, 'r:' + Q)), '2 of 3 in hand')
  const all = build(pipes(TWO), { 'a metal pipe': 2, 'robe of the lost circle': 1 })
  assert.equal(questInHand(must(all.byKey, 'r:' + Q)), '3 of 3 in hand')
})

test("each kill's name line keeps the page's mark telling the copies apart: (Fi), (Zan)", () => {
  const g = build(pipes(TWO))
  assert.equal(stepNode(g, 'fi').lines[1], PIPE + ' (Fi)')
  assert.equal(stepNode(g, 'zan').lines[1], PIPE + ' (Zan)')
})

test('no count asked: two sources are other ways to the one copy (an edge of 0), and one held covers it', () => {
  const g = build(pipes('Turn in the pipe and Robe of the Lost Circle to Brother Balatin'), { 'a metal pipe': 1 })
  const give = must(g.byKey, 'r:' + Q)
  const fi = stepNode(g, 'fi')
  const zan = stepNode(g, 'zan')
  assert.deepEqual(zan.kids, [], 'still side by side')
  assert.deepEqual([fi.key, zan.key].map((k) => give.kidCounts[give.kids.indexOf(k)]), [0, 1])
  assert.deepEqual(give.takes?.map((t) => [t.label, t.done]), [[PIPE, true], ['Robe of the Lost Circle', false]])
})

test('a step worded as another way ("Or kill ...") adds no copy, even when the hand-in asks for two', () => {
  const g = build(pipes(TWO, 'Or kill a drolvarg pawbuster for A Metal Pipe'))
  const give = must(g.byKey, 'r:' + Q)
  assert.deepEqual([stepNode(g, 'fi').key, stepNode(g, 'zan').key].map((k) => give.kidCounts[give.kids.indexOf(k)]), [1, 0])
})

test('a combine filling the container it got before still waits on it (the Tin Box from Buford, then the full Tin Box)', () => {
  const box = [
    step({ id: 'buford', part: 'Coins', kind: 'give', text: 'Give Star of Odus to Buford (receive Tin Box)', npc: 'Assistant Buford', gives: [{ item: 'Star of Odus' }], receives: ['Tin Box'] }),
    step({ id: 'fill', part: 'Coins', kind: 'craft', text: 'Put these coins in the Tin Box, combine it', receives: ['Tin Box'] }),
    step({ id: 'return', part: 'Coins', kind: 'give', text: 'Return the full Tin Box to Assistant Buford', npc: 'Assistant Buford', gives: [{ item: 'Tin Box' }], receives: ['Tambourine'] })
  ]
  const g = buildQuestGraph(input([entry('Box Q', { rewards: [{ name: 'Tambourine' }] })], { details: { 'Box Q': detailWith(box) } }))
  const fill = stepNode(g, 'fill')
  assert.deepEqual(must(g.byKey, 'r:Box Q').kids, [fill.key], 'the return takes the full box only')
  assert.deepEqual(fill.kids, [stepNode(g, 'buford').key], 'the coins go in the box Buford gave')
})

// Another way never holds the hand-in back (coordinator 2026-12-08, after the pipes: "a hand-in must not wait on its ×0
// 'other way' kids"); the one copy from the counted source is enough.
const ALT = 'Alt Q'
const altSteps = [
  step({ id: 'tree', part: 'Heart', kind: 'kill', text: 'Loot A Wooden Heart from a treant', npc: 'a treant', receives: ['A Wooden Heart'] }),
  step({ id: 'jyle', part: 'Heart', kind: 'give', text: 'Or hand Small Lanterns to Jyle Windshot until he gives A Wooden Heart', npc: 'Jyle Windshot', gives: [{ item: 'Small Lantern' }], receives: ['A Wooden Heart'] }),
  step({ id: 'final', part: 'Heart', kind: 'give', text: 'Turn in Wooden Heart to Ryshon', npc: 'Ryshon', gives: [{ item: 'A Wooden Heart' }], receives: ['Rain Caller'] })
]
const altBuild = (ticks: Record<string, boolean> = {}, held: Record<string, number> = {}) =>
  buildQuestGraph(
    input([entry(ALT, { rewards: [{ name: 'Rain Caller' }] })], {
      details: { [ALT]: detailWith(altSteps) },
      progress: { ticks, plan: [], pins: [] },
      evidence: { ...EMPTY_QUEST_EVIDENCE, held },
      options: { everyWay: true }
    })
  )

test('an "Or ..." source never blocks the hand-in: the counted source done makes it ready, and it is no lack', () => {
  const open = altBuild()
  const final = must(open.byKey, 'r:' + ALT)
  const tree = stepNode(open, 'tree')
  const jyle = stepNode(open, 'jyle')
  assert.deepEqual([tree.key, jyle.key].map((k) => final.kidCounts[final.kids.indexOf(k)]), [1, 0])
  assert.equal(final.missing, 1, 'only the treant counts as missing')
  assert.equal(questStepLacks(final, open, {}).length, 1, 'the lack names the treant, not Jyle')
  const ticked = altBuild({ [ALT + '|' + tree.key]: true })
  const f2 = must(ticked.byKey, 'r:' + ALT)
  assert.equal(stepNode(ticked, 'jyle').state, 'todo', 'the other way is still open')
  assert.equal(f2.state, 'ready', 'the hand-in does not wait on it')
  assert.deepEqual(questStepLacks(f2, ticked, {}), [])
})

test('the item held from any source reads the other way held too, and the hand-in ready', () => {
  const g = altBuild({}, { 'a wooden heart': 1 })
  assert.deepEqual(['tree', 'jyle'].map((id) => stepNode(g, id).state), ['held', 'held'])
  assert.equal(must(g.byKey, 'r:' + ALT).state, 'ready')
})

test('a stated count beyond the sources goes to the step not worded as one copy (Weapons Delivery: loot x3, "the fourth" x1)', () => {
  const swords = [
    step({ id: 'loot', part: 'Swords', kind: 'loot', text: 'Loot Raw Short Sword 4', receives: ['Raw Short Sword 4'] }),
    step({ id: 'smith', part: 'Swords', kind: 'kill', text: 'Kill the orc weaponsmith at Orc Camp 1 for the fourth Raw Short Sword 4', npc: 'orc weaponsmith', receives: ['Raw Short Sword 4'] }),
    step({ id: 'larn', part: 'Swords', kind: 'give', text: 'Give the four Raw Short Swords to Larn Brugal', npc: 'Larn Brugal', gives: [{ item: 'Raw Short Sword 4', count: 4 }], receives: ['Reward Raw Short Sword'] })
  ]
  const g = buildQuestGraph(input([entry('Swords Q', { rewards: [{ name: 'Reward Raw Short Sword' }] })], { details: { 'Swords Q': detailWith(swords) } }))
  const larn = must(g.byKey, 'r:Swords Q')
  assert.deepEqual(['loot', 'smith'].map((id) => larn.kidCounts[larn.kids.indexOf(stepNode(g, id).key)]), [3, 1])
  assert.equal(stepNode(g, 'loot').sameItemNeed, 4)
})

test('a combine of coins that share one name: each place is one coin, and none is had until they all are', () => {
  // Rare Coins: six coins from six places, every one named Ancient Coin in game
  const coins = [
    step({ id: 'forage', kind: 'get', text: 'Forage the Old Coin "Ton"', zone: 'A Jungle', receives: ['Old Coin'] }),
    step({ id: 'goblin', kind: 'kill', text: 'Kill a goblin for the Old Coin "Gran"', npc: 'a goblin', receives: ['Old Coin'] }),
    step({ id: 'raider', kind: 'kill', text: 'Kill a raider for the Old Coin "Crown"', npc: 'a raider', receives: ['Old Coin'] }),
    step({ id: 'box', kind: 'craft', text: 'Put the three Old Coins in the Tin Box and combine it', needs: [{ item: 'Tin Box' }, { item: 'Old Coin' }] }),
    step({ id: 'end', kind: 'give', text: 'Give the Tin Box to Buford', npc: 'Buford', gives: [{ item: 'Tin Box' }], receives: ['Robe of the Whistling Fists'] })
  ]
  const states = (held: number): string[] => {
    const g = build(coins, held === 0 ? {} : { 'old coin': held })
    const from = g.nodes.filter((n) => n.item === 'Old Coin')
    assert.equal(from.reduce((sum, n) => sum + n.need, 0), 3, 'three coins, one from each place')
    return from.map((n) => n.state)
  }
  assert.deepEqual(new Set(states(0)), new Set(['todo']))
  assert.deepEqual(new Set(states(2)), new Set(['todo']), 'two of three cannot say which')
  assert.deepEqual(new Set(states(3)), new Set(['held']))
})
