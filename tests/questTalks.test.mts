// THE TALKS A QUEST CAN DO WITHOUT (scripts/sources/questTalks.ts, quest-talks.json; owner and Malkil, 2026-12-24): a talk
// that only tells the player what to do is marked optional; one that makes something happen, or that the page is not clear
// about, never is. Read off the committed files, so a wrong or stale verdict fails here.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import questDetailsJson from '../src/renderer/src/data/eqlegends/questDetails.json'
import questsJson from '../src/renderer/src/data/eqlegends/quests.json'
import { hydrateQuestPack, type QuestPackFiles } from '../src/shared/quests/questPackCodec'
import { questWikitext } from '../scripts/sources/questPackInputs'
import { readTalkVerdicts, talkWords, withStoryTalks, type TalkVerdicts } from '../scripts/sources/questTalks'
import type { QuestDetailIndex, QuestStep } from '../src/shared/quests/types'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const details = hydrateQuestPack({ details: questDetailsJson, items: {}, npcs: {}, quests: questsJson.quests } as unknown as QuestPackFiles).details
const verdicts = readTalkVerdicts(ROOT)
const said = (page: string, say: string): QuestStep => {
  const s = details[page].steps?.find((x) => x.kind === 'talk' && x.say?.includes(say))
  assert.ok(s, `${page}: ${say}`)
  return s
}

test('the line and the quote of every verdict are on its page, and only an unclear one may have no quote', () => {
  for (const [page, byId] of Object.entries(verdicts)) {
    assert.ok(page in details, `${page}: not a quest page any more`)
    const ids = new Set(details[page].steps?.map((s) => s.id))
    assert.deepEqual(Object.keys(byId).filter((id) => !ids.has(id)), [], `${page}: verdicts whose line is gone`)
    const text = talkWords(questWikitext(ROOT, details[page].pageId) ?? '')
    for (const [id, v] of Object.entries(byId)) {
      assert.ok(v.quote !== '' || v.verdict === 'unclear', `${page} ${id}: no quote`)
      assert.ok(text.includes(talkWords(v.quote)), `${page} ${id}: "${v.quote}" is not on the page`)
    }
  }
})

test("CLAW OF THE SPIRITUAL ELDER: only the talks that hand something over, and Lativ's hail, are not optional", () => {
  const page = 'Claw of the Spiritual Elder Quest'
  const kept = (details[page].steps ?? []).filter((s) => s.kind === 'talk' && s.optional !== true).map((s) => s.say)
  assert.deepEqual(kept, ['I wish to aid the cause.', 'I am capable of finding the pieces of the seal.', 'Hail, Lativ'])
})

test('A TALK THAT MAKES SOMETHING HAPPEN IS NEVER OPTIONAL: the shaman epic\'s spirits, a spawn, a fight, an escort', () => {
  const needed = [
    ['Shaman Epic Quest', 'I wish to know more'],
    ['Shaman Epic Quest', 'I will give them the arrow.'],
    ['Monk Epic Quest', 'I challenge Eejag'],
    ['Paladin Epic Quest', 'I am a Paladin'],
    ["Tomer's Rescue", 'I will lead you back to Master Seta']
  ]
  for (const [page, say] of needed) assert.notEqual(said(page, say).optional, true, `${page}: ${say}`)
})

test('a verdict lapses with its line or its quote: the talk goes back to unmarked', () => {
  const step = { id: 'a1', order: 0, kind: 'talk', npc: 'Bob', say: 'What pelts?', text: 'Ask Bob' } as unknown as QuestStep
  const index = (s: QuestStep): QuestDetailIndex => ({ Q: { pageId: 1, steps: [s] } }) as unknown as QuestDetailIndex
  const story: TalkVerdicts = { Q: { a1: { verdict: 'story', quote: 'Bring me four pelts', why: 'directions' } } }
  const mark = (s: QuestStep, v: TalkVerdicts, text: string | undefined): boolean | undefined => withStoryTalks(index(s), v, () => text).Q.steps?.[0].optional
  assert.equal(mark(step, story, "Bob says 'Bring me [four pelts].'"), true)
  assert.equal(mark(step, story, "Bob says 'Go away.'"), undefined, 'the page no longer says it')
  assert.equal(mark(step, story, undefined), undefined, 'no page text')
  assert.equal(mark({ ...step, id: 'b2' }, story, "Bob says 'Bring me [four pelts].'"), undefined, 'a reworded line')
  assert.equal(mark({ ...step, receives: ['Bag'] }, story, "Bob says 'Bring me [four pelts].'"), undefined, 'it hands something over')
  for (const verdict of ['needed', 'unclear'] as const) assert.equal(mark(step, { Q: { a1: { verdict, quote: 'Bring me four pelts', why: '' } } }, 'Bring me four pelts'), undefined, verdict)
})
