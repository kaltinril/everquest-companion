// A talk step shows the walkthrough's "You say" lines to its NPC (owner, 2026-12-08, playing the Shaman Epic: "why
// doesn't our quest step say these? fix it if we can"). The page's talk with a lesser spirit is five lines in order
// and a wrong answer ends it; the step's own line ("Begin quest by talking to a lesser spirit ...") gives no words.
// shared/quests/questSayChain.ts (the rule), questStepTree.ts (the node's `sayChain`), questSay.ts `questNodeSays`,
// questOverlay.ts (the overlay row's say lines), questOverlayView.ts `questOverlaySayLine` (their visible text),
// questNext.ts (the Next tile's copies).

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
import { questNodeSays, questSayCopiesOf } from '../src/shared/quests/questSay'
import { questSayChains } from '../src/shared/quests/questSayChain'
import { questOverlaySayLine } from '../src/shared/quests/questOverlayView'
import type { QuestSayLine } from '../src/shared/quests/types'
import type { QuestEntry } from '../src/shared/types'

/** The Shaman Epic page's talk with a lesser spirit, as the parser reads it (page 15208, lines 113-131). */
const SPIRIT: QuestSayLine[] = [
  { npc: 'a lesser spirit', say: 'Hail, a lesser spirit', reply: "Did you take this person's life, shaman?" },
  { npc: 'a lesser spirit', say: 'Yes', reply: "Why have you taken this person's life? Did he threaten your life?" },
  { npc: 'a lesser spirit', say: 'He threatened my life', reply: 'I see.' },
  { npc: 'a lesser spirit', say: 'Who are you?', reply: 'What, or who, I am ...' },
  { npc: 'a lesser spirit', say: 'I wish to know more', reply: 'That is good. Take this gem.' },
  { npc: 'Bondl Felligan', say: 'Hail, Bondl Felligan' },
  { say: 'Hail a greater spirit', reply: 'Greetings, shaman.' },
  { say: 'I follow justice.' }
]
const OWNER_LINES = ['Hail, a lesser spirit', 'Yes', 'He threatened my life', 'Who are you?', 'I wish to know more']

test('a wordless talk step takes the page\'s say lines to its NPC, in order; untagged lines follow the NPC their "Hail" greets', () => {
  const chains = questSayChains(
    [
      { id: 'gem', npc: 'a lesser spirit' },
      { id: 'opaque', npc: 'A Greater Spirit' }
    ],
    [],
    SPIRIT
  )
  assert.deepEqual(chains.get('gem'), OWNER_LINES)
  assert.deepEqual(chains.get('opaque'), ['Hail a greater spirit', 'I follow justice.'])
})

test("a talk holding another step's words is that step's; several steps to one NPC need as many talks, else none", () => {
  const kargek: QuestSayLine[] = [
    { npc: 'Kargek Redblade', say: 'Hail, Kargak Redblade' },
    { npc: 'Kargek Redblade', say: 'Tell me about that scabbard.' },
    { npc: 'Kargek Redblade', say: 'What favor?' }
  ]
  assert.equal(questSayChains([{ id: 'a', npc: 'Kargek Redblade' }], [{ npc: 'Kargek Redblade', say: 'what favor' }], kargek).size, 0)
  const two: QuestSayLine[] = [
    { npc: 'Vex', say: 'Hail, Vex' },
    { npc: 'Vex', say: 'What task?' },
    { npc: 'Vex', say: 'Hail, Vex' },
    { npc: 'Vex', say: 'I am done.' }
  ]
  const both = questSayChains([{ id: 'a', npc: 'Vex' }, { id: 'b', npc: 'Vex' }], [], two)
  assert.deepEqual(both.get('a'), ['Hail, Vex', 'What task?'])
  assert.deepEqual(both.get('b'), ['Hail, Vex', 'I am done.'])
  assert.equal(questSayChains([{ id: 'a', npc: 'Vex' }, { id: 'b', npc: 'Vex' }, { id: 'c', npc: 'Vex' }], [], two).size, 0, 'three steps, two talks: no guess')
})

test('the step\'s own words win; the chain copies as /say each, in order', () => {
  assert.deepEqual(questNodeSays({ say: 'what favor', sayChain: ['Hail'] }), ['what favor'])
  assert.deepEqual(questNodeSays({ sayChain: OWNER_LINES }), OWNER_LINES)
  assert.deepEqual(
    questSayCopiesOf(OWNER_LINES, 'a lesser spirit').map((c) => c.command),
    OWNER_LINES.map((l) => `/say ${l}`)
  )
})

test('the overlay shows the say lines as text unless the row\'s words already show them', () => {
  assert.equal(questOverlaySayLine({ verb: 'Talk to a lesser spirit', says: OWNER_LINES }), 'say: "Hail, a lesser spirit" › "Yes" › "He threatened my life" › "Who are you?" › "I wish to know more"')
  assert.equal(questOverlaySayLine({ verb: 'Talk to Brother Balatin (say "I follow the brotherhood of the Lost Circle.")', says: ['I follow the brotherhood of the Lost Circle.'] }), '')
  assert.equal(questOverlaySayLine({ verb: 'Talk to X' }), '')
})

// ---- the shipped data -------------------------------------------------------------------------------------------

const REAL: QuestPackFiles = { details: questDetailsJson as never, items: questItemsJson as never, npcs: questNpcsJson as never, quests: questsJson.quests }
const FULL = hydrateQuestPack(REAL)
const RCAT = new Map<string, QuestEntry>(REAL.quests.map((x) => [x.page, x as QuestEntry]))
function real(page: string): QuestGraph {
  const evidence = buildQuestEvidence({ held: {}, turnIns: [], loot: [], standings: {}, itemKey: questCountKey })
  return buildQuestGraph({ quests: [must(RCAT, page)], catalog: (p) => RCAT.get(p), details: FULL.details, items: FULL.items, npcs: FULL.npcs, inPlan: new Set([page]), progress: { ticks: {}, plan: [page], pins: [] }, evidence, options: { countKey: questCountKey } })
}

test("Shaman Epic Quest: the Tiny Gem step shows the owner's five lines to a lesser spirit, in order", () => {
  const n = real('Shaman Epic Quest').nodes.find((x) => x.kind === 'talk' && x.npc === 'a lesser spirit')
  assert.ok(n, 'the lesser spirit step')
  assert.equal(n.say, undefined, "the talk rule still reads the step's own words")
  assert.deepEqual(questNodeSays(n), OWNER_LINES)
})

test('Warrior Epic Quest: the hail step stays a hail step, the "what favor" step keeps its own words', () => {
  const nodes = real('Warrior Epic Quest').nodes.filter((x) => x.kind === 'talk' && x.npc === 'Kargek Redblade')
  const hail = nodes.find((x) => x.hails !== undefined)
  assert.ok(hail, 'the hail step')
  assert.equal(hail.sayChain, undefined)
  assert.ok(nodes.some((x) => questNodeSays(x).join() === 'what favor'))
})

test('Magician Epic Quest: Talk to Vira (sub-quests) gets no chain', () => {
  const vira = real('Magician Epic Quest').nodes.find((x) => x.kind === 'talk' && x.npc === 'Vira')
  assert.ok(vira)
  assert.equal(vira.sayChain, undefined)
})

test("Wizard Epic Quest: both checklists' Solomen step show the long walkthrough's talk, its Hail first", () => {
  const steps = real('Wizard Epic Quest').nodes.filter((x) => x.kind === 'talk' && x.npc === 'Solomen' && x.sayChain !== undefined)
  assert.ok(steps.length > 0)
  for (const n of steps) assert.deepEqual(questNodeSays(n), ['Hail, Solomen', 'What history?', 'What Wizards?', 'I agree.'])
})

test("Bard Reports: two talks to Jusean getting the same item keep their own lines", () => {
  const nodes = real('Bard Reports').nodes.filter((x) => x.kind === 'talk' && x.npc === 'Jusean Evanesque')
  const of = (about: string): string[] => questNodeSays(nodes.find((x) => x.text?.includes(about)) ?? {})
  assert.deepEqual(of('watch reports'), ['Hail, Jusean Evanesque', 'What watch reports?', 'Who are Anehan and Behroe?'])
  assert.deepEqual(of('North Gate'), ['Who are Leanon and Quinon?'])
})
