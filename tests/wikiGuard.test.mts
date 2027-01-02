// Every development call to eqlwiki goes through the shared clients, which send the key and write the
// ledger (owner, 2026-12-23). Two halves: the agents' hook (scripts/community/wiki-guard.mjs) and our own
// scripts, where only a listed file may open a connection at all. Nothing here reaches the network.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { readsWikiDirectly } from '../scripts/community/wiki-guard.mjs'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const API = 'https://eqlwiki.com/api.php?action=query'

const BLOCKED: [string, Record<string, string>][] = [
  ['WebFetch', { url: 'https://eqlwiki.com/Yaulp' }],
  ['WebFetch', { url: 'http://www.eqlwiki.com/Yaulp' }],
  ['Bash', { command: `curl -s '${API}'` }],
  ['Bash', { command: `cd /c/x && curl.exe "${API}" | jq .` }],
  ['Bash', { command: `X=$(wget -qO- ${API})` }],
  ['Bash', { command: `for p in A B; do curl ${API}; done` }],
  ['Bash', { command: `node -e "fetch('${API}')"` }],
  ['Bash', { command: `python - <<'E'\nimport urllib.request\nurllib.request.urlopen("${API}")\nE` }],
  ['WebFetch', { url: 'https://eqlwiki.com./Yaulp' }],
  ['Bash', { command: `timeout 10 curl -s '${API}'` }],
  ['Bash', { command: `if curl -sf '${API}'; then echo up; fi` }],
  ['Bash', { command: `env FOO=1 command curl '${API}'` }],
  ['Bash', { command: `! nohup wget '${API}'` }],
  ['Bash', { command: `U='${API}'; curl -A 'a; b' "$U"` }],
  ['Bash', { command: `curl -A 'a; b' '${API}'` }],
  ['Bash', { command: `echo '${API}' | xargs -n1 curl` }],
  ['Bash', { command: `gh api '${API}'` }],
  ['Bash', { command: `node -e "require('https').get('${API}')"` }],
  ['PowerShell', { command: `Start-Process curl.exe -ArgumentList '${API}'` }],
  ['PowerShell', { command: `[System.Net.WebRequest]::Create('${API}')` }],
  ['PowerShell', { command: `$r = Invoke-RestMethod '${API}'` }],
  ['PowerShell', { command: `iwr ${API}` }],
  ['PowerShell', { command: `(New-Object Net.WebClient).DownloadString('${API}')` }]
]
const ALLOWED: [string, Record<string, string>][] = [
  ['WebFetch', { url: 'https://example.com/?q=eqlwiki.com' }],
  ['WebFetch', { url: 'https://noteqlwiki.com/' }],
  ['Bash', { command: 'npx tsx scripts/wiki-call.mts --reason "check eqlwiki.com" action=query' }],
  ['Bash', { command: 'grep -rn "eqlwiki.com" scripts | grep curl' }],
  ['Bash', { command: 'curl -s https://api.github.com/repos' }],
  ['Bash', { command: 'git commit -m "Wiki: no curl to eqlwiki.com"' }],
  ['Bash', { command: 'git commit -m "Hook\n\ncurl to eqlwiki.com is blocked"' }],
  ['Bash', { command: 'grep -rn "eqlwiki.com" docs | head; curl -s https://api.github.com/repos' }],
  ['Bash', { command: "git log --grep='eqlwiki.com' && curl -sI https://github.com" }],
  ['PowerShell', { command: "Select-String notes.md 'eqlwiki.com'; iwr https://api.github.com" }],
  ['PowerShell', { command: 'Get-Content notes.md' }]
]

test('the hook stops a direct wiki read and leaves everything else alone', () => {
  for (const [tool, input] of BLOCKED) assert.equal(readsWikiDirectly(tool, input), true, JSON.stringify(input))
  for (const [tool, input] of ALLOWED) assert.equal(readsWikiDirectly(tool, input), false, JSON.stringify(input))
})

test('a very long command is judged at once', () => {
  const t0 = performance.now()
  for (const pad of ['\n', ' ', 'x', '"', '(', '-a ']) readsWikiDirectly('Bash', { command: `${pad.repeat(20_000)} eqlwiki.com` })
  assert.ok(performance.now() - t0 < 5000, `${String(performance.now() - t0)} ms`)
})

test('run as the hook, it blocks with exit 2 and says what to use; other input passes', () => {
  const run = (input: string): { status: number | null; stderr: string } =>
    spawnSync(process.execPath, [join(ROOT, 'scripts/community/wiki-guard.mjs')], { input, encoding: 'utf8' })
  const blocked = run(JSON.stringify({ tool_name: 'WebFetch', tool_input: { url: API } }))
  assert.equal(blocked.status, 2)
  assert.match(blocked.stderr, /wiki-call\.mts --reason/)
  assert.equal(run(JSON.stringify({ tool_name: 'Bash', tool_input: { command: 'ls' } })).status, 0)
  assert.equal(run('not json').status, 0)
})

test('the project settings run the hook on every tool that can fetch', () => {
  const settings = JSON.parse(readFileSync(join(ROOT, '.claude/settings.json'), 'utf8')) as {
    hooks: { PreToolUse: { matcher: string; hooks: { command: string }[] }[] }
  }
  const entry = settings.hooks.PreToolUse.find((h) => h.hooks.some((x) => x.command.includes('wiki-guard.mjs')))
  assert.deepEqual(entry?.matcher.split('|').sort(), ['Bash', 'Monitor', 'PowerShell', 'WebFetch'])
})

/** The two wiki clients: key and ledger on every call. */
const CLIENTS = ['scripts/sources/deltaApi.ts', 'scripts/sources/wikiApi.ts']
/** The scripts that open a connection of their own, to somewhere that is not a wiki. */
const OTHER_HOSTS = [
  'scripts/community/guides/source.ts', // Google Sheets
  'scripts/community/linux-desktop/lib.mts', // the app under test, inside its container (127.0.0.1)
  'scripts/community/linux-desktop/linux-desktop.ps1', // GitHub release files
  'scripts/community/linux-desktop/view.mts', // its own page on this machine (127.0.0.1)
  'scripts/community/patch-notes-check.mjs', // the game's patch notes
  'scripts/community/publish-release.sh', // GitHub release files
  'scripts/community/release-complete.sh', // GitHub release files
  'scripts/community/retry-mac.mjs', // GitHub's own API
  'scripts/community/wsl-linux-test.sh', // nodejs.org, rustup
  'scripts/fetch-packs.mts', // the voice pack
  'scripts/sandbox/installer-lib.ps1', // the app under test, on this machine (127.0.0.1)
  'scripts/seed-wincodesign.ps1', // the code-signing tool
  'scripts/youtube-comments.mts' // YouTube
]
const CONNECTS =
  /\bfetch\s*\(|\bhttps?\.(?:get|request)\s*\(|from ['"](?:node:)?(?:https?|undici|axios|got|node-fetch)['"]|\b(?:curl|wget)\s+["'$-]|invoke-(?:webrequest|restmethod)|net\.webclient|urlopen\s*\(|\brequests\.(?:get|post)\s*\(/i

function scriptFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    if (e.isDirectory()) return e.name === 'cache' || e.name === 'node_modules' ? [] : scriptFiles(join(dir, e.name))
    return /\.(?:[cm]?[jt]sx?|sh|ps1|py)$/.test(e.name) ? [join(dir, e.name)] : []
  })
}
const code = (file: string): string =>
  readFileSync(file, 'utf8')
    .split('\n')
    .filter((l) => !/^\s*(?:\/\/|\/?\*|#)/.test(l))
    .join('\n')

test('no script opens a connection but the wiki clients and the listed ones, which never name the wiki', () => {
  const found = scriptFiles(join(ROOT, 'scripts'))
    .filter((f) => !f.endsWith('wiki-guard.mjs') && CONNECTS.test(code(f)))
    .map((f) => relative(ROOT, f).replaceAll('\\', '/'))
    .sort()
  assert.deepEqual(found, [...CLIENTS, ...OTHER_HOSTS].sort(), 'read the wiki through scripts/sources/wikiApi.ts; list a script here only when it asks another host')
  for (const f of OTHER_HOSTS) assert.doesNotMatch(code(join(ROOT, f)), /eqlwiki/i, f)
})
