// logArchiveLimit.test.mts — the player chooses the log size that is archived automatically (fork #68).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { pastLimitNote, switchCaption } from '../src/shared/logArchive/panel'
import { autoArchiveDue } from '../src/shared/logArchive/preflight'
import {
  ARCHIVE_AT_DEFAULT_MB,
  ARCHIVE_AT_MAX_MB,
  ARCHIVE_AT_MIN_MB,
  archiveAtMb,
  normalizeLogArchivePrefs,
  typedArchiveAtMb
} from '../src/shared/logArchive/prefs'

const MB = 1024 ** 2
const stored = (raw: unknown): number => archiveAtMb(normalizeLogArchivePrefs({ enabled: true, archiveAtMb: raw }))

test('a player who never chose a size keeps 100 MB, and nothing is written for them', () => {
  assert.equal(archiveAtMb(normalizeLogArchivePrefs(undefined)), 100)
  assert.equal(archiveAtMb(normalizeLogArchivePrefs({ enabled: true })), 100)
  assert.deepEqual(normalizeLogArchivePrefs({ enabled: true }), { enabled: true })
})

test('a damaged stored size is the default, never a tiny limit that archives at once', () => {
  for (const bad of [null, '50', '', NaN, Infinity, -Infinity, 0, -5, {}, [], true]) {
    assert.equal(stored(bad), ARCHIVE_AT_DEFAULT_MB, String(bad))
  }
  assert.equal(stored(3), ARCHIVE_AT_MIN_MB)
  assert.equal(stored(1e9), ARCHIVE_AT_MAX_MB)
  assert.equal(stored(50), 50)
})

test('the chosen size survives the switch and a remembered refusal being stored beside it', () => {
  const chosen = normalizeLogArchivePrefs({ enabled: true, archiveAtMb: 50 })
  const off = normalizeLogArchivePrefs({ ...chosen, enabled: false })
  assert.equal(archiveAtMb(off), 50)
  const refused = { A_b: { headSha256: 'aa', bytes: 1, appVersion: '1.0.0' } }
  assert.equal(archiveAtMb(normalizeLogArchivePrefs({ ...off, refusedTooLarge: refused })), 50)
})

test('what is typed is held to the bounds in whole MB, and an empty or broken box is not a size', () => {
  assert.equal(typedArchiveAtMb('50'), 50)
  assert.equal(typedArchiveAtMb(' 62.4 '), 62)
  assert.equal(typedArchiveAtMb('0'), ARCHIVE_AT_MIN_MB)
  assert.equal(typedArchiveAtMb('-20'), ARCHIVE_AT_MIN_MB)
  assert.equal(typedArchiveAtMb('99999'), ARCHIVE_AT_MAX_MB)
  for (const none of ['', '  ', '-', 'abc', '1e999']) assert.equal(typedArchiveAtMb(none), undefined, none)
})

test('the automatic archive follows the size, and every other rule still stops it', () => {
  const log = { on: true, liveBytes: 60 * MB, putBack: false }
  assert.equal(autoArchiveDue({ ...log, limitBytes: 100 * MB }), false)
  assert.equal(autoArchiveDue({ ...log, limitBytes: 50 * MB }), true)
  assert.equal(autoArchiveDue({ ...log, limitBytes: 50 * MB, on: false }), false)
  assert.equal(autoArchiveDue({ ...log, limitBytes: 50 * MB, putBack: true }), false)
  assert.equal(autoArchiveDue({ ...log, limitBytes: 50 * MB, tooLarge: true }), false)
})

test('every sentence that names the size names the chosen one', () => {
  for (const mb of [100, 50]) {
    for (const enabled of [true, false]) {
      assert.match(switchCaption({ enabled, archiveAtMb: mb, autoPaused: false }), new RegExp(`[Pp]ast ${String(mb)} MB,`))
    }
  }
})

test('a log already past the size says when it is archived, unless the card already says why it waits', () => {
  const st = { enabled: true, archiveAtMb: 50, autoPaused: false, autoFailed: null, rotateBlockers: [], live: { bytes: 60 * MB } }
  assert.match(pastLimitNote(st) ?? '', /already past 50 MB/)
  assert.equal(pastLimitNote({ ...st, live: { bytes: 50 * MB - 1 } }), null)
  assert.equal(pastLimitNote({ ...st, live: null }), null)
  assert.equal(pastLimitNote({ ...st, enabled: false }), null)
  assert.equal(pastLimitNote({ ...st, autoPaused: true }), null)
  assert.equal(pastLimitNote({ ...st, autoFailed: 'It stopped.' }), null)
  assert.equal(pastLimitNote({ ...st, rotateBlockers: ['Busy.'] }), null)
})
