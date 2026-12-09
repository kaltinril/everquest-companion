// shared/zoneKeysParse.ts — WHICH ZONES NEED A KEY TO ENTER, read from the wiki's own key pages (owner,
// 2026-12-08, asked "should zones like Old Sebilis and Howling Stones show their key requirement, with the key
// quests from the wiki?": "yes"). Pure.
//
// WHERE THE WIKI SAYS IT. A key's item page carries `[[Category:Keys]]` and says in its `|notes =` which zone it
// opens: Trakanon Idol "This key allows (self-only) access to [[Old Sebilis]]", Key to Charasis "allows
// (self-only) access to [[Howling Stones]]", Key of Veeshan "the key to access [[Veeshan's Peak]]", Hole Key
// "grants access to [[The Hole]] zone". How to get it is the same page's `|relatedquests =` links (Rune of Scale
// Quest, a redirect to "Sebilis and Veeshan's Peak Key Quest") or its `|soldby =` rows (Hole Key: Rallia Hapera,
// Paineel). Nothing else is read: a key that opens a door or a floor inside a zone ("Gives access to the 2nd
// floor of the [[Tower of Frozen Shadow]]", "Allows entrance to [[Cobalt Scar]] from [[Skyshrine]]") is not a
// zone key, and a zone whose key page says none of this gets no key line.
//
// scripts/gen-zone-keys.mts runs this over the committed item cache, zero requests, and writes
// src/shared/zoneKeys.json; src/shared/zoneKeys.ts is the app's lookup.

/** A merchant that sells a key, as its page's `{{ItemWhereRow}}` states. */
export interface ZoneKeySeller {
  merchant: string
  zone: string
}

/** What one key page says: the zone it opens, and how to get it. */
export interface KeyPageFacts {
  /** the key item's page title */
  key: string
  /** the zone page it opens, as linked */
  zone: string
  /** the related quest pages, as linked, in page order */
  quests: string[]
  soldBy: ZoneKeySeller[]
}

const KEYS_CATEGORY = /\[\[\s*Category\s*:\s*Keys\s*\]\]/i
/** "allows (self-only) access to [[Zone]]", "grants access to [[Zone]]", "the key to access [[Zone]]". */
const OPENS = /\b(?:allows?|grants?|key to)\b[^.[\]]{0,40}?\baccess(?: to)? \[\[([^\]|#]+)/i
const LINK = /\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|[^\]]*)?\]\]/g
const WHERE_ROW = /\{\{\s*ItemWhereRow\s*\|([^}]*)\}\}/gi

/** One `|name =` field of an `{{Itempage}}`: its text up to the next field or the template's end. */
export function itemPageField(text: string, name: string): string {
  const at = new RegExp(`^\\|\\s*${name}\\s*=`, 'im').exec(text)
  if (at === null) return ''
  const rest = text.slice(at.index + at[0].length)
  const end = /^\||^\}\}/m.exec(rest)
  return end === null ? rest : rest.slice(0, end.index)
}

/** The page titles a piece of wikitext links, in order, each once. */
export function wikiLinks(text: string): string[] {
  const out: string[] = []
  for (const m of text.matchAll(LINK)) {
    const page = m[1].trim().replace(/_/g, ' ')
    if (page !== '' && !page.includes(':') && !out.includes(page)) out.push(page)
  }
  return out
}

function sellers(soldby: string): ZoneKeySeller[] {
  const out: ZoneKeySeller[] = []
  for (const m of soldby.matchAll(WHERE_ROW)) {
    const [zone, merchant] = m[1].split('|').map((c) => wikiLinks(c)[0] ?? '')
    if (zone !== '' && merchant !== '') out.push({ merchant, zone })
  }
  return out
}

/** A key page's zone and how to get the key, or null when the page is not a zone key. */
export function keyPageFacts(title: string, text: string): KeyPageFacts | null {
  if (!KEYS_CATEGORY.test(text)) return null
  const opens = OPENS.exec(itemPageField(text, 'notes'))
  if (opens === null) return null
  return {
    key: title,
    zone: opens[1].trim().replace(/_/g, ' '),
    quests: wikiLinks(itemPageField(text, 'relatedquests')),
    soldBy: sellers(itemPageField(text, 'soldby'))
  }
}

/** A page title through the wiki's redirects (a few hops at most), or the title itself. */
export function followRedirect(title: string, redirects: ReadonlyMap<string, string>): string {
  let at = title
  for (let i = 0; i < 4; i++) {
    const next = redirects.get(at)
    if (next === undefined || next === at) break
    at = next
  }
  return at
}
