// shared/exportWitness.ts — THE `exportWitness` MODULE'S SHAPE, and what two readers of an inventory export ask of it:
// which copies the log shows LEAVING between two exports (the probably-moved rule, AO1, owner 2026-12-07;
// shared/outputs/storageSnapshots.ts), and the character's own `/who` row nearest before one (fork #43: its classes and
// race are the one thing in the log that names the loadout in play; shared/loadoutGear.ts `guessLoadout`).
//
// The engine folds it (`export_witness.rs`, whose header has the lines). Pure: main asks for the state once per export
// (main/inventory/exportWitness.ts) and keeps none of it.

import { normalizeClasses, type WhoStated } from './loadoutGear'

export const EXPORT_WITNESS_MODULE = 'exportWitness'

/** One line that took copies away: when, the item as the line spells it, how many at least. */
type Left = [ts: number, item: string, n: number]

/** The module's published state, each list oldest first. */
export interface ExportWitness {
  /** the first stamped line the engine read; null for a log with none */
  first: number | null
  /** the newest leaving line the module has let go of for room; null while it holds them all */
  dropped: number | null
  left: Left[]
  who: WhoStated[]
}

const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

function leftOf(raw: unknown): Left | null {
  if (!Array.isArray(raw)) return null
  const [ts, item, n] = raw as unknown[]
  return isNumber(ts) && typeof item === 'string' && isNumber(n) ? [ts, item, n] : null
}

function whoOf(raw: unknown): WhoStated | null {
  if (raw === null || typeof raw !== 'object') return null
  const { ts, classes, race } = raw as { ts?: unknown; classes?: unknown; race?: unknown }
  const known = normalizeClasses(classes)
  if (!isNumber(ts) || known === null) return null
  return typeof race === 'string' && race !== '' ? { at: ts, classes: known, race } : { at: ts, classes: known }
}

/** The served state, or null when it is not one. */
export function parseExportWitness(state: unknown): ExportWitness | null {
  if (state === null || typeof state !== 'object') return null
  const { first, dropped, left, who } = state as Record<keyof ExportWitness, unknown>
  if (!Array.isArray(left) || !Array.isArray(who)) return null
  return {
    first: isNumber(first) ? first : null,
    dropped: isNumber(dropped) ? dropped : null,
    left: left.map(leftOf).filter((l) => l !== null),
    who: who.map(whoOf).filter((w) => w !== null)
  }
}

/** Copies leaving per held-count key (raw lowercased name) in [from, to]. */
export function outflowBetween(w: ExportWitness, from: number, to: number): Map<string, number> {
  const out = new Map<string, number>()
  for (const [ts, item, n] of w.left) {
    if (ts < from || ts > to) continue
    const k = item.toLowerCase()
    out.set(k, (out.get(k) ?? 0) + n)
  }
  return out
}

/** A row printed this long after the export still counts as its `/who` (the log stamps whole seconds). */
const AFTER_MS = 2_000

/** The character's newest own row at or before an export written at `at`, or null. */
export function ownWhoBefore(w: ExportWitness, at: number): WhoStated | null {
  let best: WhoStated | null = null
  for (const row of w.who) if (row.at <= at + AFTER_MS && (best === null || row.at >= best.at)) best = row
  return best
}

/** An archived log's first and last line, as `logStampKey` writes them. */
export interface ArchivedSpan {
  firstStamp: string
  lastStamp: string
}

/**
 * Do the lines the engine holds cover everything from `from` on? Without the whole window a fall in count cannot be
 * called unexplained, so the rule is then not applied at all.
 *
 * - Lines let go for room from then on: no.
 * - A log that begins later was started later, or its older lines were ARCHIVED (the live log starts again empty and the
 *   next launch reads only that). `archived` tells the two apart: a span that ends after `from` holds lines of the
 *   window. It is no gap when the engine read those lines itself (an archive made in this session, or one put back),
 *   which the first line tells only for a character with one log.
 */
export function coversFrom(w: ExportWitness, from: number, archived: readonly ArchivedSpan[], log: { one: boolean; key: (ms: number) => string }): boolean {
  if (w.dropped !== null && w.dropped >= from) return false
  const since = log.key(from)
  const first = w.first === null ? null : log.key(w.first)
  return !archived.some((a) => a.lastStamp > since && !(log.one && first !== null && first <= a.firstStamp))
}

/** Can the archives change `coversFrom`? Only then are they read. */
export function archivesMatter(w: ExportWitness, from: number, one: boolean): boolean {
  return !one || w.first === null || w.first > from
}
