// A talk step shows the walkthrough's "You say" lines to its NPC (owner, 2026-12-08, playing the Shaman Epic: "why
// doesn't our quest step say these? fix it if we can"). The page's talk with a lesser spirit is five lines in order
// and a wrong answer ends it; the step's own line ("Begin quest by talking to a lesser spirit ...") gives no words.
// shared/quests/questSayChain.ts (the rule), questStepTree.ts (the node's `sayChain`), questSay.ts `questNodeSays`,
// questOverlay.ts (the overlay row's say lines), questOverlayView.ts `questOverlaySayLine` (their visible text),
// questNext.ts (the Next tile's copies).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { questNodeSays, questSayCopiesOf, questSayPhrases } from '../src/shared/quests/questSay'
import { questAfterGiveId, questAfterGives, questGoLead, questLeadLoc, questSayChains, questStepsWithAfterGives } from '../src/shared/quests/questSayChain'
import { QUEST_WARN_LURE, questWarnLines } from '../src/shared/quests/questPageWarns'
import { questBeforeStepWords, questFocusBefore } from '../src/shared/quests/questFocus'
import { questOverlayAfterLine, questOverlaySayLine, questOverlayWarnLine } from '../src/shared/quests/questOverlayView'
import type { QuestSayLine, QuestStep } from '../src/shared/quests/types'
import { parseSayLines, warningsOf } from '../scripts/sources/questSay'
import { detailWith, step } from './questsGraphFixtures.mts'
import { boxOf, comesAfter, smallGraph } from './questSmallGraph.mts'

/** The Shaman Epic's talk with a lesser spirit, as the parser read it on 2026-12-08. */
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

// ---- in the graph -----------------------------------------------------------------------------------------------

const END = step({ id: 'end', part: 'The end', kind: 'give', text: 'Give the Token to Kirn', npc: 'Kirn', gives: [{ item: 'Token' }], receives: ['Spear'] })
const SPEAR = { rewards: [{ name: 'Spear' }] }

test('a step whose own words are a list of lines gives one say line each, in order', () => {
  const g = smallGraph({ entry: SPEAR, steps: [step({ id: 'gem', kind: 'talk', text: 'Talk to a lesser spirit', npc: 'a lesser spirit', say: OWNER_LINES.join('; '), receives: ['Token'] }), END] })
  assert.deepEqual(questNodeSays(boxOf(g, 'gem')), OWNER_LINES)
  assert.deepEqual(questSayPhrases('"Hail" then "Yes"'), ['Hail', 'Yes'], 'quoted phrases')
  assert.deepEqual(questSayPhrases('what favor'), ['what favor'])
})

test('a hail step and a talk that starts a sub-quest get no say lines; a step with its own words keeps them', () => {
  const g = smallGraph({
    entry: SPEAR,
    steps: [
      step({ id: 'hail', kind: 'talk', text: 'Hail Kargek Redblade', npc: 'Kargek Redblade' }),
      step({ id: 'favor', kind: 'talk', text: 'Ask Kargek Redblade about it', npc: 'Kargek Redblade', say: 'what favor', receives: ['Token'] }),
      step({ id: 'sub', kind: 'talk', text: 'Get the Broom of Trilon quest from Vira', npc: 'Vira' }),
      step({ id: 'end', kind: 'give', text: 'Give all to Kirn', npc: 'Kirn', gives: [{ item: 'Token' }, { item: 'Broom of Trilon' }], receives: ['Spear'] })
    ],
    items: { 'Broom of Trilon': { sources: [{ kind: 'questReward', from: 'Broom Quest' }] } },
    others: { 'Broom Quest': { entry: { giver: 'Vira', rewards: [{ name: 'Broom of Trilon' }] }, detail: detailWith([]) } },
    detail: {
      sayLines: [
        { npc: 'Kargek Redblade', say: 'Hail, Kargek Redblade' },
        { npc: 'Vira', say: 'Hail, Vira' },
        { npc: 'Vira', say: 'What tools?' }
      ]
    }
  })
  assert.deepEqual(questNodeSays(boxOf(g, 'hail')), [])
  assert.deepEqual(questNodeSays(boxOf(g, 'sub')), [])
  assert.deepEqual(questNodeSays(boxOf(g, 'favor')), ['what favor'])
})

test("two checklists' copies of one talk both show it, its Hail first though the page pastes a short form before", () => {
  const talk = 'Talk to Solomen in the temple, receive a note.'
  const g = smallGraph({
    entry: SPEAR,
    steps: [
      step({ id: 'new', part: 'After the change', kind: 'talk', text: talk, npc: 'Solomen', receives: ['Token'] }),
      step({ id: 'old', part: 'Before the change', kind: 'talk', text: `${talk} [OPTIONAL if you have the note]`, npc: 'Solomen', receives: ['Token'] }),
      END
    ],
    detail: {
      sayLines: [
        { npc: 'Solomen', say: 'I agree.' },
        { npc: 'Kirn', say: 'Hail, Kirn' },
        { npc: 'Solomen', say: 'Hail, Solomen' },
        { npc: 'Solomen', say: 'What history?' }
      ]
    }
  })
  for (const id of ['new', 'old']) assert.deepEqual(questNodeSays(boxOf(g, id)), ['Hail, Solomen', 'What history?', 'I agree.'], id)
})

test('two talks to one NPC getting the same item keep their own lines', () => {
  const g = smallGraph({
    entry: SPEAR,
    steps: [
      step({ id: 'watch', kind: 'talk', text: 'Talk to Jusean about the watch reports', npc: 'Jusean', receives: ['Token'] }),
      step({ id: 'gate', kind: 'talk', text: 'Talk to Jusean about the North Gate reports', npc: 'Jusean', receives: ['Token'] }),
      END
    ],
    detail: {
      sayLines: [
        { npc: 'Jusean', say: 'Hail, Jusean' },
        { npc: 'Jusean', say: 'What watch reports?' },
        { npc: 'Kirn', say: 'Hail, Kirn' },
        { npc: 'Jusean', say: 'Who are Leanon and Quinon?' }
      ]
    }
  })
  assert.deepEqual(questNodeSays(boxOf(g, 'watch')), ['Hail, Jusean', 'What watch reports?'])
  assert.deepEqual(questNodeSays(boxOf(g, 'gate')), ['Who are Leanon and Quinon?'])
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

const BONDL_STEPS: QuestStep[] = [
  { id: 'gem', order: 0, kind: 'talk', text: 'Begin quest by talking to a lesser spirit', npc: 'a lesser spirit', receives: ['Tiny Gem'] },
  { id: 'bondl', order: 1, kind: 'give', text: 'Take gem to North Freeport and give the gem to Bondl Felligan', npc: 'Bondl Felligan', zone: 'North Freeport', gives: [{ item: 'Tiny Gem' }] },
  { id: 'opaque', order: 2, kind: 'talk', text: 'Talk to the proper Greater Spirit', npc: 'a greater spirit', receives: ['Opaque Gem'] }
]

test("Bondl Felligan: the hand-in's follow-up is a talk step of its own right after it, the say line and the lead-in", () => {
  const steps = BONDL_STEPS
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

test("in the graph the hand-in's follow-up waits on it, what came next waits on the follow-up, and the overlay says when to talk", () => {
  const g = smallGraph({
    entry: SPEAR,
    steps: [...BONDL_STEPS, step({ id: 'end', kind: 'give', text: 'Give the Opaque Gem to Kirn', npc: 'Kirn', gives: [{ item: 'Opaque Gem' }], receives: ['Spear'] })],
    detail: { sayLines: parseSayLines(BONDL_PAGE, ['Bondl Felligan', 'a lesser spirit']).sayLines }
  })
  const after = boxOf(g, questAfterGiveId('bondl'))
  assert.ok(comesAfter(g, questAfterGiveId('bondl'), 'bondl'))
  assert.ok(comesAfter(g, 'end', questAfterGiveId('bondl')), 'not a loose step')
  assert.deepEqual(questNodeSays(after), ['You can buy booze.'])
  assert.equal(questOverlayAfterLine({ after: after.afterLead }), `After the hand-in: ${BONDL_LEAD}`)
  assert.deepEqual(questNodeSays(boxOf(g, 'opaque')), ['Hail a greater spirit'], "the next NPC's talk stays its own")
})

test('a "Hail" right after the hand-in line is no follow-up: the page sent the player to that NPC, the hand-in comes after', () => {
  const steps = [step({ id: 'book', kind: 'give', text: 'Give the Book to Tenal Redblade', npc: 'Tenal Redblade', gives: [{ item: 'Book' }] })]
  const lines: QuestSayLine[] = [
    { npc: 'Tenal Redblade', say: 'Hail, Tenal Redblade', gave: 'Take the Book over to his brother, Tenal Redblade.' },
    { npc: 'Tenal Redblade', say: 'What brother?' }
  ]
  assert.deepEqual(questStepsWithAfterGives(steps, lines).steps, steps)
})

// ---- travel and wait in prose, and the walkthrough's warnings (owner, 2026-12-08, Shaman Epic's Opaque Gem to Ooglyn: "our
// steps a bit lacking, no?"; then he followed Ooglyn back toward shore and left the wait spot: "again our steps are lacking
// important information and warnings") --------------------------------------------------------------------------------

const OOGLYN_PAGE = [
  "You say, 'I will walk the path of the Heyokah.'",
  '',
  ": a greater spirit says 'That is good. ... Give Ooglyn the gem and do what she asks.",
  '',
  '=== Part 3 - The Test of Patience ===',
  '',
  'Head to [[Erud\'s Crossing]]. Find [[Ooglyn]], a female ogre shaman, on the island (location -900, +1600).',
  "'''NOTE: Watch out for a killer shark, it cannot be rooted and chain dispels. It will path near the NPCs you have to speak with underwater.'''  Also, some of the wait times listed below are inaccurate.",
  '',
  " 'Hail, Ooglyn'",
  '',
  '        Ooglyn says \'Ooooh, it you, shaman . Me\'s been waitin for you cuz our frenz say you comin an need da test. So\'s I gib you',
  '',
  'Give her the gem.',
  '',
  "        Ooglyn says 'Ahhh, tank you, now me can...OH LOOK!! DA SIGN!!!! Follow me...'",
  '',
  "<div class='facblock'>",
  'Your faction standing with [[True Spirit]] got better.',
  '</div>',
  '{{YouGainExperience}}',
  '',
  'Follow Ooglyn. She will swim past a ruined boat and eventually end up at the bottom of the ocean at location -1600, +4200. If you accidentally lose her, just go to the location. She might be waiting there for you and she might not. Either way, it doesn\'t matter.',
  '',
  "'''Neither strategy is necessary as long as you stay on the sea floor at the location.'''",
  '',
  'Also worth mentioning: Some of the following NPC\'s will tell you to follow them, and then swim away. DO NOT. They are trying to trick you into leaving your spot in your "Test of Patience."',
  '',
  'During the course of this event many NPC\'s will spawn, asking you to follow them. Do NOT move from this spot or you will have to start over. You do not actually have to talk to any of the NPC\'s, you just have to wait. Four minutes later, Srafen the Soaked will appear.',
  '',
  "You say, 'Hail, Srafen the Soaked'",
  '',
  "        Srafen the Soaked says 'Why hello there!'",
  '',
  "You say, 'Where is here?'"
].join('\n')
const OOGLYN_GO = 'Follow Ooglyn. She will swim past a ruined boat and eventually end up at the bottom of the ocean at location -1600, +4200. If you accidentally lose her, just go to the location.'
const SHARK = 'NOTE: Watch out for a killer shark, it cannot be rooted and chain dispels. It will path near the NPCs you have to speak with underwater.'
const LURE = "Also worth mentioning: Some of the following NPC's will tell you to follow them, and then swim away. DO NOT."
const STAY = 'Do NOT move from this spot or you will have to start over.'

test("the parser keeps the prose instruction after a hand-in (its first sentences, the location) and each warning with the step it belongs to", () => {
  const srafen = parseSayLines(OOGLYN_PAGE, ['Ooglyn']).sayLines.find((l) => l.say === 'Hail, Srafen the Soaked')
  assert.equal(srafen?.gave, 'Give her the gem.')
  assert.equal(srafen?.go, OOGLYN_GO)
  // after the hand-in line: the follow-up's; after the heading and before it: the hand-in's own
  assert.deepEqual(srafen?.warn, [LURE, STAY])
  assert.deepEqual(srafen?.giveWarn, [SHARK])
  assert.deepEqual(warningsOf('WARNING: DO NOT say the following line until you have received the gem. The next line will cause the spirit to immediately disappear.'), ['WARNING: DO NOT say the following line until you have received the gem. The next line will cause the spirit to immediately disappear.'])
  assert.deepEqual(warningsOf('>>>>NOTE: DO NOT give the scale to the Spirit Sentinel near CoM, this is NOT the right npc.<<<'), ['NOTE: DO NOT give the scale to the Spirit Sentinel near CoM, this is NOT the right npc.'])
  assert.deepEqual(warningsOf('Do not worry, note that he paths.'), [], 'lower-case words are prose, not a warning')
})

test('a guide who can lose you reads "She leaves after; stay at the spot."; a lead-in location is read in /loc order', () => {
  assert.equal(questGoLead(OOGLYN_GO), `${OOGLYN_GO} She leaves after; stay at the spot.`)
  assert.equal(questGoLead('Head to the Rathe Mountains.'), 'Head to the Rathe Mountains.')
  assert.deepEqual(questLeadLoc(OOGLYN_GO), { y: -1600, x: 4200 })
  assert.equal(questLeadLoc('Wait for him.'), undefined)
})

/** Ooglyn's hand-in on that page, and the step after the wait. */
const ooglynGraph = () =>
  smallGraph({
    entry: SPEAR,
    steps: [
      step({ id: 'path', kind: 'talk', text: 'Talk to a greater spirit', npc: 'a greater spirit', say: 'I will walk the path of the Heyokah.', receives: ['Opaque Gem'] }),
      step({ id: 'ooglyn', kind: 'give', text: 'Give the gem to Ooglyn', npc: 'Ooglyn', zone: "Erud's Crossing", gives: [{ item: 'Opaque Gem' }] }),
      step({ id: 'token', kind: 'kill', text: 'Kill the shark', npc: 'a killer shark', receives: ['Token'] }),
      END
    ],
    detail: { sayLines: parseSayLines(OOGLYN_PAGE, ['Ooglyn']).sayLines }
  })

test('after a hand-in, the talk with the NPC a journey leads to: the way there, what to say, and the warnings on their own step', () => {
  const g = ooglynGraph()
  const srafen = boxOf(g, questAfterGiveId('ooglyn'))
  assert.equal(srafen.npc, 'Srafen the Soaked')
  assert.ok(comesAfter(g, questAfterGiveId('ooglyn'), 'ooglyn'))
  assert.deepEqual(questNodeSays(srafen), ['Hail, Srafen the Soaked', 'Where is here?'])
  assert.ok(srafen.afterLead?.startsWith(questGoLead(OOGLYN_GO) ?? '?'), srafen.afterLead)
  assert.match(srafen.afterLead ?? '', /Srafen the Soaked will appear/, 'the wait')
  assert.deepEqual(srafen.pageWarns, [LURE, STAY])
  assert.deepEqual(boxOf(g, 'ooglyn').pageWarns, [SHARK])
  // stay put, and do not follow those who ask: said first, in short
  assert.equal(questWarnLines(srafen.pageWarns)[0], QUEST_WARN_LURE)
  assert.ok(questOverlayWarnLine({ warns: srafen.pageWarns }).includes(QUEST_WARN_LURE))
})

test('"Before that" names whose step it is, never a bare say line of another NPC', () => {
  const g = ooglynGraph()
  const rows = g.nodes.flatMap((n) => questFocusBefore(n, g.byKey).map(([k]) => questBeforeStepWords(k)))
  assert.ok(rows.some((r) => r.includes('Srafen the Soaked')), rows.join(' | '))
  for (const r of rows) assert.ok(!/^"/.test(r), r)
  assert.equal(questBeforeStepWords({ kind: 'hand', lines: ['Give to Spirit Sentinel', 'Take gem to Spirit Sentinel in Emerald Jungle.', ''], npc: 'Spirit Sentinel' }), 'Take gem to Spirit Sentinel in Emerald Jungle.')
  assert.equal(questBeforeStepWords({ kind: 'kill', lines: ['Kill an advisor', 'Kill one in the library', ''], npc: 'an advisor' }), 'Kill one in the library (an advisor)')
})
