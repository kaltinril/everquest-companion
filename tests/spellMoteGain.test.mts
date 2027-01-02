// MOTES ONLY FOR A GAIN (src/shared/spellMoteGain.ts): a suggested buff that needs motes first must beat what it displaces.
//
// The owner (2027-01-01), Monk / Shaman / Warrior at 55 with "Mote up higher spells" on, offered Talisman of the Raptor at +8
// over the Mortal Deftness VI they cast: "why would i waste time moting up a group spell that has the exact same stats as
// the single target?"
//
// THE CLAIM UNDER TEST: both are read at the rank the higher spell needs. Only a real gain there takes the gem.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildLevelUnlocks } from '../src/main/data/levelUnlocks'
import type { LevelUnlockData, UnlockSpell } from '../src/shared/levelUnlocks'
import { liftedUnlocks } from '../src/shared/spellEra'
import { rankedUnlocks } from '../src/shared/spellRankLevel'
import { normalizeObservedRanks, type ObservedSpellRanksSnap } from '../src/shared/spellRanks'
import { adviseSet } from '../src/shared/spellSetAdvice'
import { knownSpells, suggestSpellSet, type SuggestedSet, type SuggestQuery } from '../src/shared/spellSetSuggest'
import type { SpellStatKey } from '../src/shared/spellStats'

const MSW = ['MNK', 'SHM', 'WAR'] as const

function seen(held: Record<string, number>): ObservedSpellRanksSnap {
  return normalizeObservedRanks(Object.fromEntries(Object.entries(held).map(([name, rank]) => [name.toLowerCase(), { key: name.toLowerCase(), name, rank, merges: 0, firstAt: 1, lastAt: 1 }])))
}

/** A 60 minute shaman buff of these stats. */
function buff(name: string, level: number, stats: Partial<Record<SpellStatKey, number>>, more: Partial<UnlockSpell> = {}): UnlockSpell {
  const grants = Object.entries(stats).map(([key, amount]) => ({ key: key as SpellStatKey, amount, percent: false, line: `Increase ${key} by ${String(amount)}` }))
  return { name, at: [{ cls: 'SHM', level }], grants, upgradeCategory: 'buff', spellType: 'Beneficial', targetType: 'Single', durationMs: 3_600_000, ...more } as UnlockSpell
}

const book = (...spells: UnlockSpell[]): LevelUnlockData => ({ spells, skills: {} }) as LevelUnlockData
/** The suggestion as the app asks it: the levels already lowered by the ranks the log saw. */
const buffs = (data: LevelUnlockData, held: Record<string, number> = {}, more: Partial<SuggestQuery> = {}): SuggestedSet =>
  suggestSpellSet(rankedUnlocks(data, seen(held)), MSW, 55, { kind: 'buff', moteDown: true, ranks: seen(held), ...more })
const names = (s: SuggestedSet): string[] => s.gems.map((g) => g.name)
const why = (s: SuggestedSet, name: string): string | undefined => s.buffs?.left.find((r) => r.name === name)?.reason

test("the owner's case: Mortal Deftness keeps the gem at its own rank, and Raptor is left out with a plain reason", () => {
  const real = liftedUnlocks(buildLevelUnlocks())
  for (const rank of [6, 8, 10]) {
    const ranks = seen({ 'Mortal Deftness': rank })
    const s = buffs(real, { 'Mortal Deftness': rank })
    assert.ok(names(s).includes('Mortal Deftness'), `rank ${String(rank)}: ${names(s).join(', ')}`)
    assert.ok(!names(s).includes('Talisman of the Raptor'))
    assert.equal(why(s, 'Talisman of the Raptor'), 'same DEX as Mortal Deftness')
    const gem = s.gems.find((g) => g.name === 'Mortal Deftness')
    assert.equal(gem?.needs, undefined)
    assert.equal(gem?.rank ?? 0, rank, 'read at the rank the log saw')
    const advice = adviseSet(s.gems, { spells: real.spells, ranks, classes: MSW, level: 55, kind: 'buff' })
    assert.ok(![...advice.needs, ...advice.next, ...advice.flat].some((g) => g.name === 'Talisman of the Raptor'), 'Next motes does not name it')
  }
})

test('a higher spell with the same stats gets no motes, whatever its target or length; a stronger one still does', () => {
  const now = buff('Now', 50, { STR: 60 })
  for (const same of [buff('Higher', 58, { STR: 60 }), buff('Higher', 58, { STR: 60 }, { targetType: 'Group v2', durationMs: 7_200_000 }), buff('Higher', 58, { STR: 55 })]) {
    for (const rank of [0, 4, 10]) assert.deepEqual(names(buffs(book(now, same), { Now: rank })), ['Now'], `Now at ${String(rank)}`)
  }
  const s = buffs(book(now, buff('Higher', 58, { STR: 70 })), { Now: 4 })
  assert.deepEqual(names(s), ['Higher'])
  assert.equal(s.gems[0].needs?.rank, 6)
})

test('motes never end below what the player casts now: a rival past the needed rank is read at its own', () => {
  // 62 at VI is 73; 60 at X is 78 today.
  assert.deepEqual(names(buffs(book(buff('Now', 50, { STR: 60 }), buff('Higher', 58, { STR: 62 })), { Now: 10 })), ['Now'])
})

test('a spell that hides the older one of its line is judged against it too, stacking or not', () => {
  const line = { line: 'Strength line' }
  const s = buffs(book(buff('Older', 50, { STR: 60 }, line), buff('Newer', 58, { STR: 60 }, { ...line, replaces: [{ name: 'Older', cls: 'SHM' }] })))
  assert.deepEqual(names(s), ['Older'])
  assert.equal(why(s, 'Newer'), 'same STR as Older')
})

test('of two that both need motes the cheaper one wins a tie, and a gem nothing else wants is still offered', () => {
  const cheap = buff('Cheap', 56, { DEX: 60 })
  const dear = buff('Dear', 59, { DEX: 60 })
  const s = buffs(book(dear, cheap))
  assert.deepEqual(s.gems.map((g) => [g.name, g.needs?.rank]), [['Cheap', 2]])
  assert.equal(why(s, 'Dear'), 'same DEX as Cheap')
  assert.deepEqual(names(buffs(book(dear))), ['Dear'])
  assert.deepEqual(names(buffs(book(cheap, buff('Dear', 59, { DEX: 65 })))), ['Dear'], 'a real gain')
})

test('it must beat everything it displaces together, and one better here and worse there is judged by the sum', () => {
  const str = buff('Str', 50, { STR: 40 })
  const sta = buff('Sta', 50, { STA: 40 })
  const s = buffs(book(str, sta, buff('Both', 58, { STR: 39, STA: 40 })))
  assert.deepEqual(names(s).sort(), ['Sta', 'Str'])
  assert.equal(why(s, 'Both'), 'no better than Sta and Str at the same rank')
  assert.deepEqual(names(buffs(book(str, sta, buff('Both', 58, { STR: 50, STA: 35 })))), ['Both'])
})

test('a spell you keep out of the set, or hide as missing, is no rival', () => {
  const data = book(buff('Now', 50, { STR: 60 }), buff('Higher', 58, { STR: 60 }))
  assert.deepEqual(names(buffs(data, {}, { overrides: { excluded: { buff: ['now'] } } })), ['Higher'])
  const known = knownSpells({ scribed: ['Higher'] })
  assert.deepEqual(names(buffs(data, {}, { known, ownedOnly: true })), ['Higher'])
  assert.deepEqual(names(buffs(data, {}, { known })), ['Now'], 'missing, but it needs no motes')
})

test('the player can still pick it by hand, with what it needs', () => {
  const data = book(buff('Now', 50, { STR: 60 }), buff('Higher', 58, { STR: 60 }))
  const s = buffs(data, {}, { overrides: { buff: [{ out: 'now', in: 'higher' }] } })
  assert.deepEqual(s.gems.map((g) => [g.name, g.pickedOver, g.needs?.rank]), [['Higher', 'Now', 6]])
  assert.equal(why(s, 'Higher'), undefined)
})

test('no suggested buff of any class asks for motes an equal rival does not need', () => {
  const real = liftedUnlocks(buildLevelUnlocks())
  const classes = [...new Set(real.spells.flatMap((s) => s.at.map((p) => p.cls)))]
  for (const cls of classes) {
    for (const kind of ['buff', 'pet'] as const) {
      const ask = (excluded: string[]): SuggestedSet => suggestSpellSet(real, [cls], 55, { kind, moteDown: true, overrides: { excluded: { [kind]: excluded } } })
      const set = ask([])
      for (const g of set.gems.filter((x) => x.needs !== undefined)) {
        const stats = (name: string): string => (real.spells.find((x) => x.name === name)?.grants ?? []).map((x) => x.line).join()
        const instead = ask([g.name]).gems.filter((x) => x.needs === undefined && !set.gems.some((y) => y.name === x.name))
        assert.ok(!instead.some((x) => stats(x.name) !== '' && stats(x.name) === stats(g.name)), `${cls}: ${g.name} for ${instead.map((x) => x.name).join(', ')}`)
      }
    }
  }
})
