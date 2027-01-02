// The XP overlay's `Run` filter (rookie6256, fork issue #58; requirements/xp-overlay.md): which run
// (the Guide's own, guideJourney.ts), where it ends (levelClimb.ts, runSlice.ts), the slice it makes
// (timeslice.ts 'run') and the rows drawn over it (overlay/xpRows.ts).

import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import type { ClassAbbr, ComboInterval, ComboSnap } from '../src/shared/classCombo'
import { guideJourney, journeyKey, manualRunStart, runReincarnation, runStartKeys, type GuideJourney } from '../src/shared/guideJourney'
import { guideJourneyElapsed } from '../src/shared/guideJourneyElapsed'
import { levelCapOn, LEVEL_CAP } from '../src/shared/planner/statCaps'
import { rangeStats, wallMs } from '../src/shared/progressionStats'
import type { ProgressionSnap } from '../src/shared/progressionTypes'
import { reincarnationClimbs } from '../src/shared/reincarnationClimbs'
import { runCaption, runLevels, runRead, runTitle, type RunRead } from '../src/shared/runSlice'
import { availableSlices, isSliceId, resolveSlice, resolveSliceId, sliceLabel } from '../src/shared/timeslice'
import type { LevelEvent, LootEvent } from '../src/shared/types'
import { fmtDuration } from '../src/shared/durationText'
import { NONE } from '../src/renderer/src/features/leveling/rangeStatsRows'
import { xpOverlayView, type XpOverlayView } from '../src/renderer/src/overlay/xpRows'

const MIN = 60_000
const HOUR = 60 * MIN
/** After the Kunark launch, so the cap of these days is 55. */
const T0 = Date.parse('Thu Dec 10 12:00:00 2026')
const at = (m: number): number => T0 + m * MIN
const ding = (m: number, level: number): LevelEvent => ({ ts: at(m), level })

/**
 * Six hours: Crushbone, a two-hour logout inside it, then the Overthere. A kill and a stated gain every
 * five minutes while online; the run dings 2 at 10 minutes and the cap at 300.
 */
const LEVELS: LevelEvent[] = [ding(-60, 55), ding(10, 2), ding(60, 20), ding(250, 54), ding(300, 55)]
function snapOf(levels: readonly LevelEvent[], lastMin = 360, patch: Partial<ProgressionSnap> = {}): ProgressionSnap {
  const played: number[] = []
  for (let m = -90; m < lastMin; m += 5) if (m < 100 || m >= 220) played.push(at(m))
  const dings = levels.filter((d) => d.ts <= at(lastMin))
  return {
    expTs: played, expPct: played.map(() => 10), expFlag: played.map(() => 0),
    killTs: played, killZone: played.map((ts) => (ts < at(220) ? 0 : 1)), killCredit: played.map(() => 0),
    witnessTs: [], recentKills: [], lootTs: [],
    zoneStart: [at(-90), at(220)], zoneEnd: [at(220), 0], zoneName: ['Crushbone', 'The Overthere'],
    offlineStart: [at(100)], offlineEnd: [at(220)], offlineCamped: [1],
    levelTs: dings.map((d) => d.ts), levelValue: dings.map((d) => d.level),
    aaGainTs: [at(-30), at(50), at(240), at(320)], aaGainAmount: [1, 1, 2, 1],
    lastTs: at(lastMin), windowStart: 0, dropped: 0,
    ...patch
  }
}

const MOTE = 'Mote of Minor Potential'
const LOOT: LootEvent[] = [
  { ts: at(-20), item: MOTE, zone: 'Crushbone' },
  { ts: at(30), item: MOTE, zone: 'Crushbone', count: 2 },
  { ts: at(230), item: MOTE, zone: 'The Overthere' },
  { ts: at(330), item: MOTE, zone: 'The Overthere' }
]

const START = { trioKey: 'ENC/MNK/PAL', startTs: at(10), startLevel: 2 }
const BOUNDS = { lo: at(-90), hi: at(360) }

function viewOf(run: RunRead, snap: ProgressionSnap, basis: 'elapsed' | 'active' = 'elapsed'): XpOverlayView {
  const slice = resolveSlice({ snap, bounds: { lo: at(-90), hi: snap.lastTs }, id: 'run', run })
  return xpOverlayView({ snap, loot: LOOT, slice, visible: undefined, basis, run })
}
const row = (v: XpOverlayView, id: string): { label: string; value: string; unit: string; detail: string; total?: string } => {
  const r = v.rows.find((x) => x.id === id)
  assert.ok(r, `no ${id} row in ${v.rows.map((x) => x.id).join(', ')}`)
  return r
}
function read(start: typeof START | (Omit<typeof START, 'startLevel'> & { startLevel: number | null }), levels: LevelEvent[]): RunRead {
  const run = runRead(start, levels, LEVEL_CAP)
  assert.ok(run)
  return run
}

test('the run starts where the Guide says and ends at the first ding at the cap', () => {
  const run = read(START, LEVELS)
  assert.equal(run.startTs, at(10))
  assert.equal(run.reachedTs, at(300))
  assert.equal(run.target, 55)
  assert.deepEqual(run.dings.map((d) => d.level), [20, 54, 55], 'the 55 before the run is not its end')
  assert.equal(runTitle(run), 'Run · done')
  assert.equal(runCaption(run), 'ENC/MNK/PAL run, level 2 to 55')
  const slice = resolveSlice({ snap: snapOf(LEVELS), bounds: BOUNDS, id: 'run', run })
  assert.equal(slice.label, 'Run')
  assert.deepEqual(slice.range, { t0: at(10), t1: at(300) + 1 }, 'the cap ding itself is inside')
  assert.equal(slice.zoneKey, null, 'every zone')
})

test('while it climbs it reaches the live edge', () => {
  const levels = LEVELS.slice(0, 3)
  const run = read(START, levels)
  assert.equal(run.reachedTs, null)
  assert.equal(run.target, 55)
  assert.equal(runTitle(run), 'Run')
  assert.equal(runLevels(run), 'level 2 to 20')
  const snap = snapOf(levels, 90)
  assert.equal(resolveSlice({ snap, bounds: { lo: at(-90), hi: at(90) }, id: 'run', run }).range.t1, at(90) + 1)
  const v = viewOf(run, snap)
  assert.equal(row(v, 'run-time').label, 'Time')
  assert.equal(row(v, 'run-time').value, '1h 20m')
  assert.ok(v.rows.some((r) => r.id === 'eta'), 'the next level is still ahead')
})

test('the cap is the one on the ding’s own day: 50 before Kunark', () => {
  const nov = Date.parse('Sun Nov 15 12:00:00 2026')
  assert.equal(levelCapOn(nov), 50)
  const run = read({ ...START, startTs: nov }, [{ ts: nov + HOUR, level: 50 }, ...LEVELS.slice(3)])
  assert.equal(run.reachedTs, nov + HOUR)
  assert.equal(run.target, 50)
  assert.equal(runTitle(run), 'Run · done')
})

test('a run started at the cap has no climb, so it claims none', () => {
  const run = read({ ...START, startTs: at(310), startLevel: 55 }, LEVELS)
  assert.equal(run.reachedTs, null)
  assert.equal(run.target, null)
  assert.equal(row(viewOf(run, snapOf(LEVELS)), 'run-time').label, 'Time')
})

test('time, totals and rates stop at the cap ding, in both hours', () => {
  const run = read(START, LEVELS)
  const snap = snapOf(LEVELS)
  const v = viewOf(run, snap)
  assert.equal(row(v, 'run-time').label, 'To 55')
  // 10 to 300 minutes less the two hours logged out.
  assert.equal(row(v, 'run-time').value, '2h 50m')
  assert.equal(row(v, 'run-time').unit, 'elapsed')
  assert.equal(row(v, 'xp').detail, 'level 2 to 55')
  assert.equal(row(v, 'aa').total, '3 pts', 'the gains before the start and after the cap are out')
  assert.equal(row(v, 'mote-mote of minor potential').total, '3', 'both zones, inside the run only')
  assert.ok(!v.rows.some((r) => r.id === 'eta'), 'nothing is next on a finished run')
  assert.equal(v.partial, false)
  const active = viewOf(run, snap, 'active')
  const stats = rangeStats({ snap, range: { t0: at(10), t1: at(300) + 1 } })
  assert.equal(row(active, 'run-time').value, fmtDuration(stats.activeMs))
  assert.equal(row(active, 'run-time').detail, `${fmtDuration(wallMs(stats))} elapsed`)
})

test('it reads the same time as the Reincarnations panel over the same stretch', () => {
  const snap = snapOf(LEVELS)
  const spends = ['Race Reincarnation: Froglok', 'Class Reincarnation: Monk'].map((ability) => ({ ts: at(5), ability, cost: 0 }))
  const [climb] = reincarnationClimbs({ levels: LEVELS, spends, snap })
  assert.equal(climb.reachedTs, at(300))
  const v = viewOf(read({ ...START, startTs: climb.ts }, LEVELS), snap)
  assert.equal(row(v, 'run-time').value, fmtDuration(climb.play?.elapsedMs ?? -1))
  assert.equal(row(v, 'run-time').detail, `${fmtDuration(climb.play?.activeMs ?? -1)} active`)
})

test('a run whose older history was trimmed says partial, with no time and no rate', () => {
  const run = read(START, LEVELS)
  // The loot stamps (kept: the newest 20,000) now start inside the run: its active time cannot be known.
  const v = viewOf(run, snapOf(LEVELS, 360, { windowStart: at(200), floors: { loot: at(200) } }))
  assert.equal(v.partial, true)
  assert.match(v.span, /^partial/)
  assert.equal(row(v, 'run-time').value, 'partial')
  assert.equal(row(v, 'run-time').detail, '')
  for (const id of ['xp', 'aa', 'mote-mote of minor potential', 'coin']) assert.equal(row(v, id).value, NONE, id)
  assert.equal(row(v, 'coin').total, 'partial')
  // The loot ledger, the dings and the AA gains are never trimmed: their totals are whole.
  assert.equal(row(v, 'mote-mote of minor potential').total, '3')
  assert.equal(row(v, 'aa').total, '3 pts')
  assert.equal(row(v, 'aa').detail, '', 'and no rate beside it')
  assert.equal(row(v, 'xp').detail, 'level 2 to 55')
})

test('a trim before the run, or of coin alone, marks no more than it cut', () => {
  const run = read(START, LEVELS)
  assert.equal(viewOf(run, snapOf(LEVELS, 360, { windowStart: at(5), floors: { loot: at(5) } })).partial, false)
  const coin = viewOf(run, snapOf(LEVELS, 360, { windowStart: at(200), floors: { exp: 0, kill: 0, zone: 0, loot: 0, coin: at(200) } }))
  assert.equal(coin.partial, false)
  assert.equal(row(coin, 'run-time').value, '2h 50m')
  assert.equal(row(coin, 'coin').value, NONE)
  assert.equal(row(coin, 'coin').total, 'partial')
})

test('dings the progression snapshot does not hold make the run partial too', () => {
  const run = read(START, LEVELS)
  assert.equal(viewOf(run, snapOf(LEVELS, 360, { levelTs: [], levelValue: [] })).partial, true)
})

test('no run: an empty range that says so, never another slice’s numbers', () => {
  assert.equal(runRead({ ...START, startTs: null }, LEVELS, LEVEL_CAP), null)
  assert.equal(runTitle(null), 'Run · none')
  const slice = resolveSlice({ snap: snapOf(LEVELS), bounds: BOUNDS, id: 'run', run: null })
  assert.equal(slice.caption, 'no run')
  assert.equal(slice.range.t0, slice.range.t1)
})

test('offered only where asked for, and every other slice is unchanged', () => {
  const snap = snapOf(LEVELS)
  const plain = availableSlices(snap, BOUNDS, null, { instance: true })
  assert.ok(!availableSlices(snap, BOUNDS).includes('run'))
  assert.ok(!plain.includes('run'))
  assert.deepEqual(availableSlices(snap, BOUNDS, null, { instance: true, run: true }).filter((id) => id !== 'run'), plain)
  assert.equal(resolveSliceId('run', snap, BOUNDS), 'all')
  assert.ok(isSliceId('run'))
  assert.equal(sliceLabel('run'), 'Run')
  const all = xpOverlayView({ snap, loot: LOOT, slice: resolveSlice({ snap, bounds: BOUNDS, id: 'all' }), visible: undefined })
  assert.ok(!all.rows.some((r) => r.id === 'run-time'))
  assert.match(row(all, 'aa').detail, /\/hr/)
})

// ---- which run: the Guide's, per character ----

const TRIO: ClassAbbr[] = ['ENC', 'MNK', 'PAL']
const COMBO: ComboSnap = ((): ComboSnap => {
  const only: ComboInterval = {
    id: 'ci0', startTs: at(0), startLo: at(0), startHi: at(0), endTs: null, endLo: null, endHi: null,
    startReason: 'levelDrop', expectedSlots: 3,
    slots: TRIO.map((abbr) => ({ candidates: [abbr], confidence: 1, provenance: 'who', because: [] })),
    levelLo: null, levelHi: null, evidenceCount: 1, userLocked: false
  }
  return { intervals: [only], current: only, ready: true }
})()

/** The steps `useGuideRun` takes, for one character. */
function guideRunOf(name: string, runStarts: Record<string, number>, now = at(400)): GuideJourney | null {
  const keys = runStartKeys(COMBO, null).map((k) => journeyKey(name, 'oggok', k))
  return guideJourney({ combo: COMBO, levels: LEVELS, reincarnation: null, manualStart: manualRunStart(runStarts, keys), now })
}

test('a new Start run in the Guide moves the run, and another character’s start never applies', () => {
  assert.equal(guideRunOf('Aldan', {})?.startTs, at(10), 'detected')
  const starts = { [journeyKey('Aldan', 'oggok', 'ENC/MNK/PAL')]: at(100) }
  assert.equal(guideRunOf('Aldan', starts)?.startTs, at(100))
  const other = guideRunOf('Borin', starts)
  assert.equal(other?.startTs, at(10))
  assert.equal(other.source, 'detected')
})

test('the Guide, the overlay and the Reincarnations panel agree on the start and the elapsed time', () => {
  // Every level, so the Guide's Real time (which leaves out time at an unknown level) has no hole:
  // 2 to 19 before the logout, 20 to 55 after it.
  const ladder = Array.from({ length: 54 }, (_, i) => ding(i < 18 ? 10 + i * 5 : 225 + (i - 18) * 3, i + 2))
  const spends = ['Race Reincarnation: Froglok', 'Class Reincarnation: Monk', 'Class Reincarnation: Enchanter', 'Class Reincarnation: Paladin']
    .map((ability) => ({ ts: at(5), ability, cost: 0 }))
  for (const [levels, lastMin] of [[[ding(-60, 55), ...ladder], 360], [[ding(-60, 55), ...ladder.slice(0, 30)], 262], [[ding(-60, 55)], 8]] as const) {
    const snap = snapOf(levels, lastMin)
    const [row0] = reincarnationClimbs({ levels, spends, snap })
    const reincarnation = runReincarnation({ combo: COMBO, levels, spends, now: at(400) })
    const guide = guideJourney({ combo: COMBO, levels, reincarnation, manualStart: null, now: at(400) })
    assert.ok(guide)
    const overlay = runRead(guide, levels, LEVEL_CAP)
    assert.ok(overlay)
    assert.equal(guide.startTs, row0.ts)
    assert.equal(overlay.startTs, row0.ts)
    assert.equal(overlay.startLevel, 1)
    assert.equal(overlay.reachedTs, row0.reachedTs)
    const elapsed = row0.play?.elapsedMs ?? -1
    assert.ok(elapsed > 0)
    assert.equal(row(viewOf(overlay, snap), 'run-time').value, fmtDuration(elapsed))
    if (levels.length === 1) continue // no level-up yet: the Guide has no level to file the time under
    const real = guideJourneyElapsed({ snap, dings: levels, spends, from: row0.ts, to: row0.reachedTs ?? undefined })
    const ms = real.gold.reduce((sum, r) => sum + r[3], 0) * HOUR
    assert.ok(Math.abs(ms - elapsed) < 1000, `Guide ${String(ms)}, panel ${String(elapsed)}`)
  }
})

test('one reader: both windows ask useGuideRun, and the overlay keys it on the character on screen', () => {
  const src = (p: string): string => readFileSync(new URL(`../src/renderer/src/${p}`, import.meta.url), 'utf8')
  const overlay = src('overlay/xpRun.tsx')
  for (const s of [overlay, src('features/leveling/guide/useGuideJourney.ts')]) {
    assert.match(s, /useGuideRun\(\{[^}]*\bspends\b/, 'with the reincarnation lines')
    assert.doesNotMatch(s, /guideJourney\(/)
  }
  // Read only while picked, from the storage every window shares, and never without a character.
  assert.match(overlay, /useOverlayModule<ComboSnap>\('combo', EMPTY_COMBO, on\)/)
  assert.match(overlay, /useOverlayModule<LevelingSnap>\('leveling', EMPTY_LEVELING, on\)/)
  assert.match(overlay, /character: on \? character : null/)
  assert.match(overlay, /useGuidePrefs\(\)/)
})
