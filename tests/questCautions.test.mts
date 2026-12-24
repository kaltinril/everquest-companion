// The warnings a quest page states, read from the whole page (scripts/sources/questCautionLines.ts) and put on the step they
// are about, or on the quest (questCautionPlace.ts). Owner, 2026-12-24: "Fix missed warnings but fix the code that misses it".
// The pages here are invented; the real ones are pinned in tests/questCautionsPack.test.mts.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cautionShape, MAX_CAUTION, pageCautions, pageRows } from '../scripts/sources/questCautionLines'
import { withPageCautions, withPageWarnings } from '../scripts/sources/questCautionPlace'
import { parseSayLines } from '../scripts/sources/questSay'
import type { QuestDetail, QuestStep } from '../src/shared/quests/types'

const page = (...lines: string[]): string => lines.join('\n')
/** The warnings of a page, in its words. */
const words = (...lines: string[]): string[] => pageCautions(pageRows(page(...lines))).map((c) => c.text)

const STEPS: Partial<QuestStep>[] = [
  { kind: 'kill', npc: 'Old Bruin', text: 'Kill Old Bruin for a Bear Pelt', receives: ['Bear Pelt'] },
  { kind: 'give', npc: 'Mira Tanner', text: 'Give the Bear Pelt to Mira Tanner', gives: [{ item: 'Bear Pelt', count: 1 }] },
  { kind: 'give', npc: 'Sir Joss', text: 'Give the Cured Hide to Sir Joss', gives: [{ item: 'Cured Hide', count: 1 }] }
]
const steps = (): QuestStep[] => STEPS.map((s, i) => ({ id: `s${String(i)}`, order: i, ...s }) as QuestStep)

/** Where each warning of a page goes: [step number or 'quest' or 'left', the words]. */
function placed(lines: string[], detail: Partial<QuestDetail> = {}): [number | 'quest' | 'left', string][] {
  const rows = pageRows(page(...lines))
  const { detail: d, left } = withPageCautions({ steps: steps(), ...detail } as QuestDetail, rows, pageCautions(rows))
  return [
    ...(d.steps ?? []).flatMap((s, i): [number, string][] => (s.warn === undefined ? [] : [[i, s.warn]])),
    ...(d.warns ?? []).map((w): ['quest', string] => ['quest', w]),
    ...left.map((w): ['left', string] => ['left', w])
  ]
}

// --- what is a warning -------------------------------------------------------------------------------------------------

test('each kind of warning is known by its own words', () => {
  const kinds: [string, string][] = [
    ['WARNING: the cave floods at night.', 'marked'],
    ['Do NOT say the word to Mira.', 'do not'],
    ['Do not hand in the pelt yet.', 'do not'],
    ['NOTE: do NOT have the hide on you when you turn in the pelt.', 'do not'],
    ['If you are not amiable she will eat your pelt.', 'lost'],
    ['Marda does not accept the note.', 'lost'],
    ['You will have to start the entire quest over.', 'lost'],
    ['Otherwise the turn-in will fail.', 'fails'],
    ['Upon handing him the note he will attack you.', 'attacks'],
    ['Not to be confused with the Cured Hide of the north.', 'wrong one'],
    ['Be careful of the wolves by the gate.', 'careful'],
    ['Make sure you loot the right item.', 'wrong one'],
    ['Make sure to hail him before you turn in the pelt.', 'make sure']
  ]
  for (const [text, kind] of kinds) assert.equal(cautionShape(text), kind, text)
})

test('a line that only sounds like one is none: not needed, a tale, a question, faction, a mob that is no threat', () => {
  const none = [
    'You do not need to give her the pelt.',
    "You don't have to give her the pelt.",
    'I handed it in and he ate my pelt.',
    'Will he attack you?',
    'You will lose faction with the Guards of Qeynos.',
    'He will not attack you.',
    'Give the pelt to Mira Tanner.',
    'He says "do not give this to anyone" and walks off.'
  ]
  for (const text of none) assert.equal(cautionShape(text), undefined, text)
})

test("an NPC's words with a do not in them are his, not a warning, with or without a say line around them", () => {
  assert.deepEqual(words("Mira Tanner says 'Do not give this pelt to anyone else, or you will lose it!'"), [])
  assert.deepEqual(words("You say, 'What pelt?'", ": Mira Tanner says, 'Never trust Joss. He will attack you. Do not hand him the hide.'", "You say, 'I will not.'"), [])
  assert.deepEqual(words("'Beware! Do NOT follow the road north,' he warns."), [])
})

test('an instruction not to say something is no chat line: it is read whole, on a page of say lines too', () => {
  const line = 'Do NOT say "I seek the bear" to him. He will attack, and you will have to kill him.'
  assert.deepEqual(words("You say, 'Hail, Sir Joss'", line, "You say, 'I have the hide.'"), [line])
  // and it is no line of a speaker called "Do NOT"
  const said = parseSayLines(page("You say, 'Hail, Sir Joss'", line), ['Sir Joss']).sayLines
  assert.ok(said.every((l) => l.npc !== 'Do NOT'))
})

test('a heading warns like any line, its marks and brackets off; a plain heading does not', () => {
  assert.deepEqual(words("=== '''ATTENTION: DO NOT GIVE THE PELT TO JOSS!''' ===", '=== The Pelt ==='), ['DO NOT GIVE THE PELT TO JOSS!'])
})

test('game text and tables are left out: an indented line, a receipt, a table row', () => {
  assert.deepEqual(words(' Do not zone with the pelt.', '{|', '| Do not zone with the pelt.', '|}', '<div class="facblock">', '* You will lose the pelt.', '</div>'), [])
})

test('a warning keeps what it leans on: the condition before it, and the instruction apart as its lead', () => {
  assert.deepEqual(words("If he doesn't respond your faction is too low. Do not give him the pelt."), ["If he doesn't respond your faction is too low. Do not give him the pelt."])
  const [c] = pageCautions(pageRows('Then give him the hide. He will attack you.'))
  assert.equal(c.lead, 'Then give him the hide.')
  assert.equal(c.text, 'He will attack you.')
})

test('the bracket that warns is taken out of the instruction around it, and no warning is longer than the limit', () => {
  assert.deepEqual(words('Loot the pelt (Do not let Mira get the last hit or the corpse is gone).'), ['Do not let Mira get the last hit or the corpse is gone'])
  const long = `Do not hand in the pelt ${'by the old mill road '.repeat(8)}at night. `.repeat(3)
  for (const w of words(long)) assert.ok(w.length <= MAX_CAUTION, String(w.length))
})

// --- where it goes ------------------------------------------------------------------------------------------------------

test('the NPC or the item a warning names decides its step, wherever it stands on the page', () => {
  assert.deepEqual(placed(['Mira Tanner will not accept the hide if you are dubious.', 'Kill Old Bruin.']), [[1, 'Mira Tanner will not accept the hide if you are dubious.']])
  assert.deepEqual(placed(['Do not hand in the Cured Hide while hidden.']), [[2, 'Do not hand in the Cured Hide while hidden.']])
})

test('a pronoun is the NPC named last before it', () => {
  assert.deepEqual(placed(['Give the Cured Hide to Sir Joss. He will attack you if you are not amiable.']), [[2, 'He will attack you if you are not amiable.']])
  assert.deepEqual(placed(['Give the Bear Pelt to Mira Tanner. If you are below indifferent she will eat your pelt.']), [[1, 'If you are below indifferent she will eat your pelt.']])
})

test('two NPCs of one name are told apart by the word the page puts before it', () => {
  const two = [
    { id: 'a', order: 0, kind: 'give', npc: 'Kell', text: 'Give the Old Book to mad Kell at the ruins', gives: [{ item: 'Old Book', count: 1 }] },
    { id: 'b', order: 1, kind: 'give', npc: 'Kell', text: 'Hand the Old Book to sane Kell at the hut', gives: [{ item: 'Old Book', count: 1 }] }
  ] as QuestStep[]
  const text = 'Do NOT turn in the Old Book to Sane Kell before you have the fangs.'
  assert.deepEqual(placed([text, 'Give the Old Book to mad Kell at the ruins', 'Hand the Old Book to sane Kell at the hut'], { steps: two }), [[1, text]])
})

test('a heading that names no one is about the hand-in under it', () => {
  const lines = ['=== The pelt ===', 'Give the Bear Pelt to Mira Tanner', '=== DO NOT TURN IN WHILE HIDDEN! ===', 'Give the Cured Hide to Sir Joss']
  assert.deepEqual(placed(lines), [[2, 'DO NOT TURN IN WHILE HIDDEN!']])
})

test('a warning about the quest as a whole, or one no step is meant by, is the quest\'s; no step gets it', () => {
  const whole = 'Do not start this quest without a bank slot free.'
  assert.deepEqual(placed([whole, 'Give the Bear Pelt to Mira Tanner.']), [['quest', whole]])
  const stranger = 'Do not give anything to Fenwick, for you will lose it.'
  assert.deepEqual(placed([stranger, '', 'Give the Bear Pelt to Mira Tanner.']), [['quest', stranger]])
})

test('one that says nothing without its surroundings, and that no step is clearly meant by, is said nowhere', () => {
  assert.deepEqual(placed(['== Travel ==', 'The road is long.', 'Careful of those by the bridge.']), [['left', 'Careful of those by the bridge.']])
})

test('a page with a warning and no steps keeps it for the quest', () => {
  const text = 'Do not move from the corner, or he will attack you.'
  assert.deepEqual(placed([text], { steps: [] }), [['quest', text]])
})

test('nothing is said twice: a step, its warn, or a say line that says it already', () => {
  const text = 'Do not hand in the Cured Hide while hidden.'
  const own = steps()
  own[2] = { ...own[2], warn: 'Do not hand in the Cured Hide while hidden' }
  assert.deepEqual(placed([text], { steps: own }), [[2, 'Do not hand in the Cured Hide while hidden']])
  assert.deepEqual(placed([text], { sayLines: [{ npc: 'Sir Joss', say: 'Hail', warn: [text] }] }), [])
  // a caution line of the reading's own, which the app shows with the step after it
  const line = { id: 'c', order: 3, kind: 'other', text: 'Make sure you hand in the pelt before nightfall.' } as QuestStep
  assert.deepEqual(placed(['Make sure you hand in the pelt before nightfall.'], { steps: [...steps(), line] }), [])
  // twice on the page
  assert.deepEqual(placed([text, text]), [[2, text]])
})

test('a new warning is joined to the one a step has, and a quiet note that says it gives way', () => {
  const own = steps()
  own[2] = { ...own[2], warn: 'He attacks wolves', note: 'Do not hand in the Cured Hide while hidden. He is up at night.' }
  const rows = pageRows('Do not hand in the Cured Hide while hidden.')
  const s = withPageCautions({ steps: own } as QuestDetail, rows, pageCautions(rows)).detail.steps?.[2]
  assert.equal(s?.warn, 'He attacks wolves. Do not hand in the Cured Hide while hidden.')
  assert.equal(s?.note, 'He is up at night.')
})

test('a passage an owner override leaves out of the guide warns of nothing, and a quest without one is not touched', () => {
  const text = page('Do not hand in the Cured Hide while hidden.', 'Kill Old Bruin.')
  const quest = { pageId: 1, steps: steps() } as QuestDetail
  assert.equal(withPageWarnings({ Q: quest }, () => text).Q.steps?.[2].warn, 'Do not hand in the Cured Hide while hidden.')
  const cut = { ...quest, guideCuts: ['Do not hand in the Cured Hide while hidden.'] } as QuestDetail
  assert.equal(withPageWarnings({ Q: cut }, () => text).Q, cut)
  assert.equal(withPageWarnings({ Q: quest }, () => undefined).Q, quest)
})
