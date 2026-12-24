// The drop database's counts from the wiki's GitHub data pack (`observedDrops`, observedDropsVersion 1; owner,
// 2026-12-22: "do whatever you think for now and I'll also review later", requirements/drop-db-submit.md): the pack
// import's rules (scripts/sources/eozImport.ts `importObservedDrops`), the committed file's decode
// (shared/observedDrops.ts), and the mob page's read answering from it while the live switch is off or the wiki
// unreachable (main/wikiDrops.ts, main/observedDrops.ts). Nothing here reaches a network.
//
// The fixture's shape is the pack's own (EQLWiki docs/CLIENT_API.md; the cached pack of 2026-12-21): per NPC, scopes
// with zone, instance, an occasional difficulty, totalReports, and items with reports and quantity.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { importObservedDrops, observedDropChanges, type ImportPack, type PackObservedScope } from '../scripts/sources/eozImport'
import { observedDropRows, observedItemDroppers, type ObservedDropsFile } from '../src/shared/observedDrops'
import { wikiPackDate, wikiShareTooltip } from '../src/shared/wikiDrops'
import { observedDropsPack, observedItemDroppersFor } from '../src/main/observedDrops'
import { createWikiDrops } from '../src/main/wikiDrops'

const BUILT = '2026-12-21T18:33:24+00:00'
const SOURCE = 'test'

const scope = (zone: string, instance: string, items: [string, number][], difficulty?: string): PackObservedScope => ({
  zone,
  instance,
  ...(difficulty === undefined ? {} : { difficulty }),
  totalReports: items.reduce((n, [, r]) => n + r, 0),
  items: items.map(([item, reports]) => ({ item, reports, quantity: reports }))
})

const pack = (observedDrops: Record<string, PackObservedScope[]> | undefined, version: number | null = 1, generatedAt = BUILT): ImportPack => ({
  meta: { generatedAt, version: 'wiki-test', ...(version === null ? {} : { observedDropsVersion: version }) },
  npcs: [],
  ...(observedDrops === undefined ? {} : { observedDrops })
})

const DROPS: Record<string, PackObservedScope[]> = {
  'A gnoll pup': [
    scope('Blackburrow', 'normal', [['Gnoll Fang', 30], ['Rusty Short Sword', 10]]),
    scope('Blackburrow', 'unknown', [['Gnoll Fang', 5], ['Bone Chips', 5]]),
    scope('Qeynos Hills', 'unknown', [['Gnoll Fang', 2]])
  ],
  'A fire giant warrior': [
    scope("Nagafen's Lair - Solo", 'unknown', [['Fire Giant Toes', 4], ['Mote of Potential', 1]]),
    // Two scopes the database splits by difficulty, one zone and instance on our side: summed.
    scope("Nagafen's Lair - Solo", 'unknown', [['Fire Giant Toes', 2]], 'Solo'),
    scope("Nagafen's Lair", 'raid', [['Fire Giant Toes', 7]])
  ]
}

test('THE PACK IMPORT: EVERY NPC AND SCOPE, ZONES AND ITEMS AS SORTED LISTS, A DIFFICULTY FOLDED IN, THE SAME PACK THE SAME BYTES', () => {
  const r = importObservedDrops(pack(DROPS), null, SOURCE)
  assert.ok(r.file)
  assert.equal(r.dropped, 0)
  const f = r.file
  assert.deepEqual([f.packVersion, f.packBuiltAt, f.observedDropsVersion, f.source], ['wiki-test', BUILT, 1, SOURCE])
  assert.deepEqual(f.zones, ['Blackburrow', "Nagafen's Lair", "Nagafen's Lair - Solo", 'Qeynos Hills'])
  assert.deepEqual(f.items, ['Bone Chips', 'Fire Giant Toes', 'Gnoll Fang', 'Mote of Potential', 'Rusty Short Sword'])
  assert.deepEqual(Object.keys(f.npcs), ['A fire giant warrior', 'A gnoll pup'])
  // [zone, instance, total, item, reports, ...], most reported first; the Solo difficulty's 2 joins the 4 (total 7).
  assert.deepEqual(f.npcs['A fire giant warrior'], [[1, 'r', 7, 1, 7], [2, 'u', 7, 1, 6, 3, 1]])
  assert.deepEqual(f.npcs['A gnoll pup'], [[0, 'n', 40, 2, 30, 4, 10], [0, 'u', 10, 0, 5, 2, 5], [3, 'u', 2, 2, 2]])
  assert.deepEqual(importObservedDrops(pack(DROPS), null, SOURCE).file, f, 'deterministic')
})

test('THE PACK IMPORT REFUSES NO COUNTS, ANOTHER SCHEMA, OR AN OLDER PACK; A ROW THAT CANNOT BE A SHARE IS LEFT OUT', () => {
  assert.deepEqual(importObservedDrops(pack(undefined), null, SOURCE), { file: null, skipped: 'absent', dropped: 0 })
  assert.deepEqual(importObservedDrops(pack(DROPS, 2), null, SOURCE), { file: null, skipped: 'version', dropped: 0 })
  assert.deepEqual(importObservedDrops(pack(DROPS, null), null, SOURCE), { file: null, skipped: 'version', dropped: 0 })
  const now = importObservedDrops(pack(DROPS), null, SOURCE).file
  assert.equal(importObservedDrops(pack(DROPS, 1, '2026-12-14T00:00:00+00:00'), now, SOURCE).skipped, 'older')
  const bad = importObservedDrops(
    pack({
      'A rat': [
        { zone: '', instance: 'normal', totalReports: 3, items: [{ item: 'Rat Ears', reports: 3 }] },
        { zone: 'Qeynos', instance: 'normal', totalReports: 3, items: [{ item: 'Rat Ears', reports: 4 }, { item: '', reports: 1 }, { item: 'Rat Whiskers', reports: 2 }] },
        { zone: 'Qeynos', instance: 'raid', totalReports: 0, items: [{ item: 'Rat Ears', reports: 1 }] }
      ],
      'A bat': [{ zone: 'Qeynos', instance: 'normal', totalReports: 1, items: [{ item: 'Bat Wing', reports: 1.5 }] }]
    }),
    null,
    SOURCE
  )
  assert.equal(bad.dropped, 5)
  assert.deepEqual(bad.file?.npcs, { 'A rat': [[0, 'n', 3, 0, 2]] }, 'the total stays the scope\'s; a bat with no usable row is left out')
})

test('THE FILE DECODES TO THE LIVE READ\'S ROWS; A SCOPE POINTING OUTSIDE THE LISTS IS SKIPPED', () => {
  const f = importObservedDrops(pack(DROPS), null, SOURCE).file as ObservedDropsFile
  const rows = observedDropRows(f, ['A gnoll pup', 'A gnoll pup', 'Nobody'])
  assert.equal(rows.length, 5)
  assert.deepEqual(rows[0], { zone: 'Blackburrow', npc: 'A gnoll pup', item: 'Gnoll Fang', instance: 'normal', reports: 30, totalReports: 40, contributors: 0 })
  const broken: ObservedDropsFile = { ...f, npcs: { X: [[9, 'n', 3, 0, 1], [0, 'n', 3, 99, 1, 0, 2]] } }
  assert.deepEqual(observedDropRows(broken, ['X']).map((r) => [r.item, r.reports]), [['Bone Chips', 2]])
})

test("THE MOB PAGE'S FIGURE FROM THE PACK: THE PAGE'S ZONE PICKS THE ROWS, EVERY SHARE DATED BY THE PACK", () => {
  const f = importObservedDrops(pack(DROPS), null, SOURCE).file as ObservedDropsFile
  const p = observedDropsPack(['A gnoll pup'], 'Blackburrow', f)
  assert.ok(p)
  assert.equal(p.builtAt, BUILT)
  assert.deepEqual([p.shares.total, p.shares.zones, p.shares.otherZones], [50, ['Blackburrow'], 1])
  assert.deepEqual(p.shares.items.map((s) => [s.item, s.reports, s.total, s.asOf]), [['Gnoll Fang', 35, 50, BUILT], ['Rusty Short Sword', 10, 50, BUILT], ['Bone Chips', 5, 50, BUILT]])
  assert.equal(observedDropsPack(['Nobody'], undefined, f), null)
  assert.equal(wikiPackDate(BUILT), 'Dec 21, 2026')
  assert.equal(
    wikiShareTooltip(p.shares.items[0], p.shares.zones),
    '70% of 50 loot reports off this mob to the wiki (35 of this item) in Blackburrow, data pack of Dec 21, 2026; not a chance per kill'
  )
})

test('THE READ: OFF OR UNREACHABLE, THE PACK ANSWERS AND NOTHING IS ASKED; ON AND ANSWERED, THE LIVE FIGURES; A BROKEN PACK BREAKS NOTHING', async () => {
  const f = importObservedDrops(pack(DROPS), null, SOURCE).file as ObservedDropsFile
  let on = false
  const asked: string[] = []
  const packAsked: string[][] = []
  const make = (answer: unknown, packFn = (names: readonly string[], zone: string | undefined) => (packAsked.push([...names]), observedDropsPack(names, zone, f))) =>
    createWikiDrops({ file: null, isOn: () => on, fetchDrops: (n) => (asked.push(n), Promise.resolve(answer)), pack: packFn })
  const off = await make(null).read(['a gnoll pup'], 'Blackburrow')
  assert.equal(off.state, 'off')
  assert.equal(off.state === 'off' ? off.pack?.shares.total : -1, 50)
  assert.deepEqual(asked, [], 'off asks the wiki nothing')
  assert.deepEqual(packAsked, [['A gnoll pup']], 'names folded the wiki way first')
  on = true
  const down = await make(null).read(['a gnoll pup'], 'Blackburrow')
  assert.equal(down.state === 'unavailable' ? down.pack?.builtAt : '', BUILT)
  const live = await make({ eqldrops: { schemaVersion: 2, available: true, rows: [] } }).read(['a gnoll pup'])
  assert.deepEqual(live.state === 'ok' ? [live.shares.total, 'pack' in live] : [], [0, false])
  on = false
  const broken = await make(null, () => {
    throw new Error('ENOENT')
  }).read(['a gnoll pup'])
  assert.deepEqual(broken, { state: 'off' })
  assert.deepEqual(await make(null).read(['Nobody']), { state: 'off' }, 'the pack has no report off it')
})

test('THE RUN REPORT COUNTS NPCs ADDED, CHANGED AND REMOVED', () => {
  const a = importObservedDrops(pack({ 'A gnoll pup': DROPS['A gnoll pup'] }), null, SOURCE).file as ObservedDropsFile
  const b = importObservedDrops(pack({ 'A gnoll pup': [scope('Blackburrow', 'normal', [['Gnoll Fang', 31]])], 'A rat': [scope('Qeynos', 'normal', [['Rat Ears', 1]])] }), null, SOURCE).file as ObservedDropsFile
  assert.deepEqual(observedDropChanges(a, b), { added: 1, changed: 1, removed: 0, examples: ['A gnoll pup', 'A rat'] })
  assert.deepEqual(observedDropChanges(b, a), { added: 0, changed: 1, removed: 1, examples: ['A gnoll pup'] })
  assert.equal(observedDropChanges(a, a).changed, 0, 'a reindexed list with the same counts is no change')
})

test("THE ITEM PAGE'S \"REPORTED TO THE WIKI\": EACH MOB'S REPORTS OF THE ITEM (+N FOLDED) OVER ALL ITS LOOT, MOST REPORTED FIRST", () => {
  const f = importObservedDrops(
    pack({ ...DROPS, 'A gnoll': [scope('Blackburrow', 'normal', [['Gnoll Fang +1', 3], ['Gnoll Fang', 1], ['Bone Chips', 4]])] }),
    null,
    SOURCE
  ).file as ObservedDropsFile
  assert.deepEqual(observedItemDroppers(f, 'Gnoll Fang +2'), [
    { npc: 'A gnoll pup', reports: 37, total: 52, zones: ['Blackburrow', 'Qeynos Hills'] },
    { npc: 'A gnoll', reports: 4, total: 8, zones: ['Blackburrow'] }
  ])
  assert.deepEqual(observedItemDroppers(f, 'Nothing Anyone Saw'), [])
  assert.deepEqual(observedItemDroppersFor('Fire Giant Toes', f), { builtAt: BUILT, droppers: [{ npc: 'A fire giant warrior', reports: 13, total: 14, zones: ["Nagafen's Lair", "Nagafen's Lair - Solo"] }] })
  for (const bad of [undefined, 3, '', ' ', 'x'.repeat(257), 'Nothing Anyone Saw']) assert.equal(observedItemDroppersFor(bad, f), null, String(bad))
})
