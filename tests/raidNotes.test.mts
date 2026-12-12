// THE RAID TARGETS NOTEPAD (shared/raidNotes.ts): one note per boss for the whole install, shared by every
// character, through one normalizer (the value crosses IPC from the renderer).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  RAID_NOTE_MAX_CHARS,
  noteFirstLine,
  normalizeRaidNotes,
  raidNoteKey,
  raidNoteOf,
  withRaidNote
} from '../src/shared/raidNotes.ts'

test('a stored value is read safely: string notes under names, blanks and junk dropped, long notes cut', () => {
  assert.deepEqual(normalizeRaidNotes(null), {})
  assert.deepEqual(normalizeRaidNotes([1, 2]), {})
  assert.deepEqual(normalizeRaidNotes({ ' Lord Nagafen ': 'fire resist', Vox: '   ', X: 5 }), { 'lord nagafen': 'fire resist' })
  assert.equal(normalizeRaidNotes({ a: 'x'.repeat(RAID_NOTE_MAX_CHARS + 10) }).a.length, RAID_NOTE_MAX_CHARS)
})

test('one note per boss, case-folded; a blank removes it; an unchanged write keeps the identity', () => {
  const a = withRaidNote({}, 'Trakanon', 'Bring 2 clerics')
  assert.equal(raidNoteOf(a, 'trakanon'), 'Bring 2 clerics')
  assert.equal(raidNoteKey(' TRAKANON '), 'trakanon')
  assert.equal(withRaidNote(a, 'Trakanon', 'Bring 2 clerics'), a)
  const b = withRaidNote(a, 'Trakanon', '  \n ')
  assert.deepEqual(b, {})
  const none = {}
  assert.equal(withRaidNote(none, 'Nobody', ''), none)
  assert.equal(raidNoteOf(b, 'Trakanon'), '')
})

test('the first written line is what the icon and the Comfortable row show', () => {
  assert.equal(noteFirstLine('\n\n  Pull past the gate  \nswim up'), 'Pull past the gate')
  assert.equal(noteFirstLine(''), '')
})
