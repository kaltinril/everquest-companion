// The warnings of the quest pages on the shipped data, as the Quest page draws them: on a step's box, or over the steps
// (owner, 2026-12-24: "Fix missed warnings but fix the code that misses it"). Rules every quest keeps, never one page's words.
// Which line is a warning and which step it goes to: tests/questCautions.test.mts, on invented pages. What the reader leaves
// out of the real ones: `npx tsx scripts/quest-warnings.mts`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import questDetailsJson from '../src/renderer/src/data/eqlegends/questDetails.json'
import questItemsJson from '../src/renderer/src/data/eqlegends/questItems.json'
import questNpcsJson from '../src/renderer/src/data/eqlegends/questNpcs.json'
import questsJson from '../src/renderer/src/data/eqlegends/quests.json'
import { hydrateQuestPack } from '../src/shared/quests/questPackCodec'
import { step } from './questsGraphFixtures.mts'
import { smallGraph } from './questSmallGraph.mts'

const PACK = hydrateQuestPack({ details: questDetailsJson as never, items: questItemsJson as never, npcs: questNpcsJson as never, quests: questsJson.quests })

test("the free slot a step's items need is said on every box drawn for that step, one per item", () => {
  const words = 'Be sure to have one main slot empty in your inventory.'
  const g = smallGraph({
    entry: { rewards: [{ name: 'Wrath' }] },
    steps: [
      step({ id: 'trade', kind: 'give', text: 'Give the Note to Jualicn', npc: 'Jualicn', gives: [{ item: 'Note' }], receives: ['Token', 'Lexicon'], warn: words }),
      step({ id: 'token', kind: 'give', text: 'Give the Token to Relinar', npc: 'Relinar', gives: [{ item: 'Token' }], receives: ['Page'] }),
      step({ id: 'end', kind: 'give', text: 'Give the Lexicon and the Page to Kirn', npc: 'Kirn', gives: [{ item: 'Lexicon' }, { item: 'Page' }], receives: ['Wrath'] })
    ]
  })
  const boxes = g.nodes.filter((n) => n.npc === 'Jualicn')
  assert.deepEqual(boxes.map((n) => n.item).sort(), ['Lexicon', 'Token'])
  for (const n of boxes) assert.equal(n.warn, words, n.item)
  assert.deepEqual(g.nodes.filter((n) => n.warn !== undefined && n.npc !== 'Jualicn'), [])
})

test("every quest: no warning over the steps is written twice, nor on a step too", () => {
  for (const [page, d] of Object.entries(PACK.details)) {
    const warns = d.warns ?? []
    assert.equal(new Set(warns).size, warns.length, page)
    for (const s of d.steps ?? []) for (const w of warns) assert.ok(s.warn?.includes(w) !== true, `${page}: ${w}`)
  }
})
