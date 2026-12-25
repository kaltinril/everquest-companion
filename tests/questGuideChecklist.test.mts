// The Wiki guide's Checklist lines tied to the quest's own steps (src/shared/quests/questGuideChecklist.ts;
// owner, 2026-12-07: "steps aren't checked off and greyed out when they are done"). Over the shipped quest
// pack's graphs and the cached pages: The Torrid Corruptor (page-59098), The Fiery Avenger (page-15209), Bat Wings (page-15237, no Checklist). Conservative: a line is tied only by
// its own words, an unambiguous item / NPC / faction, and a tie's done state is the steps' own.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadQuestPack } from '../src/shared/quests/questPackCodec.ts'
import { buildQuestGraph } from '../src/shared/quests/questGraph.ts'
import type { QuestGraph } from '../src/shared/quests/questGraphTypes.ts'
import { QUEST_GUIDE_OPTIONS, questGuideBlocks } from '../src/shared/quests/questGuide.ts'
import { checklistLines, guideWords, questGuideCheckRows, questGuideChecklist, questGuideMatchRate, questGuideTie, questGuideTieDone, type QuestGuideNode } from '../src/shared/quests/questGuideChecklist.ts'
import { wikiTextBlocks } from '../src/shared/wikiText/wikiTextBlocks.ts'
import { runsText, wikiTextHinted } from '../src/shared/wikiText/wikiTextHints.ts'
import { wikiTextInline } from '../src/shared/wikiText/wikiTextInline.ts'
import type { WikiBlock } from '../src/shared/wikiText/wikiTextTypes.ts'
import type { QuestData, QuestEntry } from '../src/shared/types.ts'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const json = (f: string): unknown => JSON.parse(readFileSync(join(ROOT, f), 'utf8'))
const DATA = 'src/renderer/src/data/eqlegends/'
const quests = (json(`${DATA}quests.json`) as QuestData).quests
const pack = loadQuestPack({ details: json(`${DATA}questDetails.json`), items: json(`${DATA}questItems.json`), npcs: json(`${DATA}questNpcs.json`), quests } as Parameters<typeof loadQuestPack>[0])
const byPage = new Map<string, QuestEntry>(quests.map((q) => [q.page, q]))

const graphOf = (page: string): QuestGraph => {
  const q = byPage.get(page)
  assert.ok(q !== undefined, page)
  return buildQuestGraph({ quests: [q], catalog: (p) => byPage.get(p), details: pack.details, items: pack.items, npcs: pack.npcs, options: { everyWay: true } })
}
const blocksOf = (id: number): WikiBlock[] => wikiTextHinted(wikiTextBlocks(readFileSync(join(ROOT, `scripts/sources/cache/quests/page-${String(id)}.wikitext`), 'utf8'), QUEST_GUIDE_OPTIONS))

/** Each Checklist line's words (cut) and the keys it is tied to ('' when plain). */
function ties(blocks: readonly WikiBlock[], g: QuestGraph): [string, string][] {
  const map = questGuideChecklist(blocks, g.nodes)
  return checklistLines(blocks).map((it) => [runsText(it.runs).slice(0, 48), map.get(it)?.keys.join(',') ?? ''])
}

const TORRID = { blocks: blocksOf(59098), graph: graphOf('The Torrid Corruptor') }
const FIERY = { blocks: blocksOf(15209), graph: graphOf('The Fiery Avenger') }

test('The Torrid Corruptor: most of its lines tied, by their own words, the gates and the items they get', () => {
  const rate = questGuideMatchRate(TORRID.blocks, TORRID.graph.nodes)
  // The rate as invariants (29 of 34 on 2026-12-07; line 17, faction 6, item 6), not the split: the page and its
  // reviewed steps move together on a delta, and the named ties below are what pin each rule on this page.
  assert.ok(rate.lines >= 30, `the Checklist is read: ${String(rate.lines)} lines`)
  assert.ok(rate.tied <= rate.lines && rate.tied / rate.lines >= 0.8, `${String(rate.tied)} of ${String(rate.lines)} tied`)
  assert.equal(Object.values(rate.byRule).reduce((a, b) => a + b, 0), rate.tied, 'each tie counted under one rule')
  for (const rule of ['line', 'faction', 'item'] as const) assert.ok(rate.byRule[rule] > 0, `no line tied by ${rule}`)
  const t = new Map(ties(TORRID.blocks, TORRID.graph))
  assert.equal(t.get('Kill Lord Grimrot'), 's:The Torrid Corruptor:3453ce2b')
  assert.equal(t.get('Get Bloodsabers faction Kindly or higher; see belo'.slice(0, 48)), 'g:Bloodsabers:Kindly')
  assert.equal(t.get('Make sure you have Kindly faction with Bloodsaber'.slice(0, 48)), 'g:Bloodsabers:Kindly')
  assert.equal(t.get('Obtain a Dark Reaver from A ghoul cavalier in Low'.slice(0, 48)), 'i:dark reaver')
  // a line getting two things stands for both
  assert.equal(t.get('Get the Pestilence Scythe (with soul) and the Bur'.slice(0, 48)), 'i:pestilence scythe,i:burning soul of the pestilent')
  // the quest's own reward line is the final step
  assert.equal(t.get('Get the Torrid Corruptor'), 'r:The Torrid Corruptor')
  // left plain: a heading line, a check the steps do not hold, a note, a second right-click of an item
  for (const plain of ['Suggested tasks to complete first:', 'Make sure you are keyed up to Island 4 in Plane o', 'Right-click the Burning Soul of the Virtuous to g']) assert.equal(t.get(plain.slice(0, 48)), '', plain)
})

test('one line for four pages stands for all four; each sub-line for its own; "Collect X from A or B" is X, not where it comes from', () => {
  const PAGES = ['Earth', 'Fire', 'Water', 'Wind'].map((e) => `Torn Page of ${e}`)
  const nodes: QuestGuideNode[] = [
    ...PAGES.map((item) => ({ key: `i:${item}`, kind: 'kill' as const, state: 'todo' as const, npc: 'A Magician', text: 'Kill A Magician until you have the:', item })),
    ...['Feather Cloak', 'Pegasus Statue'].map((item) => ({ key: `i:${item}`, kind: 'item' as const, state: 'todo' as const, item }))
  ]
  const text = `== Checklist ==\n* Kill [[A Magician]] until you have the:\n${PAGES.map((p) => `** [[${p}]]`).join('\n')}\n* Collect a [[Feather Cloak]] from either [[Pegasus Statue]] or a merchant\n`
  const blocks = wikiTextHinted(wikiTextBlocks(text, QUEST_GUIDE_OPTIONS))
  const map = questGuideChecklist(blocks, nodes)
  const keys = checklistLines(blocks).map((it) => map.get(it)?.keys)
  assert.deepEqual(keys, [PAGES.map((p) => `i:${p}`), ...PAGES.map((p) => [`i:${p}`]), ['i:Feather Cloak']])
})

test('every quest page with a checklist: a tie names steps of the quest, each counted under one rule, and most of the lines tie', () => {
  let [lines, tied] = [0, 0]
  for (const q of quests) {
    const id = pack.details[q.page]?.pageId
    const file = join(ROOT, `scripts/sources/cache/quests/page-${String(id)}.wikitext`)
    if (id === undefined || !existsSync(file)) continue
    const blocks = questGuideBlocks(readFileSync(file, 'utf8'))
    if (checklistLines(blocks).length === 0) continue
    const g = graphOf(q.page)
    const rate = questGuideMatchRate(blocks, g.nodes)
    assert.ok(rate.tied <= rate.lines, q.page)
    assert.equal(Object.values(rate.byRule).reduce((a, b) => a + b, 0), rate.tied, `${q.page}: each tie under one rule`)
    for (const t of questGuideChecklist(blocks, g.nodes).values()) assert.ok(t.keys.length > 0 && t.keys.every((k) => g.byKey.has(k)), `${q.page}: ${t.keys.join(', ')}`)
    lines += rate.lines
    tied += rate.tied
  }
  // a line that ties to nothing never checks itself off (the owner's report): the greater part must tie
  assert.ok(tied > lines / 2, `${String(tied)} of ${String(lines)} tied`)
})

test('The Fiery Avenger: a hand-in line that names its faction is never tied to the gate; the giver of three gives ties none', () => {
  const t = new Map(ties(FIERY.blocks, FIERY.graph))
  assert.equal(t.get('Give Inte Akera the head, robe, and both blessin'.slice(0, 48)), '')
  assert.equal(t.get('Obtain a Ghoulbane'), 'i:ghoulbane')
  // most of its lines still tie (12 on 2026-12-07): the count moves with the page, the two lines above are the rule
  const fiery = questGuideMatchRate(FIERY.blocks, FIERY.graph.nodes)
  assert.ok(fiery.tied >= 10 && fiery.tied <= fiery.lines, `${String(fiery.tied)} of ${String(fiery.lines)} tied`)
})

test('Bat Wings has no Checklist: nothing to tie', () => {
  assert.deepEqual(questGuideMatchRate(blocksOf(15237), graphOf('Bat Wings').nodes), { tied: 0, lines: 0, byRule: { line: 0, faction: 0, kill: 0, give: 0, item: 0 } })
})

test('the rules on their own: ambiguity ties nothing, the source of a getting line is not more to get', () => {
  const n = (key: string, o: Partial<QuestGuideNode>): QuestGuideNode => ({ key, kind: 'item', state: 'todo', ...o })
  const nodes = [
    n('a', { item: 'Rune of Bleve' }),
    n('b', { item: "Jualicn's Token" }),
    n('k1', { kind: 'kill', npc: 'Undertow' }),
    n('h1', { kind: 'hand', npc: 'Inte Akera' }),
    n('h2', { kind: 'hand', npc: 'Inte Akera' }),
    n('g', { kind: 'gate', faction: 'Heretics', standing: 'Warmly' })
  ]
  const blocks = (line: string): WikiBlock[] => [{ k: 'h', level: 2, runs: [{ t: 'text', s: 'Checklist' }] }, { k: 'list', list: { kind: 'ul', items: [{ runs: wikiTextInline(line), sub: [] }] } }]
  const one = (line: string): string => [...questGuideChecklist(blocks(line), nodes).values()].map((t) => `${t.rule}:${t.keys.join(',')}`).join('') || '-'
  assert.equal(one("Obtain [[Rune of Bleve]] from [[Derasinal]] by giving [[Jualicn's Token]]"), 'item:a')
  assert.equal(one('Kill [[Undertow]] in Kedge Keep'), 'kill:k1')
  assert.equal(one('Kill a shark in Kedge Keep'), '-')
  assert.equal(one('Give [[Inte Akera]] the Soulfire'), '-')
  assert.equal(one('Get [[Heretics]] faction Warmly or higher'), 'faction:g')
  // the faction named without its standing, or the standing without "faction": nothing
  assert.equal(one('Heretics faction helps here'), '-')
  assert.equal(one('Be Warmly with the Heretics'), '-')
  // a line that only mentions an item, with no getting verb: nothing
  assert.equal(one('Right-click the [[Rune of Bleve]] to read it'), '-')
  assert.equal(guideWords('Magi`kot’s  Folly!'), "magi'kot's folly")
})

test("a tie is done only when every step it stands for is finished, as the graph reads it (done, held, met)", () => {
  const tie = questGuideTie(wikiTextInline('Get the [[A]] and the [[B]]'), {
    byLine: new Map(),
    byItem: new Map([
      ['a', ['ka']],
      ['b', ['kb']]
    ]),
    kills: [],
    gives: [],
    gates: []
  })
  assert.deepEqual(tie, { keys: ['ka', 'kb'], rule: 'item' })
  if (tie === undefined) return
  assert.equal(questGuideTieDone(tie, new Map([['ka', { state: 'done' }], ['kb', { state: 'held' }]])), true)
  assert.equal(questGuideTieDone(tie, new Map([['ka', { state: 'met' }], ['kb', { state: 'ready' }]])), false)
  assert.equal(questGuideTieDone(tie, new Map([['ka', { state: 'done' }]])), false)
})

test('the Monk epic (owner 2026-12-08, "conform to the formats of the mage one"): its "Short Walkthrough/Checklist" is the checklist, read through its group headings', () => {
  // The grouping's counts on the page frozen 2026-12-14 (tests/fixtures/wiki/quests, rev 204227): 26 steps, and
  // without the group reading the nine labels and the either/or line would be rows of their own (36).
  const frozen = readFileSync(join(ROOT, 'tests/fixtures/wiki/quests/page-15741.wikitext'), 'utf8')
  assert.equal(questGuideMatchRate(questGuideBlocks(frozen), []).lines, 26)
  assert.equal(questGuideMatchRate(wikiTextHinted(wikiTextBlocks(frozen, QUEST_GUIDE_OPTIONS)), []).lines, 36)
})

test('every checklist step is a row with a ring, a lead-in ending in ":" is not (The Torrid Corruptor)', () => {
  const rows = [...questGuideCheckRows(TORRID.blocks)].map((it) => runsText(it.runs))
  assert.equal(rows.length, checklistLines(TORRID.blocks).length - 1)
  assert.ok(!rows.includes('Suggested tasks to complete first:'))
})
