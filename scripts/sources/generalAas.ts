/**
 * The General AAs table of the wiki's `Alternate Advancement` page, row by row, for the
 * Tradeskills section (owner, 2026-11-20: "there are AA's that pertain to crafting, we should
 * somehow show stuff related to that"), and the sentence of the `Tradeskills` page that links to
 * that page (the 200 rule). Parsers only: scripts/gen-tradeskill-aas.mts reads the caches and
 * writes src/shared/tradeskillAaTable.generated.ts.
 *
 * WHY NOT classes.json. `parseAaTable` (classWiki.ts) keeps each AA's table, classes, levels and
 * cast for the level-up panel, and no ranks, cost or description. It also reads only rows written
 * on one line (`| Name || 3 || 2/4/6 || text`): the three rows the wiki writes one cell per line
 * (Full Potential, Widened Perception, Point Blank Fire on the 2026-11-20 cache) are not in
 * classes.json. This parser reads both layouts and keeps the four cells as the wiki writes them.
 *
 * NOTHING IS PICKED HERE. Every row of the table is kept; which of them bear on a tradeskill is
 * src/shared/tradeskillAa.ts, tested against the committed table. A row that does not have the
 * four cells, or whose rank count is no number, is named in `skipped`, never guessed at.
 */
import { padRankLists, withRankLevel } from '../../src/shared/aaRankLists'
import { plain, tableRows } from './classWiki'

/** One row of the General AAs table. */
export interface GeneralAaRow {
  name: string
  ranks: number
  /** The Cost cell as the wiki writes it: `2/4/6`, `3`, `1 for all ranks`. */
  cost: string
  /** The Description cell, wiki markup stripped to its display text. */
  text: string
}

export interface GeneralAaScan {
  rows: GeneralAaRow[]
  /** Rows the table holds that could not be read, each with the reason. */
  skipped: string[]
}

/** An en or em dash (U+2013, U+2014) with the spaces around it. */
const LONG_DASH = new RegExp(`\\s*[${String.fromCharCode(0x2013, 0x2014)}]\\s*`, 'g')

/** An external link with a label, `[https://... October 22, 2026 patch notes]` (Rampage, rev 207093). */
const EXTERNAL_LINK = /\[https?:\/\/[^\s\]]+\s+([^\]]+)\]/g

/**
 * A cell as the app may print it: wiki markup stripped to its display text (`plain`, and an external
 * link's label), and an em or en dash written as a spaced hyphen. The dash is the app's copy rule, not a
 * reading of the text: tests/copyNoEmDash.test.mts scans every string under src/shared, the generated
 * table included.
 */
export function cellText(cell: string): string {
  return plain(cell).replace(EXTERNAL_LINK, '$1').replace(LONG_DASH, ' - ')
}

/**
 * A row chunk's cells. The wiki writes a row on one line with `||` between cells, or one cell per
 * `|` line; a line that opens with neither continues the cell above it. A doubled row separator
 * (`|-` on two lines running, rev 215559, 2026-12-18, above Energetic Attunement) leaves its second
 * `|-` at the chunk's head: it is no cell (it read as a row named `-` and lost the row).
 */
export function aaCells(chunk: string): string[] {
  const cells: string[] = []
  for (const line of chunk.split('\n')) {
    if (line.startsWith('|}')) break
    if (line.startsWith('!') || line.startsWith('|+') || line.startsWith('|-')) continue
    if (line.startsWith('|')) cells.push(...line.slice(1).split('||'))
    else if (line.trim() !== '' && cells.length > 0) cells[cells.length - 1] += ` ${line}`
  }
  return cells.map(cellText)
}

/**
 * A Cost cell with the wiki's rank note taken off, the ranks it does not price written `?`. Since the
 * 2026-12-14 page (the Kunark ranks) a raised row prices only its first ranks and says which:
 * `2/3/4/5/6<br><small>Ranks 1–5</small>` on an 8-rank row reads `2/3/4/5/6 Ranks 1 - 5` and is
 * `2/3/4/5/6/?/?/?`, the form aaOfficial.ts gives a raised row; one price for the noted ranks is each
 * one's (`0 Ranks 1 - 3` on 4 ranks is `0/0/0/?`). Since rev 207093 one price can name the ranks it is
 * (`5 each<br><small>Ranks 1 and 3</small>`, Rampage): those ranks at that price, the rest `?` (`5/?/5/?`).
 * Since the 2026-12-24 page a later rank can state its own price after the noted ones
 * (`2/4/6/8/10/12<br><small>Ranks 1–6</small><br>16 <small>(Rank 8)</small>`, Combat Agility): that rank at that
 * price, the ranks between `?` (`2/4/6/8/10/12/?/16`). A list with no note and fewer prices than ranks states the
 * first ones (`2/4/6/8` on Reaching Notes' 6 is `2/4/6/8/?/?`), as `aaRankCosts` always read it.
 * Any other cell, or a note that does not fit the list or the rank count, is kept as written, never guessed at.
 */
export function rankCost(cost: string, ranks: number): string {
  const { head, later } = laterPrices(cost.trim())
  const prices = firstPrices(head, ranks)
  if (later.length === 0) return prices
  const parts = prices.split('/')
  // The later prices only join a list read a price a rank, each on a rank it leaves open.
  if (parts.length !== ranks || later.some(([rank]) => parts[rank - 1] !== '?')) return cost
  for (const [rank, price] of later) parts[rank - 1] = price
  return parts.join('/')
}

/** A later rank's own price at a Cost cell's end: `16 (Rank 8)`. */
const LATER_PRICE = /^(.*\S)\s+(\d+)\s+\(Rank\s+(\d+)\)$/i

/** The Cost cell without its later ranks' prices, and those: `[rank, price]` each. */
function laterPrices(cost: string): { head: string; later: [rank: number, price: string][] } {
  const later: [number, string][] = []
  let head = cost
  for (let m = LATER_PRICE.exec(head); m !== null; m = LATER_PRICE.exec(head)) {
    later.push([Number(m[3]), m[2]])
    head = m[1]
  }
  return { head, later }
}

/** The Cost cell's prices from rank 1, `?` for the ranks it leaves open; the cell as written when it is no such list. */
function firstPrices(cost: string, ranks: number): string {
  const each = /^(\d+)\s+each\s+Ranks\s+(\d+(?:\s*,\s*\d+)*\s+and\s+\d+)$/i.exec(cost)
  if (each !== null) {
    const named = each[2].split(/\s*,\s*|\s+and\s+/).map(Number)
    if (named.some((r) => r < 1 || r > ranks)) return cost
    return Array.from({ length: ranks }, (_, i) => (named.includes(i + 1) ? each[1] : '?')).join('/')
  }
  const m = /^(\d+(?:\/\d+)*)\s+Ranks?\s+1(?:\s+-\s+(\d+))?$/i.exec(cost) ?? (/^\d+(?:\/\d+)+$/.test(cost) ? [cost, cost, undefined] : null)
  if (m === null) return cost
  const listed = (m[1] ?? '').split('/')
  const priced = m[0] === m[1] ? listed.length : Number(m[2] ?? '1')
  if (priced > ranks || (listed.length !== priced && listed.length !== 1)) return cost
  const known = listed.length === priced ? listed : Array.from({ length: priced }, () => listed[0])
  return [...known, ...Array.from({ length: ranks - priced }, () => '?')].join('/')
}

/**
 * A Description with the wiki's leading rank label taken off and its per-rank lists carried to the row's
 * count with `?`. Since the 2026-12-14 page a raised row's text opens `''Ranks 1–4''<br>` (read `Ranks 1 - 4 `)
 * or `''Rank 1''<br>`: the text states those ranks only, so `1/2/3/4 point(s)` on 8 ranks is
 * `1/2/3/4/?/?/?/? point(s)`, the form aaOfficial.ts gives a raised row. A later label (`Rank 7 Requires
 * level 51 ...`) stays, as does `Rank 1:` (Conjurer's Efficiency's own per-rank text). A label past the
 * rank count is kept as written, never guessed at. Since rev 207093 a later rank's label can grant it
 * (`''Rank 4''<br>Granted at level 55 for 0 AA points.`, the Unbound rows): the sentence stays and its
 * level joins the `Requirements: Level` list (`12/30/50/55`), so aaGranted.ts grants that rank.
 *
 * Since the page of 2026-12-24 a raised row can say in its Cost cell alone which ranks it states: `1/2/3/?` over
 * `5/10/15%` (Blood Rune), `0/0/0/?` over `3/6/10%` (Unbound Alacrity). With `cost` (as `rankCost` read it), a list
 * of as many values as the cell has leading prices is those ranks', padded the same way; a cell that prices every
 * rank says nothing about a short list, which stays as written (Critical Affliction's `3/6/9%` on 6 priced ranks).
 * A text that opens with a later rank's label (`''Rank 5''<br>`, Poison Injection) states that rank only: its level
 * is that rank's, the ones before it `?` (`Requirements: Level ?/?/?/?/55`), and the label stays.
 */
export function rankText(text: string, ranks: number, cost = ''): string {
  const m = /^Ranks?\s+1(?:\s+-\s+(\d+))?\s+(?=\S)/.exec(text)
  const stated = m === null ? pricedRanks(cost, ranks) : Number(m[1] ?? '1')
  const body = stated > ranks ? text : padRankLists(text.slice(m === null ? 0 : m[0].length), stated, ranks)
  return grantedLevels(loneRankLevel(body, ranks), ranks)
}

/** How many ranks a Cost cell prices before the `?` that hold every rank after them; the rank count for any other cell. */
function pricedRanks(cost: string, ranks: number): number {
  const m = /^(\d+(?:\/\d+)*)((?:\/\?)+)$/.exec(cost)
  const priced = m === null ? ranks : m[1].split('/').length
  return priced > 1 && priced + (m?.[2].length ?? 0) / 2 === ranks ? priced : ranks
}

/** A text that is one later rank's (`Rank 5 This ... Requirements: Level 55.`) with the level set as that rank's. */
function loneRankLevel(text: string, ranks: number): string {
  const rank = Number(/^Rank\s+(\d+)\s+(?=\S)/.exec(text)?.[1] ?? '1')
  if (rank < 2 || rank > ranks || (text.match(/\bRank\s+\d/g) ?? []).length > 1) return text
  return text.replace(/(Requirements:\s*Level\s+)(\d+)(?=\s*[.,]|$)/i, (_s, lead: string, level: string) => `${lead}${'?/'.repeat(rank - 1)}${level}`)
}

/** A `Rank N Granted at level L` sentence's level set in the text's `Requirements: Level` list. */
function grantedLevels(text: string, ranks: number): string {
  let out = text
  for (const g of text.matchAll(/\bRank\s+(\d+)\s+Granted at level\s+(\d+)\b/gi)) {
    const rank = Number(g[1])
    if (rank <= ranks) out = withRankLevel(out, ranks, rank, Number(g[2])) ?? out
  }
  return out
}

/** A Name/Ranks/Cost/Description row's cells read: the price and the lists carried to its rank count. */
export function rankedCells(cells: readonly string[]): GeneralAaRow {
  const ranks = Number(cells[1])
  const cost = rankCost(cells[2], ranks)
  return { name: cells[0], ranks, cost, text: rankText(cells[3], ranks, cost) }
}

/** The text between the `== General AAs ==` heading and the next heading of its level. */
function generalSection(wt: string): string | null {
  const start = /^==\s*General AAs\s*==\s*$/m.exec(wt)
  if (start === null) return null
  const rest = wt.slice(start.index + start[0].length)
  const end = /^==[^=]/m.exec(rest)
  return end === null ? rest : rest.slice(0, end.index)
}

/** Why a row's cells are not a General AA row, or null when they are. */
function rowFault(cells: readonly string[]): string | null {
  if (cells.length !== 4) return `${String(cells.length)} cells, not 4`
  const [name, ranks, cost, text] = cells
  if (name === '') return 'no name'
  if (!/^[1-9]\d*$/.test(ranks)) return `rank count "${ranks}" is not a number`
  if (cost === '') return 'no cost'
  if (text === '') return 'no description'
  return null
}

/** Every row of the General AAs table, in the wiki's order. */
export function parseGeneralAas(wt: string): GeneralAaScan {
  const scan: GeneralAaScan = { rows: [], skipped: [] }
  const section = generalSection(wt)
  if (section === null) {
    scan.skipped.push('the page has no "== General AAs ==" heading')
    return scan
  }
  for (const chunk of tableRows(section)) {
    const cells = aaCells(chunk)
    if (cells.length === 0) continue
    const fault = rowFault(cells)
    if (fault !== null) scan.skipped.push(`${cells[0] === '' ? '(unnamed row)' : cells[0]}: ${fault}`)
    else scan.rows.push(rankedCells(cells))
  }
  return scan
}

/**
 * The lines of the `Tradeskills` page that link to the Alternate Advancement page, as plain text:
 * today one, the rule that past 200 in one tradeskill the others stop at 200 until Crafting
 * Mastery. Empty when the page links to it nowhere.
 */
export function tradeskillAaRules(tradeskillsWt: string): string[] {
  return tradeskillsWt
    .split('\n')
    .filter((line) => /\[\[\s*Alternate Advancement\b/.test(line))
    .map(cellText)
}

/** The generated module's source. One row per line, so a wiki edit is a one-line diff. */
export function renderTradeskillAaTable(rows: readonly GeneralAaRow[], rules: readonly string[]): string {
  return `// GENERATED by scripts/gen-tradeskill-aas.mts from the cached wiki pages - do not edit by hand.
//
// The General AAs table of the wiki's Alternate Advancement page (name, ranks, the Cost cell and
// the Description cell as the wiki writes them), and the lines of the wiki's Tradeskills page
// that link to it. Which rows bear on a tradeskill is shared/tradeskillAa.ts.

export interface WikiAaRow {
  name: string
  ranks: number
  /** The Cost cell as the wiki writes it: \`2/4/6\`, \`3\`, \`1 for all ranks\`. */
  cost: string
  /** The Description cell as the wiki writes it. */
  text: string
}

// prettier-ignore
export const GENERAL_AAS: readonly WikiAaRow[] = [
${rows.map((r) => `  ${JSON.stringify(r)}`).join(',\n')}
]

/** The lines of the Tradeskills page that link to the Alternate Advancement page; empty when it has none. */
// prettier-ignore
export const TRADESKILL_AA_RULES: readonly string[] = [
${rules.map((r) => `  ${JSON.stringify(r)}`).join(',\n')}
]
`
}
