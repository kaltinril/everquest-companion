// ONE WAY TO AN ITEM (owner 2026-12-16, the Monk Epic Quest: "we need to have optional questlines to get an item be not
// shown unless someone wants to do optional questlines"; "we just wasted time questing for the robe of the lost circle,
// only to find out, it's optional and we could have just killed some dude for it"; "unless it has a huge faction hit").
// questOtherWays.ts picks, questOptionalSteps.ts leaves out what the page calls optional, questGraphTrim.ts cuts. The
// behaviour on two small quests written here, of the shapes the owner met it on; the shipped pack for the rules.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import questDetailsJson from '../src/renderer/src/data/eqlegends/questDetails.json'
import questItemsJson from '../src/renderer/src/data/eqlegends/questItems.json'
import questNpcsJson from '../src/renderer/src/data/eqlegends/questNpcs.json'
import questsJson from '../src/renderer/src/data/eqlegends/quests.json'
import { buildQuestGraph, must } from '../src/shared/quests/questGraph'
import { questCountKey } from '../src/shared/quests/questEvidence'
import { questStepCount, questOldSteps } from '../src/shared/quests/questGraphView'
import type { QuestGraph, QuestGraphNode } from '../src/shared/quests/questGraphTypes'
import { layoutQuestGraph, questWayRoom, WAY_CHIP, WAY_LINE } from '../src/shared/quests/questLayout'
import { itemNeedOf } from '../src/shared/quests/questEpicKeep'
import { questItemWarning, questPlanItemKeys, questPlanItemNeeds, questPlanSellNeeds } from '../src/shared/quests/questLootWarn'
import { questNextSteps } from '../src/shared/quests/questNext'
import { questPageOptional } from '../src/shared/quests/questOptionalSteps'
import { questOverlayRows } from '../src/shared/quests/questOverlay'
import { questOptionalWords, questStepOrWay, questTakeWay, questWayBoxSplit, questWayLines } from '../src/shared/quests/questOtherWays'
import { hydrateQuestPack } from '../src/shared/quests/questPackCodec'
import { questItemsNeeded, questStillToGet } from '../src/shared/quests/questPlan'
import { decodeTickKey, encodeTickKey } from '../src/shared/quests/questProgressKeys'
import { setTicks } from '../src/shared/quests/questProgressStore'
import { questWithShortcuts } from '../src/shared/quests/questShortcut'
import { EMPTY_QUEST_EVIDENCE, EMPTY_QUEST_PROGRESS, type QuestDetailIndex, type QuestEvidence, type QuestItemIndex } from '../src/shared/quests/types'
import type { QuestEntry } from '../src/shared/types'
import { detailWith, entry, step } from './questsGraphFixtures.mts'

const PACK = hydrateQuestPack({ details: questDetailsJson as never, items: questItemsJson as never, npcs: questNpcsJson as never, quests: questsJson.quests })
const CAT = new Map<string, QuestEntry>(questsJson.quests.map((q) => [q.page, q as QuestEntry]))

// A robe two monks drop, OR a sub-quest makes: a quest of its own first (the band), a kill, a hand-in, a combine. Then a
// head an optional step shows around on its way to the last hand-in.
const FIST = 'Fist Quest'
const BANDS = 'Band Quest'
const OR = 'Kill Brother Zeph or Brother Qwin and loot Lost Robe OR perform the following sub-quest'
const ROBE = 'i:lost robe'
const LONG = [`q:${BANDS}`, 'i:the idol', 'i:needle', ROBE]
const fistSteps = [
  step({ id: 'band', part: OR, kind: 'get', text: 'Obtain Purple Band via quests.', needs: [{ item: 'Purple Band' }] }),
  step({ id: 'idol', part: OR, kind: 'kill', text: 'Kill Raster and loot The Idol', npc: 'Raster', zone: 'Old Guk', receives: ['The Idol'] }),
  step({ id: 'needle', part: OR, kind: 'give', text: 'Turn in Purple Band to Tog for Needle', npc: 'Tog', gives: [{ item: 'Purple Band' }], receives: ['Needle'] }),
  step({ id: 'robe', part: OR, kind: 'craft', text: 'Combine Needle and The Idol to make Lost Robe', needs: [{ item: 'Needle' }, { item: 'The Idol' }], receives: ['Lost Robe'] }),
  step({ id: 'drape', part: 'End', kind: 'give', text: 'Turn in Lost Robe to Balt for Fist Drape', npc: 'Balt', gives: [{ item: 'Lost Robe' }], receives: ['Fist Drape'] }),
  step({ id: 'head', part: 'End', kind: 'kill', text: 'Kill Trunt and loot his Head of Trunt', npc: 'Trunt', receives: ['Head of Trunt'] }),
  step({ id: 'deep', part: 'End', kind: 'give', text: 'OPTIONAL: show the Head of Trunt to Deep, who gives it back', npc: 'Deep', optional: true, gives: [{ item: 'Head of Trunt' }] }),
  step({ id: 'final', part: 'End', kind: 'give', text: 'Turn in Fist Drape and Head of Trunt to Kai', npc: 'Kai', gives: [{ item: 'Fist Drape' }, { item: 'Head of Trunt' }], receives: ['Great Fists'] })
]
const bandSteps = [step({ id: 'scalps', kind: 'give', text: 'Give 4 scalps to Phin', npc: 'Phin', gives: [{ item: 'Scalp', count: 4 }], receives: ['Purple Band'] })]

// A blade its owner drops, or trades for three things
const SWORD = 'Sword Quest'
const TRADE = ['i:keg', 'i:block', 'i:rebreather']
const swordSteps = [
  step({ id: 'kill', part: 'Blade', kind: 'kill', text: 'Kill Denk and loot Old Blade', npc: 'Denk', zone: 'Ocean of Tears', receives: ['Old Blade'] }),
  step({ id: 'trade', part: 'Blade', kind: 'give', text: 'Or give a Keg, a Block and two Rebreathers to Denk', npc: 'Denk', optional: true, gives: [{ item: 'Keg' }, { item: 'Block' }, { item: 'Rebreather', count: 2 }], receives: ['Old Blade'] }),
  step({ id: 'end', part: 'End', kind: 'give', text: 'Give Old Blade to Wen', npc: 'Wen', gives: [{ item: 'Old Blade' }], receives: ['War Blade'] })
]
const SMALL = new Map<string, QuestEntry>([
  [FIST, entry(FIST, { giver: 'Kai', rewards: [{ name: 'Great Fists' }] })],
  [BANDS, entry(BANDS, { giver: 'Phin', rewards: [{ name: 'Purple Band' }] })],
  [SWORD, entry(SWORD, { giver: 'Wen', rewards: [{ name: 'War Blade' }] })]
])
const SMALL_ITEMS: QuestItemIndex = {
  'Purple Band': { sources: [{ kind: 'questReward', from: BANDS }] },
  'Lost Robe': { sources: [{ kind: 'dropped', from: 'Brother Zeph' }, { kind: 'dropped', from: 'Brother Qwin' }] }
}
const SMALL_DETAILS: QuestDetailIndex = { [FIST]: detailWith(fistSteps, { prereqQuests: [BANDS] }), [BANDS]: detailWith(bandSteps), [SWORD]: detailWith(swordSteps) }

interface Ask {
  ticks?: Record<string, boolean>
  held?: Record<string, number>
  plan?: string[]
  optional?: boolean
  ignored?: ReadonlySet<string>
}
/** The same of the small quests. */
const small = (pages: readonly string[], x: Ask = {}): QuestGraph =>
  buildQuestGraph({
    quests: pages.map((p) => must(SMALL, p)),
    catalog: (p) => SMALL.get(p),
    details: SMALL_DETAILS,
    items: SMALL_ITEMS,
    npcs: {},
    inPlan: new Set(pages.length > 1 ? pages : []),
    progress: { ...EMPTY_QUEST_PROGRESS, ticks: x.ticks ?? {}, plan: pages.length > 1 ? [...pages] : [] },
    evidence: { ...EMPTY_QUEST_EVIDENCE, held: x.held ?? {} },
    options: { countKey: questCountKey, optionalSteps: x.optional === true }
  })
/** A quest page of the shipped pack, or with `plan` the plan's one graph. */
const graph = (pages: readonly string[], x: Ask = {}): QuestGraph =>
  buildQuestGraph({
    quests: pages.map((p) => must(CAT, p)),
    catalog: (p) => CAT.get(p),
    details: PACK.details,
    items: PACK.items,
    npcs: PACK.npcs,
    inPlan: new Set(pages.length > 1 ? pages : []),
    progress: { ...EMPTY_QUEST_PROGRESS, ticks: x.ticks ?? {}, plan: x.plan ?? (pages.length > 1 ? [...pages] : []) },
    evidence: { ...EMPTY_QUEST_EVIDENCE, held: x.held ?? {} },
    ignored: x.ignored,
    options: { countKey: questCountKey, optionalSteps: x.optional === true }
  })

const kill = (g: QuestGraph): QuestGraphNode => {
  const n = g.nodes.find((x) => x.shortcut === true)
  assert.ok(n, 'the kill is drawn')
  return n
}
const waysOn = (g: QuestGraph, item: string): QuestGraphNode => {
  const n = g.nodes.find((x) => x.ways?.item === item)
  assert.ok(n, `no step with another way to ${item}`)
  return n
}
const waysOnNone = (g: QuestGraph): boolean => g.nodes.every((n) => n.ways === undefined)
/** The ticks after the press on the box's first other way. */
const pressed = (g: QuestGraph, at: QuestGraphNode, ticks: Record<string, boolean> = {}): Record<string, boolean> => {
  let s = { ...EMPTY_QUEST_PROGRESS, ticks }
  questTakeWay(must(g.byKey, at.key).ways?.others[0] ?? assert.fail('no other way'), (keys, value) => { s = setTicks(s, keys, value) })
  return s.ticks
}

test('a kill that gives the item stands alone for it: no step, count or table asks for the long way, and the box says what it replaces', () => {
  const g = small([FIST])
  const k = kill(g)
  assert.deepEqual([k.need, k.optional], [1, undefined], 'one robe, and a step to do')
  for (const gone of LONG) assert.equal(g.byKey.has(gone), false, gone)
  const [replaces, unknown, other] = questWayLines(k)
  assert.deepEqual([replaces.text, unknown.text, other.text], [`Replaces ${String(LONG.length)} quest steps`, 'Faction hit unknown, /con first', 'Show alternative option'])
  assert.match(other.tip ?? '', /^Alternative: .*Lost Robe \(4 steps\)/, 'the hover names the long way')
  assert.equal(questStepCount(g).total, g.nodes.length)
  const rows = [...questItemsNeeded(g, [], SMALL_ITEMS), ...questStillToGet(g, [], SMALL_ITEMS)].map((r) => r.item)
  assert.ok(rows.includes('Lost Robe') && !rows.some((i) => ['Purple Band', 'The Idol', 'Needle'].includes(i)), rows.join(', '))
  // Next and the overlay name both monks, and warn of the faction
  const tile = questNextSteps(g, { items: SMALL_ITEMS, npcs: {} }, 5).find((t) => t.key === k.key)
  assert.deepEqual(tile?.whom, ['Brother Zeph', 'Brother Qwin'])
  assert.match(tile.way ?? '', /faction hit unknown/)
  const row = questOverlayRows({ graph: g, standings: {}, ticks: {}, full: false, loading: false, npcs: {}, recent: [], items: SMALL_ITEMS }).find((r) => r.key === k.key)
  assert.match(row?.verb ?? '', /Brother Zeph or Brother Qwin/)
  assert.match(row?.warns?.join() ?? '', /Faction hit unknown/)
})

test('a press shows the quest instead, the same press on its box goes back, and a pick is kept by page id', () => {
  const g = small([FIST])
  const ticks = pressed(g, kill(g))
  const quest = small([FIST], { ticks })
  const robe = must(quest.byKey, ROBE)
  assert.ok(LONG.every((k) => quest.byKey.has(k)) && !quest.nodes.some((n) => n.shortcut === true))
  // the way back is the same control; the kill's loss is in its hover
  const [back] = questWayLines(robe)
  assert.equal(back.text, 'Show alternative option')
  assert.match(back.tip ?? '', /kill Brother Zeph or Brother Qwin\n\s+Faction hit unknown/)
  assert.deepEqual([questStepOrWay(quest, kill(g).key)?.key, questStepOrWay(g, ROBE)?.key], [ROBE, kill(g).key], 'the open panel follows the swap')
  assert.ok(kill(small([FIST], { ticks: pressed(quest, robe, ticks) })))
  assert.deepEqual(questOldSteps({ ...EMPTY_QUEST_PROGRESS, ticks }, quest, [FIST]), [], 'a pick is no old step')
  const ids = new Map([[FIST, 15741]])
  for (const key of [...Object.keys(ticks), `${FIST}|w:${kill(g).key}`]) {
    const stored = encodeTickKey(key, ids)
    assert.ok(!stored.includes(FIST), stored)
    assert.equal(decodeTickKey(stored, new Map([[15741, FIST]])), key)
  }
})

test('progress on the quest is said on the kill, never switched to; a robe made is a robe had; ticks off the graph are kept', () => {
  const ticks = { [`${FIST}|i:needle`]: true }
  const g = small([FIST], { ticks, held: { 'the idol': 1 } })
  const [way] = kill(g).ways?.others ?? []
  assert.match(way.words, /\(3 of 4 steps done\)$/, 'the needle, the band it covers, the idol')
  assert.deepEqual(questOldSteps({ ...EMPTY_QUEST_PROGRESS, ticks }, g, [FIST]), [], 'a tick on the way not shown is no old step')
  assert.equal(must(small([FIST], { ticks: { [`${FIST}|${ROBE}`]: true } }).byKey, ROBE).state, 'done')
  const held = small([FIST], { held: { 'lost robe': 1 } })
  assert.equal(kill(held).state, 'held')
  assert.deepEqual(questWayLines(kill(held)), [], 'held, Hide complete on: no choice left to offer')
  assert.ok(held.full?.nodes.filter((n) => LONG.includes(n.key)).every((n) => n.state === 'held' || n.state === 'done'), 'both ways read done')
})

test('SAFETY: an item held for the way not shown is never one to sell; nothing is asked for that way either', () => {
  const g = small([FIST], { held: { 'the idol': 1 } })
  const asks = questPlanItemNeeds(g, [FIST], SMALL_ITEMS, questCountKey)
  const sell = questPlanSellNeeds(g, [FIST], SMALL_ITEMS, questCountKey)
  assert.equal(asks.has('the idol'), false)
  assert.equal(itemNeedOf('The Idol', asks, new Map(), { held: {} }), undefined, 'no Keep line for it')
  for (const item of ['The Idol', 'Purple Band', 'Needle', 'Lost Robe', 'Fist Drape', 'Head of Trunt']) {
    assert.ok(questPlanItemKeys(g, [FIST], SMALL_ITEMS, questCountKey).has(questCountKey(item)), `the watcher looks at ${item}`)
    const need = itemNeedOf(item, sell, new Map(), { held: { [questCountKey(item)]: 1 } })
    assert.match(questItemWarning({ kind: 'offered', item, merchant: 'Klok' }, need)?.text ?? '', new RegExp(`^${item} is needed for ${FIST}`))
  }
})

test('SAFETY, every quest: no item its steps hand over or combine is one to sell while the quest is planned, but its own reward', () => {
  const lost: string[] = []
  for (const page of CAT.keys()) {
    const g = graph([page])
    const keys = questPlanItemKeys(g, [page], PACK.items, questCountKey)
    const sell = questPlanSellNeeds(g, [page], PACK.items, questCountKey)
    const rewards = new Set([...(must(CAT, page).rewards ?? []).map((x) => x.name), ...(g.questFinals[page] ?? [])].map(questCountKey))
    for (const s of PACK.details[page]?.steps ?? []) {
      const takes = [...(s.gives ?? []), ...(s.needs ?? [])].map((g) => questCountKey(g.item))
      lost.push(...takes.filter((k) => !rewards.has(k) && (!keys.has(k) || !sell.has(k))).map((k) => `${page}: ${k} (${s.text.slice(0, 60)})`))
    }
  }
  assert.deepEqual(lost, [])
})

test('the plan: a quest that only serves the way not shown stays, saying what it is optional for and why', () => {
  const plan = small([FIST, BANDS])
  const why = { page: FIST, instead: 'kill Brother Zeph or Brother Qwin' }
  assert.deepEqual(plan.optionalQuests, { [BANDS]: why })
  assert.deepEqual(must(plan.byKey, `r:${BANDS}`).optionalFor, why)
  assert.equal(questOptionalWords(why), `Optional for ${FIST}: kill Brother Zeph or Brother Qwin instead`)
  // picked on the quest page, the plan and its overlay follow
  const page = small([FIST])
  const picked = small([FIST, BANDS], { ticks: pressed(page, kill(page)) })
  assert.equal(picked.optionalQuests, undefined)
  assert.ok(!picked.nodes.some((n) => n.shortcut === true))
})

test('the page\'s own warning of a severe faction hit counts as a huge loss where the wiki has no figure', () => {
  const fish = waysOn(graph(["Frostbite's Fish"]), 'Koalindl Fish')
  assert.notEqual(fish.kind, 'kill', 'the way with no loss shows first')
  assert.ok(fish.ways?.others.some((o) => o.loss === 'severe faction hit, the page says'), JSON.stringify(fish.ways?.others.map((o) => o.loss)))
})

test('a huge faction loss puts the quest first; don\'t care lifts it; a faction the plan needs counts at any loss', () => {
  const staff = 'Bonethunder Staff Quest'
  const list = (x: Ask = {}): QuestGraphNode => waysOn(graph([staff], x), 'Bayle List II')
  assert.deepEqual([list().kind, questWayLines(list()).map((l) => [l.text, l.tip])], ['hand', [['Show alternative option', 'Alternative: kill Mammoth in Surefall Glade\n    Lowers Surefall Protected Animals by 300\nClick to show that way; this step then offers this way back.']]])
  const ignored = new Set(['surefall protected animals'])
  assert.equal(list({ ignored }).kind, 'kill', 'the other losses are 60')
  // Milea costs the Guards of Qeynos 30: no huge loss, so the kill shows until a planned quest needs
  // one she lowers (Zimel's Blades: Knights of Truth)
  const sisters = 'The Clothspinner Sisters (evil)'
  assert.equal(waysOn(graph([sisters]), 'Monogrammed Cloth').kind, 'kill')
  const cloth = waysOn(graph([sisters], { plan: ["Zimel's Blades (SoulFire)"] }), 'Monogrammed Cloth')
  assert.deepEqual([cloth.kind, cloth.ways?.others[0].loss], ['item', 'lowers Knights of Truth by 30, a faction you need'])
})

test('a drop the page says may not drop is the alternative to a sure way; the mob killed for another item stays', () => {
  // owner 2026-12-22, Malkil on the Rogue Epic: Jagged Diamond Dagger and Cazic Quill are not guaranteed drops, "and thus
  // should be the alternative option to collecting the weapons" (the robes, for the quill)
  const QUILL = 'Quill Quest'
  const quillSteps = (kill: string) => [
    step({ id: 'general', kind: 'kill', text: 'Kill General Vee and loot the Pouch', npc: 'General Vee', receives: ['Pouch'] }),
    step({ id: 'quill', kind: 'kill', text: kill, npc: 'General Vee', receives: ['Quill'] }),
    step({ id: 'robes', kind: 'give', text: 'Or give a Robe to Vil for the Quill', npc: 'Vil', gives: [{ item: 'Robe' }], receives: ['Quill'] }),
    step({ id: 'end', kind: 'give', text: 'Give the Pouch and Quill to Stan', npc: 'Stan', gives: [{ item: 'Pouch' }, { item: 'Quill' }], receives: ['Dirk'] })
  ]
  const q = entry(QUILL, { giver: 'Stan', rewards: [{ name: 'Dirk' }] })
  const at = (kill: string, ticks: Record<string, boolean> = {}): QuestGraph =>
    buildQuestGraph({ quests: [q], catalog: () => undefined, details: { [QUILL]: detailWith(quillSteps(kill)) }, items: {}, npcs: {}, progress: { ...EMPTY_QUEST_PROGRESS, ticks }, evidence: EMPTY_QUEST_EVIDENCE, options: { countKey: questCountKey } })
  const MAYBE = 'Loot the Quill from General Vee if it drops'
  const g = at(MAYBE)
  const quill = waysOn(g, 'Quill')
  assert.deepEqual([quill.kind, quill.npc], ['hand', 'Vil'])
  assert.match(quill.ways?.others[0]?.words ?? '', /kill General Vee/)
  assert.ok(g.nodes.some((n) => n.npc === 'General Vee' && n.item === 'Pouch'), 'the pouch is still his')
  const took = at(MAYBE, pressed(g, quill))
  assert.ok(took.nodes.some((n) => n.npc === 'General Vee' && n.item === 'Quill') && !took.byKey.has(quill.key))
  assert.equal(waysOn(at('Loot the Quill from General Vee'), 'Quill').kind, 'kill', 'a sure drop is the first way')
})

const blade = (g: QuestGraph): QuestGraphNode => waysOn(g, 'Old Blade')

test('a way of steps is named by its hand-in, and a done step keeps its other way while finished steps are shown', () => {
  // owner 2026-12-18, the Warrior Epic done, Hide complete off: "why does the app not show an option to see or use the
  // optional quest steps in the graph mode for the rebreather?"; "right but i have completed steps enabled"
  const [way] = blade(small([SWORD])).ways?.others ?? []
  assert.equal(way.words, 'Alternative: give Keg + Block + Rebreather ×2 to Denk (4 steps)')
  const done = small([SWORD], { held: { 'old blade': 1 } })
  const k = blade(done)
  assert.equal(k.state, 'held')
  assert.deepEqual(questWayLines(k), [], 'Hide complete on: the 2026-12-16 ruling stands')
  const lines = questWayLines(k, true)
  assert.equal(lines.at(-1)?.text, 'Show alternative option')
  assert.match(lines.at(-1)?.tip ?? '', /4 of 4 steps done/, 'the blade had, both ways read done')
  const tall = (waysOnDone: boolean): number => must(layoutQuestGraph(done, { availWidth: 1270, waysOnDone }).byKey, k.key).h
  assert.equal(tall(true) - tall(false), 2 * WAY_LINE + WAY_CHIP, 'the box makes room for the lines it draws, and its blue chip under it')
  // the press swaps the ways: the hand-in and its three items are drawn, and it offers the kill back the same way
  const swapped = small([SWORD], { ticks: pressed(done, k), held: { 'old blade': 1 } })
  assert.ok(TRADE.every((x) => swapped.byKey.has(x)))
  assert.deepEqual(questWayLines(must(swapped.byKey, way.key), true).map((l) => l.other?.key), [k.key])
})

test('the other way is a blue chip under its graph box; "Optional steps" draws both ways', () => {
  // owner 2026-12-18: "i should have a blue option below it, saying alternative or something"; "maybe i want to do all the
  // old way"; "to me both are 'optional' you're splitting hairs about what optional means"
  const g = small([SWORD])
  const k = blade(g)
  const lines = questWayLines(k)
  const { inside, below } = questWayBoxSplit(lines)
  assert.deepEqual([inside.length, below.map((l) => l.kind)], [2, ['other']])
  assert.deepEqual(questWayRoom(lines), { inside: 2 * WAY_LINE, below: WAY_CHIP })
  // the chip in the steps bar counts the hidden way's four steps; on, they are drawn beside the kill, done or not
  assert.equal(g.optionalSteps, 4)
  for (const held of [{}, { 'old blade': 1 }]) {
    const on = small([SWORD], { optional: true, held })
    assert.equal(on.optionalSteps, 4)
    assert.deepEqual([k.key, k.ways?.others[0]?.key ?? '', ...TRADE].filter((key) => !on.byKey.has(key)), [])
    assert.equal(on.nodes.length, g.nodes.length + 4)
    assert.equal(waysOnNone(on), true, 'both drawn: no box offers the other')
  }
})

test('the steps a page calls optional wait behind the switch; what passes through one is taken from the step before', () => {
  const g = small([FIST])
  const deep = (x: QuestGraph): boolean => x.nodes.some((n) => n.kind === 'hand' && n.npc === 'Deep')
  // the chip counts Deep and the robe's long way: both are "optional" to the player (owner 2026-12-18)
  assert.deepEqual([g.optionalSteps, deep(g)], [1 + LONG.length, false])
  assert.ok(must(g.byKey, `r:${FIST}`).kids.includes('i:head of trunt'), "the last hand-in takes the Head from Trunt's kill")
  const on = small([FIST], { optional: true })
  assert.deepEqual([on.optionalSteps, deep(on), on.nodes.length, kill(on).ways], [g.optionalSteps, true, g.nodes.length + (g.optionalSteps ?? 0), undefined], 'on: both ways drawn, no chip offers one')
  // a required hand-in takes the pouch the optional talk gives: it stays. A condition is no plain "optional".
  assert.deepEqual(
    [['[OPTIONAL if using Ornate Velium Pendant', undefined], ['Hail Kihun Solstin', undefined], ['Optional ending: kill the prisoner', undefined], ['(optional) Hail Kazen', undefined], ['Find Rykas', 'The Beginning (Optional)']].map(([text, part]) => questPageOptional({ id: '', text: text ?? '', part, optional: true })),
    [false, false, false, true, true]
  )
})

/** A step of the quest is off only by its page's own word, or on a way a box names (a line that only serves one, too). */
function allowed(g: QuestGraph, page: string, n: QuestGraphNode): boolean {
  const s = PACK.details[page]?.steps?.find((x) => x.id === n.step?.id)
  if (s === undefined || questPageOptional(s) || (n.optional === true && n.item === undefined)) return true
  const ways = new Set(g.nodes.flatMap((x) => x.ways?.others.map((o) => o.key) ?? []))
  const seen = new Set<string>()
  const up = (key: string): boolean => {
    if (ways.has(key)) return true
    if (seen.has(key)) return false
    seen.add(key)
    return g.full?.byKey.get(key)?.parents.some(up) === true
  }
  return up(n.key)
}

test('the real files: nothing goes but a way the box offers back and what its page calls optional', () => {
  const said: string[] = []
  for (const page of CAT.keys()) {
    const g = graph([page])
    if (g.full === undefined) continue
    const all = graph([page], { optional: true })
    const offered = g.nodes.some((n) => (n.ways?.others.length ?? 0) > 0)
    const gone = g.full.nodes.filter((n) => !g.byKey.has(n.key))
    said.push(`${page}: ${String(gone.length)}`)
    assert.ok(offered || (g.optionalSteps ?? 0) > 0, `${page}: a control brings it back`)
    if (!offered) assert.equal(all.nodes.length, g.full.nodes.length, `${page}: the switch shows every step`)
    for (const r of Object.values(g.questRootKeys).flat()) assert.ok(g.byKey.has(r), `${page}: its last step`)
    const named = g.nodes.flatMap((n) => [...n.kids, ...n.parents])
    assert.deepEqual(named.filter((k) => !g.byKey.has(k)), [], `${page}: no step names one that went`)
    for (const n of gone) assert.ok(allowed(g, page, n), `${page}: "${n.text ?? n.key}" is gone with no word for it`)
  }
  console.log(`${String(said.length)} quests: ${said.join('; ')}`)
  assert.ok(said.length > 0)
})

test('a box with ways is taller by a line each, over nothing, its lines still level with its neighbours', () => {
  const g = small([FIST])
  for (const grouped of [false, true]) {
    const lay = layoutQuestGraph(g, { grouped, availWidth: 1270 })
    const k = must(lay.byKey, kill(g).key)
    const plain = must(lay.byKey, 'i:head of trunt')
    assert.deepEqual([k.h - plain.h, k.mid], [2 * WAY_LINE + WAY_CHIP, plain.h / 2])
    const over = lay.nodes.flatMap((a) => lay.nodes.filter((b) => a.key < b.key && a.x + a.w > b.x && b.x + b.w > a.x && a.y + a.h > b.y && b.y + b.h > a.y).map((b) => `${a.key} over ${b.key}`))
    assert.deepEqual(over, [])
    const e = lay.edges.find((x) => x.from === k.key)
    assert.equal(e?.y1, k.y + plain.h / 2)
  }
})

test('one of a run of kills: one is drawn under the talk it brings, any of them fills it, none is optional', () => {
  // owner 2026-12-16, the Shaman Epic's lesser spirit, one of its four mobs dead at his feet: "why isn't this in the quest steps"
  const MOBS = ['Capt Sure', 'Blind Bo', 'Peg Leg']
  const SPIRIT = 'Spirit Quest'
  const steps = [
    ...MOBS.map((npc) => step({ id: npc, kind: 'kill', text: `Kill ${npc}`, npc })),
    step({ id: 'talk', kind: 'talk', text: 'Talk to a lesser spirit after killing one of these', npc: 'a lesser spirit', receives: ['Tiny Gem'] }),
    step({ id: 'end', kind: 'give', text: 'Give the Tiny Gem to Bondl', npc: 'Bondl', gives: [{ item: 'Tiny Gem' }], receives: ['Spear'] })
  ]
  const q = entry(SPIRIT, { giver: 'Bondl', rewards: [{ name: 'Spear' }] })
  const at = (x: Partial<QuestEvidence> = {}, ticks: Record<string, boolean> = {}): QuestGraph =>
    buildQuestGraph({ quests: [q], catalog: () => undefined, details: { [SPIRIT]: detailWith(steps) }, items: {}, npcs: {}, evidence: { ...EMPTY_QUEST_EVIDENCE, ...x }, progress: { ...EMPTY_QUEST_PROGRESS, ticks }, options: { countKey: questCountKey } })
  const talk = (g: QuestGraph): QuestGraphNode => g.nodes.find((n) => n.npc === 'a lesser spirit') ?? assert.fail('the talk')
  const kills = (g: QuestGraph): QuestGraphNode[] => talk(g).kids.flatMap((k) => g.byKey.get(k) ?? [])
  assert.deepEqual(kills(at()).map((n) => [n.npc, n.optional]), [[MOBS[0], undefined]], "the page's first")
  // several ways: one control, each press the next way in the page's order, round to the first
  assert.equal(questWayLines(kills(at())[0]).find((l) => l.kind === 'other')?.text, 'Show alternative options (2)')
  const round: (string | undefined)[] = []
  let ticks: Record<string, boolean> = {}
  for (let i = 0; i <= MOBS.length; i++) {
    const g = at({}, ticks)
    round.push(kills(g)[0].npc)
    ticks = pressed(g, kills(g)[0], ticks)
  }
  assert.deepEqual(round, [...MOBS, MOBS[0]])
  const killed = at({ kills: { 'blind bo': { ts: 5, npc: 'Blind Bo', pet: false } } })
  assert.deepEqual([kills(killed).map((n) => [n.npc, n.state]), talk(killed).state], [[['Blind Bo', 'done']], 'ready'], 'the one in the log')
})

test('a mark whose line lost the page\'s word: only where the page was read', () => {
  const sword = graph(['The Sword of Nobility'])
  assert.ok((sword.optionalSteps ?? 0) > 0, 'the notes, and the way to the docks between them')
  assert.ok(sword.nodes.some((n) => n.item === "Nobleman's Bag"), 'the bag is needed, whatever its mark')
  assert.equal(graph(['Terrorantula Quest']).optionalSteps, undefined)
})

test("the heading's kill written out as a step of its own part is the shortcut, never a second way beside it", () => {
  // 2026-12-18, the AI review of the Monk Epic wrote the heading's line as the part's first step: the robe was then asked
  // for twice (Brother Balatin, "Robe of the Lost Circle ×2") and the kill no longer stood alone
  const part = 'Kill Brother Zephyl or Brother Qwinn and loot Robe of the Lost Circle OR perform the following sub-quest'
  const steps = [
    { id: 'k', order: 0, part, kind: 'kill' as const, npc: 'Brother Zephyl', receives: ['Robe of the Lost Circle'], text: 'Kill Brother Zephyl and loot Robe of the Lost Circle' },
    { id: 'a', order: 1, part, kind: 'get' as const, needs: [{ item: 'Purple Headband' }], text: 'Obtain Purple Headband via quests.' },
    { id: 'b', order: 2, part, kind: 'craft' as const, needs: [{ item: 'Shadow Silk' }], receives: ['Robe of the Lost Circle'], text: 'Combine ... to make Robe of the Lost Circle' },
    { id: 'c', order: 3, part: 'Next', kind: 'give' as const, npc: 'Brother Balatin', gives: [{ item: 'Robe of the Lost Circle' }], text: 'Turn in the robe' }
  ]
  const out = questWithShortcuts(steps)
  assert.deepEqual(out.map((x) => x.id), ['a', 'b', 'a~or', 'c'], 'the written kill gives way; the shortcut keeps the id it had without it')
  assert.deepEqual([out[2].kind, out[2].npc, out[2].optional, out[2].receives], ['kill', 'Brother Zephyl', true, ['Robe of the Lost Circle']])
  // a kill of another mob, or of another item, in that part is a step of its own
  const other = [{ ...steps[0], npc: 'Brother Balatin' }, ...steps.slice(1)]
  assert.deepEqual(questWithShortcuts(other).map((x) => x.id), ['k', 'a', 'b', 'k~or', 'c'])
  // no other step of the part makes the item: the written kill is the only way, and stays
  assert.ok(questWithShortcuts([steps[0], steps[1], steps[3]]).some((x) => x.id === 'k'))
})
