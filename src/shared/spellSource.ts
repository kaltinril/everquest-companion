// shared/spellSource.ts — WHERE A SPELL COMES FROM: the wiki's own vendor rows and the player's log (owner,
// 2026-12-08, Kunark launch: players keep asking which level 51+ spells are sold and where, and which only
// drop; requirements spell-upgrades.md).
//
// TWO SOURCES, NEVER MIXED UP:
//   * THE WIKI, read at scrape time off the spell page's `|where_to_obtain` (`spellObtainOf`, called by
//     scripts/scrape-spells.ts into spells.json `obtain`): one `{{SpellWhereRow | [[Zone]] | [[Vendor]] |
//     place | (loc) }}` (or `SpellWhereRowB`) per vendor, 1,899 rows on 471 cached pages; and the plain text
//     beside them: "Kunark Level 50+ Mob Drop", "Drops from ..." is a drop, "obtained via a quest" a quest.
//   * THE LOG, the `spellVendors` module (shared/spellVendors.ts): a merchant the player saw quote or sell
//     the scroll, with the zone and the player's own price, marked "seen by you" on screen.
//
// THE VERDICT (`spellSourceOf`): sold when either side names a vendor; "drop only" when the wiki says it
// drops and no vendor is known from either side; quest when the wiki says so and nothing else; else unknown.
// A vendor the log saw that the spell page does not list is what the wiki help offers to add
// (`missingWikiVendors`, `spellWhereRowText`). Pure, relative imports.

import { wikiZoneLink } from './gapWikiZone'
import { mobKey } from './mobKey'
import { copperText, scrollSpellName, type SpellVendorRow } from './spellVendors'

/** One vendor row of a spell page's `where_to_obtain`: the zone and vendor link titles. The row's place and
 *  loc cells are not kept (no screen reads them, and the vendor's own page states its spawn point). */
export interface SpellObtainVendor {
  zone: string
  vendor: string
}

/** What the wiki's spell page says about getting the spell. Every field absent when the page says nothing. */
export interface SpellObtain {
  vendors?: SpellObtainVendor[]
  /** the page says it drops (`Mob Drop`, `Drops from`) */
  drop?: true
  /** the page says a quest gives it */
  quest?: true
}

/** Splits `s` on `|` outside `[[ ]]` and `{{ }}`. */
function cells(s: string): string[] {
  const out: string[] = []
  let depth = 0
  let cur = ''
  for (let i = 0; i < s.length; i++) {
    const two = s.slice(i, i + 2)
    if (two === '[[' || two === '{{') {
      depth++
      cur += two
      i++
    } else if ((two === ']]' || two === '}}') && depth > 0) {
      depth--
      cur += two
      i++
    } else if (s[i] === '|' && depth === 0) {
      out.push(cur)
      cur = ''
    } else cur += s[i]
  }
  out.push(cur)
  return out.map((c) => c.trim())
}

/** `[[Neriak|Neriak - 3rd Gate]]` → `Neriak`; plain text as it is; `''` when there is nothing. */
function linkTitle(cell: string): string {
  const m = /\[\[([^\]|]+)(?:\|[^\]]*)?\]\]/.exec(cell)
  return (m?.[1] ?? cell.replace(/<[^>]+>/g, '')).trim()
}

/** The `SpellWhereRow` rows of a field, each read; the rest of the text with the rows cut out. */
function whereRows(field: string): { vendors: SpellObtainVendor[]; rest: string } {
  const vendors: SpellObtainVendor[] = []
  let rest = field
  for (const m of field.matchAll(/\{\{\s*SpellWhereRow[A-Za-z]*\s*\|([\s\S]*?)\}\}/g)) {
    rest = rest.replace(m[0], ' ')
    const v = whereRow(m[1])
    if (v !== null) vendors.push(v)
  }
  return { vendors, rest }
}

/** One row's cells → its vendor; null for a struck vendor (`<s>[[X]]</s>`: no longer sells it) or an empty cell. */
function whereRow(body: string): SpellObtainVendor | null {
  if (/<s>/i.test(body)) return null
  const [zoneCell = '', vendorCell = ''] = cells(body)
  const zone = linkTitle(zoneCell)
  const vendor = linkTitle(vendorCell)
  if (zone === '' || vendor === '') return null
  return { zone, vendor }
}

/** The spell page's `where_to_obtain` field → what it says; undefined when it says nothing we read. */
export function spellObtainOf(field: string | undefined): SpellObtain | undefined {
  if (field === undefined || field.trim() === '') return undefined
  const { vendors, rest } = whereRows(field)
  // The text beside the rows; the `==Related Quests==` heading some pages run into the field is no statement.
  const text = rest.replace(/==\s*Related Quests\s*==[\s\S]*$/i, '')
  const drop = /\bmob drop|\bdrops? from\b|\bdropped by\b/i.test(text)
  const quest = /\bquests?\b/i.test(text)
  if (vendors.length === 0 && !drop && !quest) return undefined
  return { ...(vendors.length ? { vendors } : {}), ...(drop ? { drop: true } : {}), ...(quest ? { quest: true } : {}) }
}

/** One place a spell is sold, from the wiki or the player's log. */
export interface SpellSeller {
  merchant: string
  zone?: string
  /** the player's own price per one, from the log */
  copper?: number
  /** the log showed it (a quote or a purchase) */
  seen: boolean
  /** the spell page lists it */
  onWiki: boolean
  /** the newest time the log showed it */
  lastAt?: number
}

export type SpellSourceKind = 'sold' | 'drop' | 'quest' | 'unknown'

export interface SpellSource {
  kind: SpellSourceKind
  /** every seller, the log's first (newest sighting first), then the wiki's in page order */
  sellers: SpellSeller[]
}

/**
 * A spell name as both sides are matched on, by rule, never a hand list: lower-cased; every quote mark dropped
 * (the log's backtick, a curly quote, a missing apostrophe: `Fire Spiral of Al`Kabor` / `Al'Kabor`, `Garrisons` /
 * `Garrison's`, `Elnericks` / `Elnerick's`); a word `vs` or `vs.` read as `versus` (`Invisibility vs. Undead`);
 * then everything but letters and digits dropped (`Illusion: Half Elf` / `Half-Elf`, `Drybone` / `Dry Bone`).
 * Measured on the owner's log 2026-12-08: 27 scroll names missed the catalog, 16 match after this; the rest are
 * other words (`Reconstitute` / `Reconstitution`) or spells with no wiki page (`Zephyr: Karana`).
 */
export function spellNameKey(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[`'’´]/g, '')
    .replace(/\bvs\b\.?/g, 'versus')
    .replace(/[^a-z0-9]+/g, '')
}

/** The log's rows grouped by `spellNameKey`: built once per module move, read per spell. */
export function vendorRowsBySpell(rows: readonly SpellVendorRow[]): Map<string, SpellVendorRow[]> {
  const out = new Map<string, SpellVendorRow[]>()
  for (const r of rows) {
    const name = scrollSpellName(r.item)
    if (name === null) continue
    const key = spellNameKey(name)
    const list = out.get(key)
    if (list === undefined) out.set(key, [r])
    else list.push(r)
  }
  return out
}

/** A spell's source from the wiki's `obtain` and the log's rows for that spell. */
export function spellSourceOf(obtain: SpellObtain | undefined, seen: readonly SpellVendorRow[] = []): SpellSource {
  const wiki = obtain?.vendors ?? []
  const wikiKeys = new Set(wiki.map((v) => mobKey(v.vendor)))
  const byMerchant = new Map<string, SpellVendorRow>()
  for (const r of seen) {
    const k = mobKey(r.merchant)
    const had = byMerchant.get(k)
    if (had === undefined || r.lastAt > had.lastAt) byMerchant.set(k, r)
  }
  const logged: SpellSeller[] = [...byMerchant.entries()]
    .sort((a, b) => b[1].lastAt - a[1].lastAt)
    .map(([k, r]) => ({
      merchant: r.merchant,
      ...(r.zone !== undefined ? { zone: r.zone } : {}),
      ...(r.copper !== undefined ? { copper: r.copper } : {}),
      seen: true,
      onWiki: wikiKeys.has(k),
      lastAt: r.lastAt
    }))
  const fromWiki: SpellSeller[] = wiki
    .filter((v) => !byMerchant.has(mobKey(v.vendor)))
    .map((v) => ({ merchant: v.vendor, zone: v.zone, seen: false, onWiki: true }))
  const sellers = [...logged, ...fromWiki]
  const kind: SpellSourceKind = sellers.length > 0 ? 'sold' : obtain?.drop === true ? 'drop' : obtain?.quest === true ? 'quest' : 'unknown'
  return { kind, sellers }
}

/** The one-line text a spell row shows: `Sold by X (Zone), 36p 6g 4s (seen by you)`, `Drop only`, `Quest`, `Unknown`. */
export function spellSourceText(src: SpellSource): string {
  if (src.kind === 'drop') return 'Drop only'
  if (src.kind === 'quest') return 'Quest'
  if (src.kind === 'unknown') return 'Unknown'
  const first = src.sellers[0]
  const where = first.zone !== undefined ? ` (${first.zone})` : ''
  const price = first.copper !== undefined ? `, ${copperText(first.copper)}` : ''
  const seen = first.seen ? ' (seen by you)' : ''
  const more = src.sellers.length > 1 ? ` +${src.sellers.length - 1} more` : ''
  return `Sold by ${first.merchant}${where}${price}${seen}${more}`
}

/** The sellers the log saw that the spell page does not list: what the wiki help offers to add. */
export function missingWikiVendors(src: SpellSource): SpellSeller[] {
  return src.sellers.filter((s) => s.seen && !s.onWiki)
}

/**
 * One `where_to_obtain` row for a vendor the log saw, in the page's own layout
 * (`{{SpellWhereRow  | [[Zone]] | [[Vendor]] | place | (loc) }}`). The place and the loc are left blank: the
 * log names neither; the player fills them in from the game, or the vendor's page states its spawn point.
 * `wikiZone` turns the log's zone into the wiki's spelling (`gapWikiZone.ts wikiZoneNamer`); without one the
 * log's name is used as it is.
 */
export function spellWhereRowText(seller: SpellSeller, wikiZone: (raw: string) => string = (z) => z): string {
  const zone = seller.zone !== undefined ? wikiZoneLink(wikiZone(seller.zone)) : '[[?]]'
  return `{{SpellWhereRow  | ${zone} | [[${seller.merchant}]] |  |  }}`
}

/**
 * What to paste into the spell page's `|where_to_obtain` for the vendors the log saw that it lacks: the rows
 * alone when the page already has a `{{SpellWhereTable|`, else the table around them (WIKI.md, the page's own
 * layout). Empty when nothing is missing.
 */
export function spellWhereAddText(src: SpellSource, pageHasTable: boolean, wikiZone?: (raw: string) => string): string {
  const rows = missingWikiVendors(src).map((s) => spellWhereRowText(s, wikiZone))
  if (rows.length === 0) return ''
  return pageHasTable ? rows.join('\n') : ['{{SpellWhereTable|', ...rows, '}}'].join('\n')
}
