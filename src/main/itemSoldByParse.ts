// itemSoldByParse.ts — who sells an item, off its page's `|soldby` (PURE; the item parser,
// itemLookupParse.ts, and the quest pack's extract, scripts/sources/questItemWhere.ts, both read it).
//
// `|soldby`, read on the item cache (2026-12-07, every cached revision): 1,305 pages fill it, nearly
// all with one table of rows in one of two templates, the same four cells each:
//
//   {{ItemWhereTable|
//   {{ItemWhereRow   | [[Freeport|East Freeport]] | [[Henna Treghost]] |  | (-246, -874) }}
//   {{ItemWhereRowVel| [[Thurgadin]]              | [[Karey]]          |  | (-38, 84)  }}
//   }}
//
//   ItemWhereRow     12,341 rows; ItemWhereRowVel 941 (Thurgadin, Skyshrine, Icewell Keep, Stonebrunt,
//   Kael Drakkel, Crystal Caverns, Iceclad, Cobalt Scar, and one row each in East Cabilis, Western
//   Karana and Chardok). No other row template appears in the cache.
//
// zone (a piped link's label is what the page calls it), vendor, an area note, the position in /loc
// order. No price is stated. `Vel` marks the row Velious-era (`velious`); the era rule that reads it
// is shared/tradeskillSellers.ts. A struck row (`<s>[[Zok Rurpp]]</s>`: the merchant no longer sells
// it) is no seller. A bare `* [[Vendor]]` bullet is read too; the few prose lines (`Zatok in Grobb at
// Gunthak's Belch - Loc: 154, -280`) are not.

import type { ItemSoldBy } from '../shared/types'
import { display, linksIn, locIn, normalizeLine, tokenize } from '../shared/wikiLine'

const ROW_RE = /\{\{\s*(ItemWhereRow\w*)\s*\|([^{}]*)\}\}/gi
const BULLET_RE = /^\s*\*?\s*\[\[[^\]]+\]\]\s*$/
const STRUCK_RE = /<s>[\s\S]*?<\/s>/gi

function rowOf(template: string, body: string): ItemSoldBy | undefined {
  const tok = tokenize(body.replace(STRUCK_RE, ' ').replace(/\s+/g, ' '))
  const [zoneCell = '', vendorCell = '', areaCell = '', locCell = ''] = tok.t.split('|').map((c) => c.trim())
  const vendor = linksIn(vendorCell, tok.links)[0]?.target ?? display(vendorCell, tok.links)
  if (!vendor) return undefined
  const row: ItemSoldBy = { vendor }
  const zone = display(zoneCell, tok.links)
  if (zone) row.zone = zone
  const area = display(areaCell, tok.links)
  if (area) row.area = area
  const loc = locIn(locCell)
  if (loc) row.loc = loc
  if (/vel$/i.test(template)) row.velious = true
  return row
}

/** The vendors a `|soldby` block lists, in page order, each (vendor, zone) once. */
export function parseSoldBy(block: string): ItemSoldBy[] {
  const out: ItemSoldBy[] = []
  const seen = new Set<string>()
  const add = (row: ItemSoldBy | undefined): void => {
    const key = `${row?.vendor ?? ''}\n${row?.zone ?? ''}`.toLowerCase()
    if (!row || seen.has(key)) return
    seen.add(key)
    out.push(row)
  }
  for (const m of block.matchAll(ROW_RE)) add(rowOf(m[1], m[2]))
  for (const line of block.split('\n')) {
    const link = BULLET_RE.test(line) ? tokenize(normalizeLine(line)).links.at(0) : undefined
    if (link !== undefined) add({ vendor: link.target })
  }
  return out
}
