// scripts/community/voidling-seed.mts — rebuild src/shared/voidlingSeed.json from the maintainer's own log history.
//
// The seed is the voidling spots one player's log found, shipped as app data so every player sees them before
// finding the voidlings themselves (owner 2026-12-11; the wiki's own words win once it has the spot).
//
//   node --import tsx scripts/community/voidling-seed.mts [--logs <Logs dir>] [--char <Name>_<server>] [--parity <path to parity binary>] [--out <file>]
//
// HOW: the REAL engine fold, not a regex. Every history file (companion-archive/*.log.gz, the live log, every
// `*.bak` beside it) is folded on its own by `engine/target/release/parity --snapshots`; the `voidlings` module's
// visits (`voidlings.rs`) are read out, deduped by zone + first timestamp (two archives can overlap), and grouped
// per zone, inside flag and raid. Nothing is copied: a `.gz` is unpacked into a temp folder for the length of its
// fold and deleted; the live log and the `.bak` are hard-linked (parity wants the `eqlog_<Name>_<server>.<tag>.txt`
// file name). The output holds NO character name, no chat, no other player's name, no log line: zone, raid boss,
// instance, `/loc`, two dates, a count. Build the parity binary first when it is stale: `cargo build --release -p parity`
// in engine/.

import { spawnSync } from 'node:child_process'
import { createReadStream, createWriteStream, existsSync, linkSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { createGunzip } from 'node:zlib'
import { buildSeed, type VoidlingVisit } from '../../src/shared/voidlingSeed'

const arg = (name: string): string | undefined => {
  const i = process.argv.indexOf(name)
  return i < 0 ? undefined : process.argv[i + 1]
}

const logs = arg('--logs') ?? 'C:/Users/Public/Daybreak Game Company/Installed Games/EverQuest Legends/Logs'
// the repo root is two folders above this file; a worktree with no engine build falls back to the main clone's
// (the worktree's own .git file points at it: <main>/.git/worktrees/<name>)
const root = resolve(import.meta.dirname, '../..')
const exe = 'engine/target/release/parity' + (process.platform === 'win32' ? '.exe' : '')
const mainClone = (): string | undefined => {
  const g = join(root, '.git')
  if (!existsSync(g) || statSync(g).isDirectory()) return undefined
  const m = /gitdir:\s*(.+?)[\\/]\.git[\\/]worktrees/i.exec(readFileSync(g, 'utf8'))
  return m === null ? undefined : m[1]
}
const main = mainClone()
const parity = arg('--parity') ?? [join(root, exe), ...(main === undefined ? [] : [join(main, exe)])].find((p) => existsSync(p)) ?? join(root, exe)
const out = arg('--out') ?? resolve('src/shared/voidlingSeed.json')
if (!existsSync(parity)) throw new Error(`no parity binary at ${parity}: build it with \`cargo build --release -p parity\` in engine/`)
// a binary older than the engine's sources would fold with stale rules: stop rather than write a stale seed
const newestSource = (dir: string): number =>
  readdirSync(dir, { withFileTypes: true }).reduce((m, d) => (d.name === 'target' ? m : Math.max(m, d.isDirectory() ? newestSource(join(dir, d.name)) : d.name.endsWith('.rs') ? statSync(join(dir, d.name)).mtimeMs : 0)), 0)
const engineDir = join(parity.includes('target') ? resolve(parity, '../../..') : join(root, 'engine'), 'crates')
if (!arg('--parity') && existsSync(engineDir) && newestSource(engineDir) > statSync(parity).mtimeMs) {
  throw new Error(`${parity} is older than the engine sources in ${engineDir}: run \`cargo build --release -p parity\` in engine/ first (there is no build script)`)
}

const who = arg('--char') ?? 'Drywrought_oggok' // <Name>_<server>: the log files are eqlog_<Name>_<server>*
const live = `eqlog_${who}.txt`
if (!existsSync(join(logs, live))) throw new Error(`no ${live} in ${logs}`)
const archive = join(logs, 'companion-archive')
const sources: { path: string; gz: boolean }[] = [
  ...(existsSync(archive) ? readdirSync(archive).filter((f) => f.startsWith(`eqlog_${who}_`) && f.endsWith('.log.gz')).sort().map((f) => ({ path: join(archive, f), gz: true })) : []),
  ...readdirSync(logs).filter((f) => f.endsWith('.bak') && f.startsWith(`eqlog_${who}`)).sort().map((f) => ({ path: join(logs, f), gz: false })),
  { path: join(logs, live), gz: false }
]

const tmp = mkdtempSync(join(tmpdir(), 'voidling-seed-'))
const visits: VoidlingVisit[] = []
const read: string[] = []
let tz = ''
try {
  let i = 0
  for (const s of sources) {
    const named = join(tmp, `eqlog_${who}.part${String(i++)}.txt`)
    if (s.gz) await pipeline(createReadStream(s.path), createGunzip(), createWriteStream(named))
    else linkSync(s.path, named)
    const r = spawnSync(parity, [named, '--snapshots'], { encoding: 'utf8', maxBuffer: 1 << 30 })
    rmSync(named, { force: true })
    if (r.status !== 0) throw new Error(`parity failed on ${s.path}: ${r.stderr.slice(0, 300)}`)
    const snap = JSON.parse(r.stdout) as { meta: { tz: string }; modules: Record<string, { id: string; snapshot: { state: unknown } }> }
    tz = snap.meta.tz
    const mod = Object.values(snap.modules).find((m) => m.id === 'voidlings')
    const rows = (mod?.snapshot.state ?? []) as VoidlingVisit[]
    read.push(`${s.path.split(/[\\/]/).pop() ?? ''}: ${String(rows.length)} visits`)
    visits.push(...rows)
  }
} finally {
  rmSync(tmp, { recursive: true, force: true })
}

const seed = buildSeed(visits, tz)
writeFileSync(out, JSON.stringify(seed, null, 2) + '\n')
console.log(read.join('\n'))
console.log(`${String(visits.length)} visits read, ${String(seed.visits)} after dedupe, ${String(seed.entries.length)} spots -> ${out}`)
