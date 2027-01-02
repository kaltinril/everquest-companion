// xpRows.ts — the PURE shaping behind the XP overlay (JOS-195): a progression snapshot, this
// character's loot, and one slice, turned into the exact strings that window prints.
//
// No React, no MUI, no `window.eqOverlay`. VALUE imports are RELATIVE, never `@shared/*` — that
// alias exists only inside the vite build and the node runner would not resolve it — so
// tests/xpOverlay.test.mts drives every rule here under plain tsx. Same constraint
// aaPaceRows.ts / rangeStatsRows.ts / overviewLevelingData.ts already document.
//
// ─────────────────────────────────────────────────────────────────────────────────────────
// IT DERIVES NOTHING OF ITS OWN. Every number below already exists somewhere:
//
//   the pace      `rangeStats` (shared/progressionStats.ts) — the drag-select panel's own query
//   the slice     `resolveSlice` (shared/timeslice.ts) — the Leveling tab's own control, JOS-130
//   the level ETA `levelEta` (shared/levelEta.ts) — the Overview card's own four gates
//   the AA read   `aaEta` (shared/aaPace.ts) — JOS-36/11, the read that survives the cap
//   the motes     `potentialRates` → `windowItemRows` (shared/lootRates.ts) — JOS-78's own rate
//
// So a number in this window and the same number on the Leveling tab cannot disagree: there is
// one arithmetic and this file only chooses the words. That is the whole point of the ticket's
// "fed from the same selectors the Leveling tab uses".
//
// ─────────────────────────────────────────────────────────────────────────────────────────
// AA IS A SECOND PACE, NOT A CONSOLATION PRIZE FOR THE CAP (JOS-202).
//
// The first cut swapped the pace row's SUBJECT at the cap: levels while the bar was stated, AA once
// it was not. That is the wrong shape, because the two are not alternatives — a character in their
// forties is filling a level bar and an AA bar at the same time, and the owner wants both read at a
// glance. So the pace checklist entry draws ONE ROW PER MEASURE THE LOG STATES, exactly as the
// motes entry draws one row per tier observed:
//
//   'xp'  levels of progress per hour — while the game is still stating a level-bar percentage.
//   'aa'  AA completions per hour, with the ability points they paid riding as the row's detail.
//
// WHEN EACH ONE IS THERE, and why:
//   · the levels row goes away AT THE CAP (`atCap`) and only there — every levels number is built
//     on stated percentages, and at max level the game stops stating them. A permanent em-dash is
//     a row a capped character closes the window over.
//   · the AA row is drawn ALWAYS (owner ruling, 2026-08-10). AAs are earned below the cap in this
//     game, so "no completion in this slice" is not "AA does not apply to you" — it is a measured
//     0.00, exactly the reading the cap case has always printed, and exactly what the levels row
//     does below the cap when an hour of farming moved no bar. Gating it on a completion made the
//     row appear and disappear under a user who is watching a rate, which is the one thing a rate
//     display must not do. (The Leveling tab's `aaRateText` still says nothing about AA in a
//     silent window; that is a page with other things on it, this is a four-row meter whose
//     subject is pace.)
//
// The two rates are the same denominator (active time, stated once under the rows), so they read
// against each other, and the AA pair (completions · points) is printed together for the reason the
// Leveling tab prints it together: they are equal until an item-shop bottle is running and diverge
// while one is, and that divergence is the whole reading.
//
// The PROJECTION row still switches: 'Next level' while there is a bar to finish, 'Next AA' once
// there is not. It is one row and one question ("what lands next"), and at the cap the level half
// of it has no answer at all.
//
// THE AA WAIT IS INFERRED AND WEARS THE WORD (`AA_EST`). The log carries no AA-experience line
// anywhere — there is no bar position to sum — so it is projected from the rhythm of recent
// completions. The level ETA is a different kind of claim (a sum of stated percentages divided by
// a measured pace) and does not wear it; both are still `~`.

import type { LootEvent, ProgressionSnap } from '@shared/types'
import type { RangeStats } from '@shared/progressionStats'
import type { RunRead } from '@shared/runSlice'
import type { Timeslice } from '@shared/timeslice'
import { rangeStats } from '../../../shared/progressionStats'
import { sideFloor, type FloorGroup } from '../../../shared/progressionFloors'
import { climbPartial } from '../../../shared/reincarnationClimbs'
import { runFinished, runLevels } from '../../../shared/runSlice'
import { ETA_ABSURD_MS, atCap, levelEta } from '../../../shared/levelEta'
// The header's level is the STATED fact now (JOS-192) — the later of your last ding and your own
// `/who` row — because the ding series says nothing across a loadout swap, which is the one moment
// the number on a floating window is most likely to be wrong.
import { currentLevelRead, type LevelStatement } from '../../../shared/currentLevel'
import { aaEta } from '../../../shared/aaPace'
import { potentialRates, xpRowVisible, type MoteRateRow, type XpFigures, type XpRowId } from '../../../shared/xpOverlay'
import { moteItemPoints, type MoteTable } from '../../../shared/moteCalc'
// WHICH HOUR (JOS-288). The union, the default and the just-arrived gate live in
// shared/rateBasis.ts; this file picks halves of pairs and chooses words. The REFUSAL SENTENCE that
// lives there too is no longer read here — it was a row hover, and JOS-358 took those.
import {
  RATE_BASIS_DEFAULT,
  basisMs,
  basisRead,
  pickRate,
  type BasisRead,
  type RateBasis
} from '../../../shared/rateBasis'
import { AA_EST, aaEtaValue } from '../features/leveling/aaPaceRows'
import { NONE, basisSpanText, coinText, levelsText } from '../features/leveling/rangeStatsRows'
import { fmtDuration } from '../features/leveling/levelChartGeometry'
import {
  formatAaRate,
  formatDropRate,
  formatLevelRate,
  formatPlatRate,
  formatPointRate
} from '../lib/formatRate'

/**
 * One printed row: a label, a number, its unit, and a dim trailing detail.
 *
 * THERE IS NO HOVER FIELD ANY MORE (JOS-358, owner ruling from hands-on testing: the overlay
 * windows keep tooltips only in the title bar, and the bars get none). Every row here used to carry
 * a `title` clause — what it measures, or why it was withheld — and this file built four of them.
 * They are DELETED rather than left unread: a view-model field nothing renders is the "hide it"
 * the ruling forbids, and the next reader would wire it back.
 *
 * WHAT REPLACED THEM, so the honesty is not quietly gone with the strings:
 *   · a withheld rate is still an EM-DASH and the window still prints `· too short to rate` beside
 *     the span, in the open (XpOverlay.tsx `xp-too-short`) — the reason a reader can act on;
 *   · an inferred wait still wears `AA_EST` on the row itself;
 *   · the full sentences live on the Leveling tab, which is the surface with room for them
 *     (`ETA_BLOCKED_TITLE` is unchanged and still read by the Overview card).
 */
export interface XpOverlayRow {
  /** stable id — the React key and the e2e's handle (`xp-row-<id>`). */
  id: string
  /** which checklist entry switches this row off (shared/xpOverlay.ts). */
  row: XpRowId
  label: string
  /** the number itself, or the em-dash. Never '0' for something unknown. */
  value: string
  /** small suffix on the value's baseline; '' when the value stands alone. */
  unit: string
  /** dim trailing context — 'to 44', 'none here'. '' when there is none. */
  detail: string
  /** What the slice holds in all, for the Total column (fork issue #63, xpTotalRow.tsx): '12', '5pp 1sp', '0.43 lvl'.
   *  Absent on a row that has none; a figure that is a RATE never goes here. */
  total?: string
  /** The Both | Hourly | Total choice that leaves this row out, and the one that leaves out its detail (`xpFigureRows`). */
  offOn?: XpFigures
  detailOffOn?: XpFigures
  /** true ⇒ the row wears `AA_EST`. Only ever the AA wait — see the header. */
  inferred: boolean
}

export interface XpOverlayView {
  rows: XpOverlayRow[]
  /**
   * 'over 1h 0m elapsed' — ONE span for the whole window, stated once rather than repeated on every
   * row (the WindowDropsPanel rule). A rate that never stated its span lets one drop in five
   * minutes read as a confident 12/hr.
   *
   * IT IS THE TIME SPENT IN THIS SCOPE (owner ruling 2, JOS-288) and it is the DENOMINATOR the rates
   * above divided by, which are the same number by construction — the window states one hour and
   * measures over it, rather than showing a span and dividing by something else.
   */
  span: string
  /** Which hour is in force — what the toggle renders as its state. */
  basis: RateBasis
  /**
   * false ⇒ this stretch is under `RATE_MIN_MS` and every rate on the window is an em-dash with its
   * reason. Surfaced so the window can say so once, beside the span, instead of leaving four blanks.
   */
  measurable: boolean
  /** The level the log last STATED, or null (the header chip is omitted). */
  level: number | null
  /** '/who' or 'Nh ago' beside that number, '' when the bare number is the whole fact. */
  levelCue: string
  /** The header chip's hover: which line stated the level, and how long ago. '' when there is
   *  no level to state. */
  levelTitle: string
  /** The slice gained experience the log stated no percentage for — this window speaks AA. */
  atCap: boolean
  /** The Run filter only: older history was trimmed inside the run, so its time and rates are not stated. */
  partial: boolean
}

/** '1.42 lvl/hr' → `{ value: '1.42', unit: 'lvl/hr' }`; '—' → `{ value: '—', unit: '' }`. The
 *  aaPaceRows split, applied to the same rate vocabulary. */
function split(s: string): { value: string; unit: string } {
  const i = s.indexOf(' ')
  return i < 0 ? { value: s, unit: '' } : { value: s.slice(0, i), unit: s.slice(i + 1) }
}

/**
 * A rate, or the em-dash. Null is "the log did not state it", never zero.
 *
 * SINCE JOS-288 IT IS ALSO WHERE THE JUST-ARRIVED GATE FIRES, and this is the right seam for it:
 * `pickRate` returns null when the denominator in force is under `RATE_MIN_MS`, so the em-dash rule
 * this function already enforced covers the new refusal without a second branch anywhere. The gate
 * is a DISPLAY decision and stays here — `rangeStats` keeps measuring, and the golden windows keep
 * pinning what it measured.
 */
function rate(n: number | null, fmt: (v: number) => string): string {
  return n == null ? NONE : fmt(n)
}

// JOS-358 DELETED THE ROW HOVERS from this file: `XP_TITLE`, `AA_RATE_TITLE` and the `rowTitle`
// wrapper that appended the refusal to a withheld row. See `XpOverlayRow` for the argument and for
// where each of those sentences still lives. The WORD for the hour in force is on the footer's
// basis toggle, which is where a reader can also change it.

/** The LEVELS pace. Drawn while the game is still stating a level-bar percentage; see the header
 *  for why it is absent at the cap rather than an em-dash. */
function levelsRow(stats: RangeStats, read: BasisRead, cut: boolean): XpOverlayRow {
  const r = split(rate(pickRate(read, stats.levelsPerHourActive, stats.levelsPerHourWall), formatLevelRate))
  return {
    id: 'xp',
    row: 'xp',
    label: 'XP',
    value: r.value,
    unit: r.unit || 'lvl/hr',
    detail: '',
    total: cut ? PARTIAL : `${levelsText(stats.levelEquiv, stats.expSamples, stats.expUnstated)} lvl`,
    inferred: false
  }
}

/**
 * The AA pace — completions per hour, with the points those completions paid as the row's detail.
 *
 * BOTH NUMBERS ARE THE LEVELING TAB'S (`aaPerHourActive` / `aaPointsPerHourActive`, the pair
 * `aaRateText` prints in one chip), in the tab's own spellings. Nothing is divided here.
 * The detail is empty rather than an em-dash when the slice has no active time to divide by: a
 * dim trailing '-' beside a value that is already an em-dash says the same nothing twice.
 * The TOTAL is the points, which is what a player spends; the detail is a rate, so Total drops it.
 */
function aaRow(stats: RangeStats, read: BasisRead, cut: boolean): XpOverlayRow {
  const r = split(rate(pickRate(read, stats.aaPerHourActive, stats.aaPerHourWall), formatAaRate))
  const points = pickRate(read, stats.aaPointsPerHourActive, stats.aaPointsPerHourWall)
  return {
    id: 'aa',
    row: 'xp',
    label: 'AA',
    value: r.value,
    unit: r.unit || 'AA/hr',
    detail: points == null ? '' : formatPointRate(points),
    detailOffOn: 'total',
    total: cut ? PARTIAL : `${stats.aaGained.toLocaleString()} ${stats.aaGained === 1 ? 'pt' : 'pts'}`,
    inferred: false
  }
}

/**
 * The PACE rows — one per measure the log is stating (JOS-202). The order is levels then AA: the
 * bar you are watching first, the bar you are also filling second, and at the cap only the second
 * one exists.
 */
function paceRows(stats: RangeStats, read: BasisRead, cut: Cuts): XpOverlayRow[] {
  const rows: XpOverlayRow[] = []
  if (!atCap(stats)) rows.push(levelsRow(stats, read, cut.levels))
  // UNCONDITIONAL (see the header): a slice holding no completion reads a measured 0.00, never a
  // missing row. Nothing about the cap enters this decision — and nothing about the JOS-288 gate
  // does either: the row is always DRAWN, and what changes is whether it has earned a number.
  rows.push(aaRow(stats, read, cut.aa))
  return rows
}

/** `partial`, the Reincarnations panel's word for a stretch whose older history was trimmed. */
const PARTIAL = 'partial'

/** Which totals the slice cannot give, because part of their own history was trimmed. */
interface Cuts {
  levels: boolean
  aa: boolean
  coin: boolean
}

/**
 * THE RUN'S OWN TIME (rookie6256, fork issue #58: "the time it takes you to hit 55"): the hour in force
 * as the number, the other one beside it. `To 55` once the cap is reached; `Time` while it climbs.
 */
function runTimeRow(run: RunRead, stats: RangeStats, o: { read: BasisRead; partial: boolean }): XpOverlayRow {
  // A time is a total, not a rate: Hourly leaves the row out, and the span line still states the hours.
  const { read, partial } = o
  const other: RateBasis = read.basis === 'active' ? 'elapsed' : 'active'
  return {
    id: 'run-time',
    row: 'xp',
    label: run.reachedTs === null ? 'Time' : `To ${String(run.target)}`,
    value: partial ? PARTIAL : fmtDuration(read.ms),
    unit: partial ? '' : read.word,
    detail: partial ? '' : `${fmtDuration(basisMs(other, stats))} ${other}`,
    offOn: 'hourly',
    inferred: false
  }
}

/**
 * The pace rows on the Run filter: the same rows, with the levels the run covers as the XP row's detail, and
 * the run's time above them. Those levels come from the dings, which are never trimmed, so they stand even
 * when the time is partial. Any other slice: the pace rows alone.
 */
function runPaceRows(run: RunRead | null | undefined, stats: RangeStats, o: { read: BasisRead; partial: boolean; cut: Cuts }): XpOverlayRow[] {
  const paces = paceRows(stats, o.read, o.cut)
  if (!run) return paces
  const levels = { detail: runLevels(run), detailOffOn: 'hourly' as const }
  return [runTimeRow(run, stats, o), ...paces.map((r) => (r.id === 'xp' ? { ...r, ...levels } : r))]
}

/**
 * The hour in force, and what a run is missing of its record. A run cut short states no time and no
 * rate (the Reincarnations panel's rule): `measurable` false is what every rate already refuses on.
 * `partial` is false on any other slice; `cut` says, on every slice, which totals are short.
 */
function basisOf(args: XpRowsArgs, stats: RangeStats): { read: BasisRead; partial: boolean; cut: Cuts } {
  const { run, snap } = args
  const read = basisRead(args.basis ?? RATE_BASIS_DEFAULT, stats)
  const cut = cutsOf(args, stats)
  if (!run) return { read, partial: false, cut }
  const climb = { snap, ts: run.startTs, dings: run.dings }
  const partial = climbPartial(stats, climb)
  // Dings this snapshot does not hold: a stretch of log is missing from it whole, AA and XP with it.
  const hole = climbPartial({ ...stats, clipped: false }, climb)
  return {
    read: partial ? { ...read, measurable: false } : read,
    partial,
    cut: { levels: cut.levels || hole, aa: cut.aa || hole, coin: partial || stats.coinClipped }
  }
}

/** Each total against its OWN column's floor: a log that outgrew its kills has not lost its coin. A slice
 *  with a zone also needs the zone visits. AA gains and the loot ledger are never trimmed. */
function cutsOf({ snap, slice }: XpRowsArgs, stats: RangeStats): Cuts {
  const before = (group: FloorGroup): boolean => stats.t0 < sideFloor(snap, group)
  const zone = (slice.zoneKey !== null || slice.zoneExactKey !== null) && before('zone')
  return { levels: zone || before('exp'), aa: zone, coin: zone || before('coin') }
}

/** The AA half of the projection row — inferred, and labelled so (see the header). */
function aaWaitRow(snap: ProgressionSnap, stats: RangeStats): XpOverlayRow {
  const n = snap.aaGainTs.length
  // The anchor is the LOG'S last completion measured against the LOG'S clock — `aaGainTs` is one
  // of the snapshot's uncapped columns, so its tail is always the real last one, and `lastTs` is
  // never `Date.now()` (this window is read while alt-tabbed out of a game that is not running).
  const eta = aaEta(stats, n > 0 ? snap.aaGainTs[n - 1] : null, snap, snap.lastTs)
  const value = aaEtaValue(eta)
  return {
    id: 'eta',
    row: 'eta',
    label: 'Next AA',
    value: value ?? NONE,
    unit: '',
    detail: value === null ? '' : AA_EST,
    inferred: true
  }
}

/**
 * The PROJECTION row: time to the next level, or (at cap) the wait for the next AA.
 *
 * A blocked estimate is an EM-DASH — never a number. The one-clause reason used to ride the row's
 * hover (`ETA_BLOCKED_TITLE`); JOS-358 took every hover off these rows, and the constant is
 * untouched and still read by the Overview card, so the two surfaces refuse in the same words
 * wherever there is room to print them.
 */
function etaRow(
  snap: ProgressionSnap,
  stats: RangeStats,
  level: LevelStatement | null | undefined,
  read: BasisRead
): XpOverlayRow {
  // `capped` is `atCap(stats)`, recomputed rather than passed: this function is at the repo's
  // measured `max-params` ceiling of 4 and the answer is a pure function of an argument it has.
  const capped = atCap(stats)
  // THE PROJECTION IS GATED WITH THE PACE IT IS BUILT ON (JOS-288). `levelEta` divides by
  // `levelsPerHourWall` — the very rate the row above just refused to quote — so a window showing
  // an em-dash for the pace and '~4m to 12' underneath it would be refusing and asserting the same
  // measurement in two lines. The AA wait is projected from completion GAPS rather than from a rate
  // and keeps its own gates (`AA_ETA_MIN_EVENTS`), so it is deliberately not caught here.
  if (!capped && !read.measurable) {
    return {
      id: 'eta',
      row: 'eta',
      label: 'Next level',
      value: NONE,
      unit: '',
      detail: '',
      inferred: false
    }
  }
  if (capped) return aaWaitRow(snap, stats)
  const eta = levelEta(snap, stats, level)
  if (eta.blocked !== null) {
    return {
      id: 'eta',
      row: 'eta',
      label: 'Next level',
      value: NONE,
      unit: '',
      detail: '',
      inferred: false
    }
  }
  // Past a day the estimate is a HORIZON rather than a duration — the Overview card's own rule,
  // spelled for a two-column row instead of a sentence.
  const absurd = eta.ms > ETA_ABSURD_MS
  return {
    id: 'eta',
    row: 'eta',
    label: 'Next level',
    value: absurd ? '>1 day' : `~${fmtDuration(eta.ms)}`,
    unit: '',
    detail: `to ${eta.toLevel}`,
    inferred: false
  }
}

/**
 * The MOTE rows — one per type observed, most-looted first.
 *
 * THE ORDER IS THE OBSERVATION (shared/xpOverlay.ts states the whole argument): nothing in this
 * repo ranks the ten tiers, so the row at the top is the one that dropped most and never the one
 * anything here thinks is best.
 *
 * A slice with no mote gets ONE row saying so rather than nothing at all: a silently missing
 * section reads as a broken window, and "none here" is a measurement over a span the caption
 * beside it already states.
 *
 * FRAGMENTS OF POTENTIAL follow the motes (owner ask, 2026-11-12): the same ranks, a separate item,
 * so each rank seen gets its own row, labelled `<rank> frag`, under the same checklist entry.
 */
function moteRows(
  loot: readonly LootEvent[],
  slice: Timeslice,
  { stats, read, table }: { stats: RangeStats; read: BasisRead; table?: MoteTable | null }
): XpOverlayRow[] {
  const { motes, fragments } = potentialRates({
    events: loot,
    t0: slice.range.t0,
    t1: slice.range.t1,
    // BOTH halves of the slice (JOS-130). `spans` is already the zone's own time when the slice
    // carries a zone, so counting every zone's drops against it would put a rate under a
    // denominator it was never measured over.
    spans: stats,
    zoneKey: slice.zoneKey,
    zoneExactKey: slice.zoneExactKey
  })
  if (motes.length === 0 && fragments.length === 0) {
    return [
      {
        id: 'motes-none',
        row: 'motes',
        label: 'Motes',
        value: NONE,
        unit: '',
        detail: 'none here',
        inferred: false
      }
    ]
  }
  const line = (m: MoteRateRow, fragment: boolean): XpOverlayRow => {
    const r = split(rate(pickRate(read, m.perHourActive, m.perHourWall), formatDropRate))
    // THE COUNT IS NEVER GATED, only the rate. "3 looted in Befallen this session" is a fact about
    // the log that a short stretch does not make less true; "3.00 drops/hr" over ninety seconds is
    // the extrapolation. So the total keeps stating what was observed.
    return {
      id: `${fragment ? 'fragment' : 'mote'}-${m.key}`,
      row: 'motes',
      label: fragment ? `${m.tier} frag` : m.tier,
      value: r.value,
      unit: r.unit || 'drops/hr',
      detail: '',
      total: m.drops.toLocaleString(),
      inferred: false
    }
  }
  const potency = table == null ? null : potencyRow([...motes, ...fragments], table, read)
  return [...motes.map((m) => line(m, false)), ...fragments.map((m) => line(m, true)), ...(potency === null ? [] : [potency])]
}

/**
 * MOTE POTENCY PER HOUR (plan U7, EQB #154: "motes converted to a single potency figure"): every mote and fragment
 * rate above times the item upgrade points its own item window states (`Item Upgrade: N`, shared/moteCalc.ts, the
 * mote calculator's table), summed. Item points, not spell points: a spell takes the same grade for more (the hover
 * of the calculator says so); one number is the ask. A type the table has no grade for is left out of
 * the sum and the detail says how many were; with none valued there is no row. Null rate: the em-dash, as above.
 */
function potencyRow(rows: readonly MoteRateRow[], table: MoteTable, read: BasisRead): XpOverlayRow | null {
  let sum = 0
  let points = 0 // the total: count times points, over exactly the rows the rate sums
  let valued = 0
  let unrated = false
  for (const m of rows) {
    const pts = moteItemPoints(table, m.item)
    if (pts === undefined) continue
    valued++
    points += m.drops * pts
    const r = pickRate(read, m.perHourActive, m.perHourWall)
    if (r == null) unrated = true
    else sum += r * pts
  }
  if (valued === 0) return null
  const left = rows.length - valued
  return {
    id: 'mote-potency',
    row: 'motes',
    label: 'Potency',
    value: unrated ? NONE : sum.toFixed(1),
    unit: 'item pts/hr',
    detail: left > 0 ? `${String(left)} type${left === 1 ? '' : 's'} left out` : '',
    total: points.toLocaleString(),
    inferred: false
  }
}

/** Platinum per hour received in the slice, with the total; a measured zero when none came in.
 *  `partial`: coin lines inside the slice were trimmed, so the total is short and has no rate. */
function coinRow(stats: RangeStats, read: BasisRead, partial: boolean): XpOverlayRow {
  const perHour = partial ? null : pickRate(read, stats.coinPerHourActive, stats.coinPerHourWall)
  const r = split(rate(perHour == null ? null : perHour / 1000, formatPlatRate))
  return {
    id: 'coin',
    row: 'coin',
    label: 'Coin',
    value: r.value,
    unit: r.unit || 'pp/hr',
    detail: '',
    total: partial ? PARTIAL : coinText(stats.coinCopper),
    inferred: false
  }
}

export interface XpRowsArgs {
  snap: ProgressionSnap
  /** Every loot event this character has, oldest first (the `loot` module's snapshot). */
  loot: readonly LootEvent[]
  /** The slice in force — range, zone filter and wording, travelling as one object. */
  slice: Timeslice
  /** The user's row checklist. `undefined` ⇒ every row (shared/xpOverlay.ts). */
  visible: XpRowId[] | undefined
  /** `CharacterSnap.level` — the stated level fact. Absent ⇒ the ding tail stands in. */
  level?: LevelStatement | null
  /** WHICH HOUR the rates are per (JOS-288). Absent ⇒ `RATE_BASIS_DEFAULT`, which is `elapsed`. */
  basis?: RateBasis
  /** Each mote grade's item upgrade points (shared/moteCalc.ts `moteTable`, off the item windows); absent or null ⇒
   *  no Potency row, never a guessed one. */
  moteTable?: MoteTable | null
  /** The run the `run` slice measures (shared/runSlice.ts); absent or null on every other slice. */
  run?: RunRead | null
}

/**
 * The whole window, from one snapshot and one slice. EXACTLY ONE `rangeStats` call: the pace row,
 * the projection and the motes' denominator all read the same object, so nothing on screen can be
 * measured over a different stretch than the caption claims.
 */
export function xpOverlayView(args: XpRowsArgs): XpOverlayView {
  const { snap, loot, slice, visible, level, run } = args
  // BOTH halves of the zone membership travel (JOS-130 / JOS-291) — the tier key is null unless
  // the window is on `this tier`, so the default is the read this window has always given.
  const stats = rangeStats({
    snap,
    range: slice.range,
    zoneKey: slice.zoneKey,
    zoneExactKey: slice.zoneExactKey
  })
  const capped = atCap(stats)
  // ONE BASIS READ FOR THE WHOLE WINDOW, resolved beside the one `rangeStats` call and handed to
  // every row: the span line under the rows states the denominator, and a row measured over a
  // different one than the caption claims is the exact drift that line exists to prevent.
  const { read: basis, partial, cut } = basisOf(args, stats)
  const rows: XpOverlayRow[] = []
  if (xpRowVisible('xp', visible)) rows.push(...runPaceRows(run, stats, { read: basis, partial, cut }))
  // A finished run has nothing next: its time is the answer.
  if (xpRowVisible('eta', visible) && !runFinished(run)) rows.push({ ...etaRow(snap, stats, level, basis), offOn: 'total' })
  if (xpRowVisible('motes', visible)) rows.push(...moteRows(loot, slice, { stats, read: basis, table: args.moteTable }))
  if (xpRowVisible('coin', visible)) rows.push(coinRow(stats, basis, cut.coin))
  const read = currentLevelRead(level, snap)
  return {
    rows,
    span: partial ? 'partial: older history was trimmed' : basisSpanText(basis),
    basis: basis.basis,
    measurable: basis.measurable,
    level: read?.level ?? null,
    levelCue: read?.cue ?? '',
    levelTitle: read?.title ?? '',
    atCap: capped,
    partial
  }
}

/**
 * THE ROWS UNDER ONE CHOICE of Both | Hourly | Total, every row by the same rule (owner, 2027-01-01). Hourly empties each
 * total and Total empties each rate and its unit; a row or a detail that is only the other kind goes with it.
 */
export function xpFigureRows(rows: readonly XpOverlayRow[], figures: XpFigures): XpOverlayRow[] {
  return rows
    .filter((r) => r.offOn !== figures)
    .map((r) => {
      const detail = r.detailOffOn === figures ? '' : r.detail
      if (r.total === undefined || figures === 'both') return { ...r, detail }
      return figures === 'hourly' ? { ...r, detail, total: '' } : { ...r, detail, value: '', unit: '' }
    })
}

/** What the span line adds: why there is no rate, or why a total reads `partial`. Each only while such a figure is drawn. */
export function xpSpanNote(view: XpOverlayView, figures: XpFigures): 'short' | 'trimmed' | null {
  if (view.partial) return null // the span itself says it
  if (!view.measurable && figures !== 'total') return 'short'
  return xpFigureRows(view.rows, figures).some((r) => r.total === PARTIAL) ? 'trimmed' : null
}
