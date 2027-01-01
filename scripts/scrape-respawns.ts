/**
 * Wiki RESPAWN-FLOOR scraper (JOS-194) — the `|respawn_time` field off every page already in the
 * committed mob catalog.
 *
 *   npm run scrape:respawns              # 158 batched requests against the wiki
 *   npm run scrape:respawns -- --reparse # NO NETWORK: re-read the committed verbatim text
 *
 * WHY IT IS A SEPARATE PASS AND NOT A FIELD IN scrape-mobs.ts. `mobs.json` is inlined into BOTH
 * bundles (main reads it for `/con`, the renderer for mob search, map pins, item sourcing and the
 * Sky droppers), and 7,872 rows of a field that only 522 pages state would grow every one of
 * those consumers to carry a column six percent of them use. This output is 522 rows, imported by
 * the main process alone. Re-running `scrape:mobs` does not disturb it and vice versa.
 *
 * WHAT IT IS WORTH. Very little on its own, and `src/shared/respawnWiki.ts` carries the full
 * measurement in its header — 6.6% coverage, a hundred spellings, 111 pages whose answer is
 * "Triggered" or "?". The owner's direction on this ticket was that the wiki is a bad PRIMARY
 * source; this file exists so it can be a floor and a first-run default under timers that are
 * really driven by your own kills.
 *
 * BOTH HALVES ARE COMMITTED: the verbatim `text` and the parsed `seconds`. The text is what the
 * UI shows when the parse refused, and keeping it means a grammar fix in respawnWiki.ts applies
 * to the committed data without another 158 requests at the wiki's expense.
 *
 * Scraper etiquette (AGENTS.md LAW): every request goes through sources/wikiApi.ts — one
 * serialized request at a time, 1 s between them (owner ruling 2026-08-22 — fan-run servers),
 * maxlag=5, exponential backoff honouring Retry-After on 429/5xx, an error body thrown rather
 * than read as empty — and revisions batched at 50 titles —
 * BATCH=50 is MEASURED, not tunable (>50 pageids returns HTTP 200 with zero pages and no
 * warning). Output is sorted by key, so a re-scrape produces a clean diff.
 */
import { readFileSync, writeFileSync } from 'fs'
import { dirname, resolve } from 'path'
import { fileURLToPath } from 'url'
import { parseWikiRespawn, type WikiRespawn, type WikiRespawnData } from '../src/shared/respawnWiki'
import type { MobData } from '../src/shared/types'
import { zoneEntryFromCatalog, zoneKey, zoneSpellingsFor } from '../src/shared/zones'
import { respawnField } from './sources/mobSpawnFacts'
import { isMain } from './sources/isMain'
import { wikiGet } from './sources/wikiApi'

const BATCH = 50

const HERE = dirname(fileURLToPath(import.meta.url))
const MOBS_PATH = resolve(HERE, '../src/renderer/src/data/eqlegends/mobs.json')
const OUT_PATH = resolve(HERE, '../src/main/data/respawns.json')

// The field reader lives beside the other spawn facts (sources/mobSpawnFacts.ts); still exported here.
export { respawnField }

export interface RevPage {
  title: string
  revisions?: { slots?: { main?: { content?: string } } }[]
}

/**
 * Re-run the grammar over the committed verbatim text, with no network at all. This is the whole
 * reason `text` is committed beside `seconds`: tightening `parseWikiRespawn` is a code change, and
 * a code change should not cost the wiki 158 requests to land. `text` is never touched here — only
 * `seconds` appears, disappears or moves — so a reparse diff is exactly the grammar's effect.
 * `zones` is read again from the page title too, for the zone table moves as well.
 */
function reparse(): void {
  const data = JSON.parse(readFileSync(OUT_PATH, 'utf8')) as WikiRespawnData
  let gained = 0
  let lost = 0
  for (const row of data.rows) {
    const before = row.seconds
    const after = parseWikiRespawn(row.text)
    if (after === null) delete row.seconds
    else row.seconds = after
    const zones = titledZones(row.page)
    if (zones === undefined) delete row.zones
    else row.zones = zones
    if (before === undefined && after !== null) gained++
    if (before !== undefined && after === null) lost++
  }
  writeFileSync(OUT_PATH, JSON.stringify(data, null, 1) + '\n')
  const parsed = data.rows.filter((r) => r.seconds !== undefined).length
  console.log(
    `reparse: ${String(data.rows.length)} rows → ${String(parsed)} parse ` +
      `(+${String(gained)} newly read, -${String(lost)} newly refused)`
  )
}

// EQ never prints parentheses in an NPC name, so a trailing '(...)' on |name is an editor's note
// ('the ghoul lord (Hoptor Thaggelum)', 'a kobold (Warrens)') and would never match a death line.
const TRAILING_NOTE_RE = /\s*\([^()]*\)\s*$/
const PARENTHETICAL_RE = /\(([^()]*)\)\s*$/

/** The join key for an in-game name: lowercased, trailing parenthetical dropped. */
export function respawnKey(name: string): string {
  return name.replace(TRAILING_NOTE_RE, '').trim().toLowerCase()
}

/**
 * The zone a page is for, when its title (or |name) ends in one: 'A Skeleton (Najena)'. Every spelling
 * the zone table has, the log's among them, so the engine compares names and needs no table. A note
 * that is no zone ('(God)', '(Black Version)') leaves the page speaking for the mob anywhere.
 */
function titledZones(...names: string[]): string[] | undefined {
  for (const name of names) {
    const zone = zoneEntryFromCatalog(PARENTHETICAL_RE.exec(name)?.[1])
    if (zone !== null) return zoneSpellingsFor(zone.name).filter((z, i, all) => all.findIndex((o) => zoneKey(o) === zoneKey(z)) === i)
  }
  return undefined
}

/**
 * One batch's worth of rows: the pages that state a respawn, keyed by their in-game name. A row
 * whose key lost a parenthetical is added to `stripped`, so `dedupe` never lets it displace a
 * page whose name already is that key.
 *
 * A parenthetical that a wiki redirect to the page confirms as another name of the same creature
 * (`otherNames`) is a name the log prints, and gets a row of its own with the same time: The Ghoul
 * Lord's |name is 'the ghoul lord (Hoptor Thaggelum)', a death line names Hoptor Thaggelum, and the
 * page's own row, keyed 'the ghoul lord', never matched it (MEASURED.md, "A respawn estimate is
 * death-to-death"; the 2026-12-22 scan of other apps, bug 6). Only that pair: a redirect alone is
 * as often a nickname ('kt', 'lord bob', 'statue') as a name, and a floor under a nickname could
 * land on a mob that happens to carry it. The row is `stripped` too, so it never displaces a page
 * of its own.
 */
export function rowsFromBatch(
  pages: RevPage[],
  byTitle: Map<string, string>,
  stripped?: Set<WikiRespawn>,
  otherNames?: ReadonlyMap<string, readonly string[]>
): WikiRespawn[] {
  const out: WikiRespawn[] = []
  for (const p of pages) {
    const text = respawnField(p.revisions?.[0]?.slots?.main?.content ?? '')
    if (text.length === 0) continue
    const name = byTitle.get(p.title) ?? p.title
    const key = respawnKey(name)
    const row: WikiRespawn = { key, page: p.title, text }
    if (key !== name.trim().toLowerCase()) stripped?.add(row)
    const seconds = parseWikiRespawn(text)
    if (seconds !== null) row.seconds = seconds
    const zones = titledZones(p.title, name)
    if (zones !== undefined) row.zones = zones
    out.push(row, ...aliasOf(row, name, { title: p.title, otherNames, stripped }))
  }
  return out
}

/** The row again under the |name's trailing parenthetical when one of the page's redirects says the same name (added to
 *  `stripped`), or nothing. */
function aliasOf(
  row: WikiRespawn,
  name: string,
  x: { title: string; otherNames: ReadonlyMap<string, readonly string[]> | undefined; stripped: Set<WikiRespawn> | undefined }
): WikiRespawn[] {
  const note = PARENTHETICAL_RE.exec(name)?.[1].trim().toLowerCase()
  const others = x.otherNames?.get(x.title) ?? []
  if (note === undefined || note === row.key || !others.some((o) => o.trim().toLowerCase() === note)) return []
  const alias = { ...row, key: note }
  x.stripped?.add(alias)
  return [alias]
}

/** Each catalog page's other names (its wiki redirects), by page title. */
export function otherNamesByTitle(mobs: readonly { page: string; otherNames?: readonly string[] }[]): Map<string, readonly string[]> {
  return new Map(mobs.filter((m) => (m.otherNames?.length ?? 0) > 0).map((m) => [m.page, m.otherNames ?? []]))
}

/**
 * Two pages can state the same in-game name (era duplicates). Keep the first PARSED one, so a
 * duplicate whose field says "Triggered" never displaces a sibling that states a number.
 *
 * A page titled for a zone and a page for the mob anywhere are not duplicates: a name keeps one row
 * a zone and one for anywhere else (`respawnWiki.ts respawnLookup` picks). Same-named pages whose
 * titles name no zone still collapse to one row; every pair that disagrees is returned so the run
 * can print it.
 * A row in `stripped` loses to any row whose name is the key itself, and that collision is
 * always reported.
 */
export function dedupe(
  rows: readonly WikiRespawn[],
  stripped: ReadonlySet<WikiRespawn> = new Set()
): { rows: WikiRespawn[]; conflicts: string[] } {
  const byKey = new Map<string, WikiRespawn>()
  const slot = (r: WikiRespawn): string => `${r.key}|${r.zones?.[0] ?? ''}`
  const conflicts: string[] = []
  for (const row of rows) {
    const prior = byKey.get(slot(row))
    if (prior && stripped.has(prior) !== stripped.has(row)) {
      const [kept, lost] = stripped.has(row) ? [prior, row] : [row, prior]
      conflicts.push(`${row.key}: '${kept.page}' kept over '${lost.page}' (key from a stripped parenthetical)`)
      byKey.set(slot(row), kept)
      continue
    }
    if (prior && prior.text !== row.text) conflicts.push(`${row.key}: '${prior.page}' says ${prior.text}; '${row.page}' says ${row.text}`)
    if (!prior || (prior.seconds === undefined && row.seconds !== undefined)) byKey.set(slot(row), row)
  }
  return { rows: [...byKey.values()].sort((a, b) => a.key.localeCompare(b.key)), conflicts }
}

async function main(): Promise<void> {
  if (process.argv.slice(2).includes('--reparse')) {
    reparse()
    return
  }
  const catalog = JSON.parse(readFileSync(MOBS_PATH, 'utf8')) as MobData
  // The catalog's `name` is the in-game name (the article EQ actually prints); the page title is
  // the wiki's. We fetch BY TITLE and key BY NAME, because a death line prints the name.
  const byTitle = new Map(catalog.mobs.map((m) => [m.page, m.name]))
  const titles = [...byTitle.keys()]
  const others = otherNamesByTitle(catalog.mobs)
  const rows: WikiRespawn[] = []
  const stripped = new Set<WikiRespawn>()

  for (let i = 0; i < titles.length; i += BATCH) {
    const j = await wikiGet<{ query?: { pages?: RevPage[] } }>({
      action: 'query',
      prop: 'revisions',
      rvprop: 'content',
      rvslots: 'main',
      titles: titles.slice(i, i + BATCH).join('|')
    })
    rows.push(...rowsFromBatch(j.query?.pages ?? [], byTitle, stripped, others))
    if (i % 1000 < BATCH) console.log(`  … ${String(i)}/${String(titles.length)} pages`)
  }

  const { rows: out, conflicts } = dedupe(rows, stripped)
  for (const c of conflicts) console.warn(`  name collision (first row kept): ${c}`)
  const data: WikiRespawnData = {
    source: 'eqlwiki.com — |respawn_time on every page in the committed mob catalog',
    scrapedAt: new Date().toISOString().slice(0, 10),
    rows: out
  }
  writeFileSync(OUT_PATH, JSON.stringify(data, null, 1) + '\n')
  const parsed = out.filter((r) => r.seconds !== undefined).length
  console.log(
    `respawns: ${String(titles.length)} pages → ${String(out.length)} state a respawn, ` +
      `${String(parsed)} parse to a duration, ${String(out.length - parsed)} do not`
  )
}

if (isMain(import.meta.url)) main().catch((err: unknown) => {
  console.error(err)
  process.exitCode = 1
})
