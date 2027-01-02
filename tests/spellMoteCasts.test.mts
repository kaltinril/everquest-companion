// MOTES ONLY FOR A GAIN, IN HEALS AND COMBAT (src/shared/spellMoteCasts.ts). The owner's rule of 2027-01-01 for buffs
// (spellMoteGain.test.mts), on the spells a table or a role ranks.
//
// THE CLAIM UNDER TEST: a spell that needs motes keeps its gem only when nothing left out of the set does the same job as well
// at that rank for fewer motes. What cannot be read (a dispel, a pet) is never called no gain.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildLevelUnlocks } from '../src/main/data/levelUnlocks'
import type { ClassAbbr } from '../src/shared/classCombo'
import { tableJobs, wastedCast, type CastGainQuery } from '../src/shared/spellMoteCasts'
import type { MoteDownNeed } from '../src/shared/spellMoteDown'
import { liftedUnlocks } from '../src/shared/spellEra'
import { suggestSpellSet, type SuggestedSet, type SuggestPaneKind } from '../src/shared/spellSetSuggest'

const REAL = liftedUnlocks(buildLevelUnlocks())
const need = (motes: number, rank = 6): MoteDownNeed => ({ rank, level: 55, motes, from: 0 })

/** A set of nukes with these figures at the needed rank; `out` has no gem, `back` comes back once its key is gone. */
function ask(worth: Record<string, number>, q: { needs: Record<string, MoteDownNeed>; shown: string[]; back?: Record<string, string[]> }): string | undefined {
  const rows = new Map(Object.keys(worth).filter((n) => !Object.values(q.back ?? {}).flat().includes(n)).map((n) => [n, n]))
  const query: CastGainQuery = {
    needs: new Map(Object.entries(q.needs)),
    shown: new Map(q.shown.map((n) => [n, 'dd'])),
    rows,
    back: (name) => new Map((q.back?.[name] ?? []).map((n) => [n, n])),
    worth: (name) => worth[name]
  }
  const one = wastedCast(query)
  return one === undefined ? undefined : `${one.name}: ${one.reason}`
}

test('a spell left out that is as good at the same rank keeps the motes away; a weaker one does not', () => {
  const needs = { Higher: need(63) }
  assert.equal(ask({ Higher: 100, Now: 100 }, { needs, shown: ['Higher'] }), 'Higher: no better than Now at the same rank')
  assert.equal(ask({ Higher: 100, Now: 99 }, { needs, shown: ['Higher'] }), undefined)
  assert.equal(ask({ Higher: 100, Now: 120 }, { needs, shown: ['Higher', 'Now'] }), undefined, 'both have a gem: nothing was lost')
  assert.equal(ask({ Higher: 100, Older: 120 }, { needs, shown: ['Higher'], back: { Higher: ['Older'] } }), 'Higher: no better than Older at the same rank')
})

test('of two that need motes only the cheaper is a rival, and the weakest of several goes first', () => {
  const needs = { Dear: need(255), Cheap: need(3) }
  assert.equal(ask({ Dear: 100, Cheap: 100 }, { needs, shown: ['Dear'] }), 'Dear: no better than Cheap at the same rank')
  assert.equal(ask({ Dear: 100, Cheap: 100 }, { needs, shown: ['Cheap'] }), undefined)
  assert.equal(ask({ Dear: 110, Cheap: 90, Now: 120 }, { needs, shown: ['Dear', 'Cheap'] }), 'Cheap: no better than Now at the same rank')
})

test('the first DoT of a kind is there for its kind in Combat, and only there', () => {
  const picks = [{ name: 'A', tab: 'dot', kind: 'poison' }, { name: 'B', tab: 'dot', kind: 'poison' }, { name: 'C', tab: 'dd' }, { name: 'D', tab: 'dot' }] as const
  assert.deepEqual([...tableJobs(picks, true)], [['A', 'dot:poison'], ['B', 'dot'], ['C', 'dd'], ['D', 'dot:']])
  assert.deepEqual([...tableJobs(picks, false)], [['A', 'dot'], ['B', 'dot'], ['C', 'dd'], ['D', 'dot']])
})

const set = (classes: ClassAbbr[], level: number, kind: SuggestPaneKind): SuggestedSet => suggestSpellSet(REAL, classes, level, { kind, moteDown: true })
const reason = (s: SuggestedSet, name: string): string | undefined => s.left?.find((r) => r.name === name)?.reason

test('a stronger spell you cast now is not hidden by a weaker one that needs motes, and the set says why', () => {
  const s = set(['BER', 'ROG', 'SHM'], 55, 'damage')
  const names = s.gems.map((g) => g.name)
  assert.ok(names.includes('Envenomed Bolt') && !names.includes('Bane of Nife'), names.join(', '))
  assert.equal(reason(s, 'Bane of Nife'), 'no better than Envenomed Bolt at the same rank')
})

test('a role is judged by its own figure: the same damage shield asks for no motes, a stronger slow does', () => {
  const mage = set(['BER', 'MAG', 'ROG'], 50, 'damage')
  assert.ok(mage.gems.some((g) => g.name === 'Shield of Lava'), mage.gems.map((g) => g.name).join(', '))
  assert.equal(reason(mage, 'Boon of Immolation'), 'no better than Shield of Lava at the same rank')
  const slow = set(['BER', 'ROG', 'SHM'], 50, 'damage').gems.find((g) => g.why === 'Slow')
  assert.equal(slow?.name, "Turgur's Insects")
  assert.ok(slow.needs !== undefined)
})
