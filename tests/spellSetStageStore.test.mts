// THE STAGED SPELL SET CHANGES FOR THE WINDOW (src/renderer/src/features/spells/spellSetStageStore.ts;
// fork #13). Owner, 2026-12-01: edits stay in the app until Send, and a set saved from the Suggested
// pane is on the workbench. A pane unmounts when another opens and the view unmounts on every app
// tab switch, so the staged sets must outlive the reader that made them, and every reader sees one value.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mountHook } from './hookHost.mjs'
import { addSet, deleteSets, fillSet, renameSet, setGem } from '../src/shared/spellSetsEdit'
import type { SpellSetFile } from '../src/shared/spellSetsFile'
import { stagedChanges } from '../src/shared/spellSetStage'
import {
  dropStaged,
  editStaged,
  learnSpellNames,
  markSaved,
  pickStaged,
  resetStageForTest,
  sayStaged,
  stageNow,
  syncStagedFile,
  undoAllStaged,
  undoStaged,
  useStagedFile,
  useStageState
} from '../src/renderer/src/features/spells/spellSetStageStore'

function fileOf(stamp: string): SpellSetFile {
  return { file: 'Pat_oggok_LO1.ini', character: 'Pat', server: 'oggok', loadout: 1, mtimeMs: 0, stamp, sets: [{ slot: 1, name: 'Buffs', gems: [10, 11] }] }
}

test('staged edits outlive the pane that made them; another pane reading the file sees them', () => {
  resetStageForTest()
  const file = fileOf('a')
  const workbench = mountHook(() => useStagedFile(file))
  assert.equal(workbench.value?.sets.length, 1, 'before any edit: the file\'s own sets')
  workbench.act(() => editStaged(file, (s) => setGem(s, 'slot:1', 2, 12)))
  assert.equal(workbench.value?.sets[0].gems[2], 12)
  workbench.unmount()
  // The Suggested pane mounts (a pane or app tab switch) and saves a set into the same file.
  const suggested = mountHook(() => useStagedFile(file))
  assert.equal(suggested.value?.sets[0].gems[2], 12, 'the workbench edit is still staged')
  suggested.act(() => editStaged(file, (s) => addSet(s, 'SH:Buff', [5, 6])))
  suggested.unmount()
  const back = mountHook(() => useStagedFile(file))
  assert.deepEqual(back.value?.sets.map((s) => s.name), ['Buffs', 'SH:Buff'])
  assert.equal(stagedChanges(stageNow().files[file.file]).length, 2)
  back.act(() => undoStaged(file))
  assert.equal(back.value?.sets.length, 1, 'Undo takes back the last step')
  back.act(() => undoAllStaged(file))
  assert.equal(stagedChanges(stageNow().files[file.file]).length, 0)
  back.unmount()
  assert.equal(mountHook(() => useStagedFile(undefined)).value, null, 'no file, nothing staged')
})

test('a changed file on disk under staged edits keeps them (the send will refuse); a good send drops them', () => {
  resetStageForTest()
  const first = fileOf('a')
  editStaged(first, (s) => setGem(s, 'slot:1', 0, 99))
  const changed = { ...fileOf('b'), sets: [{ slot: 1, name: 'Buffs', gems: [10] }] }
  syncStagedFile(changed)
  const held = stageNow().files[first.file]
  assert.equal(held.base.stamp, 'a', 'the stamp a send carries is still the first read')
  assert.equal(held.newer?.stamp, 'b')
  dropStaged(first.file)
  assert.equal(stageNow().files[first.file], undefined)
  syncStagedFile(changed)
  assert.equal(stageNow().files[first.file].base.stamp, 'b', 'the next read starts the file over')
  assert.deepEqual(stagedChanges(stageNow().files[first.file]), [])
})

test('names learned, the workbench pick, the last answer and the last save are one value for the window', () => {
  resetStageForTest()
  const reader = mountHook(() => useStageState())
  reader.act(() => learnSpellNames({ '12': 'Strength' }))
  assert.equal(reader.value.names['12'], 'Strength')
  const before = stageNow()
  learnSpellNames({ '12': 'Strength' })
  assert.equal(stageNow(), before, 'the same names again change nothing')
  reader.act(() => pickStaged('f.ini', { key: 'slot:1', gem: 3 }))
  assert.deepEqual(reader.value.picks['f.ini'], { key: 'slot:1', gem: 3 })
  reader.act(() => sayStaged('f.ini', 'Sent.'))
  assert.equal(reader.value.said['f.ini'], 'Sent.')
  reader.act(() => sayStaged('f.ini', null))
  assert.equal(reader.value.said['f.ini'], undefined)
  reader.act(() => markSaved('f.ini', { key: 'new:1', ids: [5], missing: [] }))
  assert.deepEqual(reader.value.saved['f.ini'].map((m) => m.key), ['new:1'])
  reader.unmount()
})

// Fork #64: "Saved as <name>, not in the game yet" stands beside the staged sets, so it must never outlive its truth.

const saveNew = (file: SpellSetFile, name: string, ids: number[]): string => {
  editStaged(file, (s) => addSet(s, name, ids))
  const key = stageNow().files[file.file].sets.at(-1)?.key ?? ''
  markSaved(file.file, { key, ids, missing: [] })
  return key
}
const marked = (file: SpellSetFile): string[] => (stageNow().saved[file.file] ?? []).map((m) => m.key)

test('a saved mark stays through a rename and a gem change, and goes with its set or its send', () => {
  resetStageForTest()
  const file = fileOf('a')
  const key = saveNew(file, 'SH:Buff', [5, 6])
  editStaged(file, (s) => renameSet(s, key, 'Mine'))
  editStaged(file, (s) => setGem(s, key, 4, 7))
  assert.deepEqual(marked(file), [key], 'renamed and changed, it is still saved and still not in the game')
  editStaged(file, (s) => deleteSets(s, [key]))
  assert.deepEqual(marked(file), [])
  // The key of a deleted new set is given out again: + New must not wear the old mark.
  editStaged(file, (s) => addSet(s, 'New set'))
  assert.equal(stageNow().files[file.file].sets.at(-1)?.key, key)
  assert.deepEqual(marked(file), [])
  saveNew(file, 'SH:Heal', [8])
  dropStaged(file.file)
  assert.deepEqual(marked(file), [], 'sent: it is in the game now')
})

test('undoing the save takes its mark away, on a new set and on an overwritten one', () => {
  resetStageForTest()
  const file = fileOf('a')
  saveNew(file, 'SH:Buff', [5, 6])
  undoStaged(file)
  assert.deepEqual(marked(file), [])
  // The overwritten set had been renamed before: after the Undo it is still changed, but no longer saved here.
  editStaged(file, (s) => renameSet(s, 'slot:1', 'Raid'))
  editStaged(file, (s) => fillSet(s, 'slot:1', [5, 6]))
  markSaved(file.file, { key: 'slot:1', ids: [5, 6], missing: [] })
  editStaged(file, (s) => setGem(s, 'slot:1', 3, 9))
  undoStaged(file)
  assert.deepEqual(marked(file), ['slot:1'], 'undoing a later change leaves the save')
  undoStaged(file)
  assert.deepEqual(marked(file), [])
  saveNew(file, 'SH:Buff', [5, 6])
  undoAllStaged(file)
  assert.deepEqual(marked(file), [])
})

test('sets read afresh drop the marks: their keys name other sets now', () => {
  resetStageForTest()
  const file = fileOf('a')
  editStaged(file, (s) => setGem(s, 'slot:1', 0, 99))
  markSaved(file.file, { key: 'slot:1', ids: [99, 11], missing: [] })
  undoAllStaged(file)
  assert.deepEqual(marked(file), [], 'as the file has it again: no save waits')
  editStaged(file, (s) => setGem(s, 'slot:1', 0, 98))
  markSaved(file.file, { key: 'slot:1', ids: [98, 11], missing: [] })
  assert.deepEqual(marked(file), ['slot:1'])
  dropStaged(file.file)
  syncStagedFile({ ...fileOf('b'), sets: [{ slot: 1, name: 'Another', gems: [1] }] })
  assert.deepEqual(marked(file), [])
})

test('a save clears the last "Sent.": it was about other sets', () => {
  resetStageForTest()
  const file = fileOf('a')
  sayStaged(file.file, 'Sent.')
  pickStaged(file.file, { key: 'slot:1', gem: null })
  assert.equal(stageNow().said[file.file], 'Sent.', 'opening a set saves nothing')
  saveNew(file, 'SH:Buff', [5])
  assert.equal(stageNow().said[file.file], undefined)
})
