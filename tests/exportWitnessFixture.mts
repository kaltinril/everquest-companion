// THE OLD READS OF THE LOG, kept as the oracle the engine's `exportWitness` module is held to: main reread the live
// log's tail for what left between two exports (up to 32 MB) and for the `/who` before one (up to 8 MB) until
// 2027-01-01. Copied from `main/inventory/logOutflow.ts` and `shared/loadoutWho.ts` as they were; nothing ships them.

import { parseEqTimestamp } from '../src/shared/spellKey'
import { normalizeClasses, type WhoStated } from '../src/shared/loadoutGear'

const DESTROY = /^You successfully destroyed (\d+) (.+)\.$/
const OFFER = /^You offered (\d+) (.+) to .+\.$/
const SALE = /^You receive .+ from .+ for the (.+?)\(s\)\.$/
const WHO = /^\s*(?:\* RIP \*\s*)?(?:AFK\s+)?\[\d+ ([A-Z]{3}(?:\/[A-Z]{3})*)\] (\S+?)(?: \(([^)]*)\))?(?: <[^>]*>)?\s+ZONE: /

function leaving(line: string): [string, number] | null {
  const d = DESTROY.exec(line) ?? OFFER.exec(line)
  if (d) return [d[2], Number(d[1])]
  const s = SALE.exec(line)
  return s ? [s[1], 1] : null
}

/** Copies leaving per held-count key in [from, to], or null when the text does not cover it. */
export function outflowFromText(text: string, whole: boolean, from: number, to: number): Map<string, number> | null {
  const out = new Map<string, number>()
  let first: number | null = null
  for (const raw of text.split(/\r?\n/)) {
    if (raw.length < 28 || !raw.startsWith('[')) continue
    const ts = parseEqTimestamp(raw.slice(1, 25))
    if (ts === 0) continue
    first ??= ts
    if (ts < from || ts > to) continue
    const hit = leaving(raw.slice(27).trimEnd())
    if (hit === null) continue
    const k = hit[0].trim().toLowerCase()
    out.set(k, (out.get(k) ?? 0) + hit[1])
  }
  if (!whole && (first === null || first > from)) return null
  return out
}

function ownWhoRow(line: string, names: ReadonlySet<string>): WhoStated | null {
  if (line.length < 28 || !line.startsWith('[')) return null
  const close = line.indexOf('] ')
  if (close < 0) return null
  const m = WHO.exec(line.slice(close + 2))
  if (m === null || !names.has(m[2].toLowerCase())) return null
  const at = parseEqTimestamp(line.slice(1, close))
  const classes = normalizeClasses(m[1].split('/'))
  if (at === 0 || classes === null) return null
  const race = m[3]?.trim()
  return race === undefined || race === '' ? { at, classes } : { at, classes, race }
}

/** The newest of the character's own `/who` rows printed at or before `at` (2 s after is allowed), or null. */
export function ownWhoFromText(text: string, names: readonly string[], at: number): WhoStated | null {
  const want = new Set(names.map((n) => n.toLowerCase()))
  let best: WhoStated | null = null
  for (const line of text.split(/\r?\n/)) {
    if (!line.includes('ZONE: ')) continue
    const row = ownWhoRow(line, want)
    if (row !== null && row.at <= at + 2_000 && (best === null || row.at >= best.at)) best = row
  }
  return best
}

/** The module's state as the old patterns read the text: every leaving line and own row, in log order. */
export function witnessFromText(text: string, name: string): { first: number | null; dropped: null; left: [number, string, number][]; who: { ts: number; classes: string[]; race?: string }[] } {
  const stamped = text.split(/\r?\n/).filter((l) => l.length >= 28 && l.startsWith('[') && parseEqTimestamp(l.slice(1, 25)) !== 0)
  const names = new Set([name.toLowerCase()])
  return {
    first: stamped.length === 0 ? null : parseEqTimestamp(stamped[0].slice(1, 25)),
    dropped: null,
    left: stamped.flatMap((l): [number, string, number][] => {
      const hit = leaving(l.slice(27).trimEnd())
      return hit === null ? [] : [[parseEqTimestamp(l.slice(1, 25)), hit[0].trim(), hit[1]]]
    }),
    who: stamped.flatMap((l) => {
      const row = l.includes('ZONE: ') ? ownWhoRow(l, names) : null
      return row === null ? [] : [{ ts: row.at, classes: [...row.classes], ...(row.race === undefined ? {} : { race: row.race }) }]
    })
  }
}
