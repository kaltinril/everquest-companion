// "Clear all sets" over several character files (fork #64): what can be ticked and what has to be typed
// (src/shared/spellSetsClear.ts), and the writes (src/main/spellSetClear.ts) on real files in a temp folder. Every
// refusal is checked on the bytes: a stop before the first write leaves every file as it was.

import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { type GameFileIo, nodeGameFileIo, stampOf } from '../src/main/macros/gameFileSend'
import { clearSpellSets, readClearAsk } from '../src/main/spellSetClear'
import { backUpSpellSets, listSpellSetBackups, listsSetFile, nodeBackupIo } from '../src/main/spellSetBackups'
import { restoreSpellSetCopy, type SpellSetWriteDeps } from '../src/main/spellSetSend'
import {
  CLEAR_PHRASE,
  clearableFiles,
  clearedFiles,
  clearGroups,
  clearPhrase,
  clearReasonText,
  clearTitle,
  clearTyped,
  setCount,
  tickedFiles,
  toggleTicks,
  type SpellSetClearResult
} from '../src/shared/spellSetsClear'
import { renameSet } from '../src/shared/spellSetsEdit'
import { parseSpellSets, SPELL_SET_SLOTS, type SpellSetFile } from '../src/shared/spellSetsFile'
import { stageEdit, stageOf } from '../src/shared/spellSetStage'

const A = 'Aldor_freeport_LO1.ini'
const B = 'Brina_freeport_LO1.ini'
const C = 'Brina_freeport_LO2.ini'
const EMPTY = 'Cael_freeport_LO1.ini'
const ALL = [A, B, C]

/** A character file with sections on both sides, a Latin-1 letter, and a line in the section that is no set key. */
function ini(names: readonly string[], eol = '\r\n'): string {
  const lines = ['[Defaults]', 'Note=caf\xe9', '', '[SpellLoadouts]', 'SomethingElse=keep me']
  for (let n = 1; n <= SPELL_SET_SLOTS; n++) lines.push(`SpellLoadout${String(n)}.inuse=${n <= names.length ? '1' : '0'}`)
  names.forEach((name, i) => {
    lines.push(`SpellLoadout${String(i + 1)}.name=${name}`)
    for (let g = 1; g <= 14; g++) lines.push(`SpellLoadout${String(i + 1)}.slot${String(g)}=${g === 1 ? '158' : '-1'}`)
  })
  return [...lines, '', '[Socials]', 'Page2Button1Name=Assist', '[HotButtons]', 'Page1Button1=B0,@-1,,', ''].join(eol)
}

const TEXT: Readonly<Record<string, string>> = { [A]: ini(['Buffs', 'Heals']), [B]: ini(['Nukes'], '\n'), [C]: ini(['One', 'Two', 'Three']), [EMPTY]: ini([]) }

interface World {
  game: string
  deps: SpellSetWriteDeps
  bytes: (file: string) => Buffer
  /** Every file but those named is as it began. */
  untouchedBut: (...changed: string[]) => void
  ask: (files: readonly string[], typed?: string) => Promise<SpellSetClearResult>
}

function world(t: TestContext, over: Partial<SpellSetWriteDeps> = {}): World {
  const root = mkdtempSync(join(tmpdir(), 'eqc-spellset-clear-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const game = join(root, 'game')
  mkdirSync(game)
  for (const [file, text] of Object.entries(TEXT)) writeFileSync(join(game, file), Buffer.from(text, 'latin1'))
  let tick = 0
  const deps: SpellSetWriteDeps = {
    isGameRunning: () => Promise.resolve(false),
    now: () => new Date(2027, 0, 1, 12, 0, tick++),
    backupDir: join(root, 'copies'),
    ...over
  }
  const bytes = (file: string): Buffer => readFileSync(join(game, file))
  return {
    game,
    deps,
    bytes,
    untouchedBut: (...changed) => {
      for (const [file, text] of Object.entries(TEXT)) {
        if (!changed.includes(file)) assert.equal(bytes(file).toString('latin1'), text, `${file} is as it was`)
      }
      assert.ok(!readdirSync(game).some((n) => n.endsWith('.tmp')), 'no scratch file is left')
    },
    ask: (files, typed = CLEAR_PHRASE) => clearSpellSets({ folder: game, files: files.map((file) => ({ file, expect: stampOf(bytes(file)) })), typed }, deps)
  }
}

const states = (r: SpellSetClearResult): string[] => r.files.map((f) => f.state)
/** The lines that are not a spell set's own. */
const otherLines = (text: string): string[] => text.split('\n').filter((l) => !/^SpellLoadout\d+\./.test(l))

test('clear: every set goes, every other line stays as it was, and only in the files asked for', async (t) => {
  const w = world(t)
  const r = await w.ask([A, B])
  assert.equal(r.reason, null, JSON.stringify(r))
  assert.deepEqual(states(r), ['cleared', 'cleared'])
  for (const file of [A, B]) {
    const after = w.bytes(file).toString('latin1')
    assert.deepEqual(parseSpellSets(after), [])
    assert.deepEqual(otherLines(after), otherLines(TEXT[file]), 'each line with its own line ending')
    assert.equal([...after.matchAll(/^SpellLoadout\d+\.inuse=0\r?$/gm)].length, SPELL_SET_SLOTS)
    assert.doesNotMatch(after, /SpellLoadout\d+\.(name|slot)/)
  }
  w.untouchedBut(A, B)
})

test('clear then restore: each copy puts its file back byte for byte, and the emptied file is still listed', async (t) => {
  const w = world(t)
  const r = await w.ask(ALL)
  assert.equal(r.reason, null, JSON.stringify(r))
  for (const f of r.files) {
    assert.equal(await listsSetFile(0, w.deps.backupDir, f.file), true, 'the Spell sets tab still shows the file, with its Copies')
    const { entries } = await listSpellSetBackups(w.deps.backupDir, f.file)
    const copy = entries.find((e) => e.name === f.backup)
    assert.equal(copy?.setCount, parseSpellSets(TEXT[f.file]).length)
    const back = await restoreSpellSetCopy({ folder: w.game, file: f.file, copy: f.backup ?? '', expect: stampOf(w.bytes(f.file)) }, w.deps)
    assert.equal(back.ok, true, JSON.stringify(back))
  }
  w.untouchedBut()
})

test('a file with no sets is left alone: not written, no copy, the others cleared', async (t) => {
  const w = world(t)
  const r = await w.ask([EMPTY, A])
  assert.equal(r.reason, null)
  assert.deepEqual(r.files.map((f) => [f.state, f.backup !== undefined]), [['not-cleared', false], ['cleared', true]])
  w.untouchedBut(A)
})

test('refused before anything is written or copied: the game runs, cannot tell, the wrong words, a changed file, a wrong name', async (t) => {
  const cases: [string, Partial<SpellSetWriteDeps>, (w: World) => Promise<SpellSetClearResult>][] = [
    ['game-running', { isGameRunning: () => Promise.resolve(true) }, (w) => w.ask(ALL)],
    ['game-unknown', { isGameRunning: () => Promise.reject(new Error('cannot tell')) }, (w) => w.ask(ALL)],
    ['not-confirmed', {}, (w) => w.ask(ALL, 'Aldor')],
    ['not-confirmed', {}, (w) => w.ask(ALL, '')],
    ['not-confirmed', {}, (w) => w.ask([A], CLEAR_PHRASE)],
    ['changed-since-read', {}, (w) => clearSpellSets({ folder: w.game, files: [A, B].map((file) => ({ file, expect: file === A ? stampOf(w.bytes(A)) : 'old' })), typed: CLEAR_PHRASE }, w.deps)],
    ['not-a-character-file', {}, (w) => clearSpellSets({ folder: w.game, files: [{ file: A, expect: stampOf(w.bytes(A)) }, { file: 'Gone_freeport_LO1.ini', expect: 'x' }], typed: CLEAR_PHRASE }, w.deps)]
  ]
  for (const [reason, over, run] of cases) {
    const w = world(t, over)
    const r = await run(w)
    assert.equal(r.reason, reason)
    assert.ok(states(r).every((s) => s === 'not-cleared'))
    assert.equal(clearTitle(r), 'Nothing was cleared')
    assert.notEqual(clearReasonText(r), '')
    w.untouchedBut()
    assert.equal(existsSync(w.deps.backupDir), false)
  }
})

test('a file that changes while the copies are made stops it before the first write', async (t) => {
  const w = world(t)
  const changed = `${TEXT[C]}[New]\r\n`
  // The game saves the last file as the last copy is made.
  w.deps.backupIo = {
    ...nodeBackupIo,
    createNew: async (path, bytes) => {
      await nodeBackupIo.createNew(path, bytes)
      if (basename(path).startsWith(C)) writeFileSync(join(w.game, C), Buffer.from(changed, 'latin1'))
    }
  }
  const r = await w.ask(ALL)
  assert.deepEqual([r.reason, r.at], ['changed-since-read', C])
  assert.deepEqual(states(r), ['not-cleared', 'not-cleared', 'not-cleared'])
  w.untouchedBut(C)
  assert.equal(w.bytes(C).toString('latin1'), changed, "the game's own save stands")
})

test('a copy that cannot be kept, or does not read back, stops it before the first write', async (t) => {
  const broken = [
    { createNew: (path: string, bytes: Buffer) => (basename(path).startsWith(B) ? Promise.reject(new Error('disk full')) : nodeBackupIo.createNew(path, bytes)) },
    { createNew: (path: string, bytes: Buffer) => nodeBackupIo.createNew(path, basename(path).startsWith(B) ? bytes.subarray(1) : bytes) }
  ]
  for (const io of broken) {
    const w = world(t, { backupIo: { ...nodeBackupIo, ...io } })
    const r = await w.ask(ALL)
    assert.deepEqual([r.reason, r.at], ['backup-failed', B])
    w.untouchedBut()
  }
})

/** The disk, with the write of one file going wrong. */
function failing(file: string, replace: GameFileIo['replace']): GameFileIo {
  return { ...nodeGameFileIo, replace: (path, bytes) => (basename(path) === file ? replace(path, bytes) : nodeGameFileIo.replace(path, bytes)) }
}

test('a failure on the second of three: the first stays cleared, the third is not touched, each is named', async (t) => {
  const w = world(t, { io: failing(B, () => Promise.reject(new Error('locked'))) })
  const r = await w.ask(ALL)
  assert.deepEqual([r.reason, r.at], ['write-failed', B])
  assert.deepEqual(states(r), ['cleared', 'not-cleared', 'not-cleared'])
  assert.deepEqual(clearedFiles(r), [A])
  assert.ok(r.files.every((f) => f.backup !== undefined), 'every copy was made before the first write')
  assert.equal(clearTitle(r), 'Stopped part way')
  w.untouchedBut(A)
})

test('a write that reads back wrong is put back; when that fails too the file is named as unsure', async (t) => {
  let writes = 0
  const once = failing(B, (path, bytes) => nodeGameFileIo.replace(path, writes++ === 0 ? bytes.subarray(0, 20) : bytes))
  const w = world(t, { io: once })
  const r = await w.ask(ALL)
  assert.deepEqual([r.reason, r.putBack, ...states(r)], ['verify-failed', true, 'cleared', 'not-cleared', 'not-cleared'])
  w.untouchedBut(A)

  const bad = world(t, { io: failing(B, (path, bytes) => nodeGameFileIo.replace(path, bytes.subarray(0, 20))) })
  const s = await bad.ask(ALL)
  assert.deepEqual([s.reason, s.putBack, ...states(s)], ['verify-failed', false, 'cleared', 'unsure', 'not-cleared'])
  bad.untouchedBut(A, B)
  assert.match(clearReasonText(s), /Restore it from Copies/)
  const copy = s.files[1].backup ?? ''
  assert.equal(readFileSync(join(bad.deps.backupDir, copy), 'latin1'), TEXT[B], 'its copy is whole')
})

test('the game started between two files stops it before the next one', async (t) => {
  let asked = 0
  // Asked once at the start, then before each write: the third time is the second file's.
  const w = world(t, { isGameRunning: () => Promise.resolve(++asked >= 3) })
  const r = await w.ask(ALL)
  assert.deepEqual([r.reason, r.at], ['game-running', B])
  assert.deepEqual(states(r), ['cleared', 'not-cleared', 'not-cleared'])
  w.untouchedBut(A)
})

test('at the cap of kept copies the forced copy still holds what was cleared', async (t) => {
  const w = world(t)
  for (let i = 0; i < 25; i++) {
    await backUpSpellSets({ dir: w.deps.backupDir, file: A, bytes: Buffer.from(ini([`Old ${String(i)}`]), 'latin1'), force: true }, { now: () => new Date(2026, 0, 1, 1, 0, i) })
  }
  const r = await w.ask([A], 'aldor')
  assert.equal(r.reason, null)
  assert.equal(readFileSync(join(w.deps.backupDir, r.files[0].backup ?? ''), 'latin1'), TEXT[A])
})

test('what the window sends is checked: names only, no path, no file twice', () => {
  assert.deepEqual(readClearAsk([{ file: A, expect: 'x', extra: 1 }]), [{ file: A, expect: 'x' }])
  for (const bad of [null, 'x', [], [null], [{ file: A }], [{ file: `..\\${A}`, expect: 'x' }], [{ file: `C:/${A}`, expect: 'x' }], [{ file: 'eqclient.ini', expect: 'x' }]]) {
    assert.equal(readClearAsk(bad), null, JSON.stringify(bad))
  }
  assert.equal(readClearAsk([{ file: A, expect: 'x' }, { file: A.toLowerCase(), expect: 'x' }]), null)
})

function fileOf(name: string, loadout: number, sets: number, server = 'freeport'): SpellSetFile {
  return {
    file: `${name}_${server}_LO${String(loadout)}.ini`,
    character: name,
    server,
    loadout,
    mtimeMs: 0,
    stamp: 's',
    sets: Array.from({ length: sets }, (_, i) => ({ slot: i + 1, name: `Set ${String(i)}`, gems: [1] }))
  }
}

test('what has to be typed: the name for one character, however many files, else the phrase', () => {
  const [one, two, other] = [fileOf('Aldor', 1, 2), fileOf('Aldor', 2, 1), fileOf('Brina', 1, 3)]
  assert.equal(clearPhrase([one, two]), 'Aldor')
  assert.equal(clearPhrase([one, other]), CLEAR_PHRASE)
  assert.equal(clearPhrase([one, fileOf('Aldor', 1, 2, 'oggok')]), CLEAR_PHRASE, 'the same name on two servers is two characters')
  assert.ok(clearTyped(' aldor ', 'Aldor'))
  for (const typed of ['', 'Aldo', 'Aldor Brina']) assert.equal(clearTyped(typed, 'Aldor'), false)
  assert.equal(clearTyped('', ''), false)
})

test('a file with unsent edits or no sets cannot be ticked, and a box over several ticks the rest', () => {
  const [one, two, none] = [fileOf('Aldor', 1, 2), fileOf('Aldor', 2, 4), fileOf('Brina', 1, 0)]
  const edited = stageEdit(stageOf(two), (s) => renameSet(s, 'slot:1', 'Mine'), null)
  const groups = clearGroups([one, two, none], { [one.file]: stageOf(one), [two.file]: edited })
  assert.deepEqual(groups.map((g) => [g.character, ...g.rows.map((r) => r.blocked)]), [['Aldor', null, 'unsent'], ['Brina', 'no-sets']])
  assert.deepEqual(clearableFiles(groups), [one])
  assert.deepEqual(tickedFiles(groups, [one.file, two.file]), [one], 'a tick made before the edits counts for nothing')
  assert.equal(setCount([one, two]), 6)
  assert.deepEqual(toggleTicks(['a'], ['a', 'b']).sort(), ['a', 'b'])
  assert.deepEqual(toggleTicks(['a', 'b', 'c'], ['a', 'b']), ['c'])
})
