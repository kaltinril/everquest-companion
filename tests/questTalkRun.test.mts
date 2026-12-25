// ONE STEP PER TALK and the timed run's length (owner, 2026-12-08, Shaman Epic's Test of Patience: "i feel we need a sort of
// step for each interaction on this step it's so long and complicated with copies of say commands you know?"; "we need a
// warning on the step that starts this indicating how long it will take ... and we can measure it all"). The rules:
// src/shared/quests/questSayChain.ts `withRun`, questWaitTime.ts; the owner's log notes: questPageWarns.ts `questAddObserved` and
// scripts/sources/questObservations.ts.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import questDetailsJson from '../src/renderer/src/data/eqlegends/questDetails.json'
import questItemsJson from '../src/renderer/src/data/eqlegends/questItems.json'
import questNpcsJson from '../src/renderer/src/data/eqlegends/questNpcs.json'
import questsJson from '../src/renderer/src/data/eqlegends/quests.json'
import { buildQuestGraph } from '../src/shared/quests/questGraph'
import type { QuestGraphNode } from '../src/shared/quests/questGraphTypes'
import { questCountKey } from '../src/shared/quests/questEvidence'
import { hydrateQuestPack, type QuestPackFiles } from '../src/shared/quests/questPackCodec'
import { questNodeSays } from '../src/shared/quests/questSay'
import { questStepsWithAfterGives } from '../src/shared/quests/questSayChain'
import type { QuestSayLine, QuestStep } from '../src/shared/quests/types'
import { questAboutShort, questAboutTime, questTakesLines, questWaitMinutes } from '../src/shared/quests/questWaitTime'
import { questOverlayWarnLine } from '../src/shared/quests/questOverlayView'
import { applyQuestObservations, questObservationRetired, type QuestObservationFile } from '../scripts/sources/questObservations'
import type { QuestEntry } from '../src/shared/types'
import { step } from './questsGraphFixtures.mts'
import { boxOf, comesAfter, noEvidence, smallGraph } from './questSmallGraph.mts'

/** The Test of Patience in small: a gem handed in, NPCs that come one after another at a spot, the last two with steps of
 *  the quest's own. */
const RUN_LINES: QuestSayLine[] = [
  { npc: 'Srafen', say: 'Hail, Srafen', gave: 'Give her the gem.', go: 'Follow Ooglyn.', wait: ['Four minutes later, Srafen will appear.'] },
  { npc: 'Srafen', say: 'Where is here?' },
  { npc: 'Dillon', say: 'Hail, Dillon', wait: ['Three minutes after Srafen appears, Dillon will appear.'] },
  { npc: 'Srafen', say: 'I am not an illusion.' },
  { npc: 'Dillon', say: "You won't bore me.", wait: ['11 minutes after Dillon appears, Srafen will speak.'] },
  { npc: 'Abe', say: 'I will give them the arrow.', left: ['3 minutes after Srafen speaks, he will say this and depart.'], wait: ['5 minutes later, Abe will appear.'] },
  { say: 'Hail a greater spirit', wait: ['3-4 minutes later a greater spirit will spawn.'] }
]
const RUN_MINUTES = 4 + 3 + 11 + 3 + 5 + 4
const RUN_SAYS: [string, string[]][] = [
  ['Srafen', ['Hail, Srafen', 'Where is here?']],
  ['Dillon', ['Hail, Dillon']],
  ['Srafen', ['I am not an illusion.']],
  ['Dillon', ["You won't bore me."]],
  ['Abe', ['I will give them the arrow.']],
  ['a greater spirit', ['Hail a greater spirit']]
]
const runGraph = () =>
  smallGraph({
    entry: { rewards: [{ name: 'Spear' }] },
    steps: [
      step({ id: 'gem', kind: 'give', text: 'Give the Opaque Gem to Ooglyn', npc: 'Ooglyn', gives: [{ item: 'Opaque Gem' }] }),
      step({ id: 'abe', kind: 'talk', text: 'Talk to Abe', npc: 'Abe', say: 'I will give them the arrow.', receives: ['Arrow'] }),
      step({ id: 'spirit', kind: 'talk', text: 'Hail the greater spirit after the wait', npc: 'a greater spirit', needs: [{ item: 'Arrow' }], receives: ['Small Gem'] }),
      step({ id: 'end', kind: 'give', text: 'Give the Small Gem to Kirn', npc: 'Kirn', gives: [{ item: 'Small Gem' }], receives: ['Spear'] })
    ],
    detail: {
      sayLines: RUN_LINES,
      observed: [
        { step: { npc: 'Srafen', kind: 'talk' }, note: 'Stand completely still.', minutes: 59, source: 'owner log' },
        { step: { npc: 'Dillon', kind: 'talk' }, note: 'Answer "no".', source: 'owner log' }
      ]
    }
  })
/** The run's boxes, the hand-in first. */
function runBoxes(g: ReturnType<typeof runGraph>): QuestGraphNode[] {
  const ids = g.nodes.find((n) => n.waitRun !== undefined)?.waitRun?.steps ?? []
  return ids.map((id) => boxOf(g, id))
}

test('a timed run after a hand-in is one step per talk, each with its own lines, waiting on the one before', () => {
  const g = runGraph()
  const [hand, ...talks] = runBoxes(g)
  assert.equal(hand?.npc, 'Ooglyn')
  assert.deepEqual(talks.map((n) => [n.npc, questNodeSays(n)]), RUN_SAYS)
  const ids = [hand, ...talks].map((n) => n.step?.id ?? '')
  for (let k = 1; k < ids.length; k++) assert.ok(comesAfter(g, ids[k], ids[k - 1]), `${ids[k]} waits on ${ids[k - 1]}`)
  assert.match(talks[1].afterLead ?? '', /Three minutes after Srafen appears/, 'when to expect him')
  assert.match(talks[3].text ?? '', /again/, 'the second talk with Dillon says so')
  // the NPC that leaves asking you along, on his own step
  assert.deepEqual(talks.map((n) => (n.pageWarns ?? []).some((w) => w.startsWith("DON'T follow"))), [false, false, false, true, false, false])
})

test('the first step of a timed run says how long it takes: the waits summed, or the longer time the owner measured', () => {
  const g = runGraph()
  const [, first, second] = runBoxes(g)
  assert.ok(first?.waitRun)
  assert.equal(first.waitRun.minutes, RUN_MINUTES)
  const lines = questTakesLines(first.waitRun, g.byKey.values())
  assert.equal(lines.warn, 'WARNING: This step takes about 1 hour')
  assert.equal(lines.took, undefined, 'no log, no time of your own')
  assert.match(questOverlayWarnLine({ waitShort: lines.short, warns: first.pageWarns }), /~1 hour/)
  assert.deepEqual([first, second].map((n) => n?.observed?.map((o) => o.note)), [['Stand completely still.'], ['Answer "no".']], 'what he saw, on its step')
})

test('THE RUN KEEPS ITS STEPS: a talk step of the quest\'s own for a talk of the run takes that talk\'s place, its id kept', () => {
  const steps: QuestStep[] = [
    { id: 'gem', order: 0, kind: 'give', text: 'Give the Opaque Gem to Ooglyn', npc: 'Ooglyn', gives: [{ item: 'Opaque Gem' }] },
    { id: 'abe', order: 1, kind: 'talk', text: 'Talk to Abe the Abandoned', npc: 'Abe the Abandoned', say: 'I will give them the arrow.' },
    { id: 'spirit', order: 2, kind: 'talk', text: 'Hail the greater spirit after the wait', npc: 'a greater spirit' },
    { id: 'next', order: 3, kind: 'give', text: 'Turn gem into a wandering spirit', npc: 'a wandering spirit', gives: [{ item: 'A Small Gem' }] }
  ]
  const lines: QuestSayLine[] = [
    { npc: 'Srafen the Soaked', say: 'Hail, Srafen the Soaked', gave: 'Give her the gem.', go: 'Follow Ooglyn. Go to the location.', wait: ['Four minutes later, Srafen the Soaked will appear.'] },
    { npc: 'Abe the Abandoned', say: 'Hail Abe the Abandoned', wait: ['5 minutes later, Abe the Abandoned will appear.'] },
    { npc: 'Abe the Abandoned', say: 'I will give them the arrow.', wait: ['4 minutes after he appears, Abe will say this:'] },
    { say: 'Hail a greater spirit', wait: ['3-4 minutes later a greater spirit will spawn.'] }
  ]
  const { steps: out, after } = questStepsWithAfterGives(steps, lines)
  assert.deepEqual(out.map((s) => s.id), ['gem', 'gem~after', 'gem~after2', 'abe', 'spirit', 'next'])
  assert.ok(out.every((s, k) => k === 0 || s.order > out[k - 1].order), 'in page order')
  assert.equal(out[3].text, 'Talk to Abe the Abandoned', 'its own text')
  assert.equal(out[4].say, 'Hail a greater spirit', 'a wordless one says the talk\'s last line')
  assert.deepEqual(after.get('gem~after')?.takes?.steps, ['gem', 'gem~after', 'gem~after2', 'abe', 'spirit'])
  assert.equal(after.get('gem~after')?.takes?.minutes, 4 + 5 + 4 + 4)
  assert.equal(after.get('spirit')?.prev, 'abe')
})

test('the run\'s own time from the log: the hand-in to the last step', () => {
  const at = (h: number, m: number, s: number): number => new Date(2026, 11, 8, h, m, s).getTime()
  const takes = { minutes: 46, steps: ['a', 'b', 'c'] }
  const nodes = [
    { step: { id: 'a' }, evidence: { ts: at(20, 13, 57) } },
    { step: { id: 'b' }, evidence: { ts: at(20, 27, 34) } },
    { step: { id: 'c' }, evidence: { ts: at(21, 12, 44) } }
  ]
  assert.deepEqual(questTakesLines(takes, nodes), { warn: 'WARNING: This step takes about 1 hour', took: 'Took you 59 min (Dec 8)', short: '~1 hour' })
  assert.equal(questTakesLines(takes, nodes.slice(0, 2)).took, undefined, 'not finished: no time')
  assert.equal(questTakesLines(takes, []).warn, 'WARNING: This step takes about 45 minutes')
})

test('wait sentences: minutes, words, ranges; plain lengths', () => {
  assert.equal(questWaitMinutes('Four minutes later, Srafen the Soaked will appear.'), 4)
  assert.equal(questWaitMinutes('11 minutes after Dillon the Drowned appears, Srafen will speak.'), 11)
  assert.equal(questWaitMinutes('3-4 minutes later a greater spirit will spawn.'), 4)
  assert.equal(questWaitMinutes('Six minutes after he appears, he will depart.'), 6)
  assert.equal(questWaitMinutes('Wait a while.'), undefined)
  assert.equal(questAboutTime(46), 'about 45 minutes')
  assert.equal(questAboutTime(59), 'about 1 hour')
  assert.equal(questAboutTime(95), 'about 1.5 hours')
  assert.equal(questAboutShort(38), '~40 min')
})

test('the same talks with no journey and no wait written before them split nothing and time nothing', () => {
  const steps = [step({ id: 'gem', kind: 'give', text: 'Give the Opaque Gem to Ooglyn', npc: 'Ooglyn', gives: [{ item: 'Opaque Gem' }] })]
  const plain = RUN_LINES.map(({ go: _go, wait: _wait, left: _left, ...l }) => l)
  const { steps: out, after } = questStepsWithAfterGives(steps, plain)
  assert.deepEqual(out, steps)
  assert.equal(after.size, 0)
})

test("every note the owner's log gave the shipped quests is shown on a step", () => {
  const files: QuestPackFiles = { details: questDetailsJson as never, items: questItemsJson as never, npcs: questNpcsJson as never, quests: questsJson.quests }
  const pack = hydrateQuestPack(files)
  const catalog = new Map<string, QuestEntry>(files.quests.map((x) => [x.page, x as QuestEntry]))
  const lost: string[] = []
  let all = 0
  for (const [page, q] of catalog) {
    const notes = (pack.details[page]?.observed ?? []).flatMap((o) => o.note ?? [])
    if (notes.length === 0) continue
    const g = buildQuestGraph({ quests: [q], catalog: (p) => catalog.get(p), details: pack.details, items: pack.items, npcs: pack.npcs, inPlan: new Set([page]), progress: { ticks: {}, plan: [page], pins: [] }, evidence: noEvidence(), options: { countKey: questCountKey, optionalSteps: true } })
    const shown = new Set(g.nodes.flatMap((n) => (n.observed ?? []).map((o) => o.note)))
    all += notes.length
    for (const n of notes) if (!shown.has(n)) lost.push(`${page}: ${n}`)
  }
  assert.ok(all > 0, 'the pack holds notes')
  assert.deepEqual(lost, [])
})

const FILE: QuestObservationFile = {
  pageId: 15208,
  page: 'Shaman Epic Quest',
  observations: [{ step: { npc: 'Dillon the Drowned', kind: 'talk' }, note: 'On EQL, answer "no".', source: 'owner log', retireWhen: '/answer\\W+no\\b/i' }]
}

test('an owner observation survives a new wiki revision and retires once the page says it', () => {
  const details = (rev: number): Record<string, { pageId: number; pageRev: number; sayLines: { say: string }[] }> => ({ 'Shaman Epic Quest': { pageId: 15208, pageRev: rev, sayLines: [{ say: 'Hail, Dillon the Drowned' }] } })
  const before = details(100)
  assert.deepEqual(applyQuestObservations([FILE], before, () => 'old page'), { retired: [], unmatched: [] })
  const after = details(101)
  applyQuestObservations([FILE], after, () => 'the page was edited: new text, new revision')
  assert.equal((after['Shaman Epic Quest'] as { observed?: unknown[] }).observed?.length, 1, 'a changed revision keeps it')
  const said = details(102)
  const report = applyQuestObservations([FILE], said, () => 'When Srafen asks, answer "no".')
  assert.equal((said['Shaman Epic Quest'] as { observed?: unknown[] }).observed, undefined, 'the wiki says it: not packed')
  assert.equal(report.retired.length, 1)
  assert.ok(questObservationRetired({ retireWhen: 'completely still' }, 'Stand Completely Still here.'))
  // a step key matching nothing on the page is reported, and kept
  const moved = details(103)
  const r = applyQuestObservations([{ ...FILE, observations: [{ ...FILE.observations[0], step: { npc: 'Nobody Here' } }] }], moved, () => '')
  assert.deepEqual(r.unmatched, ['Shaman Epic Quest: Nobody Here'])
  assert.equal((moved['Shaman Epic Quest'] as { observed?: unknown[] }).observed?.length, 1)
})
