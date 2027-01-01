// THE CLASSES A SAVED SET IS FOR, KEPT BY THE APP (src/shared/spellSetClasses.ts and the hook over it,
// src/renderer/src/features/spells/useSetClasses.ts; fork #44, typical-usual-chaos: "Pick classes: up to 3 classes,
// saved with that spell set file, so each set keeps its own build").

import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'
import { classesAsSent, classesKept, parseSetClasses, readClasses, withSetClasses } from '../src/shared/spellSetClasses'
import { addSet, renameSet } from '../src/shared/spellSetsEdit'
import type { SpellSetFile } from '../src/shared/spellSetsFile'
import { dropStaged, editStaged, markSaved, resetStageForTest, stageNow, undoStaged } from '../src/renderer/src/features/spells/spellSetStageStore'
import { SET_CLASSES_KEY, classesInFile, classesOfSet, keepClassesAsSent, resetSetClassesForTest, setClassesFor } from '../src/renderer/src/features/spells/useSetClasses'

const INI = 'Pat_oggok_LO1.ini'
const FILE: SpellSetFile = { file: INI, character: 'Pat', server: 'oggok', loadout: 1, mtimeMs: 0, stamp: 'a', sets: [{ slot: 1, name: 'Buffs', gems: [10] }, { slot: 2, name: 'Heals', gems: [20] }] }
const storage = new Map<string, string>()
;(globalThis as { localStorage?: unknown }).localStorage = {
  getItem: (k: string) => storage.get(k) ?? null,
  setItem: (k: string, v: string) => storage.set(k, v)
}
const kept = () => parseSetClasses(storage.get(SET_CLASSES_KEY) ?? null)
const of = (key: string) => classesOfSet(FILE, key, { stage: stageNow(), kept: kept() })

beforeEach(() => {
  storage.clear()
  resetStageForTest()
  resetSetClassesForTest()
})

test('stored classes: known ones, each once, at most three; what cannot be read is left out', () => {
  assert.deepEqual(readClasses(['SHM', 'SHM', 'nope', 'CLR', 'WAR', 'MNK']), ['SHM', 'CLR', 'WAR'])
  assert.deepEqual(readClasses('SHM'), [])
  for (const raw of [null, 'not json', '[1]', '3']) assert.deepEqual(parseSetClasses(raw), {})
  assert.deepEqual(parseSetClasses(JSON.stringify({ [INI]: { Buffs: ['SHM'], Bad: ['x'] }, other: 7 })), { [INI]: { buffs: ['SHM'] } })
})

test('kept by file and name, whatever the case; an empty list forgets; a send forgets the sets that are gone', () => {
  const one = withSetClasses({}, INI, ' Buffs', ['SHM', 'WAR'])
  assert.deepEqual(classesKept(one, INI, 'BUFFS'), ['SHM', 'WAR'])
  assert.equal(classesKept(one, 'Other.ini', 'Buffs'), undefined)
  assert.equal(classesKept(withSetClasses(one, INI, 'buffs', []), INI, 'Buffs'), undefined)
  assert.deepEqual(classesAsSent(one, INI, [{ name: 'Raid', classes: ['CLR'] }, { name: 'Plain', classes: undefined }]), { [INI]: { raid: ['CLR'] } })
})

test('a pick on a set the file holds is kept at once, and can be taken away again', () => {
  setClassesFor(FILE, 'slot:1', ['CLR', 'DRU'])
  assert.deepEqual(of('slot:1'), ['CLR', 'DRU'])
  assert.deepEqual(classesInFile(INI, 'Buffs'), ['CLR', 'DRU'])
  resetStageForTest()
  assert.deepEqual(of('slot:1'), ['CLR', 'DRU'], 'after a restart')
  setClassesFor(FILE, 'slot:1', [])
  assert.equal(of('slot:1'), undefined)
  assert.equal(classesInFile(INI, 'Buffs'), undefined)
})

test('a saved suggestion carries its classes: Undo takes them away, a send keeps them, a renamed set keeps its own', () => {
  const save = (): string => {
    editStaged(FILE, (s) => addSet(s, 'SH:Heal', [30]))
    const key = stageNow().files[INI].sets.at(-1)?.key ?? ''
    markSaved(INI, { key, ids: [30], missing: [], classes: ['SHM'] })
    return key
  }
  const undone = save()
  assert.deepEqual(of(undone), ['SHM'])
  undoStaged(FILE)
  assert.equal(of(undone), undefined)
  setClassesFor(FILE, 'slot:1', ['CLR'])
  save()
  editStaged(FILE, (s) => renameSet(s, 'slot:1', 'Raid'))
  assert.equal(classesInFile(INI, 'SH:Heal'), undefined, 'not sent: not kept under a name the game does not have')
  keepClassesAsSent(FILE, stageNow().files[INI].sets)
  dropStaged(INI)
  assert.deepEqual(kept(), { [INI]: { raid: ['CLR'], 'sh:heal': ['SHM'] } })
})
