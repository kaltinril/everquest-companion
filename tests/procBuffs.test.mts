// procBuffs.test.mts - a Rogue's poisons in the spell lists and the Permanent set, and what a weapon proc buff's proc
// does (fork #64, LeBigNasty).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildLevelUnlocks } from '../src/main/data/levelUnlocks'
import type { ClassAbbr } from '../src/shared/classCombo'
import { POISONS } from '../src/shared/poisons'
import { isPoison, noGemReason, poisonSlot, procDoes } from '../src/shared/procBuffs'
import { DEFAULT_STAT_WEIGHTS, buffContest, loadoutCandidates } from '../src/shared/spellLoadout'
import { linesForClass } from '../src/main/data/spellLineLookup'
import { foldName } from '../src/shared/spellKey'
import { ignoredPickText, withExcluded, withPick } from '../src/shared/spellSetOverrides'
import { handOf, putSpell, suggestedSlots } from '../src/shared/spellSetDraft'
import { setRows } from '../src/shared/spellSetRows'
import { SUGGEST_PANE_KINDS, suggestedSetText, suggestSpellSet, type SuggestedSet, type SuggestPaneKind } from '../src/shared/spellSetSuggest'

const REAL = buildLevelUnlocks()
const set = (classes: ClassAbbr[], level: number, kind: SuggestPaneKind = 'permanent'): SuggestedSet => suggestSpellSet(REAL, classes, level, { kind })
const poisons = (s: SuggestedSet): string[] => (s.onWeapon ?? []).map((g) => g.name).sort()
const gemNames = (s: SuggestedSet): string[] => s.gems.map((g) => g.name)

test('every poison is a Rogue spell at its roster level, in a line, and permanent', () => {
  const inLines = new Map(linesForClass('ROG').flatMap((l) => l.members.map((m) => [m.name, m.level] as const)))
  for (const p of POISONS) {
    const row = REAL.spells.find((s) => s.name === p.name)
    assert.deepEqual(row?.at, [{ cls: 'ROG', level: p.level }], p.name)
    assert.equal(row.permanent, true, p.name)
    assert.equal(inLines.get(p.name), p.level, `${p.name} in its line`)
  }
})

test('the Permanent set names one utility poison, and one of each combat venom line', () => {
  assert.deepEqual(poisons(set(['ROG'], 50)), ['Blood Draw Venom', 'Cobra Venom', 'Paralytic Poison', 'Stunning Venom'])
  assert.deepEqual(poisons(set(['ROG', 'WAR', 'SHM'], 30)), ['Asp Venom', 'Blood Siphon Venom', 'Mind Wrack Poison', 'Stunning Venom'])
  assert.deepEqual(poisons(set(['ROG'], 18)), ['Asp Venom', 'Blood Siphon Venom', 'Clumsiness Poison', 'Stunning Venom'])
  for (let level = 1; level <= 60; level++) {
    const slots = poisons(set(['ROG'], level)).map(poisonSlot)
    assert.equal(new Set(slots).size, slots.length, `level ${String(level)}: ${slots.join(', ')}`)
  }
})

test('two utility poisons contest though they are in two lines, and two venoms of different lines do not', () => {
  const cands = loadoutCandidates(REAL.spells, ['ROG'], DEFAULT_STAT_WEIGHTS, { level: 50 })
  const contest = (a: string, b: string): unknown => {
    const [x, y] = [a, b].map((n) => cands.find((c) => c.name === n))
    assert.ok(x !== undefined && y !== undefined)
    return buffContest(x, y, { worn: 50, cast: 50 })
  }
  assert.equal(contest('Clumsiness Poison', 'Paralytic Poison'), 'exact')
  assert.equal(contest('Cobra Venom', 'Asp Venom'), 'exact')
  assert.equal(contest('Cobra Venom', 'Stunning Venom'), null)
  assert.equal(contest('Cobra Venom', 'Paralytic Poison'), null)
})

test('no suggested set of any kind gives a poison a gem, and only Permanent names them', () => {
  const trios: ClassAbbr[][] = [['ROG'], ['ROG', 'WAR', 'SHM'], ['ROG', 'PAL', 'RNG'], ['ROG', 'CLR', 'ENC']]
  const asked = trios.flatMap((classes) => [1, 5, 18, 30, 50, 60].flatMap((level) => SUGGEST_PANE_KINDS.flatMap(({ kind }) => [false, true].map((moteDown) => ({ classes, level, kind, moteDown })))))
  for (const { classes, level, kind, moteDown } of asked) {
    const s = suggestSpellSet(REAL, classes, level, { kind, moteDown })
    const where = `${classes.join('/')} ${String(level)} ${kind}`
    assert.deepEqual(gemNames(s).filter(isPoison), [], where)
    assert.equal((s.onWeapon ?? []).length > 0, kind === 'permanent', where)
    const text = suggestedSetText(s, classes, level)
    assert.deepEqual(POISONS.filter((p) => text.includes(`. ${p.name} (`)), [], where)
  }
})

test('the gems the poisons gave up go to the next spells, and the tally and totals count spells only', () => {
  const s = set(['ROG', 'PAL', 'SHM'], 60)
  assert.deepEqual(gemNames(s), gemNames(set(['PAL', 'SHM'], 60)))
  const tight = suggestSpellSet(REAL, ['ROG', 'PAL', 'SHM'], 60, { kind: 'permanent', gems: 4 })
  assert.deepEqual(gemNames(tight), gemNames(s).slice(0, 4))
  assert.equal(tight.more, s.gems.length - 4)
  assert.deepEqual(s.buffs?.read, set(['PAL', 'SHM'], 60).buffs?.read)
  assert.deepEqual(s.buffs?.totals, set(['PAL', 'SHM'], 60).buffs?.totals)
})

test('an excluded poison makes way for the next one, and is listed to put back', () => {
  const s = suggestSpellSet(REAL, ['ROG'], 50, { kind: 'permanent', overrides: withExcluded({}, 'permanent', 'Paralytic Poison') })
  assert.deepEqual(poisons(s), ['Blood Draw Venom', 'Cobra Venom', 'Mage Bane Poison', 'Stunning Venom'])
  assert.deepEqual(s.excluded, ['Paralytic Poison'])
})

test('a standing pick of a poison, or in place of one, is not used and says why', () => {
  const classes: ClassAbbr[] = ['ROG', 'WAR', 'SHM']
  const overrides = withPick(withPick({}, 'permanent', 'Rage', 'Banishing Poison'), 'permanent', 'Paralytic Poison', 'Yaulp')
  const s = suggestSpellSet(REAL, classes, 50, { kind: 'permanent', overrides })
  assert.deepEqual(gemNames(s), gemNames(set(classes, 50)))
  assert.deepEqual(s.ignored?.map(ignoredPickText), [
    'Your pick Banishing Poison (for Rage) is not used: a poison goes on your weapon, not in a gem.',
    'Your pick Yaulp (for Paralytic Poison) is not used: a poison goes on your weapon, not in a gem.'
  ])
})

test('a change to one set cannot hold a poison', () => {
  const classes: ClassAbbr[] = ['ROG', 'WAR', 'SHM']
  const { gems } = set(classes, 50)
  const slots = suggestedSlots(gems)
  assert.deepEqual(putSpell(slots, 3, 'Asp Venom', gems), slots)
  const s = suggestSpellSet(REAL, classes, 50, { kind: 'permanent', hand: { ...handOf(slots, gems), add: ['Asp Venom'] } })
  assert.deepEqual(gemNames(s), gemNames(set(classes, 50)))
})

test('a saved set that holds a poison keeps its row, which says it takes no gem', () => {
  const rows = setRows(['Asp Venom', 'Rage'], REAL.spells, { classes: ['ROG', 'SHM'], level: 50, ranks: null, known: null })
  assert.deepEqual(rows.map((r) => [r?.name, r?.cannot]), [['Asp Venom', 'a poison goes on your weapon, not in a gem'], ['Rage', undefined]])
})

test('a poison is known in any case and at any rank; a spell about poison is none', () => {
  for (const p of POISONS) for (const n of [p.name, foldName(p.name), `${p.name} IV`]) assert.ok(noGemReason(n) !== undefined, n)
  for (const n of ['Counteract Poison', 'Torrent of Poison', 'Shock of Venom', 'Resist Poison']) assert.equal(noGemReason(n), undefined, n)
})

const SHD_TRIO: ClassAbbr[] = ['SHD', 'DRU', 'WIZ']
const left = (s: SuggestedSet): string[] => (s.left ?? []).map((r) => `${r.name}: ${r.reason ?? ''}`)

test('the row of a weapon proc buff says what the proc does', () => {
  assert.equal(set(SHD_TRIO, 50).gems.find((g) => g.name === 'Scream of Death')?.why, 'Weapon proc (lifetap)')
  assert.equal(set(SHD_TRIO, 30).gems.find((g) => g.name === 'Vampiric Embrace')?.why, 'Weapon proc (lifetap)')
  const rogue = new Map((set(['ROG'], 50).onWeapon ?? []).map((g) => [g.name, g.why]))
  assert.equal(rogue.get('Paralytic Poison'), 'Weapon proc (attack slow, cast slow)')
  assert.equal(rogue.get('Blood Draw Venom'), 'Weapon proc (lifetap over time)')
})

test('every proc buff in the catalog has its words', () => {
  // A new one from a wiki delta: read its proc off the client file and add it to procBuffs.ts. Until then it reads "Weapon proc".
  const procs = REAL.spells.filter((s) => s.proc === true).map((s) => s.name)
  assert.ok(procs.length >= 30, String(procs.length))
  assert.deepEqual(procs.filter((n) => (procDoes(n) ?? '') === ''), [])
  assert.equal(procDoes('Spirit of Wolf'), undefined)
})

test('Combat names the lasting lifetap proc and where it is, and its gems do not move', () => {
  const procs = (s: SuggestedSet): string[] => left(s).filter((r) => r.includes('weapon proc'))
  for (const [level, name] of [[30, 'Vampiric Embrace'], [43, 'Scream of Death'], [50, 'Scream of Death']] as const) {
    const s = set(SHD_TRIO, level, 'damage')
    assert.deepEqual(procs(s), [`${name}: weapon proc (lifetap): cast it from the Permanent set`])
    assert.ok(!s.gems.some((g) => g.name === name))
    assert.ok(set(SHD_TRIO, level).gems.some((g) => g.name === name), `${name} is where Combat says it is`)
  }
  // With one kept out of Permanent by the player, the one Permanent holds then. None for casters, nor a Rogue's poisons.
  const without = suggestSpellSet(REAL, SHD_TRIO, 50, { kind: 'damage', overrides: withExcluded({}, 'permanent', 'Scream of Death') })
  assert.deepEqual(procs(without), ['Vampiric Embrace: weapon proc (lifetap): cast it from the Permanent set'])
  assert.deepEqual(procs(set(['NEC', 'WIZ', 'ENC'], 50, 'damage')), [])
  assert.deepEqual(procs(set(['ROG', 'WAR', 'WIZ'], 50, 'damage')), [])
})
