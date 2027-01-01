// THE PLAYER'S OWN PICKS IN A SUGGESTED SET (src/shared/spellSetOverrides.ts, laid over in
// src/shared/spellSetSuggest.ts; fork #57, SatoriGaming: "Allow you to override a suggested spell for
// that suggested spell set (i.e. Combat, not globally all spell sets)").
//
// THE CLAIM UNDER TEST: a pick takes one gem of one kind and nothing else moves; with no pick the
// suggestion is what it was; a pick that cannot stand is said, not dropped; and a picked buff that does
// not stack with the set says with what, by the solve's own rules.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildLevelUnlocks } from '../src/main/data/levelUnlocks'
import type { UnlockSpell } from '../src/shared/levelUnlocks'
import { liftedUnlocks } from '../src/shared/spellEra'
import {
  contestText,
  excludedFor,
  lessExcluded,
  ignoredPickText,
  overrideMarks,
  overridesFromMarks,
  pickChoices,
  withExcluded,
  withPick,
  withoutExcluded,
  withoutPick,
  type SpellSetOverrides
} from '../src/shared/spellSetOverrides'
import { pairSavedWithSuggested } from '../src/shared/spellSetPairing'
import { SUGGEST_PANE_KINDS, suggestSpellSet, suggestedSetText, type SuggestedSet } from '../src/shared/spellSetSuggest'
import type { ObservedSpellRanksSnap } from '../src/shared/spellRanks'

const REAL = liftedUnlocks(buildLevelUnlocks())
const MNS = ['MNK', 'NEC', 'SHM'] as never
const names = (s: SuggestedSet): string[] => s.gems.map((g) => g.name)
const pick = (kind: 'buff' | 'permanent' | 'heal' | 'damage' | 'pet', out: string, spell: string): SpellSetOverrides => withPick({}, kind, out, spell)

test('with no picks every kind is what it was, field for field', () => {
  for (const { kind } of SUGGEST_PANE_KINDS) {
    const plain = suggestSpellSet(REAL, MNS, 60, { kind })
    assert.deepEqual(suggestSpellSet(REAL, MNS, 60, { kind, overrides: {} }), plain, kind)
    // A pick for another kind changes nothing here.
    const elsewhere = kind === 'heal' ? pick('damage', 'Ice Strike', 'Servant of Bones') : pick('heal', "Kragg's Salve", 'Servant of Bones')
    assert.deepEqual(suggestSpellSet(REAL, MNS, 60, { kind, overrides: elsewhere }), plain, kind)
  }
})

test('a pick takes the one gem, in its place, and the rest of the set does not move', () => {
  const plain = suggestSpellSet(REAL, MNS, 60, { kind: 'pet' })
  const at = names(plain).indexOf('Emissary of Thule')
  assert.ok(at >= 0)
  const ranks: ObservedSpellRanksSnap = { 'spirit of the howler': { key: 'spirit of the howler', name: 'Spirit of the Howler', rank: 7, merges: 0, firstAt: 0, lastAt: 0 } }
  const mine = suggestSpellSet(REAL, MNS, 60, { kind: 'pet', ranks, overrides: pick('pet', 'Emissary of Thule', 'Spirit of the Howler') })
  assert.deepEqual(names(mine), names(plain).with(at, 'Spirit of the Howler'))
  const g = mine.gems[at]
  assert.equal(g.pickedOver, 'Emissary of Thule')
  assert.equal(g.why, 'Pet summon, rank VII seen')
  assert.equal(g.level, 55)
  assert.equal(mine.ignored, undefined)
  // A summon is no buff: there is nothing it could fail to stack with.
  assert.equal(contestText(g), '')
  assert.deepEqual(mine.buffs, plain.buffs)
  assert.match(suggestedSetText(mine, MNS, 60), /Spirit of the Howler \(rank VII\) .*\(your pick for Emissary of Thule\)/)
})

test('a picked cast spell carries its figures, read as the suggested ones are', () => {
  const plain = suggestSpellSet(REAL, MNS, 60, { kind: 'damage' })
  const choice = pickChoices(REAL.spells, { classes: MNS, level: 60 }, plain.gems[0].name, names(plain)).find((c) => c.same && !c.inSet)
  assert.ok(choice)
  const mine = suggestSpellSet(REAL, MNS, 60, { kind: 'damage', overrides: pick('damage', plain.gems[0].name, choice.name) })
  assert.equal(mine.gems[0].name, choice.name)
  assert.ok((mine.gems[0].figures?.amount ?? 0) > 0)
})

test('a pick that cannot stand is named with its reason and the set is the suggestion', () => {
  const plain = suggestSpellSet(REAL, MNS, 55, { kind: 'damage' })
  const why = (o: SpellSetOverrides, classes = MNS): string[] => {
    const s = suggestSpellSet(REAL, classes, 55, { kind: 'damage', overrides: o })
    assert.deepEqual(names(s), names(suggestSpellSet(REAL, classes, 55, { kind: 'damage' })))
    return (s.ignored ?? []).map(ignoredPickText)
  }
  const heal = plain.gems.find((g) => g.why === 'Heal')?.name ?? ''
  assert.deepEqual(why(pick('damage', heal, 'Emissary of Thule')), [`Your pick Emissary of Thule (for ${heal}) is not used: needs level 59.`])
  assert.deepEqual(why(pick('damage', heal, 'Emissary of Thule'), ['MNK', 'SHM', 'WAR'] as never), [
    `Your pick Emissary of Thule (for ${heal}) is not used: none of these classes casts it.`
  ])
  assert.deepEqual(why(pick('damage', heal, 'No Such Spell')), [`Your pick no such spell (for ${heal}) is not used: the app does not know this spell.`])
  assert.deepEqual(why(pick('damage', 'Lifetap', 'Gate')), ['Your pick Gate (for Lifetap) is not used: Lifetap is not suggested now.'])
  assert.deepEqual(why(pick('damage', heal, names(plain)[0])), [`Your pick ${names(plain)[0]} (for ${heal}) is not used: it is in the set already.`])
})

test('the picks are per kind, undo takes one away, and they survive the store (lowercase marks)', () => {
  let o = withPick({}, 'damage', 'Spirit of the Howler', 'Emissary of Thule')
  o = withPick(o, 'buff', 'Talisman of Altuna', 'Conjuration: Air')
  o = withPick(o, 'damage', 'Spirit of the Howler', 'Servant of Bones')
  assert.deepEqual(overrideMarks(o), ['buff>talisman of altuna>conjuration: air', 'damage>spirit of the howler>servant of bones'])
  assert.deepEqual(overrideMarks(overridesFromMarks([...overrideMarks(o), 'nonsense', 'damage>', 'other>a', 'other>a>b', 'heal>>b', 'a>b>c>d'])), overrideMarks(o))
  assert.deepEqual(overrideMarks(withoutPick(o, 'damage', 'Spirit of the Howler')), ['buff>talisman of altuna>conjuration: air'])
  assert.deepEqual(overrideMarks(withPick(o, 'damage', 'Spirit of the Howler', 'Spirit of the Howler')), ['buff>talisman of altuna>conjuration: air'], 'the suggested spell back is no pick')
})

// ---- buffs --------------------------------------------------------------------------------------

const row = (name: string, grants: UnlockSpell['grants'], over: Partial<UnlockSpell> = {}): UnlockSpell =>
  ({ name, at: [{ cls: 'SHM', level: 10 }], upgradeCategory: 'buff', durationMs: 3_600_000, spellType: 'Beneficial', targetType: 'Single', grants, ...over }) as UnlockSpell
const stat = (key: string, amount: number): NonNullable<UnlockSpell['grants']>[number] => ({ key, amount, percent: false, line: `Increase ${key} by ${String(amount)}` }) as never
const data = (spells: UnlockSpell[]): typeof REAL => ({ ...REAL, spells })
const BUFFS = data([
  row('Big Strength', [stat('STR', 40)]),
  row('Small Strength', [stat('STR', 20), stat('AC', 5)]),
  row('Agility', [stat('AGI', 30)]),
  row('Seeing', [], { upgradeCategory: 'buff' })
])
const SHM = ['SHM'] as never

test('a picked buff that shares a stat with another gem says so; the guess leaves both in the totals', () => {
  assert.deepEqual(names(suggestSpellSet(BUFFS, SHM, 20, { kind: 'buff' })), ['Big Strength', 'Agility'])
  const s = suggestSpellSet(BUFFS, SHM, 20, { kind: 'buff', overrides: pick('buff', 'Agility', 'Small Strength') })
  assert.deepEqual(names(s), ['Big Strength', 'Small Strength'])
  assert.deepEqual(s.gems[1].contests, [{ name: 'Big Strength', certainty: 'flagged' }])
  assert.equal(contestText(s.gems[1]), 'May not stack with Big Strength: they give the same stat.')
  assert.ok(!s.buffs?.left.some((r) => r.name === 'Small Strength'), 'a picked buff is not left out')
  assert.deepEqual(s.buffs?.totals.points.map((r) => [r.key, r.amount]).sort(), [['AC', 5], ['STR', 60]])
  // In place of the one it contests, nothing is left to contest.
  const over = suggestSpellSet(BUFFS, SHM, 20, { kind: 'buff', overrides: pick('buff', 'Big Strength', 'Small Strength') })
  assert.equal(contestText(over.gems[0]), '')
})

test('an exact verdict leaves the beaten buff out of the totals', () => {
  // Two weapon-proc buffs of one line: one stands, by the solve's own rule.
  const procs = data([
    row('New Proc', [stat('AC', 9)], { proc: true, line: 'Procs', at: [{ cls: 'SHM', level: 15 }] }),
    row('Old Proc', [stat('AC', 4)], { proc: true, line: 'Procs' }),
    row('Agility', [stat('AGI', 30)])
  ])
  const s = suggestSpellSet(procs, SHM, 20, { kind: 'buff', overrides: pick('buff', 'Agility', 'Old Proc') })
  const old = s.gems.find((g) => g.name === 'Old Proc')
  assert.equal(contestText(old ?? {}), 'Does not stack with New Proc, which the totals leave out.')
  assert.deepEqual(s.buffs?.totals.points.map((r) => [r.key, r.amount]), [['AC', 4]])
})

test('a pick on Permanent is judged against the Buffs set, its own picks included', () => {
  const both = data([...BUFFS.spells, row('Coat', [stat('INT', 9)], { permanent: true, durationMs: undefined }), row('Forever Strong', [stat('STR', 5)], { permanent: true, durationMs: undefined })])
  const o = pick('permanent', 'Coat', 'Forever Strong')
  const on = (x: SpellSetOverrides): string => contestText(suggestSpellSet(both, SHM, 20, { kind: 'permanent', overrides: x }).gems[0])
  assert.equal(on(o), 'May not stack with Big Strength: they give the same stat.')
  assert.equal(on(withPick(o, 'buff', 'Big Strength', 'Seeing')), '', 'the Buffs pick took the contested one away')
})

test('a spell the app reads no stats from says it cannot tell', () => {
  const s = suggestSpellSet(BUFFS, SHM, 20, { kind: 'buff', overrides: pick('buff', 'Agility', 'Seeing') })
  assert.equal(contestText(s.gems[1]), 'The app cannot tell what this stacks with; it is not in the totals.')
})

test('the choices: the same job first, newest first, castable now, the set marked', () => {
  const set = names(suggestSpellSet(REAL, MNS, 60, { kind: 'pet' }))
  const list = pickChoices(REAL.spells, { classes: MNS, level: 60 }, 'Emissary of Thule', set)
  assert.equal(list[0].name, 'Emissary of Thule')
  assert.equal(list[0].inSet, true)
  const firstOther = list.findIndex((c) => !c.same)
  assert.ok(firstOther > 5 && list.slice(firstOther).every((c) => !c.same))
  assert.ok(list.every((c) => c.level <= 60))
  assert.ok(list.some((c) => c.name === 'Spirit of the Howler' && c.same && !c.inSet))
  assert.equal(new Set(list.map((c) => c.name)).size, list.length)
})

// ---- Exclude (owner, 2026-12-27: "Add an exclude button also, maybe someone doesn't want to use the spell in that set or whatever") ----

type Kind = Parameters<typeof withExcluded>[1]
const exclude = (kind: Kind, ...spells: string[]): SpellSetOverrides => spells.reduce<SpellSetOverrides>((o, s) => withExcluded(o, kind, s), {})
const WMS = ['WAR', 'MNK', 'SHM'] as never

test('excluding a spell takes it from that one set, and the set solves again without it', () => {
  for (const { kind } of SUGGEST_PANE_KINDS) {
    const plain = suggestSpellSet(REAL, MNS, 60, { kind })
    const gone = plain.gems[0].name
    const s = suggestSpellSet(REAL, MNS, 60, { kind, overrides: exclude(kind, gone) })
    assert.ok(!names(s).includes(gone), `${kind}: ${gone} is gone`)
    assert.deepEqual(s.excluded, [gone])
    // The same answer as a game without the spell: a true re-solve, not a hole.
    const without = suggestSpellSet({ ...REAL, spells: REAL.spells.filter((x) => x.name !== gone) }, MNS, 60, { kind })
    assert.deepEqual({ ...s, excluded: undefined }, { ...without, excluded: undefined }, kind)
    for (const other of SUGGEST_PANE_KINDS) {
      if (other.kind === kind || (['buff', 'permanent'].includes(kind) && ['buff', 'permanent'].includes(other.kind))) continue
      assert.deepEqual(suggestSpellSet(REAL, MNS, 60, { kind: other.kind, overrides: exclude(kind, gone) }), suggestSpellSet(REAL, MNS, 60, { kind: other.kind }), `${kind} leaves ${other.kind} alone`)
    }
  }
})

test('only that spell is excluded: the older one of its line may come next, and the changes to a saved set agree', () => {
  const o = exclude('damage', 'Ice Strike')
  const s = suggestSpellSet(REAL, WMS, 55, { kind: 'damage', overrides: o })
  assert.ok(names(suggestSpellSet(REAL, WMS, 55, { kind: 'damage' })).includes('Ice Strike'))
  const spells = lessExcluded(REAL.spells, excludedFor(o, 'damage'))
  const saved = pairSavedWithSuggested([names(s)[0]], s.gems, spells, { classes: WMS, level: 55 })
  assert.equal(saved.pairs[0].kind, 'same')
  assert.ok(!saved.pairs.some((p) => p.older?.newest === 'Ice Strike' || p.suggested?.name === 'Ice Strike'))
  assert.equal(lessExcluded(REAL.spells, excludedFor({}, 'damage')), REAL.spells, 'nothing excluded: the same list')
})

test('the catalog spells one spell with two apostrophes: excluding it takes both, and either puts it back', () => {
  const twins = REAL.spells.filter((x) => /^turgur.s insects$/i.test(x.name)).map((x) => x.name)
  assert.equal(twins.length, 2, twins.join(', '))
  for (const name of twins) {
    const o = exclude('damage', name)
    const s = suggestSpellSet(REAL, WMS, 55, { kind: 'damage', overrides: o })
    assert.ok(!names(s).some((n) => twins.includes(n)))
    assert.equal(s.excluded?.length, 1)
    assert.deepEqual(overrideMarks(withoutExcluded(o, 'damage', s.excluded ?? [])), [])
  }
})

test('Buffs and Permanent are one solve: each leaves out what the other excludes, and names only its own', () => {
  const both = data([...BUFFS.spells, row('Coat', [stat('INT', 9)], { permanent: true, durationMs: undefined }), row('Forever Strong', [stat('STR', 45)], { permanent: true, durationMs: undefined })])
  const ask = (kind: Kind, overrides: SpellSetOverrides): SuggestedSet => suggestSpellSet(both, SHM, 20, { kind, overrides })
  assert.ok(!names(ask('buff', {})).includes('Big Strength'), 'the permanent one beats it')
  const o = exclude('permanent', 'Forever Strong')
  assert.ok(names(ask('buff', o)).includes('Big Strength'), 'its slot is free, so the timed one stands')
  assert.equal(ask('buff', o).excluded, undefined)
  assert.deepEqual(ask('permanent', o).excluded, ['Forever Strong'])
  assert.deepEqual(names(ask('pet', exclude('pet', 'Coat'))), [])
})

test('a group-mate may still cast on you what you exclude', () => {
  const party = [{ name: 'Bob', classes: ['SHM'] }] as never
  const s = suggestSpellSet(BUFFS, SHM, 20, { kind: 'buff', party, overrides: exclude('buff', 'Agility') })
  assert.deepEqual(names(s), ['Big Strength'])
  assert.deepEqual(s.buffs?.group.map((g) => [g.caster, g.gems.map((x) => x.name)]), [['Bob', ['Agility']]])
  // Nobody else casts it: it is out of the set, the totals and the left-out list.
  const solo = suggestSpellSet(BUFFS, SHM, 20, { kind: 'buff', overrides: exclude('buff', 'Agility') })
  assert.ok(!solo.buffs?.totals.points.some((r) => r.key === 'AGI') && !solo.buffs?.left.some((r) => r.name === 'Agility'))
})

test('picks and exclusions: the later word wins, and a pick for an excluded spell waits', () => {
  // Picking an excluded spell puts it back.
  assert.deepEqual(overrideMarks(withPick(exclude('damage', 'Ice Strike'), 'damage', 'Torrent of Poison', 'Ice Strike')), ['damage>torrent of poison>ice strike'])
  // Excluding a spell drops your pick of it, in that set only.
  const o = withPick(pick('damage', 'Cripple', 'Scourge'), 'heal', 'Regrowth', 'Scourge')
  assert.deepEqual(overrideMarks(withExcluded(o, 'damage', 'Scourge')), ['heal>regrowth>scourge', 'damage>scourge'])
  // The original of a swap excluded: the pick is kept, says why it waits, and works again once it is back.
  const swapped = withExcluded(pick('damage', 'Cripple', 'Scourge'), 'damage', 'Cripple')
  const s = suggestSpellSet(REAL, WMS, 55, { kind: 'damage', overrides: swapped })
  assert.deepEqual((s.ignored ?? []).map(ignoredPickText), ['Your pick Scourge (for Cripple) is not used: you excluded Cripple.'])
  const back = suggestSpellSet(REAL, WMS, 55, { kind: 'damage', overrides: withoutExcluded(swapped, 'damage', ['Cripple']) })
  assert.ok(names(back).includes('Scourge') && back.excluded === undefined)
  // The search says so.
  const list = pickChoices(REAL.spells, { classes: WMS, level: 55, excluded: ['Ice Strike'] }, 'Cripple', [])
  assert.deepEqual(list.filter((c) => c.excluded).map((c) => c.name), ['Ice Strike'])
})

test('exclusions are kept while the classes or level cannot cast them, and put back one by one or all at once', () => {
  const o = exclude('damage', 'Ice Strike', 'Cripple')
  const at = (classes: never, level: number): string[] | undefined => suggestSpellSet(REAL, classes, level, { kind: 'damage', overrides: o }).excluded
  assert.deepEqual(at(WMS, 55), ['Cripple', 'Ice Strike'])
  assert.deepEqual(at(WMS, 53), ['Cripple'], 'Ice Strike is gained at 54')
  assert.equal(at(['WAR'] as never, 55), undefined)
  assert.deepEqual(overrideMarks(withoutExcluded(o, 'damage', ['Ice Strike'])), ['damage>cripple'])
  assert.deepEqual(overrideMarks(withoutExcluded(o, 'damage', ['Ice Strike', 'Cripple'])), [])
  assert.deepEqual(overrideMarks(withoutExcluded(o, 'heal', ['Ice Strike'])), overrideMarks(o))
})

test('stored exclusions: any order reads the same, bad ones are skipped, unknown spells change nothing', () => {
  const marks = ['damage>ice strike', 'damage>cripple>ice strike', 'heal>regrowth']
  const read = (m: string[]): string[] => overrideMarks(overridesFromMarks(m)).sort()
  assert.deepEqual(read(marks), ['damage>cripple>ice strike', 'heal>regrowth'], 'the pick wins')
  assert.deepEqual(read([...marks].reverse()), read(marks))
  assert.deepEqual(read(['damage> ', 'nope>x', 'damage', '', 'damage>x>', 'damage>ice strike', 'damage>ice strike']), ['damage>ice strike'])
  const plain = suggestSpellSet(REAL, WMS, 55, { kind: 'damage' })
  assert.deepEqual(suggestSpellSet(REAL, WMS, 55, { kind: 'damage', overrides: exclude('damage', 'no such spell') }), plain)
})

test('a change for this set only: laid over the set like a pick, added and dropped spells too, and nothing stored moves (fork #64)', () => {
  const plain = suggestSpellSet(REAL, MNS, 60, { kind: 'pet' })
  const at = names(plain).indexOf('Emissary of Thule')
  const stored: SpellSetOverrides = {}
  const hand = { picks: [{ out: 'Emissary of Thule', in: 'Spirit of the Howler' }], add: [], drop: [] }
  const mine = suggestSpellSet(REAL, MNS, 60, { kind: 'pet', overrides: stored, hand })
  assert.deepEqual(names(mine), names(plain).with(at, 'Spirit of the Howler'))
  assert.equal(mine.gems[at].pickedOver, 'Emissary of Thule')
  assert.deepEqual(stored, {})
  const first = names(plain)[0]
  const less = suggestSpellSet(REAL, MNS, 60, { kind: 'pet', hand: { picks: [], add: ['Spirit of the Howler', 'Not A Spell'], drop: [first] } })
  assert.ok(!names(less).includes(first))
  assert.equal(names(less).at(-1), 'Spirit of the Howler')
  assert.equal(less.gems.at(-1)?.added, true)
  assert.deepEqual(names(suggestSpellSet(REAL, MNS, 60, { kind: 'pet', hand: { picks: [], add: [], drop: [] } })), names(plain), 'an empty change is the suggestion')
  // The same change as a standing pick gives the same set.
  assert.deepEqual(names(suggestSpellSet(REAL, MNS, 60, { kind: 'pet', overrides: pick('pet', 'Emissary of Thule', 'Spirit of the Howler') })), names(mine))
})
