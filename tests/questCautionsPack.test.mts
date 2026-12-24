// The warnings of real quest pages on the shipped data, as the Quest page draws them: on the step's box, or over the steps
// (owner, 2026-12-24: "Fix missed warnings but fix the code that misses it"). Red after a wiki delta: read the page, then the
// pin. Every page at once: `npx tsx scripts/quest-warnings.mts`. The rules on invented pages: tests/questCautions.test.mts.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import questDetailsJson from '../src/renderer/src/data/eqlegends/questDetails.json'
import questItemsJson from '../src/renderer/src/data/eqlegends/questItems.json'
import questNpcsJson from '../src/renderer/src/data/eqlegends/questNpcs.json'
import questsJson from '../src/renderer/src/data/eqlegends/quests.json'
import { buildQuestGraph, must } from '../src/shared/quests/questGraph'
import type { QuestGraphNode } from '../src/shared/quests/questGraphTypes'
import { buildQuestEvidence, questCountKey } from '../src/shared/quests/questEvidence'
import { hydrateQuestPack, type QuestPackFiles } from '../src/shared/quests/questPackCodec'
import type { QuestEntry } from '../src/shared/types'

const FILES: QuestPackFiles = { details: questDetailsJson as never, items: questItemsJson as never, npcs: questNpcsJson as never, quests: questsJson.quests }
const PACK = hydrateQuestPack(FILES)
const CATALOG = new Map<string, QuestEntry>(FILES.quests.map((x) => [x.page, x as QuestEntry]))

/** The boxes one quest draws that warn. */
function warned(page: string): QuestGraphNode[] {
  const evidence = buildQuestEvidence({ held: {}, turnIns: [], loot: [], standings: {}, itemKey: questCountKey })
  const graph = buildQuestGraph({ quests: [must(CATALOG, page)], catalog: (p) => CATALOG.get(p), details: PACK.details, items: PACK.items, npcs: PACK.npcs, inPlan: new Set([page]), progress: { ticks: {}, plan: [page], pins: [] }, evidence, options: { countKey: questCountKey } })
  return graph.nodes.filter((n) => n.warn !== undefined)
}

/** One warning: on exactly the box of this NPC and these items, on no other, and not over the steps too. */
function onStep(page: string, words: RegExp, npc: string, items: RegExp): void {
  const on = warned(page).filter((n) => words.test(n.warn ?? ''))
  assert.deepEqual(on.map((n) => n.npc), [npc], `${page}: ${String(words)}`)
  assert.match([...(on[0].gives ?? []).map((g) => g.item), on[0].text].join(', '), items)
  assert.ok(!(PACK.details[page].warns ?? []).some((w) => words.test(w)), `${page}: over the steps too`)
}

/** One warning: over the steps, on no box. */
function onQuest(page: string, words: RegExp): void {
  assert.equal((PACK.details[page].warns ?? []).filter((w) => words.test(w)).length, 1, `${page}: ${String(words)}`)
  assert.deepEqual(warned(page).filter((n) => words.test(n.warn ?? '')).map((n) => n.key), [])
}

test('Armor of the Priest Quests: the flute hand-in says not to give Lianna the bars and ingots', () => {
  onStep('Armor of the Priest Quests', /^DO NOT turn in the Enchanted Platinum Bars, and both ingots to Lianna!/, 'Lianna', /Lianna's Flute/)
})

test('Shaman Epic Quest: no turn-in in bear form is said over the steps, for it is about every one', () => {
  onQuest('Shaman Epic Quest', /^DO NOT perform any of the quest turn-ins while using Form of the Bear/)
})

test('Rogue Epic Quest: what not to say to Vilnius is on his robes hand-in, a line the parser took for a chat line', () => {
  onStep('Rogue Epic Quest', /^Do NOT say "I am in search of a rump bouncing" to him\. He will attack/, 'Vilnius the Small', /Robe of the Kedge/)
})

test('Monk Shackle Quests: the slave with a shovel is warned of where the shackles are handed in, beside what stood there', () => {
  onStep('Monk Shackle Quests', /slave with a shovel who doesn't respond and will eat your items/, 'an iksar slave', /Shackle of Copper/)
  onStep('Monk Shackle Quests', /unarmed an iksar slave .* also eat your items/, 'an iksar slave', /Shackle of Copper/)
  onStep('Monk Shackle Quests', /the crazed one is KOS/, 'an iksar slave', /Shackle of Copper/)
})

test('Aid the Kerrans of Kerra Isle: get the task first, over the steps', () => {
  onQuest('Aid the Kerrans of Kerra Isle', /^Get the task FIRST or you will have to repeat every subquest/)
})

test('Muffin for Pandos has no steps, and its warning still shows', () => {
  assert.equal((PACK.details['Muffin for Pandos'].steps ?? []).length, 0)
  onQuest('Muffin for Pandos', /Pandos will most likely attack you/)
})

test('warnings about one NPC are on their step: Leatherfoot Raiders, Peacekeeper Staff, Langseax, Marda', () => {
  onStep('Leatherfoot Raiders', /Anrey at the minimum amiable may still eat your initial turn-in/, 'Marshal Anrey', /./)
  onStep('Peacekeeper Staff Quest', /not at least indifferent to Emil Parsini he will not accept the letter/, 'Emil Parsini', /Letter/i)
  onStep('Langseax Quest', /bury it lower in your containers/, 'Iceberg', /Lion Delight/)
  onStep("Marda's Secret Mission", /Kragia in Grobb also do not accept the note/, 'Marda', /Note/)
})

test("Hsagra's Wrath Quest: the free slot the lexicon needs is said on the step that gives it, on both its items' boxes", () => {
  const on = warned("Hsagra's Wrath Quest").filter((n) => /^Be sure to have one main slot empty in your inventory/.test(n.warn ?? ''))
  assert.deepEqual(on.map((n) => n.key).sort(), ["i:jualicn's token", 'i:lexicon of relinar'])
})

test('Monk Epic Quest: what not to hand the sane Kaiaren too early is on his hand-in, not on the mad one\'s', () => {
  onStep('Monk Epic Quest', /^If you are doing\/receiving an MQ or you do not have your Demon Fangs in hand/, 'Kaiaren', /sane Kaiaren/)
})

test('no warning is written twice on one step, and none of the quest\'s is on a step', () => {
  for (const [page, d] of Object.entries(PACK.details)) {
    const warns = d.warns ?? []
    assert.equal(new Set(warns).size, warns.length, page)
    for (const s of d.steps ?? []) for (const w of warns) assert.ok(s.warn?.includes(w) !== true, `${page}: ${w}`)
  }
})
