// Every WARNING / NOTE / DO NOT sentence the walkthroughs hold lands on some step, and on the step it is about (owner,
// 2026-12-08, Shaman Epic: "again our steps are lacking important information and warnings"; the booklet's NOTE and
// "DO NOT give the scale to the Spirit Sentinel near CoM" sat on "Give Sparkling Gem", Part 7's "DO NOT give the 3
// books" was lost). The rule: src/shared/quests/questPageWarns.ts, WHAT IT NAMES WINS OVER PAGE ORDER and NEVER DROPPED.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import questDetailsJson from '../src/renderer/src/data/eqlegends/questDetails.json'
import questItemsJson from '../src/renderer/src/data/eqlegends/questItems.json'
import questNpcsJson from '../src/renderer/src/data/eqlegends/questNpcs.json'
import questsJson from '../src/renderer/src/data/eqlegends/quests.json'
import { buildQuestGraph, must } from '../src/shared/quests/questGraph'
import type { QuestGraph } from '../src/shared/quests/questGraphTypes'
import { buildQuestEvidence, questCountKey } from '../src/shared/quests/questEvidence'
import { questGraphMarks, questMarkWords } from '../src/shared/quests/questMarks'
import { questOverlayRows } from '../src/shared/quests/questOverlay'
import { hydrateQuestPack, type QuestPackFiles } from '../src/shared/quests/questPackCodec'
import { questGiveTo } from '../src/shared/quests/questPageWarns'
import type { QuestSayLine } from '../src/shared/quests/types'
import { parseSayLines } from '../scripts/sources/questSay'
import type { QuestEntry } from '../src/shared/types'
import { step } from './questsGraphFixtures.mts'
import { boxOf, smallGraph } from './questSmallGraph.mts'

const REAL: QuestPackFiles = { details: questDetailsJson as never, items: questItemsJson as never, npcs: questNpcsJson as never, quests: questsJson.quests }
const FULL = hydrateQuestPack(REAL)
const RCAT = new Map<string, QuestEntry>(REAL.quests.map((x) => [x.page, x as QuestEntry]))
function real(page: string): QuestGraph {
  const evidence = buildQuestEvidence({ held: {}, turnIns: [], loot: [], standings: {}, itemKey: questCountKey })
  return buildQuestGraph({ quests: [must(RCAT, page)], catalog: (p) => RCAT.get(p), details: FULL.details, items: FULL.items, npcs: FULL.npcs, inPlan: new Set([page]), progress: { ticks: {}, plan: [page], pins: [] }, evidence, options: { countKey: questCountKey } })
}

test('every warning of the shipped walkthroughs lands on a step (the ones that do not are printed)', () => {
  const lost: string[] = []
  let all = 0
  for (const q of REAL.quests) {
    const lines = FULL.details[q.page]?.sayLines ?? []
    const warns = new Set(lines.flatMap((l) => [...(l.warn ?? []), ...(l.giveWarn ?? [])]))
    if (warns.size === 0) continue
    const placed = new Set(real(q.page).nodes.flatMap((n) => n.pageWarns ?? []))
    for (const w of warns) {
      all++
      if (!placed.has(w)) lost.push(`${q.page}: ${w}`)
    }
  }
  if (lost.length > 0) console.log(`warnings on no step (${String(lost.length)} of ${String(all)}):\n  ${lost.join('\n  ')}`)
  assert.ok(all > 0, 'the pack holds warnings')
  assert.deepEqual(lost, [])
})

const SCALE = 'NOTE: DO NOT give the scale to the Sentinel near the city, this is NOT the right npc.'
const BOOKS = 'NOTE: DO NOT give the 3 books to the Spirit Sentinel near CoM, this is NOT the right npc.'
const BOOKLET = 'NOTE: he can keep the container, so take a spare.'

test('of several hand-ins to one NPC, a warning is on the one it is about, not on the one the page order gives', () => {
  const g = smallGraph({
    entry: { rewards: [{ name: 'Spear' }] },
    steps: [
      step({ id: 'gem', kind: 'give', text: 'Give the Sparkling Gem to the Sentinel', npc: 'Sentinel', gives: [{ item: 'Sparkling Gem' }], receives: ['booklet'] }),
      step({ id: 'booklet', kind: 'give', text: 'Give the booklet to the Sentinel', npc: 'Sentinel', gives: [{ item: 'booklet' }], receives: ['Iksar Scale'] }),
      step({ id: 'scale', kind: 'give', text: 'Give the Iksar Scale to the Sentinel', npc: 'Sentinel', gives: [{ item: 'Iksar Scale' }], receives: ['Spear'] })
    ],
    // lines no step says, both read on the page before any later hand-in
    detail: {
      sayLines: [
        { npc: 'Sentinel', say: 'I am prepared.', warn: [SCALE] },
        { npc: 'Sentinel', say: 'What of the city?', warn: [BOOKLET], near: ['Hand him the booklet.'] }
      ] satisfies QuestSayLine[]
    }
  })
  assert.deepEqual(boxOf(g, 'scale').pageWarns, [SCALE], 'the item the warning names')
  assert.deepEqual(boxOf(g, 'booklet').pageWarns, [BOOKLET], 'the item its paragraph names')
  assert.equal(boxOf(g, 'gem').pageWarns, undefined)
})

test('"give the X to NPC" is read from a warning or the paragraph placing it', () => {
  assert.deepEqual(questGiveTo(SCALE), { obj: 'scale', npc: 'Sentinel near the city' })
  assert.deepEqual(questGiveTo(BOOKS), { obj: 'books', npc: 'Spirit Sentinel near CoM' })
  assert.deepEqual(questGiveTo("Return to the City of Mist and give the ring to Neh'Ashiir."), { obj: 'ring', npc: "Neh'Ashiir" })
  assert.equal(questGiveTo('DO NOT say the following line until you have received the gem.'), undefined)
})

test('the parser keeps every warning between two say lines: each hand-in after a heading keeps its own', () => {
  const page = [
    "You say, 'Hail, Vex'",
    '=== Part 1 ===',
    "'''NOTE: DO NOT give the books to the wrong Vex.'''",
    'Give the books to Vex.',
    '=== Part 2 ===',
    "'''NOTE: DO NOT give the ring to the wrong Vex.'''",
    'Give the ring to Vex.',
    "You say, 'I am done.'"
  ].join('\n')
  const lines = parseSayLines(page, ['Vex']).sayLines
  const done = lines.find((l) => l.say === 'I am done.')
  assert.deepEqual(done?.giveWarn, ['NOTE: DO NOT give the books to the wrong Vex.', 'NOTE: DO NOT give the ring to the wrong Vex.'])
  assert.deepEqual(done?.near, ['Give the books to Vex.', 'Give the ring to Vex.'])
})

// A step's own danger ("Do not give these items to Velan Torresk", owner 2026-12-24, on the Monk sashes) is worth nothing
// unless every place that draws the step says it: the Graph's box, the List's row and the overlay's row.
test("a step's danger is on its box and on its overlay row, and on no other", () => {
  const words = 'Do not give these items to Velan: give them to Reyia.'
  const g = smallGraph({
    entry: { rewards: [{ name: 'Orange Sash' }] },
    steps: [
      step({ id: 'ring', kind: 'kill', text: 'Kill the cutthroat', npc: 'a cutthroat', receives: ['Ring'] }),
      step({ id: 'sash', kind: 'give', text: 'Give the Ring to Reyia', npc: 'Reyia', gives: [{ item: 'Ring' }], receives: ['Orange Sash'], warn: words })
    ]
  })
  const box = boxOf(g, 'sash')
  assert.equal(questMarkWords(must(questGraphMarks(g, {}), box.key))[0], `Danger: ${words}`)
  const rows = questOverlayRows({ graph: g, standings: {}, ticks: {}, full: true, loading: false, npcs: {}, recent: [], items: {} })
  assert.deepEqual(rows.filter((x) => x.marks.danger !== undefined).map((x) => [x.key, x.marks.danger]), [[box.key, words]])
})

test("every quest: a step's danger is on the box drawn for it", () => {
  const lost: string[] = []
  let all = 0
  for (const q of REAL.quests) {
    const danger = (FULL.details[q.page]?.steps ?? []).filter((s) => s.warn !== undefined)
    if (danger.length === 0) continue
    const nodes = real(q.page).nodes
    const boxes = danger.flatMap((s) => nodes.filter((n) => n.step?.id === s.id && n.kind !== 'gate' && n.kind !== 'quest').map((n) => ({ s, n })))
    all += boxes.length
    lost.push(...boxes.filter(({ s, n }) => n.warn?.includes(s.warn ?? '') !== true).map(({ s }) => `${q.page}: ${s.text}`))
  }
  assert.ok(all > 0, 'the pack holds dangers')
  assert.deepEqual(lost, [])
})
