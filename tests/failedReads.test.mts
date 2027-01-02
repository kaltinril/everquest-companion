// A read that fails is not an empty file. The crawl marks, the imported sounds' list and the drop
// reports' state each start empty when their file is missing; when it is there but cannot be read
// (a sharing lock: antivirus, OneDrive), nothing may be saved over it, and once the lock clears the
// next read and save carry on with what it held. A file that is not JSON is kept aside first.

import { after, beforeEach, test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire, registerHooks, syncBuiltinESMExports } from 'node:module'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const userData = mkdtempSync(join(tmpdir(), 'eqc-failedreads-'))
// Nothing here reads the game's folder.
const installDir = process.env.EQ_INSTALL_DIR
process.env.EQ_INSTALL_DIR = userData
after(() => {
  if (installDir === undefined) Reflect.deleteProperty(process.env, 'EQ_INSTALL_DIR')
  else process.env.EQ_INSTALL_DIR = installDir
  rmSync(userData, { recursive: true, force: true })
})

const handlers = new Map<string, (...args: unknown[]) => unknown>()
;(globalThis as { __eqcFailedReadHandlers?: typeof handlers }).__eqcFailedReadHandlers = handlers
const STUB = 'eqc-stub:electron'
registerHooks({
  // Electron, and the icon files electron-vite turns into paths (`?asset`).
  resolve: (spec, ctx, next) => (spec === 'electron' || spec.endsWith('?asset') ? { url: STUB, format: 'commonjs', shortCircuit: true } : next(spec, ctx)),
  load: (url, ctx, next) =>
    url === STUB
      ? {
          format: 'commonjs',
          shortCircuit: true,
          source: `const fixed = { getPath: () => ${JSON.stringify(userData)}, isPackaged: false, getVersion: () => '0.0.0' }
            module.exports = {
              app: new Proxy(fixed, { get: (t, k) => (k in t ? t[k] : () => undefined) }),
              ipcMain: { handle(ch, fn) { globalThis.__eqcFailedReadHandlers.set(ch, fn) }, on() {} },
              BrowserWindow: { getAllWindows: () => [] },
              safeStorage: { isEncryptionAvailable: () => true, isAsyncEncryptionAvailable: () => Promise.resolve(true), encryptStringAsync: (s) => Promise.resolve(Buffer.from(s)) }
            }`
        }
      : next(url, ctx)
})

// The read fails the way a sharing lock makes it fail, while a rename over the file still goes through.
const require = createRequire(import.meta.url)
const fs = require('node:fs') as typeof import('node:fs')
const fsp = require('node:fs/promises') as typeof import('node:fs/promises')
const real = { readFile: fsp.readFile, readFileSync: fs.readFileSync }
let locked: string | null = null
const refused = (path: unknown): Error | null =>
  locked !== null && typeof path === 'string' && path.endsWith(locked) ? Object.assign(new Error(`EBUSY: ${locked}`), { code: 'EBUSY' }) : null
;(fsp as { readFile: unknown }).readFile = (path: unknown, ...rest: unknown[]) => {
  const err = refused(path)
  return err === null ? (real.readFile as (...a: unknown[]) => unknown)(path, ...rest) : Promise.reject(err)
}
;(fs as { readFileSync: unknown }).readFileSync = (path: unknown, ...rest: unknown[]) => {
  const err = refused(path)
  if (err !== null) throw err
  return (real.readFileSync as (...a: unknown[]) => unknown)(path, ...rest)
}
syncBuiltinESMExports()

const { IPC } = await import('../src/shared/ipc')
const { registerCrawlMarksIpc } = await import('../src/main/ipc/crawlMarks')
const { importUserSoundFiles, listUserSounds, removeUserSoundFrom, userSoundList } = await import('../src/main/userSounds')
const { emptySoundsSaid } = await import('../src/shared/userSounds')
const { defaultState, loadState, saveState } = await import('../src/main/dropObs/state')
const dropObs = await import('../src/main/dropObs/service')
registerCrawlMarksIpc()

beforeEach(() => {
  locked = null
})

const mark = (startTs: number): Record<string, unknown> => ({
  id: `tester_oggok_${String(startTs)}`, character: 'Tester', server: 'oggok', zoneLine: 'Befallen', zone: 'Befallen', tier: 'Normal',
  startTs, markTs: startTs + 1000, atMark: 10, atMarkNames: [], afterMark: 2, afterMarkNames: []
})
const putMark = (m: unknown): Promise<unknown> => Promise.resolve(handlers.get(IPC.crawlMarksPut)!({}, m))
const getMarks = async (): Promise<number[]> => ((await handlers.get(IPC.crawlMarksGet)!({})) as { startTs: number }[]).map((m) => m.startTs)

test('CRAWL MARKS: a mark put while the file is locked does not replace the history', async () => {
  await putMark(mark(1_000_000))
  await putMark(mark(2_000_000))
  assert.deepEqual((await getMarks()).sort(), [1_000_000, 2_000_000], 'a missing file starts empty and saves')
  locked = 'crawl-marks.json'
  await putMark(mark(3_000_000)).catch(() => undefined)
  locked = null
  assert.deepEqual((await getMarks()).sort(), [1_000_000, 2_000_000])
  await putMark(mark(3_000_000))
  assert.equal((await getMarks()).length, 3, 'once it reads again a mark is kept beside the others')
})

test('CRAWL MARKS: a file that is not JSON is kept aside', async () => {
  const file = join(userData, 'crawl-marks.json')
  writeFileSync(file, '{"v":1,"marks":[')
  await putMark(mark(4_000_000))
  assert.deepEqual(await getMarks(), [4_000_000])
  assert.equal(readFileSync(join(userData, 'crawl-marks.corrupt.json'), 'utf8'), '{"v":1,"marks":[')
})

function sound(name: string): string {
  mkdirSync(join(userData, 'downloads'), { recursive: true })
  const path = join(userData, 'downloads', name)
  writeFileSync(path, Buffer.alloc(16, 7))
  return path
}

test('SOUNDS: an import while the list is locked is refused and keeps the earlier sounds', () => {
  const root = join(userData, 'my-sounds')
  importUserSoundFiles(root, [sound('First.mp3')])
  locked = 'manifest.json'
  const res = importUserSoundFiles(root, [sound('Second.mp3')])
  const gone = removeUserSoundFrom(root, 'first')
  locked = null
  assert.deepEqual(listUserSounds(root).map((s) => s.soundId), ['first'])
  assert.deepEqual(res.added, [])
  assert.deepEqual(res.rejected.map((r) => r.file), ['Second.mp3'])
  assert.equal(gone.removed, false)
  // The dialog keeps the rows it shows and says why, rather than drawing an empty list.
  assert.deepEqual([res.unread, gone.unread], [true, true])
  importUserSoundFiles(root, [sound('Second.mp3')])
  assert.deepEqual(listUserSounds(root).map((s) => s.soundId), ['first', 'second'])
})

test('SOUNDS: the dialog opened while the list is locked says so, not that there are none', () => {
  const root = join(userData, 'locked-sounds')
  assert.deepEqual(userSoundList(root), { sounds: [] })
  importUserSoundFiles(root, [sound('First.mp3')])
  locked = 'manifest.json'
  assert.deepEqual(userSoundList(root), { sounds: [], unread: true })
  locked = null
  assert.equal(userSoundList(root).sounds.length, 1)
  assert.equal(emptySoundsSaid(true), 'Your sound list could not be read. Try again in a moment.')
  assert.match(emptySoundsSaid(false), /^Nothing here yet/)
})

test('SOUNDS: a list that is not JSON is kept aside', () => {
  const root = join(userData, 'torn-sounds')
  mkdirSync(root)
  writeFileSync(join(root, 'manifest.json'), '{"sounds": {"fir')
  importUserSoundFiles(root, [sound('Third.mp3')])
  assert.deepEqual(listUserSounds(root).map((s) => s.soundId), ['third'])
  assert.equal(readFileSync(join(root, 'manifest.corrupt.json'), 'utf8'), '{"sounds": {"fir')
})

test('SOUNDS: a list that is JSON but not a sound list is kept aside too', () => {
  for (const [i, text] of ['null', '{"sounds":null}', '{"sounds":[]}', '{"v":2}'].entries()) {
    const root = join(userData, `odd-sounds-${String(i)}`)
    mkdirSync(root)
    writeFileSync(join(root, 'manifest.json'), text)
    importUserSoundFiles(root, [sound('Fourth.mp3')])
    assert.deepEqual(listUserSounds(root).map((s) => s.soundId), ['fourth'], text)
    assert.equal(readFileSync(join(root, 'manifest.corrupt.json'), 'utf8'), text)
  }
})

test('DROP REPORTS: a setting changed while a state file is locked does not replace the sign-in or the delivered IDs', async () => {
  const file = join(userData, 'wiki-observations.json')
  const held = { ...defaultState(), username: 'Tester@bot', passwordEnc: 'AAAA', signedInAs: 'Tester', delivered: ['eqc-1', 'eqc-2'] }
  saveState(file, held)
  writeFileSync(join(userData, 'wiki-observations.delivered.txt'), 'eqc-3\n')
  for (const name of ['wiki-observations.json', 'wiki-observations.delivered.txt']) {
    locked = name
    const res = await dropObs.setDropObsCreditName(true)
    locked = null
    assert.deepEqual(loadState(file), { ...held, delivered: ['eqc-1', 'eqc-2', 'eqc-3'] }, name)
    assert.equal(res.ok, false, 'and the card says it was not saved')
  }
  assert.equal((await dropObs.setDropObsCreditName(true)).ok, true)
  const now = loadState(file)
  assert.deepEqual([now.creditName, now.username, now.delivered], [true, 'Tester@bot', ['eqc-1', 'eqc-2', 'eqc-3']])
  assert.equal(existsSync(join(userData, 'wiki-observations.corrupt.json')), false)
})

test('DROP REPORTS: Delete is offered for a sign-in only the kept-aside copy holds, and removes the copy', async () => {
  const { wikiPublishStatus } = await import('../src/main/wikiEdit/service')
  const aside = join(userData, 'wiki-observations.corrupt.json')
  assert.equal((await dropObs.forgetDropObsAccount()).ok, true)
  assert.equal((await dropObs.dropObsStatus()).keptSignIn, false)
  writeFileSync(aside, '{"version":1,"enabled":false,"username":"","passwordEnc":"","delivered":["eqc-')
  assert.equal((await dropObs.dropObsStatus()).keptSignIn, false, 'a copy with no sign-in in it has nothing to delete')
  writeFileSync(aside, '{"version":1,"enabled":true,"username":"Tester@bot","passwordEnc":"AAAA","delivered":["eqc-')
  const status = await dropObs.dropObsStatus()
  assert.deepEqual([status.hasPassword, status.keptSignIn], [false, true])
  assert.equal(wikiPublishStatus().keptSignIn, true, 'the Publish dialog offers it too')
  const res = await dropObs.forgetDropObsAccount()
  assert.deepEqual([res.ok, res.status.keptSignIn, existsSync(aside)], [true, false, false])
})
