// The Where to level table (src/shared/zoneLevelTable.ts), baked at dev time by
// scripts/gen-zone-level-table.mts into src/shared/zoneLevelTable.json (owner, 2026-12-09).
//
// WHAT IS PINNED HERE:
//   1. THE COMMITTED FILE IS TODAY'S BUILD. Building it again from the committed data gives the same text. A
//      red here after a wiki delta means: run `npx tsx scripts/gen-zone-level-table.mts` and commit the file.
//   2. THE DERIVED DOTS: inside the range efficient or slow by the con share, slow just outside, not
//      recommended well under it with most mobs red, never "only for specific reasons".
//   3. THE ZEM CHOICE: proven, then measured (scaled to the anchor's wiki ZEM), then the wiki, then the
//      flagged average.
//   4. RAID TARGETS never count (band, levels, top); TOWNSFOLK are counted out; a zone string the zone
//      table cannot place is no row.
//   5. CITIES never list (a wiki City; "City; Hills" stays); "only for specific reasons" never for
//      experience; "not recommended" never for experience or motes; the order is fit x ZEM.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { buildLevelTable, levelTableText } from '../scripts/sources/zoneLevelTableGen'
import { deriveDot, levelSteps, resolveZem } from '../src/shared/zoneLevelTableBuild'
import { admitRow, judgeZone, rankLevelTable, rowDetails, type LevelTable, type TableZone } from '../src/shared/zoneLevelTable'
import type { MobEntry } from '../src/shared/mobTypes'

const MOBS = (JSON.parse(readFileSync(new URL('../src/renderer/src/data/eqlegends/mobs.json', import.meta.url), 'utf8')) as { mobs: MobEntry[] }).mobs

test('the committed table is what the committed data builds today (regenerate when this fails)', () => {
  const committed = readFileSync(new URL('../src/shared/zoneLevelTable.json', import.meta.url), 'utf8')
  // Line endings normalized: a checkout may hold the file with LF or CRLF.
  const lf = (x: string): string => x.replace(/\r\n/g, '\n')
  assert.equal(lf(levelTableText(buildLevelTable(MOBS))), lf(committed), 'run: npx tsx scripts/gen-zone-level-table.mts')
})

test('the level steps are the wiki columns up to the cap', () => {
  assert.deepEqual(levelSteps(55), [1, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55])
})

test('a derived dot follows the range and the con share, and never says "specific reasons"', () => {
  const levels = [30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40]
  const band = { lo: 31, hi: 39, n: 11 }
  assert.equal(deriveDot(35, { levels, band, spans: [] }, 55), 'efficient')
  assert.equal(deriveDot(40, { levels, band, spans: [] }, 55), 'inefficient', 'one over the band: possible but slow')
  assert.equal(deriveDot(28, { levels, band, spans: [] }, 55), 'inefficient', 'three under the band: possible but slow')
  assert.equal(deriveDot(25, { levels, band, spans: [] }, 55), 'notRecommended', 'six under with every mob red')
  assert.equal(deriveDot(10, { levels, band, spans: [] }, 55), null)
  // A band on fewer than 5 mobs yields to the wiki's span.
  assert.equal(deriveDot(20, { levels: [40, 41], band: { lo: 40, hi: 41, n: 2 }, spans: [{ min: 15, max: 25 }] }, 55), 'inefficient')
  for (let s = 1; s <= 55; s++) assert.notEqual(deriveDot(s, { levels, band, spans: [] }, 55), 'special')
})

test('the ZEM: proven, then measured, both scaled to the anchor; then the wiki; then the flagged average', () => {
  assert.deepEqual(resolveZem({ wikiPct: 185, measured: { relative: 1.5, proven: true }, anchorPct: 114.7, averagePct: 132 }), { pct: 172, source: 'proven', wikiPct: 185 })
  assert.deepEqual(resolveZem({ measured: { relative: 1.11, proven: false }, anchorPct: 114.7, averagePct: 132 }), { pct: 127, source: 'measured' })
  assert.deepEqual(resolveZem({ wikiPct: 125, anchorPct: 114.7, averagePct: 132 }), { pct: 125, source: 'wiki' })
  assert.deepEqual(resolveZem({ anchorPct: 114.7, averagePct: 132 }), { pct: 132, source: 'est' })
})

const mob = (name: string, level: number, zone: string, extra: Partial<MobEntry> = {}): MobEntry => ({ page: name, name, level: String(level), zones: [zone], ...extra }) as MobEntry

test('raid targets and townsfolk do not count; a zone string the table cannot place is no row', () => {
  const fixture = [
    ...[34, 36, 38, 40, 42, 44, 46, 48, 50].map((l, i) => mob(`a kedge mob ${String(i)}`, l, 'Kedge Keep')),
    mob('Phinigel Autropos', 53, 'Kedge Keep', { raidTarget: true }),
    mob('Merchant Bob', 50, 'Kedge Keep', { class: 'Merchant' }),
    mob('a wanderer', 20, 'Most starting zones')
  ]
  const t = buildLevelTable(fixture)
  const kedge = t.zones.find((z) => z.zone === 'Kedge Keep')
  assert.ok(kedge !== undefined)
  assert.ok(!kedge.levels.includes(53), 'the raid boss is not a counted level')
  assert.notEqual(kedge.top?.name, 'Phinigel Autropos')
  assert.deepEqual(kedge.raid, [{ name: 'Phinigel Autropos', level: 53 }])
  assert.equal(kedge.left.townsfolk, 1)
  assert.equal(kedge.levels.length, 9)
  assert.ok(!t.zones.some((z) => z.zone === 'Most starting zones'))
})

const zone = (over: Partial<TableZone>): TableZone => ({
  zone: 'Testzone',
  type: [],
  levels: [40, 42, 44, 45, 46, 48, 50, 50, 52, 54],
  band: { lo: 42, hi: 52, n: 10 },
  zem: { pct: 100, source: 'wiki' },
  dots: Array<null>(12).fill(null),
  dotSource: 'derived',
  raid: [],
  left: { townsfolk: 0, high: [], highN: 0, low: [], lowN: 0 },
  ...over
})
const table = (zones: TableZone[]): LevelTable => ({ source: { page: 'p', pageid: 1, revid: 1 }, levelCap: 55, steps: levelSteps(55), zemAverage: 132, zemCount: 1, zemAnchor: { zone: 'x', pct: 114.7 }, zones })

test('cities never list, "City; Hills" does; the wiki marks keep zones off experience and motes', () => {
  const t = table([])
  const row = (z: TableZone) => judgeZone(t, z, { level: 45, goal: 'exp' })!
  assert.equal(admitRow(row(zone({ type: ['City'] })), 45, 'exp'), 'city')
  assert.equal(admitRow(row(zone({ type: ['City', 'Hills'] })), 45, 'exp'), 'ok')
  const marked = (fit: 'special' | 'notRecommended') => zone({ dotSource: 'wiki', dots: levelSteps(55).map((s) => (s === 45 ? fit : null)), wiki: { text: '40 - 50', spans: [{ min: 40, max: 50 }] } })
  assert.equal(admitRow(row(marked('special')), 45, 'exp'), 'special')
  assert.equal(admitRow(judgeZone(t, marked('special'), { level: 45, goal: 'motes' })!, 45, 'motes'), 'ok')
  assert.equal(admitRow(row(marked('notRecommended')), 45, 'exp'), 'notRecommended')
  assert.equal(admitRow(judgeZone(t, marked('notRecommended'), { level: 45, goal: 'motes' })!, 45, 'motes'), 'notRecommended')
})

test('the experience order is fit x ZEM; the wish order is the wished count first', () => {
  const t = table([zone({ zone: 'Plain', zem: { pct: 100, source: 'wiki' } }), zone({ zone: 'Bonus', zem: { pct: 172, source: 'proven' } })])
  const exp = rankLevelTable(t, 45, 'exp', { huntable: () => true })
  assert.deepEqual(exp.rows.map((r) => r.z.zone), ['Bonus', 'Plain'])
  assert.ok(Math.abs(exp.rows[0].score - exp.rows[0].match * 1.72) < 1e-9)
  const wish = rankLevelTable(t, 45, 'wish', { huntable: () => true, wished: new Map([['Plain', 3], ['Bonus', 1]]) })
  assert.deepEqual(wish.rows.map((r) => r.z.zone), ['Plain', 'Bonus'])
  const none = rankLevelTable(t, 45, 'wish', { huntable: () => true })
  assert.equal(none.rows.length, 0)
  assert.equal(none.leftOut.get('noWish')?.length, 2)
})

test('the hover names the raid version bosses and the watch-out, not the raid boss as a hazard', () => {
  const t = table([])
  const z = zone({ top: { name: 'a big one', level: 53 }, raid: [{ name: 'Trakanon', level: 65 }] })
  const lines = rowDetails(judgeZone(t, z, { level: 45, goal: 'exp' })!, 45, 'exp')
  assert.ok(lines.includes('Raid version only: Trakanon (L65)'))
  assert.ok(lines.includes('Watch out: up to L53 (a big one)'))
})
