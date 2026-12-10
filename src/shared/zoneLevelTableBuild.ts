// zoneLevelTableBuild.ts - the dev-time half of the Where to level table (zoneLevelTable.ts): the
// derived dots and the ZEM choice, the two rules `scripts/gen-zone-level-table.mts` bakes. Pure and
// node-tested; nothing in the app calls it at runtime (owner, 2026-12-09: computed at dev time).

import { conShares, type LevelDot, type TableSpan, type ZemSource } from './zoneLevelTable'

/** The level steps a dot is drawn at: 1, then every 5 to the cap (the wiki's own columns). */
export function levelSteps(cap: number): number[] {
  const out = [1]
  for (let l = 5; l <= cap; l += 5) out.push(l)
  return out
}

/** What a dot is derived from: the zone's counted mob levels, its band, and the wiki's spans. */
export interface DotEvidence {
  levels: readonly number[]
  band?: { lo: number; hi: number; n: number }
  spans: readonly TableSpan[]
}

/** The range a derived dot reads: the band on 5 or more mobs, else the wiki's first span, else the band. */
function dotRange(e: DotEvidence, cap: number): { lo: number; hi: number } | undefined {
  if (e.band !== undefined && e.band.n >= 5) return e.band
  if (e.spans.length > 0) return { lo: e.spans[0].min, hi: e.spans[0].max ?? cap }
  return e.band
}

/**
 * A dot derived from the mob levels at one step, for a zone whose wiki row marks no column:
 *   * inside the range: efficient when at least 15% of the mobs con light blue to yellow, else slow;
 *   * up to 3 levels under or 5 over it: possible but slow;
 *   * 4 to 8 under it with most mobs conning red: possible, not recommended;
 *   * "only for specific reasons" is the wiki's judgement and is never derived.
 */
export function deriveDot(step: number, e: DotEvidence, cap: number): LevelDot | null {
  const range = dotRange(e, cap)
  if (range === undefined) return null
  const share = conShares(e.levels, step)
  const counted = e.levels.length > 0
  const good = counted ? share[2] + share[3] + share[4] + share[5] : 1
  if (step >= range.lo && step <= range.hi) return good >= 0.15 ? 'efficient' : 'inefficient'
  if (step >= range.lo - 3 && step <= range.hi + 5) return 'inefficient'
  if (step >= range.lo - 8 && step < range.lo && counted && share[6] >= 0.5) return 'notRecommended'
  return null
}

export interface ZemInputs {
  /** the zone page's ZEM percent (75 = 100%); absent when the page states none */
  wikiPct?: number
  /** a ratio to the anchor zone measured from the logs, proven or not */
  measured?: { relative: number; proven: boolean }
  /** the anchor zone's wiki percent the ratios scale to */
  anchorPct: number
  /** the average of the wiki's percents */
  averagePct: number
}

/** The ZEM a row ranks by: proven, then measured, then the wiki's, then the flagged average. */
export function resolveZem(x: ZemInputs): { pct: number; source: ZemSource; wikiPct?: number } {
  const wiki = x.wikiPct === undefined ? {} : { wikiPct: x.wikiPct }
  if (x.measured !== undefined) {
    return { pct: Math.round(x.measured.relative * x.anchorPct), source: x.measured.proven ? 'proven' : 'measured', ...wiki }
  }
  if (x.wikiPct !== undefined) return { pct: x.wikiPct, source: 'wiki' }
  return { pct: x.averagePct, source: 'est' }
}
