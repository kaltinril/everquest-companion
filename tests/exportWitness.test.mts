// What main asks the engine about an inventory export (main/inventory/exportWitness.ts, shared/exportWitness.ts): the
// answers equal the reads of the log they replaced, coverage is honest after an archive, and nothing is lost, answered
// twice or answered from another character's log around a launch or a character switch.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createExportWitness, type ExportWitnessDeps, type Waiting } from '../src/main/inventory/exportWitness'
import { archivesMatter, coversFrom, outflowBetween, ownWhoBefore, parseExportWitness, type ArchivedSpan } from '../src/shared/exportWitness'
import { stampKeyOf } from '../src/shared/gapsAllCharacters'
import type { WhoStated } from '../src/shared/loadoutGear'
import type { OutflowSince } from '../src/shared/outputs/storageSnapshots'
import { outflowFromText, ownWhoFromText, witnessFromText } from './exportWitnessFixture.mts'

const FIXTURES = join(import.meta.dirname, 'fixtures')
const LOG = readFileSync(join(FIXTURES, 'export-witness.log'), 'utf8')
const key = (ms: number): string => stampKeyOf(new Date(ms))
const T0 = new Date(2026, 11, 6, 20, 0, 0).getTime()
const MIN = 60_000

test('the expected state the engine is held to is what the old reads make of the fixture', () => {
  const w = witnessFromText(LOG, 'Tester')
  const expected = JSON.parse(readFileSync(join(FIXTURES, 'export-witness.expected.json'), 'utf8')) as unknown
  assert.deepEqual({ ...w, first: 0, left: w.left.map(([ts, item, n]) => [ts - T0, item, n]), who: w.who.map((r) => ({ ...r, ts: r.ts - T0 })) }, expected)
})

test('every window and every export time answers as the reads of the text did', () => {
  const w = parseExportWitness(witnessFromText(LOG, 'Tester'))
  assert.ok(w)
  const times = Array.from({ length: 60 }, (_, i) => T0 - 2 * MIN + i * 11_500).concat(T0 + 180 * MIN)
  for (const from of times) {
    assert.deepEqual(ownWhoBefore(w, from), ownWhoFromText(LOG, ['Tester'], from))
    for (const to of times) if (to >= from) assert.deepEqual(outflowBetween(w, from, to), outflowFromText(LOG, true, from, to))
  }
})

test('coverage: lines let go for room, and lines an archive took away', () => {
  const w = { first: T0, dropped: null, left: [], who: [] }
  const one = { one: true, key }
  const span = (from: number, to: number): ArchivedSpan => ({ firstStamp: key(from), lastStamp: key(to) })
  assert.equal(coversFrom(w, T0 + MIN, [], one), true)
  assert.equal(coversFrom(w, T0 - MIN, [], one), true, 'a log begun after the export, with nothing archived, is all there is')
  assert.equal(coversFrom({ ...w, dropped: T0 + MIN }, T0 + MIN, [], one), false)
  assert.equal(coversFrom({ ...w, dropped: T0 + MIN }, T0 + MIN + 1000, [], one), true)
  const archived = span(T0 - 100 * MIN, T0 - 5 * MIN)
  assert.equal(coversFrom(w, T0 - 10 * MIN, [archived], one), false, 'the window began in the archived log')
  assert.equal(coversFrom(w, T0 - 5 * MIN, [archived], one), true, 'the export was the last thing in it')
  // Archived in this session: the engine read those lines itself.
  assert.equal(coversFrom({ ...w, first: T0 - 100 * MIN }, T0 - 10 * MIN, [archived], one), true)
  // With several logs the first line may be another name's log's.
  assert.equal(coversFrom({ ...w, first: T0 - 100 * MIN }, T0 - 10 * MIN, [archived], { one: false, key }), false)
  assert.equal(archivesMatter(w, T0 + MIN, true), false)
  assert.equal(archivesMatter(w, T0 - MIN, true), true)
  assert.equal(archivesMatter(w, T0 + MIN, false), true)
})

/** One app: two characters, each with what waits for it, and an engine whose state the test moves. */
function world(): {
  s: { active: string; live: boolean; turn: number; mark: number; size: number; spans: ArchivedSpan[]; markAsks: number; stateAsks: number; onState: () => void; onRest: () => void; fail: boolean }
  waiting: Record<string, { windows: { from: number; to: number; fell: Record<string, number> }[]; exports: number[] }>
  judged: [string, (number | null)[]][]
  answered: [string, number, WhoStated | null][]
  settle: () => Promise<void>
} {
  const s = { active: 'a', live: true, turn: 1, mark: 100, size: 100, spans: [] as ArchivedSpan[], markAsks: 0, stateAsks: 0, onState: (): void => undefined, onRest: (): void => undefined, fail: false }
  const waiting: ReturnType<typeof world>['waiting'] = { a: { windows: [], exports: [] }, b: { windows: [], exports: [] } }
  const judged: [string, (number | null)[]][] = []
  const answered: [string, number, WhoStated | null][] = []
  const deps: ExportWitnessDeps = {
    active: () => ({ charId: s.active, logPath: `${s.active}.txt`, oneLog: true }),
    live: () => s.live,
    turn: () => s.turn,
    waiting: (id): Waiting => ({ windows: [...waiting[id].windows], exports: [...waiting[id].exports] }),
    logSize: () => s.size,
    mark: () => {
      s.markAsks += 1
      return Promise.resolve(s.mark)
    },
    state: () => {
      s.stateAsks += 1
      s.onState()
      return s.fail ? Promise.reject(new Error('gone')) : Promise.resolve(witnessFromText(LOG, 'Tester'))
    },
    archived: () => Promise.resolve(s.spans),
    stampKey: key,
    rest: () => {
      s.onRest()
      return Promise.resolve()
    },
    judge: (id, outs: (OutflowSince | null)[]) => {
      judged.push([id, outs.map((o) => (o === null ? null : o('opal')))])
      waiting[id].windows = []
    },
    answerWho: (id, answers) => {
      for (const [at, who] of answers) answered.push([id, at, who])
      waiting[id].exports = waiting[id].exports.filter((at) => !answers.has(at))
    },
    note: () => undefined
  }
  return { s, waiting, judged, answered, settle: createExportWitness(deps) }
}

const window = (from: number, to: number): { from: number; to: number; fell: Record<string, number> } => ({ from, to, fell: { opal: 3 } })

test('nothing waits, nothing is asked', async () => {
  const w = world()
  await w.settle()
  assert.equal(w.s.markAsks + w.s.stateAsks, 0)
})

test('a switch: the export read before the engine is on the new log is answered when it goes live, once', async () => {
  const w = world()
  w.s.active = 'b'
  w.s.live = false
  w.waiting.b = { windows: [window(T0, T0 + 10 * MIN)], exports: [T0 + MIN] }
  await w.settle()
  assert.equal(w.s.markAsks + w.s.stateAsks, 0, 'the old log\'s engine is not asked')
  w.s.turn += 1
  w.s.live = true
  await Promise.all([w.settle(), w.settle()])
  assert.deepEqual(w.judged, [['b', [1]]])
  assert.deepEqual(w.answered.map(([id, at, who]) => [id, at, who?.race]), [['b', T0 + MIN, 'Dark Elf']])
})

test('an answer that lands after the player switched is dropped, and goes on waiting for its own character', async () => {
  const w = world()
  w.waiting.a = { windows: [window(T0, T0 + 10 * MIN)], exports: [T0 + MIN] }
  w.s.onState = () => {
    // away and back again: the same character, another world
    w.s.turn += 2
  }
  await w.settle()
  assert.deepEqual([w.judged, w.answered], [[], []])
  assert.equal(w.waiting.a.windows.length, 1)
  w.s.onState = () => undefined
  await w.settle()
  assert.deepEqual(w.judged, [['a', [1]]])
})

test('the engine is waited for until it has read the log as it was when the export was', async () => {
  const w = world()
  w.waiting.a.exports = [T0 + MIN]
  w.s.size = 50_000
  w.s.onRest = () => {
    assert.equal(w.s.stateAsks, 0)
    w.s.mark += 10_000
  }
  await w.settle()
  assert.equal(w.answered.length, 1)
  // one that stops far behind answers nothing; one that stops before a half-written last line does
  const stuck = world()
  stuck.waiting.a.exports = [T0 + MIN]
  stuck.s.size = 50_000
  await stuck.settle()
  assert.deepEqual([stuck.answered.length, stuck.waiting.a.exports.length], [0, 1])
  stuck.s.size = 120
  await stuck.settle()
  assert.equal(stuck.answered.length, 1)
})

test('an export read while the engine is asked is asked about too, with the one before it', async () => {
  const w = world()
  w.waiting.a.windows = [window(T0, T0 + 2 * MIN)]
  w.s.onState = () => {
    if (w.s.stateAsks === 1) w.waiting.a.windows.push(window(T0 + 2 * MIN, T0 + 10 * MIN))
  }
  await w.settle()
  assert.deepEqual(w.judged, [['a', [0, 1]]], 'judged once, both windows in order')
})

test('a window the log does not cover is judged as unknown; an engine that fails answers nothing and is asked again', async () => {
  const w = world()
  w.waiting.a.windows = [window(T0 - 10 * MIN, T0 + 10 * MIN), window(0, T0), window(T0, T0 + 10 * MIN)]
  w.s.spans = [{ firstStamp: key(T0 - 100 * MIN), lastStamp: key(T0 - 5 * MIN) }]
  w.s.fail = true
  await w.settle()
  assert.equal(w.waiting.a.windows.length, 3)
  w.s.fail = false
  await w.settle()
  assert.deepEqual(w.judged, [['a', [null, null, 1]]])
})
