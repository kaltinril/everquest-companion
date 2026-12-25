// aaRankLists.ts — an AA Description's per-rank lists (`2/5/10%`) carried to a higher rank count, `?`
// for each rank no source prices. One copy for both places a top rank outgrows its text: the wiki's own
// rank label (scripts/sources/generalAas.ts `rankText`, the 2026-12-14 page's `Ranks 1–4` on an 8-rank
// row) and a top the game raised before the wiki (aaOfficial.ts). Pure.

/** A per-rank list of the Description, whole, its `?` for the ranks no source states included (`2/5/10%`, `10/20/30/?%`). */
const RANK_LIST = /(?:\d+(?:\.\d+)?|\?)%?(?:\s*\/\s*(?:\d+(?:\.\d+)?|\?)%?)+/g

/** The Description's effect lists (before its `Requirements:`) of `from` values, carried to `ranks` ranks with `?`. */
export function padRankLists(text: string, from: number, ranks: number): string {
  if (ranks <= from) return text
  const at = text.search(/Requirements:|\bRequires\b/)
  const body = at < 0 ? text : text.slice(0, at)
  const more = '/?'.repeat(ranks - from)
  const padded = body.replace(RANK_LIST, (list) => {
    if (list.split('/').length !== from) return list
    return list.endsWith('%') && list.indexOf('%') === list.length - 1 ? `${list.slice(0, -1)}${more}%` : `${list}${more}`
  })
  return at < 0 ? padded : padded + text.slice(at)
}

/** The Description with one rank's `?` filled in its effect list of `ranks` values; null when no such list
 *  holds a `?` there (stated already). Used by a correction's `valueAt` (aaOfficial.ts). */
export function withRankValue(text: string, ranks: number, rank: number, value: number): string | null {
  const at = text.search(/Requirements:|\bRequires\b/)
  const body = at < 0 ? text : text.slice(0, at)
  const filled = body.replace(RANK_LIST, (list) => {
    const parts = list.split('/')
    if (parts.length !== ranks || rank > ranks || !parts[rank - 1].includes('?')) return list
    return parts.map((p, i) => (i === rank - 1 ? p.replace('?', String(value)) : p)).join('/')
  })
  return filled === body ? null : filled + text.slice(body.length)
}

/** The Description's `Requirements: Level <list>`: one level for every rank, or one a rank (`12/30/50`, `51/?/?`). */
const LEVELS = /(Requirements:\s*Level\s+)((?:\d+|\?)(?:\s*\/\s*(?:\d+|\?))*)/i

/** The Description with one rank's level set in its level list, `?` for any rank between; null when it
 *  states that level already or states no level list. Used by a correction's `levelAt` (aaOfficial.ts) and
 *  by the wiki's own `Rank 4 Granted at level 55` label (scripts/sources/generalAas.ts `rankText`). */
export function withRankLevel(text: string, ranks: number, rank: number, level: number): string | null {
  const m = LEVELS.exec(text)
  if (m === null) return null
  const listed = m[2].split('/').map((v) => v.trim())
  const levels = listed.length === 1 ? Array.from({ length: ranks }, () => listed[0]) : listed
  if (levels[rank - 1] === String(level)) return null
  while (levels.length < rank) levels.push('?')
  levels[rank - 1] = String(level)
  return text.replace(LEVELS, `$1${levels.join('/')}`)
}

/** One rank's own sentence after the row's requirements, as the wiki writes the Kunark tops since 2026-12-23:
 *  `Rank 8 Increases your melee avoidance by 25%. Requirements: Level 55.` or `Rank 7 Requires level 51 and ...`. */
const RANK_NOTE = /\s*\bRank\s+(\d+)\s+(?:Requires\s+level\s+(\d+)\s+and\b(?:[^.]|\.(?=\d))*\.|(?:[^.]|\.(?=\d))*\.\s*Requirements:\s*Level\s+(\d+)\s*\.)/gi

/**
 * The text without those sentences, and the level each one states for its rank. They are the rank's, never the
 * row's: read as the row's, Combat Agility (Level 1, rank 8 at 55) would start at 55. A text whose only
 * `Requirements:` stands after its rank sentences states the row's, so it comes back whole.
 */
export function splitRankNotes(text: string): { text: string; levels: ReadonlyMap<number, number> } {
  const levels = new Map<number, number>()
  const rest = text.replace(RANK_NOTE, (_s, rank: string, first?: string, last?: string) => {
    levels.set(Number(rank), Number(first ?? last))
    return ''
  })
  return levels.size > 0 && /Requirements:/i.test(rest) ? { text: rest, levels } : { text, levels: new Map() }
}
