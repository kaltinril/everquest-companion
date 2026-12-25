// sell-warnings.mts - every sell warning players have now against this tree's: exits 1 when one goes that nobody has said
// is right to go. Part of release-bump.sh (a release stops on it) and of `quest-review.sh loss`. Read-only, about 15 s.
//
//   npx tsx scripts/community/sell-warnings.mts [--base=<git ref>] [--all]
//
// The base is the release marked Latest (what installs run), asked of GitHub with gh; without gh, the newest community-* tag.
// Each side runs its own code on its own data, so a change of a rule shows as well as a change of a page. A loss is one of:
//   - a fault: fix the code, or the quest's reading (docs/community/agent/QUEST_REVIEW.md, "Owner overrides");
//   - right (the page no longer needs the item): look at the page, then add it to sell-warnings-accepted.json with the base as
//     `since` and the reason in `why`. An entry speaks for that base only and can go once another release is Latest.
//   A loss players would feel is asked of the owner BEFORE the release, never listed as a known issue (owner, 2026-12-25).
// A name the wiki has no item page for is printed to be looked at and stops nothing: most are a page's wording.
// --all prints what is new, and what was said to be right, as well.

import { execFile, execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { questCountKey } from '../../src/shared/quests/questEvidence'
import { sellWarningsDiff, type AcceptedLoss, type SellWarnings } from './sellWarningsLib.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = join(HERE, '..', '..')
const REPO = 'kaltinril/everquest-companion'
const run = promisify(execFile)
const git = (...args: string[]): string => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).trim()

function latestRelease(): string {
  try {
    const tag = execFileSync('gh', ['release', 'view', '--repo', REPO, '--json', 'tagName', '-q', '.tagName'], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
    git('rev-parse', '-q', '--verify', `refs/tags/${tag}`)
    return tag
  } catch {
    const tag = git('describe', '--tags', '--match', 'community-*', '--abbrev=0')
    console.log(`sell-warnings: GitHub did not say which release is Latest (or its tag is not here); using the newest tag, ${tag}`)
    return tag
  }
}

async function warningsOf(root: string, out: string): Promise<SellWarnings> {
  await run(process.execPath, ['--import', 'tsx', join(HERE, 'sellWarningsOf.mts'), root, out], { cwd: ROOT, maxBuffer: 16 * 1024 * 1024 })
  return JSON.parse(readFileSync(out, 'utf8')) as SellWarnings
}

const args = process.argv.slice(2)
const base = args.find((a) => a.startsWith('--base='))?.slice('--base='.length) ?? latestRelease()
const dir = mkdtempSync(join(tmpdir(), 'eqc-sell-'))
try {
  execFileSync('git', ['archive', '-o', join(dir, 'base.tar'), base, 'package.json', 'tsconfig.json', 'src/shared', 'src/renderer/src/data/eqlegends'], { cwd: ROOT })
  // a relative name: GNU tar reads "C:..." as a host
  execFileSync('tar', ['-xf', 'base.tar'], { cwd: dir })
  const [before, now] = await Promise.all([warningsOf(dir, join(dir, 'before.json')), warningsOf(ROOT, join(dir, 'now.json'))])
  const { items } = JSON.parse(readFileSync(join(ROOT, 'src/main/data/items.json'), 'utf8')) as { items: Record<string, unknown> }
  const real = new Set(Object.keys(items).map((n) => questCountKey(n)))
  const accepted = JSON.parse(readFileSync(join(HERE, 'sell-warnings-accepted.json'), 'utf8')) as AcceptedLoss[]
  const d = sellWarningsDiff(before, now, { isItem: (k) => real.has(k), accepted, base })
  console.log(`sell-warnings: against ${base}: ${String(Object.keys(now).length)} lists; lost ${String(d.lost.length)}; lost and said to be right ${String(d.accepted.length)}; for fewer ${String(d.fewer.length)}; new ${String(d.gained.length)}; names with no item page ${String(d.notItems.length)}`)
  for (const l of d.fewer) console.log(`   fewer: ${l.list}: ${l.item}, ${String(l.from)} to ${String(l.to)}`)
  // the wiki has no page for them: a page's own wording, or an item of the game all the same (the Shaman epic's Broken Arrow)
  for (const l of d.notItems) console.log(`   look: ${l.list}: ${l.item} (no item page), no longer warned about by that name`)
  if (args.includes('--all')) for (const l of [...d.accepted.map((a) => ({ ...a, how: `right: ${a.why}` })), ...d.gained.map((a) => ({ ...a, how: 'new' }))]) console.log(`   ${l.list}: ${l.item} (${l.how})`)
  for (const l of d.lost) console.log(`LOST ${l.list}: selling ${l.item} no longer warns`)
  if (d.lost.length > 0) process.exitCode = 1
} finally {
  rmSync(dir, { recursive: true, force: true })
}
