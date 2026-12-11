// Act sentences outside bold and numbered lines (quest parser audit B4, 2026-12-11): a prose or italic
// line's sentence that opens with an act verb is read as a step when it reads as a whole act; "him" or
// "her" is the NPC the line named last; a tip ("if", "bear in mind", "roughly") is never a step. The
// lines are quoted from the cached pages that showed the gap, so a wiki refresh cannot turn the
// inline tests red; the cached-page tests skip when their page has a newer revision. Wiki text, not game log.

import { test } from 'node:test'
import type { TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { cellNpcs } from '../scripts/sources/questDetail'
import { speechHandIns } from '../scripts/sources/questHandIns'
import { buildQuestNames } from '../scripts/sources/questNames'
import { questWikitext, readQuestPackInputs } from '../scripts/sources/questPackInputs'
import { statedHandIns, stepsFromWalkthrough } from '../scripts/sources/questWalkthrough'
import type { QuestStep } from '../src/shared/quests/types'

const NAMES = buildQuestNames({
  itemTitles: ['bracers of erollisi', 'ogre head', 'brandy', 'human head', 'star ruby', 'flaming pungla'],
  items: {},
  mobs: ['Captain Surestout', 'Styria Fearnon', 'Pungla', 'Clurg (NPC)', 'Captain Rohand', 'Beggar Wyllin', 'Vira'].map((page) => ({
    page,
    name: page,
    zones: page === 'Clurg (NPC)' ? ['Oggok'] : [],
    factions: []
  })),
  redirects: [],
  questPages: []
})

const shown = (steps: readonly QuestStep[]): string[] => steps.map((s) => s.text)

test('Bracers of Erollisi: "Kill him for the X and give that to Styria" is a kill of the NPC the line named, then the hand-in', () => {
  const line = '[[Captain Surestout]] is on the Isle of the Seafoam Cyclops, two islands to the west. Kill him for the [[Bracers of Erollisi]] and give that to Styria:'
  const steps = stepsFromWalkthrough(line, { names: NAMES, npcs: ['Styria Fearnon', 'Captain Surestout'] })
  assert.deepEqual(shown(steps), ['Kill Captain Surestout and loot Bracers of Erollisi', 'Give Bracers of Erollisi to Styria Fearnon'])
})

test("Clurg's Revenge: a prose line of three acts reads the kill and the hand-in", () => {
  const line = 'Kill Pungla, loot the [[Ogre Head]], then return to [[Oggok]] and give it to [[Clurg (NPC)|Clurg]]: '
  const steps = stepsFromWalkthrough(line, { names: NAMES, npcs: ['Clurg (NPC)', 'Pungla'] })
  assert.deepEqual(shown(steps), ['Kill Pungla and loot Ogre Head', 'Give Ogre Head to Clurg (NPC)'])
})

test('The Rat King: "Kill him" after a sentence that links the NPC', () => {
  const line = 'In the aqueducts, you will find an NPC named [[Beggar Wyllin]] surrounded by four rats near the smugglers. Kill him and loot his [[Human Head]]. He also drops something.'
  assert.deepEqual(shown(stepsFromWalkthrough(line, { names: NAMES, npcs: [] })), ['Kill Beggar Wyllin and loot Human Head'])
})

test("Rohand's Brandy: a tip that says roughly how many to hand in is no step; the bold hand-in still is", () => {
  const page = [
    "''Bear in mind the loss of faction with the [[Circle Of Unseen Hands]] is significantly higher than the (individual)gain of the others. Although the faction adjustments are an estimate; handing [[Captain Rohand]] roughly 20 [[Brandy]] at apprehensive can potentially decrease faction to around threateningly while not likely to increase the rest a tier.''",
    '',
    "'''Give him [[Brandy]]. You can find this for sale in many bars and taverns around Norrath.'''"
  ].join('\n')
  const seeds = { names: NAMES, npcs: ['Captain Rohand'] }
  assert.deepEqual(shown(stepsFromWalkthrough(`: Captain Rohand says 'Hello.'\n${page}`, seeds)), ['Give Brandy to Captain Rohand'])
  assert.equal(statedHandIns(page), 1)
})

test('an act sentence with "if" is a tip, no step; the act sentence after it is one', () => {
  const line = 'Kill [[Captain Surestout]] if you want to see the [[Bracers of Erollisi]]. Kill [[Beggar Wyllin]] and loot his [[Human Head]].'
  assert.deepEqual(shown(stepsFromWalkthrough(line, { names: NAMES, npcs: [] })), ['Kill Beggar Wyllin and loot Human Head'])
})

test('a short form in prose is trusted only for an item the same line named', () => {
  const seeds = { names: NAMES, npcs: ['Vira'] }
  const lines = ['Loot the [[Star Ruby]] from the chest.', 'Give the ruby to [[Vira]].'].join('\n')
  assert.deepEqual(shown(stepsFromWalkthrough(lines, seeds)), ['Loot Star Ruby'])
  assert.deepEqual(shown(stepsFromWalkthrough('Loot the [[Star Ruby]] from the chest. Give the ruby to [[Vira]].', seeds)), ['Loot Star Ruby', 'Give Star Ruby to Vira'])
})

test('an italic-only line is read like a bold one', () => {
  const page = ["''Hand [[Vira]] the [[Star Ruby]].''"].join('\n')
  assert.deepEqual(shown(stepsFromWalkthrough(page, { names: NAMES, npcs: [] })), ['Give Star Ruby to Vira'])
  assert.equal(statedHandIns(page), 1)
  assert.deepEqual(speechHandIns(page, ['Star Ruby']), [{ item: 'Star Ruby' }])
})

test('say and receive lines, and a sentence that only tells, are no steps', () => {
  const page = ["You say, 'Give me the [[Star Ruby]]'", "'''You receive a [[Flaming Pungla]].'''", 'The barkeep is [[Pungla]] and you can find her in the arena.'].join('\n')
  assert.deepEqual(stepsFromWalkthrough(page, { names: NAMES, npcs: [] }), [])
})

test('a prose hand-in sentence counts toward the hand-ins the page states', () => {
  assert.equal(statedHandIns('Kill Pungla, loot the [[Ogre Head]], then return to [[Oggok]] and give it to [[Clurg (NPC)|Clurg]]:'), 1)
})

// ---- the cached pages themselves ----------------------------------------------------------------

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const inputs = readQuestPackInputs(ROOT)
const WRITTEN_AT: Record<string, number> = { 'Bracers of Erollisi Quest': 181174, "Clurg's Revenge": 178947, "Rohand's Brandy": 31039 }

function cachedSteps(t: TestContext, title: string): QuestStep[] | undefined {
  const member = inputs.members.find((m) => m.title === title)
  if (member === undefined || inputs.revs[String(member.pageid)] !== WRITTEN_AT[title]) {
    t.skip(`${title} is not cached at the revision this test was written against`)
    return undefined
  }
  const q = inputs.quests.find((x) => x.page === title)
  const isNpc = (n: string): boolean => inputs.names.isNpc(n)
  const npcs = [...new Set([...cellNpcs(q?.giver, isNpc), ...(q?.relatedNpcs ?? []).flatMap((n) => cellNpcs(n, isNpc))])]
  return stepsFromWalkthrough(questWikitext(ROOT, member.pageid) ?? '', { names: inputs.names, npcs, items: q?.requiredItems })
}

test('cached Bracers of Erollisi Quest reads the kill and the hand-in', (t) => {
  const steps = cachedSteps(t, 'Bracers of Erollisi Quest')
  if (!steps) return
  assert.ok(steps.some((s) => s.kind === 'kill' && s.npc === 'Captain Surestout' && s.receives?.includes('Bracers of Erollisi')), shown(steps).join(' | '))
  assert.ok(steps.some((s) => s.kind === 'give' && s.npc === 'Styria Fearnon' && s.gives?.some((g) => g.item === 'Bracers of Erollisi')), shown(steps).join(' | '))
})

test("cached Clurg's Revenge reads the kill and the hand-in", (t) => {
  const steps = cachedSteps(t, "Clurg's Revenge")
  if (!steps) return
  assert.ok(steps.some((s) => s.kind === 'kill' && s.npc === 'Pungla'), shown(steps).join(' | '))
  assert.ok(steps.some((s) => s.kind === 'give' && s.gives?.some((g) => g.item === 'Ogre Head')), shown(steps).join(' | '))
})

test("cached Rohand's Brandy has no hand-in of roughly 20 Brandy", (t) => {
  const steps = cachedSteps(t, "Rohand's Brandy")
  if (!steps) return
  assert.ok(!steps.some((s) => s.gives?.some((g) => g.count === 20)), shown(steps).join(' | '))
  assert.ok(steps.some((s) => s.kind === 'give' && s.npc === 'Captain Rohand'), shown(steps).join(' | '))
})
