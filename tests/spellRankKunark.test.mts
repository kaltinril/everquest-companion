// RANK XI SPELLS AND DISCIPLINES FROM RULERS OF KUNARK (the 2026-12-08 notes, word for word: "+11
// Spells, Disciplines and Gear are now available." / "Completing Kunark raids provides the ingredient
// that allows you to cross the +11 threshold." / "Rank 11 spells and disciplines get every normal
// rank-up improvement, except for a further mana or endurance cost reduction."). The spell rank cap
// follows the date like gear's (`statCaps.maxSpellRank`, `eraScope.spellMaxRankNow`): X, then XI from
// 2026-12-08 14:00 UTC (`KUNARK_LAUNCH`). Motes stop at X; XI takes the raid ingredient. Unit tests
// stand on TEST_DAY (2026-11-28, X) unless they set a day.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { setEraClock, spellMaxRankNow, TEST_DAY } from '../src/shared/eraScope'
import { RAID_ITEM_TIER_TEXT } from '../src/shared/itemStats'
import type { UnlockSpell } from '../src/shared/levelUnlocks'
import { KUNARK_LAUNCH, maxItemTier, maxSpellRank } from '../src/shared/planner/statCaps'
import { RANK_NUMERALS, rankOfNumeral, spellRank, spellUpgrade } from '../src/shared/spellKey'
import { parseSpellRank, romanRank } from '../src/shared/spellLines'
import type { ObservedSpellRanksSnap } from '../src/shared/spellRanks'
import { clampSpellRank, effectiveSpellRank, normalizeSpellRank } from '../src/shared/spellScale'
import { spellbookLadder, spellbookRow } from '../src/shared/spellbook'
import {
  COST_CUT_MAX_TIER,
  SPELL_MOTE_MAX_RANK,
  motesSpentAt,
  motesToReach,
  nextTierReturn,
  rankNeedsRaidIngredient,
  spellTierLadder,
  type SpellTierBase
} from '../src/shared/spellUpgrade'
import { buildUpgradePlan, motesBetween } from '../src/shared/spellUpgradePlan'

const DEC_8_LAST_SECOND_BEFORE = new Date(KUNARK_LAUNCH.getTime() - 1000)
const DEC_9 = new Date(Date.UTC(2026, 11, 9, 12, 0, 0))

/** Run `fn` with the app's clock on `day`, then put the default clock back. */
function on(day: Date, fn: () => void): void {
  setEraClock(() => new Date(day.getTime()))
  try {
    fn()
  } finally {
    setEraClock(null)
  }
}

const NUKE: SpellTierBase = { category: 'nuke', mana: 200, castSeconds: 3, damage: 300, resistAdjust: 0 }
const DISC: SpellTierBase = { category: 'buff', mana: 150, reuseSeconds: 600, durationTicks: 20 }

function unlock(over: Partial<UnlockSpell> & { name: string }): UnlockSpell {
  return { at: [{ cls: 'WIZ', level: 20 }], ...over } as UnlockSpell
}

const BOLT = unlock({ name: 'Bolt', upgradeCategory: 'nuke', mana: 200, metrics: { damage: 300 } as UnlockSpell['metrics'] })

function held(rows: Record<string, number>): ObservedSpellRanksSnap {
  const out: ObservedSpellRanksSnap = {}
  for (const [name, rank] of Object.entries(rows)) {
    out[name.toLowerCase()] = { key: name.toLowerCase(), name, rank, merges: 0, firstAt: 0, lastAt: 0 }
  }
  return out
}

test('the spell rank cap follows the date: X, then XI from the Kunark launch instant, with gear', () => {
  assert.equal(maxSpellRank(TEST_DAY), 10)
  assert.equal(maxSpellRank(DEC_8_LAST_SECOND_BEFORE), 10)
  assert.equal(maxSpellRank(KUNARK_LAUNCH), 11)
  assert.equal(maxSpellRank(DEC_9), 11)
  for (const day of [TEST_DAY, DEC_8_LAST_SECOND_BEFORE, KUNARK_LAUNCH, DEC_9]) {
    assert.equal(maxSpellRank(day), maxItemTier(day), 'spells and gear reach +11 together')
  }
  assert.equal(spellMaxRankNow(), 10, 'tests stand on TEST_DAY')
  on(DEC_8_LAST_SECOND_BEFORE, () => assert.equal(spellMaxRankNow(), 10))
  on(KUNARK_LAUNCH, () => assert.equal(spellMaxRankNow(), 11))
})

test('the tier ladder is 0..10 before the instant and 0..11 from it', () => {
  on(DEC_8_LAST_SECOND_BEFORE, () => {
    assert.deepEqual(spellTierLadder(NUKE).map((r) => r.tier), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
    assert.equal(spellbookLadder(BOLT).length, 11)
  })
  on(KUNARK_LAUNCH, () => {
    assert.deepEqual(spellTierLadder(NUKE).map((r) => r.tier), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11])
    assert.equal(spellbookLadder(BOLT).length, 12)
  })
})

test('the rank clamps follow the cap: an observed or simulated XI reads as X before launch, XI after', () => {
  on(DEC_8_LAST_SECOND_BEFORE, () => {
    assert.equal(normalizeSpellRank(11), 10)
    assert.equal(clampSpellRank(11), 10)
    assert.equal(effectiveSpellRank(11, 0), 10)
    assert.equal(spellbookRow(BOLT, 11).tier, 10)
  })
  on(DEC_9, () => {
    assert.equal(normalizeSpellRank(11), 11)
    assert.equal(normalizeSpellRank(99), 11)
    assert.equal(clampSpellRank(11), 11)
    assert.equal(effectiveSpellRank(0, 11), 11)
    assert.equal(spellbookRow(BOLT, 11).tier, 11)
  })
})

test('XI parses as rank 11: the plain Roman numeral after X, and nothing past it', () => {
  assert.equal(RANK_NUMERALS.at(-1), 'XI')
  assert.equal(rankOfNumeral('XI'), 11)
  assert.equal(rankOfNumeral('xi'), 11)
  assert.equal(romanRank(11), 'XI')
  assert.equal(spellRank('Garrison`s Mighty Mana Shock XI'), 11)
  assert.deepEqual(parseSpellRank('Mesmerization XI'), { base: 'Mesmerization', rank: 11, suffixed: true })
  assert.equal(spellUpgrade('Burnout III XI').rank, 11)
  assert.equal(spellUpgrade('Burnout III XI').spell, 'Burnout III')
  assert.equal(rankOfNumeral('XII'), 0, 'no other format is guessed')
})

test('X to XI takes the Kunark raid ingredient: no mote price on the step', () => {
  assert.equal(SPELL_MOTE_MAX_RANK, 10)
  assert.equal(rankNeedsRaidIngredient(10), false)
  assert.equal(rankNeedsRaidIngredient(11), true)
  assert.equal(motesToReach(10), 512)
  assert.equal(motesToReach(11), 0)
  assert.equal(motesSpentAt(11), motesSpentAt(10))
  on(DEC_9, () => {
    const ladder = spellTierLadder(NUKE)
    assert.equal(ladder[10].raidIngredient, undefined)
    assert.equal(ladder[10].motesForTier, 512)
    assert.equal(ladder[11].raidIngredient, true)
    assert.equal(ladder[11].motesForTier, 0)
    assert.equal(ladder[11].motesTotal, 1023, 'the motes to stand at X, not a price for XI')
    assert.equal(spellbookLadder(BOLT)[11].raidIngredient, true)
    // The tier table prints gear's words in the motes cell (SpellUpgradePanel).
    assert.equal(RAID_ITEM_TIER_TEXT, 'needs a Void Fragment of the Beyond (Kunark raids)')
    // A per-mote ranking cannot price it: no next tier for a line at X.
    assert.equal(nextTierReturn(ladder, 10, (r) => r.damage ?? 0), null)
    const plan = buildUpgradePlan([BOLT], held({ Bolt: 10 }))
    assert.equal(plan.heldCount, 1)
    assert.equal(plan.next.length, 0)
    assert.equal(motesBetween(9, 11), 512, 'only the X rung is motes')
  })
})

test('rank XI gets every rank-up gain except a further mana or endurance cut', () => {
  assert.equal(COST_CUT_MAX_TIER, 10)
  on(DEC_9, () => {
    const nuke = spellTierLadder(NUKE)
    assert.equal(nuke[11].mana, nuke[10].mana)
    assert.ok(nuke[10].mana! < nuke[9].mana!, 'the cut still reaches X')
    assert.ok(nuke[11].damage! > nuke[10].damage!)
    assert.ok(nuke[11].castSeconds! < nuke[10].castSeconds!)
    const disc = spellTierLadder(DISC)
    assert.equal(disc[11].mana, disc[10].mana)
    assert.ok(disc[11].reuseSeconds! < disc[10].reuseSeconds!)
    assert.ok(disc[11].durationTicks! >= disc[10].durationTicks!)
    assert.equal(spellbookRow(BOLT, 11).mana, spellbookRow(BOLT, 10).mana)
    assert.ok(spellbookRow(BOLT, 11).damage! > spellbookRow(BOLT, 10).damage!)
  })
})
