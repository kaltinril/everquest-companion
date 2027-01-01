// A SUGGESTED SET CHANGED FOR THIS SET ONLY (src/shared/spellSetDraft.ts; fork #64, LeBigNasty; owner,
// 2027-01-01: only this set, with "Always suggest it" for a standing rule: "sure").
//
// THE CLAIM UNDER TEST: a change moves only the gems it names; a change can always be taken back; and when the
// suggestion moves under it (a level, an option), the player's own spells and order stay and nothing is listed twice.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  NO_DRAFT,
  asSuggested,
  emptySlot,
  firstEmpty,
  gapTarget,
  handOf,
  isChanged,
  madeStanding,
  moveItem,
  putSpell,
  revertSlot,
  slotsNow,
  suggestedSlots,
  swapItems,
  undoDraft,
  withSlots,
  type DraftGem,
  type DraftSlot,
  type SetDraft
} from '../src/shared/spellSetDraft'

const gems = (...names: string[]): DraftGem[] => names.map((name) => ({ name }))
const ABC = gems('Aura', 'Bark', 'Center')
const names = (slots: readonly DraftSlot[], n = 5): (string | null)[] => slots.slice(0, n).map((s) => s.name)
const edit = (d: SetDraft, g: readonly DraftGem[], f: (s: readonly DraftSlot[]) => DraftSlot[]): SetDraft => withSlots(d, f(slotsNow(d, g)), g)

test('with no change: the 14 gems as suggested, and nothing to tell the builder', () => {
  const slots = slotsNow(NO_DRAFT, ABC)
  assert.equal(slots.length, 14)
  assert.deepEqual(names(slots), ['Aura', 'Bark', 'Center', null, null])
  assert.equal(isChanged(slots, ABC), false)
  assert.deepEqual(handOf(slots, ABC), { picks: [], add: [], drop: [] })
})

test('a spell in a gem: it says what it stands in for, the others do not move, Undo brings it back', () => {
  const d = edit(NO_DRAFT, ABC, (s) => putSpell(s, 1, 'Zeal', ABC))
  const slots = slotsNow(d, ABC)
  assert.deepEqual(names(slots), ['Aura', 'Zeal', 'Center', null, null])
  assert.deepEqual(handOf(slots, ABC), { picks: [{ out: 'Bark', in: 'Zeal' }], add: [], drop: [] })
  assert.equal(isChanged(slots, ABC), true)
  assert.deepEqual(undoDraft(d), NO_DRAFT)
  const again = edit(d, ABC, (s) => putSpell(s, 1, 'Yaulp', ABC))
  assert.equal(slotsNow(again, ABC)[1].over, 'Bark', 'changed twice: still in place of the suggested one')
  assert.deepEqual(names(revertSlot(slotsNow(again, ABC), 1, ABC)), ['Aura', 'Bark', 'Center', null, null])
  assert.deepEqual(undoDraft(NO_DRAFT), NO_DRAFT)
})

test('a spell in an empty gem is added; one the set holds moves there; an emptied gem is dropped', () => {
  const added = putSpell(suggestedSlots(ABC), 3, 'Zeal', ABC)
  assert.deepEqual(handOf(added, ABC), { picks: [], add: ['Zeal'], drop: [] })
  const moved = putSpell(suggestedSlots(ABC), 4, 'Aura', ABC)
  assert.deepEqual(names(moved), [null, 'Bark', 'Center', null, 'Aura'])
  assert.deepEqual(handOf(moved, ABC), { picks: [], add: [], drop: [] }, 'the same spells in another order')
  const gone = emptySlot(suggestedSlots(ABC), 0, ABC)
  assert.deepEqual(handOf(gone, ABC), { picks: [], add: [], drop: ['Aura'] })
  assert.deepEqual(handOf(putSpell(gone, 0, 'Zeal', ABC), ABC).picks, [{ out: 'Aura', in: 'Zeal' }], 'the next spell there stands in for the one taken out')
})

test('a change that changes nothing is no step; back to suggested is one, and can be undone', () => {
  assert.equal(edit(NO_DRAFT, ABC, (s) => putSpell(s, 0, 'Aura', ABC)), NO_DRAFT)
  const d = edit(NO_DRAFT, ABC, (s) => swapItems(s, 0, 2))
  const back = asSuggested(d)
  assert.equal(isChanged(slotsNow(back, ABC), ABC), false)
  assert.deepEqual(names(slotsNow(undoDraft(back), ABC)), ['Center', 'Bark', 'Aura', null, null])
  assert.equal(asSuggested(NO_DRAFT), NO_DRAFT)
  assert.equal(edit(d, ABC, (s) => swapItems(s, 0, 2)).now, null, 'put back by hand it is as suggested again')
})

test('the suggestion moves on under a change: the player\'s spells and order stay, the new one takes the old one\'s gem', () => {
  let d = edit(NO_DRAFT, ABC, (s) => putSpell(s, 1, 'Zeal', ABC))
  d = edit(d, ABC, (s) => swapItems(s, 0, 2))
  // A level up: Center is replaced by Daring, and a fourth spell is suggested.
  const up = gems('Aura', 'Bark', 'Daring', 'Endure')
  assert.deepEqual(names(slotsNow(d, up)), ['Daring', 'Zeal', 'Aura', 'Endure', null])
  assert.deepEqual(names(slotsNow(d, ABC)), ['Center', 'Zeal', 'Aura', null, null], 'a look at a level and back loses nothing')
  // The player's own spell became the suggested one: no change of theirs any more.
  assert.deepEqual(handOf(slotsNow(d, gems('Aura', 'Zeal', 'Center')), gems('Aura', 'Zeal', 'Center')), { picks: [], add: [], drop: [] })
  // A gem the player emptied stays empty.
  const e = edit(NO_DRAFT, ABC, (s) => emptySlot(s, 1, ABC))
  assert.deepEqual(names(slotsNow(e, up)), ['Aura', null, 'Daring', 'Endure', null])
})

test('over a standing pick: the change names the spell the pick stood in for', () => {
  const picked: DraftGem[] = [{ name: 'Mine', pickedOver: 'Aura' }, { name: 'Bark' }]
  const slots = putSpell(suggestedSlots(picked), 0, 'Zeal', picked)
  assert.deepEqual(handOf(slots, picked), { picks: [{ out: 'Aura', in: 'Zeal' }], add: [], drop: [] })
  assert.deepEqual(names(revertSlot(slots, 0, picked), 2), ['Mine', 'Bark'], 'back to the standing pick, not past it')
})

test('made the standing pick: no change of this set any more, so Undo of the pick is the whole way back', () => {
  const d = edit(edit(NO_DRAFT, ABC, (s) => swapItems(s, 1, 2)), ABC, (s) => putSpell(s, 0, 'Zeal', ABC))
  const standing: DraftGem[] = [{ name: 'Zeal', pickedOver: 'Aura' }, { name: 'Bark' }, { name: 'Center' }]
  const after = madeStanding(d, 0, ABC)
  assert.deepEqual(names(slotsNow(after, standing), 3), ['Zeal', 'Center', 'Bark'])
  assert.deepEqual(names(slotsNow(after, ABC), 3), ['Aura', 'Center', 'Bark'], 'the pick taken away again')
  assert.deepEqual(names(slotsNow(undoDraft(after), ABC), 3), ['Aura', 'Bark', 'Center'], 'the next Undo is the swap, not an empty step')
  const only = madeStanding(edit(NO_DRAFT, ABC, (s) => putSpell(s, 0, 'Zeal', ABC)), 0, ABC)
  assert.deepEqual(only, NO_DRAFT)
  // In place of a standing pick there was: the new one takes its gem.
  const mine: DraftGem[] = [{ name: 'Mine', pickedOver: 'Aura' }, { name: 'Bark' }]
  const moved = madeStanding(edit(edit(NO_DRAFT, mine, (s) => swapItems(s, 0, 1)), mine, (s) => putSpell(s, 1, 'Zeal', mine)), 1, mine)
  assert.deepEqual(names(slotsNow(moved, [{ name: 'Zeal', pickedOver: 'Aura' }, { name: 'Bark' }]), 2), ['Bark', 'Zeal'])
  assert.equal(madeStanding(NO_DRAFT, 0, ABC), NO_DRAFT)
})

test('moving: a gap to the gem it lands on, one along, two traded, out of range left alone', () => {
  assert.deepEqual([gapTarget(0, 3), gapTarget(3, 0), gapTarget(1, 1)], [2, 0, 1])
  assert.deepEqual(moveItem(['a', 'b', 'c'], 0, 2), ['b', 'c', 'a'])
  assert.deepEqual(moveItem(['a', 'b', 'c'], 2, 0), ['c', 'a', 'b'])
  assert.deepEqual(moveItem(['a', 'b'], 0, 5), ['a', 'b'])
  assert.deepEqual(swapItems(['a', 'b', 'c'], 0, 2), ['c', 'b', 'a'])
  assert.equal(firstEmpty(['a', null, null]), 1)
  assert.equal(firstEmpty(['a']), null)
})
