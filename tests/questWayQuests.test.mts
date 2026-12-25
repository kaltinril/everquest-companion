// A QUEST NAMED AS ANOTHER WAY TO AN ITEM (owner 2026-12-25: a wiki editor shortened the Monk epic's page to "Or earn the
// Robe of the Lost Circle through the Monks of The Whistling Fist quest", and what that quest takes could be sold with no
// word). What it takes is never one to sell while the item is still to get; nothing else asks for it. Quests written here.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { questCountKey } from '../src/shared/quests/questEvidence'
import { questEpicList } from '../src/shared/quests/questEpicKeep'
import { buildQuestGraph } from '../src/shared/quests/questGraph'
import type { QuestGraph } from '../src/shared/quests/questGraphTypes'
import { graphEvidenceRead, sameGraphEvidence } from '../src/shared/quests/questGraphReuse'
import { questItemWarning, questPlanItemKeys, questPlanItemNeeds, questPlanSellNeeds, type QuestItemNeed } from '../src/shared/quests/questLootWarn'
import type { QuestDetail, QuestEvidence, QuestStep } from '../src/shared/quests/types'
import { detailWith, entry, step } from './questsGraphFixtures.mts'
import { boxOf, noEvidence, SMALL, smallGraph, type SmallQuest } from './questSmallGraph.mts'

const LONG = 'The Long Way'
const FIRST = 'A Quest Before It'
const KILL = step({ id: 'kill', kind: 'kill', text: 'Kill Brother Zeph and loot the Lost Robe', npc: 'Brother Zeph', receives: ['Lost Robe'] })
const OR = step({ id: 'or', kind: 'get', text: 'Or earn the Lost Robe through The Long Way quest', receives: ['Lost Robe'] })
const END = step({ id: 'end', kind: 'give', text: 'Give the Lost Robe and a Pipe to Balt', npc: 'Balt', gives: [{ item: 'Lost Robe' }, { item: 'Pipe' }], receives: ['Great Fists'] })
const long: QuestDetail = detailWith([
  step({ id: 'swatches', kind: 'give', text: 'Give 2 Silk Swatches and a Pipe to Tog', npc: 'Tog', gives: [{ item: 'Silk Swatch', count: 2 }, { item: 'Pipe' }], receives: ['Needle'] }),
  step({ id: 'robe', kind: 'give', text: 'Give the Needle to Mel', npc: 'Mel', gives: [{ item: 'Needle' }], receives: ['Lost Robe'] })
])
const others: NonNullable<SmallQuest['others']> = { [LONG]: { entry: { giver: 'Tog', rewards: [{ name: 'Lost Robe' }] }, detail: long } }

const holding = (held: Record<string, number>): QuestEvidence => ({ ...noEvidence(), held })
const drawn = (q: Partial<SmallQuest> = {}): QuestGraph => smallGraph({ steps: [KILL, OR, END], detail: { prereqQuests: [LONG] }, entry: { rewards: [{ name: 'Great Fists' }] }, others, ...q })
const sell = (g: QuestGraph): Map<string, QuestItemNeed> => questPlanSellNeeds(g, [SMALL], {}, questCountKey)
const asks = (g: QuestGraph): Map<string, QuestItemNeed> => questPlanItemNeeds(g, [SMALL], {}, questCountKey)
const offered = (g: QuestGraph, item: string): string | undefined => questItemWarning({ kind: 'offered', item, merchant: 'Klok' }, sell(g).get(questCountKey(item)))?.text

test('what the other quest takes is never one to sell, and the words name the planned quest and the way', () => {
  const g = drawn({ evidence: holding({ 'silk swatch': 1 }) })
  assert.equal(offered(g, 'Silk Swatch'), `Silk Swatch is needed for ${SMALL} (another way, ${LONG}) (you have 1 of 2)`)
  assert.ok(offered(g, 'Needle'), 'a step of its own hands this one over')
  const sold = questItemWarning({ kind: 'sold', item: 'Silk Swatch', count: 1 }, { ...(sell(g).get('silk swatch') as QuestItemNeed), have: 0 })
  assert.equal(sold?.signal, 'questItemLost')
  for (const k of sell(g).keys()) assert.ok(questPlanItemKeys(g, [SMALL], {}, questCountKey).has(k), `the watcher looks at ${k}`)
})

test('nothing is asked for that way: no Keep line, no count, no step', () => {
  const g = drawn()
  assert.deepEqual([...asks(g).keys()].sort(), ['lost robe', 'pipe'])
  assert.ok(!g.nodes.some((n) => n.quest === LONG || n.npc === 'Tog'))
})

test('an item both take is kept for both; the item the other quest earns is still one copy', () => {
  const g = drawn()
  assert.equal(asks(g).get('pipe')?.need, 1)
  assert.equal(sell(g).get('pipe')?.need, 2)
  assert.equal(sell(g).get('lost robe')?.need, 1)
})

test('whichever way is taken, both ways stay kept', () => {
  const g = drawn()
  const other = g.nodes.flatMap((n) => n.ways?.others ?? [])[0]
  const picked = drawn({ ticks: Object.fromEntries(other.pick.set.map((k) => [k, true])) })
  assert.ok(picked.nodes.some((n) => n.quest === LONG), 'the other quest is the way shown now')
  assert.ok(offered(picked, 'Silk Swatch'))
  assert.ok(offered(drawn({ options: { optionalSteps: true } }), 'Silk Swatch'), 'and with every way drawn')
})

test('the robe had, or handed over, the other way is over', () => {
  assert.equal(offered(drawn({ evidence: holding({ 'lost robe': 1, 'silk swatch': 1 }) }), 'Silk Swatch'), undefined)
  const g = drawn()
  const done = drawn({ ticks: Object.fromEntries([boxOf(g, 'end')].map((n) => [`${SMALL}|${n.key}`, true])) })
  assert.equal(offered(done, 'Silk Swatch'), undefined)
})

test('the other quest planned as well: its own plan asks for its items, once', () => {
  const quests = [entry(SMALL, { rewards: [{ name: 'Great Fists' }] }), entry(LONG, others[LONG].entry)]
  const g = buildQuestGraph({
    quests,
    catalog: (p) => quests.find((q) => q.page === p),
    details: { [SMALL]: detailWith([KILL, OR, END], { prereqQuests: [LONG] }), [LONG]: long },
    items: {},
    npcs: {},
    inPlan: new Set([SMALL, LONG]),
    options: { countKey: questCountKey }
  })
  const need = questPlanSellNeeds(g, [SMALL, LONG], {}, questCountKey).get('silk swatch')
  assert.deepEqual([need?.need, need?.from], [2, undefined])
  assert.ok(need?.quests.includes(LONG))
})

test('a graph that read what is held for the other way is not reused once that moves', () => {
  const ev = noEvidence()
  const read = graphEvidenceRead(drawn({ evidence: ev }), ev, questCountKey)
  assert.ok(sameGraphEvidence(read, { ...ev, held: { 'bone chips': 4 } }))
  assert.ok(!sameGraphEvidence(read, { ...ev, held: { 'silk swatch': 1 } }))
})

test('a quest to do first, whatever way is taken, is no other way: its items are its own plan\'s', () => {
  const before: QuestStep = step({ id: 'band', kind: 'give', text: 'Give 4 Scalps to Phin', npc: 'Phin', gives: [{ item: 'Scalp', count: 4 }], receives: ['Band'] })
  const g = smallGraph({
    steps: [KILL, END],
    detail: { prereqQuests: [FIRST] },
    others: { [FIRST]: { entry: { rewards: [{ name: 'Band' }] }, detail: detailWith([before]) } }
  })
  assert.ok(g.nodes.some((n) => n.quest === FIRST))
  assert.equal(sell(g).has('scalp'), false)
})

test('the epic keep list: an epic\'s other way is on its list, a quest to do first is not', () => {
  const epic = 'Fist Epic Quest'
  const quests = [entry(epic, { rewards: [{ name: 'Great Fists' }] }), entry(LONG, { rewards: [{ name: 'Lost Robe' }] }), entry(FIRST, { rewards: [{ name: 'Band' }] })]
  const [e] = questEpicList({ quests, details: { [epic]: detailWith([KILL, OR, END], { prereqQuests: [LONG, FIRST] }), [LONG]: long, [FIRST]: detailWith([step({ kind: 'give', text: 'Give a Scalp to Phin', npc: 'Phin', gives: [{ item: 'Scalp' }], receives: ['Band'] })]) }, items: {} })
  const kept = new Map(e.items.map((i) => [i.key, i.count]))
  assert.equal(kept.get('silk swatch'), 2)
  assert.equal(kept.has('scalp'), false)
})
