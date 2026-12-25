// AN EXPORT IS READ WHEN THE LOG SAYS IT WAS WRITTEN, folder watch or not (fork #51).
//
// The report: on Linux the Pet Den kept saying "The newest export (Dec 23, 07:29:06 PM) has no bag holding
// your pet's items" after the player had written a new one. Measured in WSL on 2026-12-24: with no file
// watches left for the user (`user.max_inotify_watches` 0) chokidar raises no event and no error, so the
// app never read the new file while every page stayed open. That state is played here on every system: the
// chokidar the registry gets is one that says nothing until the test speaks for it. `electron` is the usual
// stand-in (wikiTraffic.test.mts); the folder, the files and their times are real.

import { test, after } from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const base = mkdtempSync(join(tmpdir(), 'eqc-log-witness-'))
const root = join(base, 'EverQuest Legends')
const userData = join(base, 'user')
const STUBS: Record<string, string> = {
  electron: `const fixed = { getPath: () => ${JSON.stringify(userData)}, isPackaged: false, getVersion: () => '0.0.0' }
    module.exports = { app: new Proxy(fixed, { get: (t, k) => (k in t ? t[k] : () => undefined) }), ipcMain: { handle() {}, on() {} }, BrowserWindow: { getAllWindows: () => [] } }`,
  // Every watcher made, with what it listens for, so a test can speak for one.
  chokidar: `const made = (globalThis.eqcWatchers = [])
    module.exports = { watch: (path) => { const on = {}; const w = { on: (e, f) => { on[e] = f; return w }, close: () => Promise.resolve() }; made.push({ path, on }); return w } }`
}
registerHooks({
  resolve: (spec, ctx, next) => (spec in STUBS ? { url: `eqc-stub:${spec}`, format: 'commonjs', shortCircuit: true } : next(spec, ctx)),
  load: (url, ctx, next) => (url.startsWith('eqc-stub:') ? { format: 'commonjs', shortCircuit: true, source: STUBS[url.slice('eqc-stub:'.length)] } : next(url, ctx))
})

mkdirSync(join(root, 'Logs'), { recursive: true })
mkdirSync(userData)
writeFileSync(join(root, 'Logs', 'eqlog_Tester_oggok.txt'), '[Wed Dec 23 19:00:00 2026] Welcome to EverQuest Legends!\r\n')
const savedEnv = { dir: process.env.EQ_INSTALL_DIR, log: process.env.EQ_LOG_PATH }
process.env.EQ_INSTALL_DIR = root
delete process.env.EQ_LOG_PATH

const { recheckOutputFiles, watchOutputKind } = await import('../src/main/outputs/registry')
const { loadInventoryDump } = await import('../src/main/outputs')

interface Made {
  path: string
  on: Record<string, ((p: string) => void) | undefined>
}
const watchers = (globalThis as unknown as { eqcWatchers: Made[] }).eqcWatchers

after(() => {
  for (const [k, v] of [['EQ_INSTALL_DIR', savedEnv.dir], ['EQ_LOG_PATH', savedEnv.log]] as const) {
    if (v === undefined) Reflect.deleteProperty(process.env, k)
    else process.env[k] = v
  }
  rmSync(base, { recursive: true, force: true })
})

const DUMP = join(root, 'Tester_oggok-Inventory.txt')
const HEAD = 'Location\tName\tID\tCount\tSlots'
function write(at: Date, ...rows: string[]): void {
  writeFileSync(DUMP, [HEAD, ...rows].join('\r\n'))
  utimesSync(DUMP, at, at)
}
const OLD = new Date('2026-12-24T00:29:06Z')
const NEW = new Date('2026-12-24T19:40:00Z')
const LATER = new Date('2026-12-24T19:45:00Z')
/** Longer than the look waits after the log's line (registry.ts `RECHECK_MS`). */
const settled = (): Promise<void> => new Promise((r) => setTimeout(r, 900))

function follow(kind: 'inventory' | 'achievements' = 'inventory'): { told: string[]; close: () => void } {
  const told: string[] = []
  const w = watchOutputKind(kind, { name: 'Tester', server: 'oggok' }, {
    onChange: () => told.push(loadInventoryDump('Tester', 'oggok')?.loadedAt ?? 'none'),
    onError: (e) => told.push(String(e))
  })
  return { told, close: w.close }
}

test('NO FILE WATCH LEFT (Linux): the new export is read once the log says it was written, and told of once', async () => {
  write(OLD, 'Primary\tRusty Short Sword\t5013\t1\t10')
  const f = follow()
  try {
    write(NEW, 'General 9\tLarge Bag\t17003\t1\t8', 'General 9-Slot1\tFangol +10\t11621\t1\t10')
    await settled()
    assert.deepEqual(f.told, [], 'the watch says nothing, as with none left')
    recheckOutputFiles()
    await settled()
    assert.deepEqual(f.told, [NEW.toISOString()])
    recheckOutputFiles()
    await settled()
    assert.equal(f.told.length, 1, 'the same file is not told of again')
  } finally {
    f.close()
  }
})

test('a first export ever is found the same way', async () => {
  rmSync(DUMP, { force: true })
  const f = follow()
  try {
    write(NEW, 'Primary\tRusty Short Sword\t5013\t1\t10')
    recheckOutputFiles()
    await settled()
    assert.deepEqual(f.told, [NEW.toISOString()])
  } finally {
    f.close()
  }
})

test('A WATCH THAT WORKS keeps its word: the log line after it adds no second read, and other kinds stay quiet', async () => {
  write(OLD, 'Primary\tRusty Short Sword\t5013\t1\t10')
  const f = follow()
  const other = follow('achievements')
  try {
    write(LATER, 'Primary\tFangol +10\t11621\t1\t10')
    watchers.filter((w) => w.path === DUMP).at(-1)?.on.change?.(DUMP)
    assert.deepEqual(f.told, [LATER.toISOString()])
    recheckOutputFiles()
    await settled()
    assert.equal(f.told.length, 1)
    assert.deepEqual(other.told, [])
  } finally {
    f.close()
    other.close()
  }
})

test('a closed watch (another character picked) says nothing more', async () => {
  write(OLD, 'Primary\tRusty Short Sword\t5013\t1\t10')
  const f = follow()
  write(NEW, 'Primary\tFangol +10\t11621\t1\t10')
  recheckOutputFiles()
  f.close()
  await settled()
  assert.deepEqual(f.told, [])
})
