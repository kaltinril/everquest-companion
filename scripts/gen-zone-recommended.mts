// gen-zone-recommended.mts — writes the committed recommended-levels and ZEM table (src/shared/zoneRecommended.json).
// `npx tsx scripts/gen-zone-recommended.mts [--item-cache=<dir>]` (in a worktree, the main clone's item cache).
//
// IT PARSES; IT DOES NOT SCRAPE. Zero requests. It reads two caches the delta keeps current:
//   scripts/sources/cache/pages/page-<id>.wikitext of `Recommended Levels and ZEM List` (committed), and
//   scripts/sources/cache/items/batch-*.json (gitignored; a later batch winning a page both hold) for each zone
//   page's ZEM row (scripts/sources/zoneRecommendedPage.ts says why the ZEM numbers come from there).
// Each zone is joined to the zone table (`shared/zones.ts`); a page it cannot place keeps `stem: null` and is named
// on the console. Without the item cache the committed ZEM rows are kept as they are. No date in the file, so a run
// over unchanged caches rewrites the same bytes. The wiki delta runs it (scripts/community/wiki-delta.sh);
// tests/zoneRecommended.test.mts fails while the committed levels are behind the cached page.

import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseRecommendedLevels, zoneZem } from './sources/zoneRecommendedPage'
import type { ZoneRecommendedFile, ZoneZemRow } from '../src/shared/zoneRecommended'
import { zoneEntryFromCatalog } from '../src/shared/zones'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const CACHE = join(ROOT, 'scripts', 'sources', 'cache')
const OUT = join(ROOT, 'src', 'shared', 'zoneRecommended.json')
export const LIST_PAGE = 'Recommended Levels and ZEM List'

const cacheArg = process.argv.slice(2).find((a) => a.startsWith('--item-cache='))?.slice('--item-cache='.length)
const ITEM_CACHE = resolve(ROOT, cacheArg ?? join(CACHE, 'items'))

interface CachedPage {
  title?: string
  revisions?: { slots?: { main?: { content?: string } } }[]
}

const pagesDir = join(CACHE, 'pages')
const listed = (JSON.parse(readFileSync(join(pagesDir, 'pages.json'), 'utf8')) as { pageid: number; title: string }[]).find((p) => p.title === LIST_PAGE)
if (listed === undefined) throw new Error(`the page cache lists no "${LIST_PAGE}": nothing written`)
const listFile = join(pagesDir, `page-${String(listed.pageid)}.wikitext`)
if (!existsSync(listFile)) throw new Error(`the page cache holds no text for "${LIST_PAGE}": nothing written`)
const revid = (JSON.parse(readFileSync(join(pagesDir, 'index.json'), 'utf8')) as { revs: Record<string, number> }).revs[String(listed.pageid)]
if (revid === undefined) throw new Error(`the page cache index has no revision for "${LIST_PAGE}": nothing written`)

const scan = parseRecommendedLevels(readFileSync(listFile, 'utf8'))
if (scan.rows.length === 0) throw new Error(`"${LIST_PAGE}" gave no zone row (${scan.skipped.join('; ')}): nothing written`)

const stemOf = (...names: (string | undefined)[]): string | null => {
  for (const n of names) {
    const e = n === undefined ? null : zoneEntryFromCatalog(n)
    if (e !== null) return e.short
  }
  return null
}
// The link text first: `[[Erudin|Erudin Palace]]` links the city's page but names its own zone (erudnint).
const levels = scan.rows.map((r) => ({ ...r, stem: stemOf(r.label, r.page) }))

function zemRows(): ZoneZemRow[] | null {
  if (!existsSync(ITEM_CACHE)) return null
  const pages = new Map<string, string>()
  for (const name of readdirSync(ITEM_CACHE).filter((n) => n.startsWith('batch-') && n.endsWith('.json')).sort()) {
    const batch: unknown = JSON.parse(readFileSync(join(ITEM_CACHE, name), 'utf8'))
    if (!Array.isArray(batch)) continue
    for (const p of batch as CachedPage[]) {
      const text = p.revisions?.[0]?.slots?.main?.content
      if (p.title !== undefined && text !== undefined) pages.set(p.title, text)
    }
  }
  const out: ZoneZemRow[] = []
  for (const [page, text] of pages) {
    const z = zoneZem(text)
    if (z !== null) out.push({ page, stem: stemOf(page), ...z })
  }
  return out.sort((a, b) => a.page.localeCompare(b.page))
}

const prior: ZoneRecommendedFile | null = existsSync(OUT) ? (JSON.parse(readFileSync(OUT, 'utf8')) as ZoneRecommendedFile) : null
const fresh = zemRows()
if (fresh === null) console.warn(`  ! no item cache at ${ITEM_CACHE}: the committed ZEM rows are kept`)
const zem = fresh ?? prior?.zem ?? []

const file: ZoneRecommendedFile = { source: { page: LIST_PAGE, pageid: listed.pageid, revid }, levels, zem }
// CRLF, as git checks the file out on this machine (gen-tradeskill-aas.mts does the same).
writeFileSync(OUT, `${JSON.stringify(file, null, 2)}\n`.replace(/\n/g, '\r\n'))
console.log(`wrote ${OUT}: ${String(levels.length)} zone rows (rev ${String(revid)}), ${String(zem.length)} ZEM rows, 0 requests`)
for (const s of scan.skipped) console.warn(`  ! not read: ${s}`)
for (const r of levels) if (r.stem === null) console.warn(`  ! no zone-table stem: ${r.page}${r.label ? ` (${r.label})` : ''} [${r.region}]`)
for (const r of zem) if (r.stem === null) console.warn(`  ! no zone-table stem for a ZEM row: ${r.page}`)
