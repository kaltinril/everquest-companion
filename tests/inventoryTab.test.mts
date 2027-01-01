// The Inventory tab (fork #34, 2026-12-16): what main says an item is for, off the shipped data; the one row
// per name and place; the buttons' counts; the keep and junk marks; the columns. No window.
// Run: `node --import tsx --test tests/inventoryTab.test.mts`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseInventoryDump } from '../src/main/outputs/inventoryParse'
import { itemRowFacts } from '../src/main/itemRowFacts'
import { isNamedMob } from '../src/shared/cleanup/itemFacts'
import { carryAll, type CarryRow } from '../src/shared/carryAll'
import { noteSaysSomething, usesOf, type ItemRowFacts, type UseContext } from '../src/shared/itemUse'
import type { EpicOwnersIndex } from '../src/shared/quests/questEpicKeep'
import {
  cellText,
  DEFAULT_HELD_COLUMNS,
  filterHeld,
  heldItems,
  heldSortValue,
  judge,
  namesToAsk,
  noPlanNeeds,
  pageName,
  readHeldColumns,
  SOCKET_LANE,
  cellTitle,
  type JudgedItem,
  type PlanReads
} from '../src/renderer/src/features/inventory/heldItems'
import { heldMarkOf, NO_MARKS, pressHeldMark, readHeldMarks, type HeldMarks } from '../src/renderer/src/features/inventory/keepMarks'

const NO_EPIC: UseContext = { epic: false, isEpicQuest: () => false }
const facts = (name: string): ItemRowFacts => itemRowFacts([name])[name]!
const uses = (name: string): string[] => usesOf(facts(name), NO_EPIC)

// ---- what an item is for -----------------------------------------------------------------

test('a quest that takes it is a use; a quest that only hands it out, or a zone filed as a quest, is not', () => {
  assert.ok(uses('Bone Chips').includes('quest'))
  assert.ok(uses('Bone Chips').includes('tradeskill'), 'both uses are named, not one of them')
  // A Plane of Sky test's reward: its page links the test with no word on which side it is.
  assert.deepEqual(uses("Ton Po's Shoulder Wraps"), [])
  assert.deepEqual(facts("Ton Po's Shoulder Wraps").rewardOf, ['Monk Test of Tears'])
  // A quest's reward whose page also files "Rathe Mountains" under its quests.
  assert.deepEqual(facts('Soldier’s Brooch of the Stalwart'.replace('’', "'")).quests, [])
  assert.deepEqual(uses('Silken Strands'), ['sky'], 'what a Sky test takes')
})

test('"No known use" needs a page that gives it no job at all', () => {
  // A page that names only where it drops has no known use; the wiki filing it as an ingredient is a job. Built
  // here, not read off a live page: Minotaur Blood was the example until its page took the Ingredient category
  // (delta 2026-12-18), which moved the wiki, not the rule.
  const bare: ItemRowFacts = { page: true, skyQuests: [], quests: [], rewardOf: [], recipes: [], tradeskills: [], flags: [], eras: ['classic'], drops: [{ mob: 'a minotaur elder', zone: 'Lower Guk' }] }
  assert.deepEqual(usesOf(bare, NO_EPIC), ['none'])
  assert.deepEqual(usesOf({ ...bare, ingredient: true }, NO_EPIC), ['tradeskill'], 'filed as an ingredient is a job')
  assert.deepEqual(uses('Size 5 Gizmo'), ['none'], 'its note says "No known use."')
  // Every one of these has a page with no quest, recipe or slot, and a use all the same.
  const jobs: Record<string, string> = {
    'Potion of Invisibility': 'Effect: Invisibility',
    'Spacious Rucksack': 'Bag',
    'Token of Reincarnation': 'See its wiki note',
    'Key of Torsis': 'See its wiki note',
    'Crown of Rile': 'Gear'
  }
  for (const [name, other] of Object.entries(jobs)) {
    assert.deepEqual(uses(name), [], name)
    assert.equal(facts(name).other?.startsWith(other), true, `${name}: ${String(facts(name).other)}`)
  }
})

test('a material whose own page lists no recipe is found by the recipes that name it', () => {
  const bar = facts('Enchanted Silver Bar')
  assert.ok(bar.recipes.length > 0 && bar.tradeskills.length > 0)
  assert.deepEqual(uses('Enchanted Silver Bar').filter((u) => u === 'none'), [])
})

test('no page reads Not on the wiki; a scroll goes by its spell', () => {
  assert.deepEqual(uses('An Item Nobody Wrote Down'), ['nopage'])
  assert.deepEqual(uses('Spell: Torpor'), [])
  assert.equal(facts('Spell: Torpor').other, 'Spell scroll')
  // The game's scroll has a quote mark its spell's page leaves out (Nature Walkers Behest): the same spell.
  assert.equal(facts('Spell: Nature Walker`s Behest').other, 'Spell scroll')
})

test('a lone dropper is a named mob by the app\'s one named rule, never a common mob written with capitals', () => {
  assert.equal(isNamedMob('A Sarnak legionnaire'), false)
  assert.equal(isNamedMob('A Rabid Wolf'), false)
  assert.equal(isNamedMob('Solusek mage'), false)
  assert.equal(isNamedMob('a large spider'), false)
  assert.equal(isNamedMob('Noble Dojorn'), true)
  // A mob that alone drops an item is named whatever its leading The (owner, 2026-11-28; planner/itemSupply.ts).
  assert.equal(isNamedMob('The Spiroc Lord'), true)
  assert.equal(isNamedMob('The Muglwump'), true)
})

test('the stats are read at the name’s +N, and junk input answers nothing', () => {
  const base = facts('Crown of Rile')
  const up = facts('Crown of Rile +4')
  assert.ok(base.ac !== undefined && up.ac !== undefined && up.ac > base.ac)
  assert.deepEqual(itemRowFacts('Bone Chips'), {})
  assert.deepEqual(itemRowFacts([1, null]), {})
})

test('a note that says there is no use is not one', () => {
  for (const n of ['No known use.', 'Purpose unknown?', 'Has no known purpose other than to sell to vendors.', 'No known classic use.', '', undefined]) assert.equal(noteSaysSomething(n), false, n)
  assert.equal(noteSaysSomething('Unlocks the bar room.'), true)
})

// ---- the list -----------------------------------------------------------------------------

const row = (name: string, lane: string, over: Partial<CarryRow> = {}): CarryRow => ({ name, searchKey: name.toLowerCase(), location: lane, count: 1, lane, line: 1, ...over })

test('one row per name and place: stacks add up, a +N and another place stay apart', () => {
  const held = heldItems([
    row('Bone Chips', 'bank', { count: 20, location: 'Bank1' }),
    row('Bone Chips', 'bags', { count: 20, location: 'General 1-Slot1' }),
    row('Bone Chips', 'bags', { count: 7, location: 'General 2-Slot4' }),
    row('Cloak of Flames', 'bags'),
    row('Cloak of Flames +7', 'worn')
  ])
  assert.deepEqual(held.map((h) => [h.name, h.lane, h.count, h.spots.length]), [['Cloak of Flames +7', 'worn', 1, 1], ['Bone Chips', 'bags', 27, 2], ['Cloak of Flames', 'bags', 1, 1], ['Bone Chips', 'bank', 20, 1]])
  assert.deepEqual(namesToAsk(held), ['Cloak of Flames +7', 'Bone Chips', 'Cloak of Flames'])
})

test('the real export: nothing lost, and no socket row among the loose items', () => {
  const { rows } = carryAll(parseInventoryDump(readFileSync(join(import.meta.dirname, 'fixtures', 'Primitive_freeport-Inventory.txt'), 'utf8')))
  const held = heldItems(rows)
  const total = (list: readonly { count: number }[]): number => list.reduce((n, x) => n + x.count, 0)
  assert.equal(total(held), total(rows))
  const sockets = held.filter((h) => h.lane === SOCKET_LANE)
  assert.ok(sockets.length > 0 && sockets.every((h) => h.hosts.length > 0 && h.gem === 'Exaltation'))
  assert.ok(held.filter((h) => h.gem !== undefined).every((h) => h.lane === SOCKET_LANE || h.lane === 'keyring'))
  assert.equal(pageName('Moonstone Ring (Exaltation)'), 'Moonstone Ring')
  assert.equal(pageName('Red Sr Apprentice Robe*'), 'Red Sr Apprentice Robe')
  assert.equal(pageName('Rubicite Helm (Ornamentation)'), 'Rubicite Helm')
})

const EPICS: EpicOwnersIndex = new Map([['bone chips', [{ page: 'Necromancer Epic Quest', short: 'Necromancer Epic', count: 1 }]]])
const judged = (rows: readonly CarryRow[], marks: HeldMarks = NO_MARKS): JudgedItem[] => {
  const held = heldItems(rows)
  const all = itemRowFacts(namesToAsk(held))
  return held.map((h) => judge(h, all[h.item], EPICS, marks))
}
const LIST = [
  row('Bone Chips', 'bags'),
  row('Minotaur Blood', 'bags'),
  row('Minotaur Blood', 'bank'),
  row('Crown of Rile +4', 'worn'),
  row('Bone Chips (Exaltation)', 'worn', { socketOf: 'Crown of Rile +4' })
]

test('every button’s count is the rows it would list', () => {
  const items = judged(LIST, readHeldMarks(['junk:minotaur blood']))
  const base = { query: '', place: null, use: null }
  const open = filterHeld(items, base)
  assert.equal(open.shown.length, 5)
  for (const p of open.places) assert.equal(filterHeld(items, { ...base, place: p.id }).shown.length, p.count, p.id)
  for (const [use, n] of open.uses) assert.equal(filterHeld(items, { ...base, use }).shown.length, n, use)
  // epic, junk and keep come from this test's own epic list and marks; "No known use" moves with the wiki
  // (Minotaur Blood took the Ingredient category, 2026-12-18), so its count is the rows judged so, read here.
  const noUse = items.filter((i) => i.uses.includes('none')).length
  assert.deepEqual([open.uses.get('epic'), open.uses.get('none') ?? 0, open.uses.get('junk'), open.uses.get('keep')], [1, noUse, 2, 0])
  const junkInBank = filterHeld(items, { query: '', place: 'bank', use: 'junk' })
  assert.deepEqual(junkInBank.shown.map((i) => i.name), ['Minotaur Blood'])
  assert.equal(junkInBank.places.length, open.places.length, 'a place with nothing left keeps its button')
})

test('the search reads the name, the quests and the mobs; an exaltation takes none of the item’s uses', () => {
  const items = judged(LIST)
  const find = (query: string): string[] => filterHeld(items, { query, place: null, use: null }).shown.map((i) => i.name)
  assert.deepEqual(find('phara dar'), ['Crown of Rile +4'], 'a mob that drops it')
  assert.ok(find('necromancer epic').includes('Bone Chips'))
  assert.ok(find('chips bone').length >= 1, 'every word, in any order')
  const gem = items.find((i) => i.gem === 'Exaltation')!
  assert.deepEqual([gem.uses, cellText(gem, 'use'), cellText(gem, 'where')], [[], 'Exaltation', 'In Crown of Rile +4'])
})

test('nothing is judged before main and the epic list have answered', () => {
  const [it] = heldItems([row('Minotaur Blood', 'bags')])
  assert.deepEqual(judge(it!, undefined, EPICS, NO_MARKS).uses, [])
  assert.deepEqual(judge(it!, facts('Minotaur Blood'), new Map(), NO_MARKS).uses, [], 'it may be an epic piece')
})

test('the columns: the default, a stored choice in draw order, numbers sort as numbers', () => {
  assert.deepEqual(DEFAULT_HELD_COLUMNS, ['use', 'where', 'count', 'vendor', 'manual'])
  assert.equal(readHeldColumns(null), null)
  assert.equal(readHeldColumns('{'), null)
  assert.deepEqual(readHeldColumns('["ac","use","gone"]'), ['use', 'ac'])
  const crown = judged(LIST).find((i) => i.name === 'Crown of Rile +4')!
  assert.equal(typeof heldSortValue(crown, 'ac'), 'number')
  assert.equal(cellText(crown, 'slot'), 'Head')
  assert.equal(cellText(crown, 'era'), 'Kunark')
})

// ---- the marks ----------------------------------------------------------------------------

test('Keep is on the item, every +N of it; Junk is on one +N; pressed again each goes', () => {
  const press = (keys: readonly string[], item: string, mark: 'keep' | 'junk'): string[] => pressHeldMark(keys, item, mark)
  const of = (keys: readonly string[], item: string): string | undefined => heldMarkOf(readHeldMarks(keys), item)
  let keys = press([], 'Cloak of Flames +7', 'keep')
  assert.deepEqual(['Cloak of Flames', 'Cloak of Flames +7', 'Cloak of Flames +11', 'Cloak of Frost'].map((n) => of(keys, n)), ['keep', 'keep', 'keep', undefined])
  keys = press(keys, 'Cloak of Flames', 'junk')
  assert.deepEqual([of(keys, 'Cloak of Flames'), of(keys, 'Cloak of Flames +7')], ['junk', 'keep'], 'a junk spare never takes the Keep off the item')
  keys = press(keys, 'Cloak of Flames', 'keep')
  assert.deepEqual([of(keys, 'Cloak of Flames'), of(keys, 'Cloak of Flames +7')], ['keep', 'keep'])
  assert.deepEqual(press(keys, 'Cloak of Flames +3', 'keep'), [])
  assert.deepEqual(readHeldMarks(['nonsense']), NO_MARKS)
})

test('a Keep stored on one +N before it was on the item still keeps it, and comes off with it', () => {
  const old = ['keep:cloak of flames +7', 'keep:cloak of flames +2', 'junk:cloak of flames', 'keep:white wolf hide belt', 'keep:cloak of flames (exaltation)']
  const m = readHeldMarks(old)
  assert.deepEqual([heldMarkOf(m, 'Cloak of Flames +7'), heldMarkOf(m, 'Cloak of Flames +4'), heldMarkOf(m, 'Cloak of Flames'), heldMarkOf(m, 'White Wolf Hide Belt')], ['keep', 'keep', 'junk', 'keep'])
  assert.deepEqual(pressHeldMark(old, 'Cloak of Flames +4', 'keep'), ['junk:cloak of flames', 'keep:white wolf hide belt', 'keep:cloak of flames (exaltation)'], 'the exaltation keeps its own')
})

// ---- "Could merge stacks" and "No plan needs it" (queue item 8, plan U8) ---------------------

test('could merge stacks: only stacks of one item ID that fewer are known to hold', () => {
  // The owner's real bank, Kaltinril_oggok-Inventory.txt (2026-12-22), Location | Name | ID | Count | Slots:
  //   Bank2-Slot45 | Scrap Metal | 13282 | 1 | 11
  //   Bank2-Slot46 | Scrap Metal | 13282 | 1 | 11
  //   Bank12-Slot23 | Scrap Metal | 13198 | 18 | 11
  const tsv = ['Location\tName\tID\tCount\tSlots', 'Bank2\tStorage Trunk\t177752\t1\t50', 'Bank2-Slot45\tScrap Metal\t13282\t1\t11', 'Bank2-Slot46\tScrap Metal\t13282\t1\t11', 'Bank12\tStorage Trunk\t177752\t1\t50', 'Bank12-Slot23\tScrap Metal\t13198\t18\t11'].join('\r\n')
  const { rows } = carryAll(parseInventoryDump(tsv))
  assert.deepEqual(rows.filter((r) => r.name === 'Scrap Metal').map((r) => r.itemId), [13282, 13282, 13198], 'the ID column rides the row')
  const scrap = (list: readonly CarryRow[]): JudgedItem => judged(list).find((j) => j.name === 'Scrap Metal')!
  // Two items share the name: 18 says the 13198 stacks, but the two 13282s of 1 say nothing of theirs.
  assert.equal(scrap(rows).merge, undefined)
  // The same three stacks as ONE item (built from the lines above): 20 fit in the 18 stack's size, so 2 hold them.
  const one = rows.map((r) => (r.name === 'Scrap Metal' ? { ...r, itemId: 13198 } : r))
  const merged = scrap(one)
  assert.deepEqual(merged.merge, { stacks: 3, fewest: 2 })
  assert.equal(cellTitle(merged, 'count'), '3 stacks (1, 1, 18): 2 would hold them')
  assert.equal(filterHeld([merged], { query: '', place: null, use: 'merge' }).shown.length, 1)
  // An export without the ID column says nothing; two full-looking stacks say nothing (5 and 3 might merge, unknown).
  assert.equal(scrap(one.map((r) => ({ ...r, itemId: undefined }))).merge, undefined)
  assert.equal(scrap([row('Scrap Metal', 'bank', { count: 5, itemId: 1 }), row('Scrap Metal', 'bank', { count: 3, itemId: 1 })]).merge, undefined)
  // A charged item's count is its charges (its window: Charges 10), never a stack.
  const potion = judged([row('10 Dose Adrenaline Tap', 'bags', { count: 10, itemId: 2 }), row('10 Dose Adrenaline Tap', 'bags', { count: 2, itemId: 2 }), row('10 Dose Adrenaline Tap', 'bags', { count: 1, itemId: 2 })])
  assert.equal(potion[0].merge, undefined)
})

test('no plan needs it: a loose item no plan, wish, Sky test, loadout or Keep mark reads', () => {
  const none: PlanReads = { plan: () => false, wished: () => false }
  const list = judged([row('Bone Chips', 'bags'), row('Minotaur Blood', 'bags'), row('Silken Strands', 'bags'), row('Cloak of Flames +7', 'worn'), row('Cloak of Flames', 'keyring'), row('Spacious Rucksack', 'bags')])
  const by = (name: string): JudgedItem => list.find((j) => j.name === name)!
  assert.equal(noPlanNeeds(by('Minotaur Blood'), none), true)
  assert.equal(noPlanNeeds(by('Minotaur Blood'), { ...none, plan: (i) => i === 'Minotaur Blood' }), false, 'the Quests plan or epic list reads it')
  assert.equal(noPlanNeeds(by('Minotaur Blood'), { ...none, wished: (i) => i === 'Minotaur Blood' }), false, 'on the wish list')
  assert.equal(noPlanNeeds(by('Silken Strands'), none), false, 'a Plane of Sky test takes it: left to the Sky tab')
  assert.equal(noPlanNeeds(by('Cloak of Flames +7'), none), false, 'worn gear is never flagged')
  assert.equal(noPlanNeeds(by('Cloak of Flames'), none), false, 'nor a key ring entry')
  assert.equal(noPlanNeeds(by('Spacious Rucksack'), none), false, 'nor a bag: it holds the rest')
  assert.equal(noPlanNeeds({ ...by('Minotaur Blood'), mark: 'keep' }, none), false, 'marked Keep')
  assert.equal(noPlanNeeds({ ...by('Minotaur Blood'), facts: undefined }, none), false, 'nothing said before its window is known')
  const flagged = { ...by('Minotaur Blood'), noPlan: true as const }
  assert.deepEqual(filterHeld([flagged, by('Bone Chips')], { query: '', place: null, use: 'noplan' }).shown.map((j) => j.name), ['Minotaur Blood'])
})
