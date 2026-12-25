// A Gaps Items row's giver from the quest data when the log shows none (owner, 2026-12-10): the Small Gem row ("Seen as:
// appraised; held 1") did not know it came from the Shaman Epic Quest. The game printed no receive line (at 2026-12-08
// 21:14:19 a greater spirit only says "... give him this gem ..."); the quest page's talk step "Hail the greater spirit
// after the wait" (a greater spirit, Erud's Crossing) receives "A Small Gem", the game's "Small Gem"
// (quests/questItemSpelling.ts). shared/gapQuestGifts.ts. The quest is the test's own: the wiki page changes.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { questGiftFor, questGiftIndex, withQuestGifts } from '../src/shared/gapQuestGifts'
import { giftLine, giftSource, npcGiftOf, rowGift, withNpcGifts } from '../src/shared/gapNpcGifts'
import { questFactLines, questFactsOf } from '../src/shared/itemQuestFacts'
import { wikiPageText } from '../src/shared/wikiPage'
import type { GapRow } from '../src/shared/gaps'

const SHAMAN = 'Shaman Epic Quest'
const EC = "Erud's Crossing"
/** A small quest of the test's own: a gem handed over in a talk, an arrow for the right words, a sword off a kill. */
const INDEX = questGiftIndex({
  details: {
    [SHAMAN]: {
      steps: [
        { id: '1', order: 0, kind: 'talk', text: 'Hail the greater spirit', npc: 'a greater spirit', zone: EC, receives: ['A Small Gem'] },
        { id: '2', order: 1, kind: 'talk', text: 'Talk to Abe', npc: 'Abe the Abandoned', zone: EC, say: 'I will give them the arrow.', receives: ['A Broken Arrow'] },
        { id: '3', order: 2, kind: 'kill', text: 'Kill Glaron the Wicked', npc: 'Glaron the Wicked', receives: ['Envy'] }
      ]
    }
  },
  items: { 'A Small Gem': { sources: [], noPage: true }, 'A Broken Arrow': { sources: [], noPage: true }, Envy: { sources: [] } }
})

const itemRow = (name: string, kinds: string[], extra: object = {}): GapRow =>
  ({ domain: 'item', name, kinds, count: 1, first: '2026-12-10 19:46:13', last: '2026-12-10 19:46:13', details: { samples: [] }, ...extra }) as GapRow

test("a talk step's item finds its giver under the game's name and the page's, with the words to say; a kill's drop is no gift", () => {
  const gift = { npc: 'a greater spirit', zone: "Erud's Crossing", quest: SHAMAN }
  assert.deepEqual(questGiftFor('Small Gem', INDEX), gift)
  assert.deepEqual(questGiftFor('A Small Gem', INDEX), gift, "the page's own words still find it")
  assert.deepEqual(questGiftFor('Broken Arrow', INDEX), { npc: 'Abe the Abandoned', zone: "Erud's Crossing", quest: SHAMAN, say: 'I will give them the arrow.' })
  // a kill's drop is no gift: Envy comes off Glaron the Wicked
  assert.equal(questGiftFor('Envy', INDEX), undefined)
})

test('THE ROW: an item seen only appraised says its quest, who gives it, where, and what to say', () => {
  const [row] = withQuestGifts([itemRow('Small Gem', ['appraised'])], INDEX)
  const gift = rowGift(row)
  assert.equal(gift?.by, 'quest')
  assert.equal(giftLine(gift!), `${SHAMAN} item, given by a greater spirit in Erud's Crossing`)
  assert.equal(giftSource(gift!), "From the quest's wiki page, check before saving.")
  assert.deepEqual(questFactsOf(row)?.quests, [SHAMAN])
  assert.deepEqual(questFactLines(questFactsOf(row), true), [`Quest: ${SHAMAN}`])
  const [arrow] = withQuestGifts([itemRow('Broken Arrow', ['appraised', 'held'])], INDEX)
  assert.equal(giftLine(rowGift(arrow)!), `${SHAMAN} item, given by Abe the Abandoned in Erud's Crossing when you say "I will give them the arrow."`)
})

test("THE PAGE: Copy wiki page puts the giver in dropsfrom and the quest in relatedquests, as WIKI.md prescribes", () => {
  const [row] = withQuestGifts([itemRow('Small Gem', ['appraised'])], INDEX)
  const page = wikiPageText(row, [], {}, { zoneName: (z) => z })
  assert.ok(page.includes(`|dropsfrom = \n\n[[Erud's Crossing]]\n\n* [[a greater spirit]] - Gives it to you during the [[${SHAMAN}]] quest\n`), page)
  assert.ok(page.includes(`|relatedquests = \n* [[${SHAMAN}]]`), page)
  const [arrow] = withQuestGifts([itemRow('Broken Arrow', ['appraised'])], INDEX)
  assert.ok(wikiPageText(arrow, [], {}, { zoneName: (z) => z }).includes('* [[Abe the Abandoned]] - Gives it to you when you say "I will give them the arrow."'))
  // one click leaves the giver out, as any giver
  assert.ok(!wikiPageText({ ...row, edit: { noGiver: true } }, [], {}, {}).includes('dropsfrom'))
})

test("the log's own giver stays; a looted item, another domain, or a name two steps give is left as it was", () => {
  const said = { npc: 'Abe the Abandoned', said: 'arrow', after: [], at: '2026-12-08 21:10:00', by: 'words' as const }
  const paired = itemRow('Small Gem', ['appraised'], { npcGift: said })
  assert.equal(npcGiftOf(withQuestGifts([paired], INDEX)[0]), said)
  const looted = itemRow('Small Gem', ['looted'])
  const mob = { ...itemRow('Small Gem', ['appraised']), domain: 'mob' } as GapRow
  const rows = [looted, mob]
  assert.equal(withQuestGifts(rows, INDEX), rows, 'nothing gained a giver: the same array')
  const twice = questGiftIndex({ details: { A: { steps: [{ id: '1', order: 0, kind: 'talk', text: 'Talk', npc: 'X', receives: ['Gem'] }] }, B: { steps: [{ id: '1', order: 0, kind: 'talk', text: 'Talk', npc: 'Y', receives: ['Gem'] }] } }, items: {} })
  assert.equal(questGiftFor('Gem', twice), undefined, 'two givers: no answer')
  assert.equal(withQuestGifts([itemRow('Small Gem', ['appraised'])], undefined).length, 1, 'before the quest data loads')
  // the visits' pairing runs first and keeps its own answer (gapNpcGifts.ts); the quest data fills the rest
  assert.equal(rowGift(withQuestGifts(withNpcGifts([itemRow('Small Gem', ['appraised'])], []), INDEX)[0])?.by, 'quest')
})
