// WHAT THE SPELL SETS TAB REMEMBERS (src/renderer/src/features/spells/spellSetsViewPicks.ts; fork #13).
// Owner, 2026-12-01: "also when i swtch tabs i'm losing my selections on the Suggested set". The
// picks are one value for the window, read from storage on first use and kept on every change, so a
// pane or tab that mounts again reads them back.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { mountHook } from './hookHost.mjs'
import {
  DEFAULT_SPELL_SETS_VIEW,
  SPELL_SETS_VIEW_KEY,
  parseSpellSetsView,
  resetSpellSetsViewForTest,
  setSpellSetsView,
  spellSetsViewNow,
  useSpellSetsView
} from '../src/renderer/src/features/spells/spellSetsViewPicks'

test('stored picks: read back field by field; anything wrong is the default, never an error', () => {
  assert.deepEqual(parseSpellSetsView(null), DEFAULT_SPELL_SETS_VIEW)
  assert.deepEqual(parseSpellSetsView('not json'), DEFAULT_SPELL_SETS_VIEW)
  assert.deepEqual(parseSpellSetsView('[1,2]'), DEFAULT_SPELL_SETS_VIEW)
  const good = { open: 'saved', set: 'Raid', kind: 'damage', tier: 4, moteDown: true, hideMissing: true, compare: 'a.ini|3', leftOut: true, against: 'heal', advice: true, changes: true, missing: true, totals: false, sameOpen: true, file: 'a.ini', linesOnly: true, older: true, source: 'pet', scope: 'all' }
  assert.deepEqual(parseSpellSetsView(JSON.stringify(good)), good)
  const bad = Object.fromEntries(Object.keys(good).map((k) => [k, k === 'file' ? '' : k === 'tier' ? 12 : 99]))
  assert.deepEqual(parseSpellSetsView(JSON.stringify(bad)), DEFAULT_SPELL_SETS_VIEW)
  assert.equal(parseSpellSetsView(JSON.stringify({ tier: 2.5 })).tier, 0, 'a tier is a whole rank')
  assert.equal(parseSpellSetsView(JSON.stringify({ kind: 'pet' })).kind, 'pet')
  assert.equal(DEFAULT_SPELL_SETS_VIEW.moteDown, false, 'Mote up higher spells starts off (owner, 2026-12-08)')
  assert.equal(DEFAULT_SPELL_SETS_VIEW.hideMissing, false, 'Hide missing starts off (owner, 2026-12-27)')
})

// Everyone who used the three tabs (to 0.1.93) has picks in this shape.
test('the three tabs\' stored picks still load: what was open, the kind, every option and fold, the file, the chip', () => {
  const old = { pane: 'sets', kind: 'damage', tier: 4, moteDown: true, hideMissing: true, compare: 'a.ini|3', leftOut: true, advice: true, changes: true, missing: true, sameOpen: true, file: 'a.ini', linesOnly: true, palette: 'pet' }
  const { pane, palette, ...same } = old
  const now = parseSpellSetsView(JSON.stringify(old))
  assert.deepEqual(now, { ...DEFAULT_SPELL_SETS_VIEW, ...same, open: 'saved', source: 'pet' }, `${pane}, ${palette}`)
  const of = (o: object) => parseSpellSetsView(JSON.stringify(o))
  assert.equal(of({ pane: 'lines' }).open, 'suggested')
  assert.equal(of({ pane: 'ref', palette: 'heal' }).source, 'all', 'left on Spell Lines: the lines are listed')
  assert.equal(of({ pane: 'ref' }).open, 'suggested')
  assert.equal(of({ pane: 'sets', palette: 'buff' }).source, 'all', 'the first value was stored with every pick, so it is no choice')
  assert.equal(of({ pane: 'sets', palette: 'all' }).source, 'all')
  assert.equal(of({ pane: 'sets', open: 'suggested', palette: 'pet', source: 'heal' }).open, 'suggested', 'the new fields win')
})

test('the picks outlive the pane: a reader mounted later gets them, and they are kept', () => {
  const store = new Map<string, string>([[SPELL_SETS_VIEW_KEY, JSON.stringify({ kind: 'heal' })]])
  ;(globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => store.set(k, v)
  }
  resetSpellSetsViewForTest()
  const pane = mountHook(() => useSpellSetsView())
  assert.equal(pane.value.kind, 'heal', 'the stored kind is read')
  pane.act(() => setSpellSetsView({ kind: 'damage', tier: 3, compare: 'b.ini|2', open: 'saved' }))
  assert.equal(pane.value.tier, 3)
  pane.unmount()
  // The pane and the tab are gone; the next mount reads the same picks.
  const again = mountHook(() => useSpellSetsView())
  assert.deepEqual(again.value, { ...DEFAULT_SPELL_SETS_VIEW, kind: 'damage', tier: 3, compare: 'b.ini|2', open: 'saved' })
  assert.deepEqual(JSON.parse(store.get(SPELL_SETS_VIEW_KEY) ?? '{}').compare, 'b.ini|2', 'and is kept in storage')
  again.unmount()
  // A restart (the held value dropped) reads storage again.
  resetSpellSetsViewForTest()
  assert.equal(spellSetsViewNow().kind, 'damage')
  // The same picks again change nothing.
  const before = spellSetsViewNow()
  setSpellSetsView({ kind: 'damage' })
  assert.equal(spellSetsViewNow(), before)
})
