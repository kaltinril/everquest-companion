// UPGRADE A HIGHER SPELL TO USE IT NOW (src/shared/spellRankReach.ts), from Rulers of Kunark.
//
// THE CLAIM UNDER TEST: from `KUNARK_LAUNCH` a spell or discipline stated 1 to 5 levels above the
// character's level is listed with the rank that makes it usable now (2 x levels above), the level each
// further 2 ranks bring, the rank the log saw and the motes (the app's 2^(t-1) curve); one already usable
// at the log's rank, one 6 or more above, one no loadout class casts, and everything before launch, are
// not listed. A multi-class loadout reads each spell at the lowest level its classes state.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { LevelUnlockData, UnlockSkill, UnlockSpell } from '../src/shared/levelUnlocks'
import { KUNARK_LAUNCH } from '../src/shared/planner/statCaps'
import type { ObservedSpellRanksSnap } from '../src/shared/spellRanks'
import { rankLoweredUnlocks } from '../src/shared/spellRankLevel'
import { rankReach } from '../src/shared/spellRankReach'
import type { ClassAbbr } from '../src/shared/classCombo'
import { motesBetween } from '../src/shared/spellUpgradePlan'

const BEFORE = new Date(KUNARK_LAUNCH.getTime() - 1)
const LAUNCH = new Date(KUNARK_LAUNCH.getTime())
const AFTER = new Date(2026, 11, 20)

/** `rankReach` for a level on a day: `at` is [character level, now]. */
function reach(data: LevelUnlockData, ranks: ObservedSpellRanksSnap | null, classes: string[], [charLevel, now]: [number | null, Date]): ReturnType<typeof rankReach> {
  return rankReach({ data, ranks, classes: classes as ClassAbbr[], charLevel, now })
}

function spell(name: string, at: { cls: string; level: number }[], extra: Partial<UnlockSpell> = {}): UnlockSpell {
  return { name, at, ...extra } as UnlockSpell
}

function data(spells: UnlockSpell[], skills: LevelUnlockData['skills'] = {}): LevelUnlockData {
  return { spells, skills }
}

function ranksOf(rows: Record<string, number>): ObservedSpellRanksSnap {
  const out: ObservedSpellRanksSnap = {}
  for (const [name, rank] of Object.entries(rows)) {
    const key = name.toLowerCase()
    out[key] = { key, name, rank, merges: 0, firstAt: 0, lastAt: 0 }
  }
  return out
}

/** One spell per level 48..55 for Wizard, the owner's example ladder. */
const LADDER = data([48, 49, 50, 51, 52, 53, 54, 55].map((l) => spell(`Spell L${String(l)}`, [{ cls: 'WIZ', level: l }])))

test('before launch nothing is listed, whatever the ranks', () => {
  assert.deepEqual(reach(LADDER, null, ['WIZ'], [48, BEFORE]), [])
  assert.deepEqual(reach(LADDER, ranksOf({ 'Spell L52': 6 }), ['WIZ'], [48, BEFORE]), [])
})

test('from launch, 1 to 5 levels above: +2 per level above casts it now; 6 above and at or below the level are not listed', () => {
  for (const now of [LAUNCH, AFTER]) {
    const rows = reach(LADDER, null, ['WIZ'], [48, now])
    assert.deepEqual(
      rows.map((r) => [r.name, r.statedLevel, r.castNowRank]),
      [
        ['Spell L49', 49, 2],
        ['Spell L50', 50, 4],
        ['Spell L51', 51, 6],
        ['Spell L52', 52, 8],
        ['Spell L53', 53, 10]
      ]
    )
  }
})

test("the owner's example: at 48 a level 52 spell casts at +8, each 2 ranks before it a level sooner, with the motes", () => {
  const [row] = reach(data([spell('Ice Spear', [{ cls: 'WIZ', level: 52 }])]), null, ['WIZ'], [48, AFTER])
  assert.equal(row.castNowRank, 8)
  assert.equal(row.neededLevel, 52)
  assert.equal(row.rank, 0)
  assert.equal(row.seen, false)
  assert.deepEqual(
    row.steps.map((s) => [s.rank, s.level, s.motes]),
    [
      [2, 51, 3],
      [4, 50, 15],
      [6, 49, 63],
      [8, 48, 255]
    ]
  )
  assert.equal(row.castNowMotes, motesBetween(0, 8))
})

test('the rank the log saw: steps and motes start from it, and an odd rank steps to the next even one', () => {
  const d = data([spell('Ice Spear', [{ cls: 'WIZ', level: 53 }])])
  const [row] = reach(d, ranksOf({ 'Ice Spear': 5 }), ['WIZ'], [48, AFTER])
  assert.equal(row.rank, 5)
  assert.equal(row.seen, true)
  assert.equal(row.neededLevel, 51)
  assert.deepEqual(
    row.steps.map((s) => [s.rank, s.level, s.motes]),
    [
      [6, 50, motesBetween(5, 6)],
      [8, 49, motesBetween(5, 8)],
      [10, 48, motesBetween(5, 10)]
    ]
  )
  assert.equal(row.castNowRank, 10)
})

test('a spell the log already holds at the rank that reaches it is not listed', () => {
  const d = data([spell('Ice Spear', [{ cls: 'WIZ', level: 52 }])])
  assert.deepEqual(reach(d, ranksOf({ 'Ice Spear': 8 }), ['WIZ'], [48, AFTER]), [])
  assert.deepEqual(reach(d, ranksOf({ 'Ice Spear': 9 }), ['WIZ'], [48, AFTER]), [])
  assert.equal(reach(d, ranksOf({ 'Ice Spear': 7 }), ['WIZ'], [48, AFTER])[0].castNowRank, 8)
})

test('a dataset already lowered by the ranks reads the same (stated levels, not lowered ones)', () => {
  const ranks = ranksOf({ 'Spell L53': 4 })
  const lowered = rankLoweredUnlocks(LADDER, (n) => (n === 'Spell L53' ? 4 : 0), AFTER)
  assert.notEqual(lowered, LADDER)
  assert.deepEqual(reach(lowered, ranks, ['WIZ'], [48, AFTER]), reach(LADDER, ranks, ['WIZ'], [48, AFTER]))
  const row = reach(lowered, ranks, ['WIZ'], [48, AFTER]).find((r) => r.name === 'Spell L53')
  assert.equal(row?.statedLevel, 53)
  assert.equal(row?.neededLevel, 51)
})

test('the cap: the rank to cast now is never past +10, and +11 adds no level (6 above stays out after launch)', () => {
  const d = data([spell('Far', [{ cls: 'WIZ', level: 54 }])])
  assert.deepEqual(reach(d, ranksOf({ Far: 10 }), ['WIZ'], [48, AFTER]), [], '+10 and +11 both take 5 off: 49, not 48')
  const rows = reach(LADDER, null, ['WIZ'], [48, AFTER])
  assert.ok(rows.every((r) => r.castNowRank <= 10 && r.steps.every((s) => s.rank <= 10)))
})

test('the floor at 1: low levels step down to 1 and no further', () => {
  const d = data([spell('Low', [{ cls: 'WIZ', level: 3 }])])
  const [row] = reach(d, null, ['WIZ'], [1, AFTER])
  assert.equal(row.castNowRank, 4)
  assert.deepEqual(
    row.steps.map((s) => s.level),
    [2, 1]
  )
})

test('multi-class: each spell reads the lowest level its loadout classes state; a class not in the loadout is ignored', () => {
  const d = data([
    spell('Shared', [
      { cls: 'CLR', level: 54 },
      { cls: 'PAL', level: 50 }
    ]),
    spell('Other class', [{ cls: 'NEC', level: 49 }]),
    spell('Cleric only', [{ cls: 'CLR', level: 51 }])
  ])
  const rows = reach(d, null, ['WAR', 'CLR', 'PAL'], [48, AFTER])
  assert.deepEqual(
    rows.map((r) => [r.name, r.cls, r.statedLevel, r.castNowRank]),
    [
      ['Shared', 'PAL', 50, 4],
      ['Cleric only', 'CLR', 51, 6]
    ]
  )
  assert.deepEqual(reach(d, null, ['WAR'], [48, AFTER]), [])
  assert.equal(reach(d, null, ['CLR'], [48, AFTER])[0].castNowRank, 6, 'Cleric alone: Cleric only at 51; Shared at 54 is 6 above')
})

test('disciplines are listed like spells, one row per name at its lowest class level, a dispute carried', () => {
  const disc = (name: string, level: number, extra: Partial<UnlockSkill> = {}): UnlockSkill => ({ name, level, kind: 'disc', ...extra })
  const d = data([], {
    WAR: [disc('Fortitude', 52), { name: 'Bash', level: 50, kind: 'skill' }],
    MNK: [disc('Fortitude', 51, { dispute: 'struck through' }), disc('Whirlwind', 49)]
  })
  const rows = reach(d, ranksOf({ Whirlwind: 2 }), ['WAR', 'MNK'], [48, AFTER])
  assert.deepEqual(
    rows.map((r) => [r.name, r.kind, r.cls, r.statedLevel, r.castNowRank, r.dispute]),
    [['Fortitude', 'disc', 'MNK', 51, 6, 'struck through']]
  )
})

test('out of era spells, no level, and no classes list nothing', () => {
  const d = data([spell('Velious', [{ cls: 'WIZ', level: 50 }], { outOfEra: true })])
  assert.deepEqual(reach(d, null, ['WIZ'], [48, AFTER]), [])
  assert.deepEqual(reach(LADDER, null, ['WIZ'], [null, AFTER]), [])
  assert.deepEqual(reach(LADDER, null, [], [48, AFTER]), [])
})
