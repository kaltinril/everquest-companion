// gen-zone-keys.mts — writes the committed table of zones that need a key to enter (src/shared/zoneKeys.json).
// `npx tsx scripts/gen-zone-keys.mts [--item-cache=<dir>]` (in a worktree, the main clone's item cache).
//
// IT PARSES; IT DOES NOT SCRAPE. Zero requests: it reads the item cache the scraper left (`scripts/sources/cache/items`,
// gitignored, every `batch-*.json`, a later batch winning a page both hold), keeps each key page that names the zone it
// opens (src/shared/zoneKeysParse.ts `keyPageFacts`), follows the wiki's redirects for the quest links
// (`cache/redirects/redirects.json`), and marks each quest the Quests tab's catalog holds
// (`src/renderer/src/data/eqlegends/quests.json`). Zones the app has no map stem for, or whose era the game has
// not opened (Velious: Sleeper's Tomb), are left out and named on the console. Output sorted by zone, no date, so
// a run over an unchanged cache changes nothing. Run it after a delta that changed a key page, and commit it.

import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { followRedirect, keyPageFacts } from '../src/shared/zoneKeysParse'
import type { ZoneKey, ZoneKeysFile } from '../src/shared/zoneKeys'
import { zoneEntryFor } from '../src/shared/zones'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const CACHE = join(ROOT, 'scripts', 'sources', 'cache')
const OUT = join(ROOT, 'src', 'shared', 'zoneKeys.json')

interface CachedPage {
  title?: string
  revisions?: { slots?: { main?: { content?: string } } }[]
}

const cacheArg = process.argv.slice(2).find((a) => a.startsWith('--item-cache='))?.slice('--item-cache='.length)
const ITEM_CACHE = resolve(ROOT, cacheArg ?? join(CACHE, 'items'))

function itemPages(): Map<string, string> {
  const dir = ITEM_CACHE
  const pages = new Map<string, string>()
  for (const name of readdirSync(dir).filter((n) => n.startsWith('batch-') && n.endsWith('.json')).sort()) {
    const batch: unknown = JSON.parse(readFileSync(join(dir, name), 'utf8'))
    if (!Array.isArray(batch)) continue
    for (const p of batch as CachedPage[]) {
      const text = p.revisions?.[0]?.slots?.main?.content
      if (p.title !== undefined && text !== undefined) pages.set(p.title, text)
    }
  }
  return pages
}

const redirectList = (JSON.parse(readFileSync(join(CACHE, 'redirects', 'redirects.json'), 'utf8')) as { redirects: { from: string; to: string }[] }).redirects
const redirects = new Map(redirectList.map((r) => [r.from, r.to]))
const questsFile = JSON.parse(readFileSync(join(ROOT, 'src', 'renderer', 'src', 'data', 'eqlegends', 'quests.json'), 'utf8')) as { quests: { page: string }[] }
const catalog = new Set(questsFile.quests.map((q) => q.page))

const keys: ZoneKey[] = []
const left: string[] = []
for (const [title, text] of itemPages()) {
  const facts = keyPageFacts(title, text)
  if (facts === null) continue
  const zone = followRedirect(facts.zone, redirects)
  const entry = zoneEntryFor(zone)
  if (entry === null || entry.era === 'velious') {
    left.push(`${title} -> ${zone} (${entry === null ? 'no map stem' : entry.era ?? 'no era'})`)
    continue
  }
  const pages = [...new Set(facts.quests.map((q) => followRedirect(q, redirects)))]
  keys.push({ zone, stem: entry.short, key: facts.key, quests: pages.map((page) => ({ page, catalog: catalog.has(page) })), soldBy: facts.soldBy })
}
keys.sort((a, b) => a.zone.localeCompare(b.zone))
const file: ZoneKeysFile = { keys }
writeFileSync(OUT, `${JSON.stringify(file, null, 2)}\n`, 'utf8')
console.log(`${String(keys.length)} zone keys written to ${OUT}`)
for (const k of keys) console.log(`  ${k.zone} (${k.stem}): ${k.key}; quests ${k.quests.map((q) => `${q.page}${q.catalog ? '' : ' [not in catalog]'}`).join(', ') || '-'}; sold by ${k.soldBy.map((s) => `${s.merchant} (${s.zone})`).join(', ') || '-'}`)
for (const l of left) console.log(`  left out: ${l}`)
