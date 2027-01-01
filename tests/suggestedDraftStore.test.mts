// THE CHANGED SUGGESTIONS, ONE VALUE FOR THE WINDOW (src/renderer/src/features/spells/suggestedDraftStore.ts; fork
// #64). The view unmounts on every app tab switch, so a changed set must outlive it, as unsent edits do.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mountHook } from './hookHost.mjs'
import { putSpell, slotsNow, withSlots } from '../src/shared/spellSetDraft'
import { draftKey, draftsNow, editDraft, keepLines, pickDraftGem, resetDraftsForTest, useSuggestedDrafts } from '../src/renderer/src/features/spells/suggestedDraftStore'

const GEMS = [{ name: 'Aura' }, { name: 'Bark' }]

test('a changed suggestion outlives the view, per character, classes and kind; the order of the classes does not matter', () => {
  resetDraftsForTest()
  const key = draftKey('Ann@one', ['SHM', 'WAR'], 'heal')
  assert.equal(key, draftKey('Ann@one', ['WAR', 'SHM'], 'heal'))
  assert.notEqual(key, draftKey('Ann@one', ['WAR', 'SHM'], 'buff'))
  assert.notEqual(key, draftKey('Bob@one', ['WAR', 'SHM'], 'heal'), 'another character with the same classes')
  const view = mountHook(() => useSuggestedDrafts())
  view.act(() => editDraft(key, (d) => withSlots(d, putSpell(slotsNow(d, GEMS), 0, 'Zeal', GEMS), GEMS)))
  view.act(() => pickDraftGem(key, 2))
  view.act(() => keepLines('x', ['swap|a|b']))
  view.unmount()
  const back = mountHook(() => useSuggestedDrafts())
  assert.equal(slotsNow(back.value.drafts[key], GEMS)[0].name, 'Zeal')
  assert.equal(back.value.gems[key], 2)
  assert.deepEqual(back.value.kept.x, ['swap|a|b'])
  const before = draftsNow()
  editDraft(key, (d) => d)
  pickDraftGem(key, 2)
  assert.equal(draftsNow(), before, 'nothing changed: no one is told')
  back.unmount()
})
