// THE SPELL PANEL'S LISTS (src/shared/spellPanel.ts) AND A SAVED SET'S ROWS (src/shared/spellSetRows.ts); fork #64 and
// fork #44 ("show spells of every class, with level requirements").

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildLevelUnlocks } from '../src/main/data/levelUnlocks'
import type { ClassAbbr } from '../src/shared/classCombo'
import { liftedUnlocks } from '../src/shared/spellEra'
import { spellLineReference } from '../src/shared/spellLineRef'
import { PANEL_ALL_MAX, everyClassPanel, linesPanel, panelKey, panelNames, suggestedPanel } from '../src/shared/spellPanel'
import { heldRows, knownRows, savedSetText, setRows } from '../src/shared/spellSetRows'
import { suggestSpellSet } from '../src/shared/spellSetSuggest'

const DATA = liftedUnlocks(buildLevelUnlocks())
const REAL = DATA.spells
const CLR: ClassAbbr[] = ['CLR']
const noIcon = (): undefined => undefined

test('the lines: every spell of the reference once, in its jobs, with the next one and when', () => {
  const ref = spellLineReference(REAL, CLR, 50, {})
  const all = linesPanel(ref, '', { lead: null, file: [], iconOf: noIcon })
  assert.equal(all.count, ref.count)
  assert.deepEqual(all.groups.map((g) => g.label), ref.groups.map((g) => g.label))
  const withNext = all.groups.flatMap((g) => g.rows).filter((r) => r.next !== undefined)
  assert.ok(withNext.length > 5, 'the next spell of a line is said')
  assert.ok(all.groups.flatMap((g) => g.rows).every((r) => r.line !== undefined && r.gainedAt !== undefined && r.casters === undefined))
  const led = linesPanel(ref, '', { lead: 'heal', file: [], iconOf: noIcon })
  assert.equal(led.groups[0].key, 'heal', 'the job of the gem being filled is first')
  assert.equal(led.count, all.count, 'and nothing else goes')
})

test('a search narrows the lines and adds what only the spell file has, each once', () => {
  const ref = spellLineReference(REAL, CLR, 50, {})
  const file = [{ id: 1, name: 'Minor Healing', classes: 'CLR 1' }, { id: 2, name: 'Minor Healing', classes: 'CLR 1' }, { id: 3, name: 'Superior Healing', classes: 'CLR 34' }]
  const found = linesPanel(ref, 'healing', { lead: null, file, iconOf: () => 7 })
  const inLines = panelNames({ ...found, groups: found.groups.filter((g) => g.key !== 'file') })
  assert.ok(inLines.every((n) => /healing/i.test(n)))
  const extra = found.groups.find((g) => g.key === 'file')?.rows ?? []
  assert.deepEqual(extra.filter((r) => r.name === 'Minor Healing').length, 1)
  assert.equal(extra[0].casters, 'CLR 1')
  assert.equal(new Set(panelNames(found)).size, found.count)
  assert.equal(linesPanel(ref, 'zzzz', { lead: null, file: [], iconOf: noIcon }).count, 0)
})

test('a spell whose own name ends in a numeral is not its namesake: Yaulp is found beside Yaulp III', () => {
  const ref = spellLineReference(REAL, CLR, 50, {})
  const found = panelNames(linesPanel(ref, 'yaulp', { lead: null, file: [{ id: 1, name: 'Yaulp', classes: 'CLR 1' }, { id: 2, name: 'Yaulp III', classes: 'CLR 41' }], iconOf: noIcon }))
  assert.deepEqual(found, ['Yaulp III', 'Yaulp'])
  assert.equal(panelKey('Strength V'), panelKey('Strength'))
})

test('older spells too: a line lists its older spells beside the newest', () => {
  const plain = spellLineReference(REAL, CLR, 50, {})
  const older = spellLineReference(REAL, CLR, 50, { older: true })
  const names = (r: typeof plain): string[] => r.groups.flatMap((g) => g.picks.map((p) => p.name))
  assert.ok(names(older).includes('Light Healing') && !names(plain).includes('Light Healing'))
  assert.ok(names(plain).every((n) => names(older).includes(n)), 'the newest are all still there')
})

test('a suggested set as the list: its own order, narrowed by the search', () => {
  const set = suggestSpellSet(DATA, CLR, 50, { kind: 'heal' })
  assert.deepEqual(panelNames(suggestedPanel('Heals', set.gems, '')), set.gems.map((g) => g.name))
  const one = set.gems[0].name
  assert.ok(panelNames(suggestedPanel('Heals', set.gems, one)).includes(one))
})

test('every class: a search first, each spell with its classes and levels, the most said past a limit', () => {
  assert.equal(everyClassPanel(REAL, '', [], noIcon).count, 0)
  assert.equal(everyClassPanel(REAL, 'h', [], noIcon).count, 0)
  const heals = everyClassPanel(REAL, 'light healing', [], noIcon)
  const row = heals.groups[0].rows.find((r) => r.name === 'Light Healing')
  assert.ok(row?.casters?.includes('CLR') && row.casters.includes('SHM') && /\d/.test(row.casters), row?.casters)
  const many = everyClassPanel(REAL, 'of', [], noIcon)
  assert.equal(many.count, PANEL_ALL_MAX)
  assert.ok(many.more > 0)
  assert.ok(panelNames(everyClassPanel(REAL, 'heal', [], noIcon))[0].toLowerCase().startsWith('heal'), 'names that start with it come first')
})

test('a saved set\'s rows: every gem has one, a spell the classes cannot cast says why, an empty gem stays empty', () => {
  const q = { classes: CLR, level: 30, ranks: null, known: null }
  const rows = setRows(['Minor Healing', null, 'Celestial Healing', 'Burst of Flame', 'Not A Spell At All'], REAL, q)
  assert.equal(rows.length, 5)
  assert.equal(rows[1], null)
  assert.equal(rows[0]?.cannot, undefined)
  assert.ok((rows[0]?.why ?? '') !== '')
  assert.ok((rows[2]?.cannot ?? '') !== '', 'above the level')
  assert.ok(rows[3]?.cannot?.startsWith('cast by '), rows[3]?.cannot)
  assert.equal(rows[4]?.unknown, true)
  assert.equal(heldRows(rows).length, 4)
  assert.equal(knownRows(rows).length, 3)
  assert.equal(savedSetText('Mine', rows), 'Mine\n1. Minor Healing\n3. Celestial Healing\n4. Burst of Flame\n5. Not A Spell At All')
})

test('a weapon proc in a saved set says what its proc does, as the suggested row does (fork #64)', () => {
  const [row] = setRows(['Vampiric Embrace'], REAL, { classes: ['SHD'], level: 50, ranks: null, known: null })
  assert.match(row?.why ?? '', /lifetap/i)
})
