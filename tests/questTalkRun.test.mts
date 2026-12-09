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
import { buildQuestGraph, must } from '../src/shared/quests/questGraph'
import type { QuestGraph, QuestGraphNode } from '../src/shared/quests/questGraphTypes'
import { buildQuestEvidence, questCountKey } from '../src/shared/quests/questEvidence'
import { hydrateQuestPack, type QuestPackFiles } from '../src/shared/quests/questPackCodec'
import { questNodeSays } from '../src/shared/quests/questSay'
import { questIsAfterGiveId } from '../src/shared/quests/questSayChain'
import { questAboutShort, questAboutTime, questTakesLines, questWaitMinutes } from '../src/shared/quests/questWaitTime'
import { questOverlayWarnLine } from '../src/shared/quests/questOverlayView'
import { applyQuestObservations, questObservationRetired, type QuestObservationFile } from '../scripts/sources/questObservations'
import type { QuestEntry } from '../src/shared/types'

const REAL: QuestPackFiles = { details: questDetailsJson as never, items: questItemsJson as never, npcs: questNpcsJson as never, quests: questsJson.quests }
const FULL = hydrateQuestPack(REAL)
const RCAT = new Map<string, QuestEntry>(REAL.quests.map((x) => [x.page, x as QuestEntry]))
function real(page: string): QuestGraph {
  const evidence = buildQuestEvidence({ held: {}, turnIns: [], loot: [], standings: {}, itemKey: questCountKey })
  return buildQuestGraph({ quests: [must(RCAT, page)], catalog: (p) => RCAT.get(p), details: FULL.details, items: FULL.items, npcs: FULL.npcs, inPlan: new Set([page]), progress: { ticks: {}, plan: [page], pins: [] }, evidence, options: { countKey: questCountKey } })
}

/** The Test of Patience's steps, the hand-in to Ooglyn first, each after the one before. */
function patience(g: QuestGraph): QuestGraphNode[] {
  const byStep = new Map(g.nodes.flatMap((n) => (n.step === undefined ? [] : [[n.step.id, n] as const])))
  const ids = ['408fc66a', '408fc66a~after', ...[2, 3, 4, 5, 6, 7].map((k) => `408fc66a~after${String(k)}`)]
  return ids.map((id) => {
    const n = byStep.get(id)
    assert.ok(n, id)
    return n
  })
}

test('Shaman Epic Quest (shipped data): the Test of Patience is one step per talk, in page order, each after the one before', () => {
  const run = patience(real('Shaman Epic Quest'))
  assert.deepEqual(
    run.map((n) => n.npc),
    ['Ooglyn', 'Srafen the Soaked', 'Dillon the Drowned', 'Dillon the Drowned', 'Froham the Forgotten', 'Abe the Abandoned', 'Abe the Abandoned', 'a greater spirit']
  )
  for (let k = 1; k < run.length; k++) assert.ok(run[k].kids.includes(run[k - 1].key), `${run[k].verb} waits on ${run[k - 1].verb}`)
  assert.deepEqual(questNodeSays(run[2]), ['Hail, Dillon the Drowned', 'I am not an illusion.'])
  assert.deepEqual(questNodeSays(run[3]), ["You won't bore me.", 'What were the magical enhancements?', 'What was disastrous?'])
  assert.deepEqual(questNodeSays(run[6]), ['I will give them the arrow.'])
  assert.deepEqual(questNodeSays(run[7]), ['Hail a greater spirit', 'What is the next path?'])
  assert.equal(run[2].afterLead, 'Three minutes after Srafen appears, Dillon the Drowned will appear.')
  assert.equal(run[3].afterLead, '11 minutes after Dillon the Drowned appears, Srafen will speak.')
  assert.equal(run[5].afterLead, '5 minutes later, Abe the Abandoned will appear.')
  assert.equal(run[7].afterLead, '3-4 minutes later a greater spirit will spawn.')
  assert.match(run[3].text ?? '', /^Talk to Dillon the Drowned \(again\)/)
  // the NPCs that leave asking you along: DON'T follow, on their own step
  assert.deepEqual(run[3].pageWarns, ["DON'T follow: 3 minutes after Srafen speaks, he will say this and depart."])
  assert.deepEqual(run[4].pageWarns, ["DON'T follow: 6 minutes after he appears, he will depart and say this."])
  assert.deepEqual(run[6].pageWarns, ["DON'T follow: 3 minutes later, Abe will depart and say.", 'Do NOT follow him.'])
})

test('Shaman Epic Quest (shipped data): the first step says how long the run takes, the owner\'s measured hour over the page\'s 46 minutes', () => {
  const g = real('Shaman Epic Quest')
  const run = patience(g)
  const srafen = run[1]
  assert.deepEqual(srafen.waitRun?.steps, run.map((n) => n.step?.id))
  assert.equal(srafen.waitRun?.minutes, 46, '4 + 3 + 11 + 3 + 3 + 6 + 5 + 4 + 3 + 4')
  assert.equal(srafen.waitRun?.observed, 59)
  const lines = questTakesLines(srafen.waitRun ?? { minutes: 0, steps: [] }, g.byKey.values())
  assert.equal(lines.warn, 'WARNING: This step takes about 1 hour')
  assert.equal(lines.took, undefined, 'no log, no time of your own')
  assert.match(questOverlayWarnLine({ waitShort: lines.short, warns: srafen.pageWarns }), /^⚠ ~1 hour · Stand completely still/)
  // what the owner saw in his log, on its step
  assert.match(run[2].observed?.[0]?.note ?? '', /answer "no"/)
  assert.match(run[5].observed?.[0]?.note ?? '', /about 23 minutes after Froham left/)
  assert.ok(srafen.observed?.some((o) => o.source === 'owner log 2026-12-08 20:13:57-21:12:44'))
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

test('Warrior, Magician, Wizard Epic and Bard Reports gain no split talk and no timed run', () => {
  for (const page of ['Warrior Epic Quest', 'Magician Epic Quest', 'Wizard Epic Quest', 'Bard Reports']) {
    const nodes = real(page).nodes
    assert.deepEqual(nodes.filter((n) => questIsAfterGiveId(n.step?.id ?? '') || n.waitRun !== undefined).map((n) => n.verb), [], page)
  }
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
