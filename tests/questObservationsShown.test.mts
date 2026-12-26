// What players report about a quest step (scripts/sources/quest-observations, the Shaman Epic's Truespirit shortcut among
// them) is shown on that step. A rewritten wiki page may reword or split its steps any day, and a note whose step no longer
// matches would vanish without a word (owner, 2026-12-25: "Just as long as the quick routes ... didn't get lost").

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildQuestGraph } from '../src/shared/quests/questGraph'
import { questCountKey } from '../src/shared/quests/questEvidence'
import { entries, pack } from './e2e/questPick.mjs'

const CAT = new Map(entries.map((q) => [q.page, q]))

test('every player note the pack ships stands on a step of its quest', () => {
  const noted = entries.filter((q) => (pack.details[q.page]?.observed?.length ?? 0) > 0)
  assert.ok(noted.length > 0, 'the pack ships player notes')
  for (const q of noted) {
    const g = buildQuestGraph({ quests: [q], catalog: (p) => CAT.get(p), details: pack.details, items: pack.items, npcs: pack.npcs, options: { countKey: questCountKey } })
    // the whole graph: a note may stand on a step the page calls optional
    const shown = new Set((g.full ?? g).nodes.flatMap((n) => (n.observed ?? []).map((o) => o.note)))
    for (const o of pack.details[q.page]?.observed ?? []) assert.ok(shown.has(o.note), `${q.page}: on no step any more: ${o.note}`)
  }
})
