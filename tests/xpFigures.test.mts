// The XP overlay's Both | Hourly | Total switch on EVERY row and every stretch (fork issue #63). Owner, 2027-01-01: "total
// was meant to be just total, not hourly, and hourly is meant to be just hourly, and then both shows both hourly and total".
// The arithmetic behind each figure is pinned elsewhere (tests/xpOverlay, xpOverlayCoin, runSlice); here is which are drawn.

import test from 'node:test'
import assert from 'node:assert/strict'
import type { InstanceRead } from '../src/shared/instanceSlice'
import { LEVEL_CAP } from '../src/shared/planner/statCaps'
import type { ProgressionSnap } from '../src/shared/progressionTypes'
import { runRead, type RunRead } from '../src/shared/runSlice'
import { resolveSlice, type SliceId } from '../src/shared/timeslice'
import type { LootEvent } from '../src/shared/types'
import { XP_FIGURES, xpFiguresOffered, type XpFigures, type XpRowId } from '../src/shared/xpOverlay'
import { xpFigureRows, xpOverlayView, xpSpanNote, type XpOverlayRow, type XpOverlayView } from '../src/renderer/src/overlay/xpRows'

const MIN = 60_000
const T0 = Date.parse('Thu Dec 10 12:00:00 2026')
const at = (m: number): number => T0 + m * MIN
const ZONE = 'Befallen - Group 2 (Refined)'
const MOTE = 'Mote of Minor Potential'

/** Two hours in one zone after a login: 10% of a level, 1pp and nothing else every 5 minutes; a ding to 20 at 30 minutes, 2 + 1 AA points. */
function snapOf(patch: Partial<ProgressionSnap> = {}): ProgressionSnap {
  const ts = Array.from({ length: 24 }, (_, i) => at(i * 5))
  return {
    expTs: ts, expPct: ts.map(() => 10), expFlag: ts.map(() => 0),
    killTs: ts, killZone: ts.map(() => 0), killCredit: ts.map(() => 0),
    witnessTs: [], recentKills: [], lootTs: [],
    zoneStart: [at(0)], zoneEnd: [0], zoneName: [ZONE],
    offlineStart: [at(-60)], offlineEnd: [at(0)], offlineCamped: [1],
    levelTs: [at(30)], levelValue: [20],
    aaGainTs: [at(50), at(80)], aaGainAmount: [2, 1],
    coinTs: ts, coinCopper: ts.map(() => 1000),
    deathTs: [], deathKiller: [],
    lastTs: at(120), windowStart: 0, dropped: 0,
    ...patch
  }
}
const LOOT: LootEvent[] = [{ ts: at(40), item: MOTE, zone: ZONE, count: 2 }, { ts: at(90), item: MOTE, zone: ZONE }]
const INSTANCE: InstanceRead = { zone: ZONE, startTs: at(0), endTs: null, status: 'in' } as InstanceRead
const RUN = runRead({ trioKey: 'ENC/MNK/PAL', startTs: at(0), startLevel: 19 }, [{ ts: at(30), level: 20 }], LEVEL_CAP) as RunRead

interface Opts { snap?: ProgressionSnap; visible?: XpRowId[]; run?: RunRead; lo?: number; loot?: LootEvent[] }
function viewOf(id: SliceId, o: Opts = {}): XpOverlayView {
  const snap = o.snap ?? snapOf()
  const run = id === 'run' ? (o.run ?? RUN) : null
  const slice = resolveSlice({ snap, bounds: { lo: o.lo ?? at(0), hi: snap.lastTs }, id, run, instance: INSTANCE })
  return xpOverlayView({ snap, loot: o.loot ?? LOOT, slice, visible: o.visible, run })
}
const drawn = (v: XpOverlayView, figures: XpFigures): XpOverlayRow[] => xpFigureRows(v.rows, figures)
const ids = (rows: XpOverlayRow[]): string => rows.map((r) => r.id).join()
const words = (r: XpOverlayRow): string => [r.label, r.value, r.unit, r.detail, r.total ?? ''].join(' ')
const of = (rows: XpOverlayRow[], id: string): XpOverlayRow => {
  const r = rows.find((x) => x.id === id)
  assert.ok(r, `no ${id} row in ${ids(rows)}`)
  return r
}

const STRETCHES: SliceId[] = ['all', 'session', 'zone', 'zoneSession', 'h1', 'instance', 'run']
const MOTE_ID = `mote-${MOTE.toLowerCase()}`
interface Want { xp: string; aa: string; mote: string; coin: string }
const WHOLE: Want = { xp: '2.40 lvl', aa: '3 pts', mote: '3', coin: '24pp' }
const LAST_HOUR: Want = { xp: '1.20 lvl', aa: '1 pt', mote: '1', coin: '12pp' }

for (const id of STRETCHES) {
  test(`${id}: Total draws totals and no rate, Hourly draws rates and no total, Both draws both on every row`, () => {
    const v = viewOf(id)
    const want = id === 'h1' ? LAST_HOUR : WHOLE
    const time = id === 'run' ? 'run-time,' : ''

    const total = drawn(v, 'total')
    assert.equal(ids(total), `${time}xp,aa,${MOTE_ID},coin`, 'what is next is a forecast from the rate')
    for (const r of total) assert.doesNotMatch(words(r), /\/hr|per hour/i, r.id)
    for (const r of total.filter((x) => x.id !== 'run-time')) assert.deepEqual([r.value, r.unit], ['', ''], r.id)
    assert.equal(of(total, 'xp').total, want.xp)
    assert.equal(of(total, 'aa').total, want.aa)
    assert.equal(of(total, MOTE_ID).total, want.mote)
    assert.equal(of(total, 'coin').total, want.coin)

    const hourly = drawn(v, 'hourly')
    assert.equal(ids(hourly), `xp,aa,eta,${MOTE_ID},coin`, 'a run\'s time is a total')
    for (const r of hourly) assert.ok(!r.total, `${r.id} has no total`)
    for (const r of hourly.filter((x) => x.id !== 'eta')) assert.match(`${r.value} ${r.unit}`, /^[\d.]+ \S+\/hr$/, r.id)
    for (const r of hourly.filter((x) => x.id !== 'eta' && x.detail !== '')) assert.match(r.detail, /\/hr$/, `${r.id}: its detail is a rate too`)

    const both = drawn(v, 'both')
    assert.equal(ids(both), `${time}xp,aa,eta,${MOTE_ID},coin`)
    for (const r of both.filter((x) => x.id !== 'eta' && x.id !== 'run-time')) {
      assert.equal(r.total, of(total, r.id).total, r.id)
      assert.equal(r.value, of(hourly, r.id).value, r.id)
    }
  })
}

test('a run keeps the levels it covers beside its total, and not on Hourly', () => {
  const v = viewOf('run')
  for (const f of ['both', 'total'] as const) assert.equal(of(drawn(v, f), 'xp').detail, 'level 19 to 20')
  assert.equal(of(drawn(v, 'hourly'), 'xp').detail, '')
})

test('at the cap AA is the first row with both figures', () => {
  const flat = snapOf()
  const v = viewOf('session', { snap: { ...flat, expPct: flat.expPct.map(() => -1), expFlag: flat.expFlag.map(() => 1) } })
  assert.equal(ids(drawn(v, 'total')), `aa,${MOTE_ID},coin`)
  assert.equal(of(drawn(v, 'total'), 'aa').total, '3 pts')
})

test('no mote is said the same way in all three', () => {
  const v = viewOf('session', { loot: [] })
  for (const f of XP_FIGURES) assert.equal(of(drawn(v, f), 'motes-none').detail, 'none here')
})

// ---- a total the data cannot give ----

/** As the archive merge writes them: where each column group begins. */
const cutAt = (floors: ProgressionSnap['floors']): ProgressionSnap =>
  snapOf({ windowStart: at(60), floors: { exp: 0, kill: 0, witness: 0, loot: 0, zone: 0, offline: 0, coin: 0, ...floors } })

for (const id of STRETCHES) {
  test(`${id}: experience and coin trimmed inside it read partial, and what is whole is still stated`, () => {
    const v = viewOf(id, { snap: cutAt({ exp: at(90), coin: at(90) }) })
    for (const f of ['both', 'total'] as const) {
      const rows = drawn(v, f)
      assert.equal(of(rows, 'xp').total, 'partial')
      assert.equal(of(rows, 'coin').total, 'partial')
      const want = id === 'h1' ? LAST_HOUR : WHOLE
      assert.equal(of(rows, 'aa').total, want.aa, 'AA gains are never trimmed')
      assert.equal(of(rows, MOTE_ID).total, want.mote, 'nor is the loot ledger')
      if (id === 'run') assert.match(v.span, /^partial/)
      else assert.equal(xpSpanNote(v, f), 'trimmed', 'and the window says why')
    }
    assert.equal(xpSpanNote(v, 'hourly'), null)
  })
}

test('a trim of another column, or before the stretch, withholds no total', () => {
  const kills = viewOf('all', { snap: cutAt({ kill: at(60), loot: at(60) }) })
  assert.equal(of(drawn(kills, 'total'), 'xp').total, '2.40 lvl')
  // The engine alone states one floor for every column; a column under its cap was never cut.
  const engine = viewOf('all', { snap: snapOf({ windowStart: at(60) }) })
  assert.equal(of(drawn(engine, 'total'), 'xp').total, '2.40 lvl')
  assert.equal(of(drawn(engine, 'total'), 'coin').total, '24pp')
  const before = viewOf('h1', { snap: cutAt({ exp: at(20), coin: at(20) }) })
  assert.notEqual(of(drawn(before, 'total'), 'xp').total, 'partial')
})

test('zone visits trimmed inside a zone stretch make its XP, AA and coin partial, and no other stretch\'s', () => {
  const snap = cutAt({ zone: at(60) })
  for (const id of ['zone', 'zoneSession', 'instance'] as const) {
    for (const r of ['xp', 'aa', 'coin']) assert.equal(of(drawn(viewOf(id, { snap }), 'total'), r).total, 'partial', `${id} ${r}`)
  }
  for (const r of ['xp', 'aa', 'coin']) assert.notEqual(of(drawn(viewOf('session', { snap }), 'total'), r).total, 'partial', r)
})

test('a run with dings the snapshot lacks is missing that whole stretch, AA too', () => {
  const rows = drawn(viewOf('run', { snap: snapOf({ levelTs: [], levelValue: [] }) }), 'total')
  for (const r of ['xp', 'aa', 'coin']) assert.equal(of(rows, r).total, 'partial', r)
})

// ---- a short stretch, the empty Total, the offer ----

test('a stretch too short to rate keeps every total, and says so only where a rate is missing', () => {
  const v = viewOf('session', { snap: snapOf({ offlineStart: [at(48)], offlineEnd: [at(117)], lastTs: at(119), expTs: [at(118)], expPct: [7], expFlag: [0], aaGainTs: [at(118)], aaGainAmount: [1], coinTs: [at(118)], coinCopper: [3000] }), loot: [{ ts: at(118), item: MOTE, zone: ZONE }] })
  assert.equal(v.measurable, false)
  const total = drawn(v, 'total')
  assert.deepEqual(['xp', 'aa', MOTE_ID, 'coin'].map((r) => of(total, r).total), ['0.07 lvl', '1 pt', '1', '3pp'])
  assert.equal(xpSpanNote(v, 'total'), null)
  assert.equal(xpSpanNote(v, 'both'), 'short')
  assert.equal(xpSpanNote(v, 'hourly'), 'short')
})

test('only next ticked: Total has nothing to draw, the other two have', () => {
  const v = viewOf('session', { visible: ['eta'] })
  assert.deepEqual(drawn(v, 'total'), [])
  assert.equal(ids(drawn(v, 'hourly')), 'eta')
  assert.equal(ids(drawn(v, 'both')), 'eta')
})

test('the switch is offered while any row is on', () => {
  assert.equal(xpFiguresOffered(undefined), true)
  for (const id of ['xp', 'eta', 'motes', 'coin'] as const) assert.equal(xpFiguresOffered([id]), true, id)
  assert.equal(xpFiguresOffered([]), false)
})
