// Two NPCs of one name on one quest (owner, 2026-12-17, the Monk Epic's Kaiaren): the mad one in the ruins takes the book
// first and hands it back; the sane one at the lake hut takes it for the next book, then that book for the epic. The card
// names each by the page's word ("To: mad Kaiaren"), and each hand-in states its own spot. On a small quest of that shape.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildQuestGraph, must } from '../src/shared/quests/questGraph'
import { buildQuestEvidence, questCountKey } from '../src/shared/quests/questEvidence'
import { questFocus, questFocusToWords } from '../src/shared/quests/questFocus'
import { questNpcQualifier } from '../src/shared/quests/questNpcQualifier'
import { questNodeWay } from '../src/shared/quests/questWay'
import type { QuestDetailIndex } from '../src/shared/quests/types'
import { locFault } from '../scripts/sources/questReviewValidate'
import { pageHaystack } from '../scripts/sources/questReviewText'
import { detailWith, entry, step } from './questsGraphFixtures.mts'

const PAGE = 'Fist Quest'
const [MAD, SANE, FINAL] = ['mad', 'sane', 'final']
const quest = entry(PAGE, { giver: 'Kaiaren', rewards: [{ name: 'Great Fists' }] })
const DETAILS: QuestDetailIndex = {
  [PAGE]: detailWith([
    step({ id: MAD, kind: 'give', text: 'Give the Old Book to mad Kaiaren (ruins, Loc -1609, -2679), who hands it back', npc: 'Kaiaren', gives: [{ item: 'Old Book' }], receives: ['Old Book'] }),
    step({ id: SANE, kind: 'give', text: 'Give the Old Book to sane Kaiaren (lake hut, Loc 305, 2470)', npc: 'Kaiaren', note: 'Not before the fangs are in hand', gives: [{ item: 'Old Book' }], receives: ['New Book'] }),
    step({ id: FINAL, kind: 'give', text: 'Give the New Book and the Fangs to sane Kaiaren (Loc 305, 2470)', npc: 'Kaiaren', gives: [{ item: 'New Book' }, { item: 'Fangs' }], receives: ['Great Fists'] })
  ])
}
const NPCS = { Kaiaren: { zones: ["Trakanon's Teeth"], loc: { y: 305, x: 2470 } } }

function graph() {
  const evidence = buildQuestEvidence({ held: {}, turnIns: [], loot: [], standings: {}, itemKey: questCountKey })
  return buildQuestGraph({ quests: [quest], catalog: () => undefined, details: DETAILS, items: {}, npcs: NPCS, inPlan: new Set([PAGE]), progress: { ticks: {}, plan: [PAGE], pins: [] }, evidence, options: { countKey: questCountKey } })
}

test('the page word before a shared NPC name tells the two apart; one word, or none, says nothing', () => {
  assert.equal(questNpcQualifier(DETAILS, PAGE, MAD), 'mad')
  assert.equal(questNpcQualifier(DETAILS, PAGE, SANE), 'sane')
  assert.equal(questNpcQualifier(DETAILS, PAGE, FINAL), 'sane')
  const one: QuestDetailIndex = {
    Q: {
      pageId: 1,
      pageRev: 1,
      steps: [
        { id: 'a', order: 0, kind: 'give', npc: 'Guard Helminth', text: 'Give the seal to Guard Helminth' },
        { id: 'b', order: 1, kind: 'kill', npc: 'Guard Helminth', text: 'Kill Guard Helminth' },
        { id: 'c', order: 2, kind: 'talk', npc: 'Guard Helminth', text: 'Hail the angry Guard Helminth' }
      ]
    } as never
  }
  // "to" and "kill" are no qualifier; "angry" alone has nothing to be told apart from
  assert.equal(questNpcQualifier(one, 'Q', 'c'), undefined)
  assert.equal(questNpcQualifier(one, 'Q', 'a'), undefined)
})

test('the mad hand-in is at the ruins, the sane ones at the lake hut, and the cards say which Kaiaren', () => {
  const g = graph()
  const ctx = { byKey: g.byKey, details: DETAILS, items: {}, npcs: NPCS }
  const node = (id: string) => must(new Map(g.nodes.flatMap((n) => (n.step?.id === id ? [[id, n]] : []))), id)
  // each hand-in's spot, as the card and the overlay's /way take it: a stated `loc`, else (no `loc` in an AI review) the one
  // the step's own words state, never the one NPC record's lake hut on the mad hand-in (questWay.ts `stepLoc`)
  const way = { details: DETAILS, items: {}, npcs: NPCS, byPage: new Map([[PAGE, quest]]) }
  const at = (id: string) => {
    const w = questNodeWay(node(id), way)
    return w === undefined ? undefined : { from: w.from, y: w.y, x: w.x }
  }
  assert.deepEqual(at(MAD), { from: 'step', y: -1609, x: -2679 })
  assert.deepEqual(at(SANE), { from: 'step', y: 305, x: 2470 })
  assert.deepEqual(at(FINAL), { from: 'step', y: 305, x: 2470 })
  assert.match(questFocusToWords(questFocus(node(MAD), ctx as never)), /^To: mad Kaiaren/)
  assert.match(questFocusToWords(questFocus(node(SANE), ctx as never)), /^To: sane Kaiaren/)
  // a note on one of them is not on the other of the same name
  const said = (id: string): string => [...(node(id).notes ?? []), node(id).note ?? ''].join(' | ')
  assert.match(said(SANE), /Not before the fangs/)
  assert.doesNotMatch(said(MAD), /Not before the fangs/)
})

test("an owner step's loc stands only on the page's own numbers", () => {
  const hay = pageHaystack('He is located at Loc -1609, -2679. Sane spawns at p305, p2470.')
  assert.equal(locFault({ y: -1609, x: -2679 }, hay), undefined)
  assert.equal(locFault({ y: 305, x: 2470 }, hay), undefined)
  assert.equal(locFault({ y: 30, x: 2470 }, hay), 'its numbers are not on the page')
})

test("a step's own words give its spot only for one of two NPCs of one name; else the NPC record's", () => {
  const steps = (b: string) => [
    { id: 'a', order: 0, kind: 'give' as const, npc: 'Kaiaren', gives: [{ item: 'Book' }], text: 'Give the Book to mad Kaiaren (ruins, Loc -1609, -2679)' },
    { id: 'b', order: 1, kind: 'give' as const, npc: 'Kaiaren', gives: [{ item: 'Book' }], text: `Give the Book to ${b} Kaiaren (lake hut, Loc 305, 2470)` }
  ]
  const at = (b: string, id: string) => {
    const details = { Q: { pageId: 1, pageRev: 1, steps: steps(b) } } as unknown as QuestDetailIndex
    const n = { key: id, kind: 'hand', npc: 'Kaiaren', own: ['Q'], qs: ['Q'], step: { page: 'Q', id } } as never
    const w = questNodeWay(n, { details, items: {}, npcs: { Kaiaren: { zones: ["Trakanon's Teeth"], loc: { y: 305, x: 2470 } } } as never, byPage: new Map() })
    return w === undefined ? undefined : [w.from, w.y, w.x]
  }
  assert.deepEqual(at('sane', 'a'), ['step', -1609, -2679])
  assert.deepEqual(at('sane', 'b'), ['step', 305, 2470])
  // one word only ("mad" and "to"): nothing to tell apart, the record's spot stands
  assert.deepEqual(at('to', 'a'), ['npc', 305, 2470])
})
