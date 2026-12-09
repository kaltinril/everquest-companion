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
import { questAfterGives, questSayChains, questStepsWithAfterGives } from '../src/shared/quests/questSayChain'
import { questOverlayAfterLine, questOverlaySayLine } from '../src/shared/quests/questOverlayView'
import type { QuestSayLine, QuestStep } from '../src/shared/quests/types'
import { parseSayLines } from '../scripts/sources/questSay'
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

// ---- a hand-in's follow-up talk (owner, 2026-12-08, Shaman Epic: Bondl Felligan took the Tiny Gem, walked out of the
// sewers and asked "Are you gonna let me buy some booze with this or not?"; "not" ended it: "did we not scrape something,
// he disappeared on me?", then "i feel like this needs to be a 2nd step. turn in, and then the messages") -------------

const BONDL_PAGE = [
  "You say, 'I wish to know more'",
  '',
  ": a lesser spirit says 'That is good. Take this gem. ... Give him the gem and perhaps he will tell you more of the spirits.'",
  '',
  '=== Part 2 - The Drunken Shaman ===',
  '',
  "'''Head to [[North Freeport]]. Go in the sewers ... is [[Bondl Felligan]].'''",
  '',
  "You say, 'Hail, Bondl Felligan'",
  '',
  ": Bondl Felligan burps loudly in your face and says, 'Bah! Leave me be, fool!'",
  '',
  "'''Give Bondl the \"[[Tiny Gem]]\".'''",
  '',
  ": Bondl Felligan says 'WOW, thanks! This must be worth a fortune!'",
  '{{YouGainExperience}}',
  '',
  "'''Next, wait for him to move and follow him out of the sewers. There he will stop and speak to you.'''",
  '',
  ": Bondl Felligan says 'What!? ... Are you gonna let me buy some booze with this or not?'",
  '',
  "You say, 'You can buy booze.'",
  '',
  ": Bondl Felligan suddenly becomes completely sober and says, 'Very well, shaman, please come with me.'",
  '',
  "'''Follow him to the Jade Tiger's Den. ... There you'll find a greater spirit waiting.'''",
  '',
  "You say, 'Hail a greater spirit'"
].join('\n')
const BONDL_LEAD = 'Wait for him to move and follow him out of the sewers. There he will stop and speak to you.'

test('the parser marks a say line after a hand-in with the hand-in line and the bold lead-in; a heading or a Hail first ends nothing else', () => {
  const lines = parseSayLines(BONDL_PAGE, ['Bondl Felligan', 'a lesser spirit']).sayLines
  const booze = lines.find((l) => l.say === 'You can buy booze.')
  assert.equal(booze?.gave, 'Give Bondl the "Tiny Gem".')
  assert.deepEqual(booze?.lead, ['Next, wait for him to move and follow him out of the sewers. There he will stop and speak to you.'])
  // the spirit's own "Give him the gem" is its words, not a hand-in; the heading cut the part before
  assert.equal(lines.find((l) => l.say === 'Hail, Bondl Felligan')?.gave, undefined)
  assert.equal(lines.find((l) => l.say === 'Hail a greater spirit')?.gave, undefined)
})

test("Bondl Felligan: the hand-in's follow-up is a talk step of its own right after it, the say line and the lead-in", () => {
  const steps: QuestStep[] = [
    { id: 'gem', order: 0, kind: 'talk', text: 'Begin quest by talking to a lesser spirit', npc: 'a lesser spirit', receives: ['Tiny Gem'] },
    { id: 'bondl', order: 1, kind: 'give', text: 'Take gem to North Freeport and give the gem to Bondl Felligan', npc: 'Bondl Felligan', zone: 'North Freeport', gives: [{ item: 'Tiny Gem' }] },
    { id: 'opaque', order: 2, kind: 'talk', text: 'Talk to the proper Greater Spirit', npc: 'a greater spirit', receives: ['Opaque Gem'] }
  ]
  const lines = parseSayLines(BONDL_PAGE, ['Bondl Felligan', 'a lesser spirit']).sayLines
  assert.deepEqual(questAfterGives(steps, lines).get('bondl'), { says: ['You can buy booze.'], lead: BONDL_LEAD })
  const { steps: out } = questStepsWithAfterGives(steps, lines)
  assert.deepEqual(
    out.map((s) => s.id),
    ['gem', 'bondl', 'bondl~after', 'opaque']
  )
  const after = out[2]
  assert.equal(after.kind, 'talk')
  assert.equal(after.npc, 'Bondl Felligan')
  assert.equal(after.say, 'You can buy booze.')
  assert.ok(after.order > 1 && after.order < 2)
})

test("Shaman Epic Quest (shipped data): Bondl's follow-up waits on the Tiny Gem hand-in with its own Done; the greater spirit keeps its chain", () => {
  const g = real('Shaman Epic Quest')
  const hand = g.nodes.find((x) => x.kind === 'hand' && x.npc === 'Bondl Felligan')
  const after = g.nodes.find((x) => x.kind === 'talk' && x.npc === 'Bondl Felligan')
  assert.ok(hand && after, 'the hand-in and its follow-up')
  assert.ok(after.kids.includes(hand.key), 'the follow-up comes after the hand-in')
  assert.notEqual(after.key, hand.key)
  assert.deepEqual(questNodeSays(after), ['You can buy booze.'])
  assert.equal(after.afterLead, BONDL_LEAD)
  assert.equal(questOverlayAfterLine({ after: after.afterLead }), `After the hand-in: ${BONDL_LEAD}`)
  const greater = g.nodes.find((x) => x.kind === 'talk' && x.npc === 'a greater spirit')
  assert.deepEqual(questNodeSays(greater ?? {}).slice(0, 2), ['Hail a greater spirit', 'I follow justice.'])
})

test('Warrior, Magician, Wizard and Bard Reports gain no follow-up step', () => {
  for (const page of ['Warrior Epic Quest', 'Magician Epic Quest', 'Wizard Epic Quest', 'Bard Reports']) {
    assert.deepEqual(
      real(page).nodes.filter((x) => x.afterLead !== undefined || x.step?.id.endsWith('~after')).map((x) => x.verb),
      [],
      page
    )
  }
})
