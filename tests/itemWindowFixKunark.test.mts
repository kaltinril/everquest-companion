// THE ITEM WINDOW FIX OF THE RULERS OF KUNARK PATCH (2026-12-08 notes, Item Display window: "Fixed ...
// upgraded stats showing one point low"; plans/2026-12-08-patch-check.md, Q3). The +N rule for a primary
// stat over ten (itemUpgrade.ts `scalePrimary`) was read off the old windows as a floor; from KUNARK_LAUNCH
// it rounds (owner, 2026-12-07: "not incorrect data today"), and a +N window is worked back with the
// rounded rule. The other reading (a ceiling; DMG and Backstab rounding) is named beside the +0 offer, and
// the page compare forgives exactly the one-point gaps it explains. Before launch nothing changes. Unit
// tests stand on TEST_DAY (2026-11-28) unless they set a day.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { setEraClock } from '../src/shared/eraScope'
import { KUNARK_LAUNCH } from '../src/shared/planner/statCaps'
import { parseStatsBlock, type ItemStatBlock } from '../src/shared/itemStats'
import { otherReading, scaleBackstab, scaleDamage, scalePrimary, scaleStatBlock, scaleWeight, type ItemUpgradeState } from '../src/shared/itemUpgrade'
import { delevel, windowFixNote } from '../src/shared/itemDelevel'
import { readItemWindow, type ItemWindowRead } from '../src/shared/itemWindow'
import { itemWindowDiff, type WikiItemSide } from '../src/shared/itemWindowDiff'

/** The last second before launch and the launch instant (2026-12-08 14:00 UTC, 06:00 PST). */
const DEC_7_LATE = new Date(KUNARK_LAUNCH.getTime() - 1000)
const LAUNCH = KUNARK_LAUNCH
/** Local midnight of Dec 8: no longer the switch. */
const DEC_8_MIDNIGHT = new Date(2026, 11, 8, 0, 0, 0)
const DEC_9 = new Date(2026, 11, 9, 12, 0, 0)

function on<T>(day: Date, fn: () => T): T {
  setEraClock(() => new Date(day.getTime()))
  try {
    return fn()
  } finally {
    setEraClock(null)
  }
}

const at = (full: number, fraction = 0): ItemUpgradeState => ({ full, fraction })
const statOf = (b: ItemStatBlock, key: string): string | undefined => [...b.stats, ...b.saves].find((s) => s.key.toUpperCase() === key)?.value

// The measured windows (itemUpgrade.test.mts, MEASURED.md "Items and upgrades"), base blocks as committed.
const GAUNTLETS = parseStatsBlock(['Slot: HANDS<br>', 'AC: 17<br>', 'HP: +130 MANA: +95 END: +95<br>', 'Size: SMALL WT: 3.5<br>'].join('\n'))
const ROBE = parseStatsBlock(['Slot: CHEST<br>', 'AC: 13<br>', 'STA: +14 INT: +13 DEX: +9 CHA: +12<br>', 'SV FIRE: +10 SV MAGIC: +10<br>', 'Size: SMALL WT: 2.0<br>'].join('\n'))
const THELVORN = parseStatsBlock(['Slot: PRIMARY<br>', 'Skill: 1H Slashing  Atk Delay: 26<br>', 'DMG: 20<br>', 'WIS: +15<br>', 'Size: MEDIUM WT: 3.0<br>'].join('\n'))

/** Every measured number at its window's state: [label, the window (floor), from launch (rounded)]. */
function measured(): [string, string | number | undefined, string | number | undefined][] {
  const g = scaleStatBlock(GAUNTLETS, at(1, 0))
  const r = scaleStatBlock(ROBE, at(5, 0))
  const t = scaleStatBlock(THELVORN, at(2, 3))
  return [
    ['Bloodsoaked AC (18.7)', g.ac, undefined],
    ['Bloodsoaked HP (143)', statOf(g, 'HP'), undefined],
    ['Bloodsoaked MANA (104.5)', statOf(g, 'MANA'), undefined],
    ['Bloodsoaked END (104.5)', statOf(g, 'END'), undefined],
    ['Bloodsoaked WT', g.weight, undefined],
    ['Pyrosilk AC (19.5)', r.ac, undefined],
    ['Pyrosilk STA (21)', statOf(r, 'STA'), undefined],
    ['Pyrosilk INT (19.5)', statOf(r, 'INT'), undefined],
    ['Pyrosilk DEX (9: +1 a tier)', statOf(r, 'DEX'), undefined],
    ['Pyrosilk CHA (18)', statOf(r, 'CHA'), undefined],
    ['Pyrosilk SV MAGIC (10: +1 a tier)', statOf(r, 'SV MAGIC'), undefined],
    ['Pyrosilk WT', r.weight, undefined],
    ['Thelvorn WIS (19.125)', statOf(t, 'WIS'), undefined],
    ['Thelvorn DMG', t.dmg, undefined],
    ['Thelvorn WT', t.weight, undefined],
    ['Thelvorn delay', t.atkDelay, undefined]
  ]
}

test('before launch every measured window reads as it did (the floor), up to the last second before the launch instant', () => {
  const want = [18, '+143', '+104', '+104', '3.2', 19, '+21', '+19', '+14', '+18', '+15', '1.1', '+19', 25, '2.3', 26]
  assert.deepEqual(measured().map(([, v]) => v), want, 'TEST_DAY')
  assert.deepEqual(on(DEC_7_LATE, () => measured().map(([, v]) => v)), want, '13:59:59 UTC Dec 8')
  assert.deepEqual(on(DEC_8_MIDNIGHT, () => measured().map(([, v]) => v)), want, 'local midnight Dec 8')
})

test('from launch a stat over ten rounds: each window that showed one point low gains it, the exact ones stay', () => {
  // floor -> round: 18.7 -> 19, 104.5 -> 105, 19.5 -> 20; 19.125 stays 19; whole numbers, +1-a-tier stats,
  // DMG (its own rule), weight and delay do not move.
  const want = [19, '+143', '+105', '+105', '3.2', 20, '+21', '+20', '+14', '+18', '+15', '1.1', '+19', 25, '2.3', 26]
  assert.deepEqual(on(LAUNCH, () => measured().map(([, v]) => v)), want, '14:00 UTC Dec 8')
  assert.deepEqual(on(DEC_9, () => measured().map(([, v]) => v)), want, 'Dec 9')
})

test('nothing but a primary stat over ten moves at launch: small stats, penalties, DMG, Backstab, weight', () => {
  const rules: [string, (b: number, s: ItemUpgradeState) => number | string][] = [
    ['primary <= 10 and penalties', (b, s) => (b <= 10 ? scalePrimary(b, s) : 0)],
    ['damage', scaleDamage],
    ['backstab', scaleBackstab],
    ['weight', (b, s) => scaleWeight(b / 10, s)]
  ]
  const states = [at(0), at(1), at(1, 1), at(2, 3), at(5), at(8, 43), at(9, 511), at(10)]
  for (const [name, rule] of rules) {
    const table = (): (number | string)[] => states.flatMap((s) => Array.from({ length: 160 }, (_, i) => rule(i - 40, s)))
    assert.deepEqual(on(DEC_9, table), on(DEC_7_LATE, table), name)
  }
})

test('before launch the rule over ten is the floor at every state; from launch the rounding, never more than one apart', () => {
  for (let full = 0; full <= 10; full++) {
    for (let fraction = 0; fraction < (full === 0 || full === 10 ? 1 : 2 ** full); fraction++) {
      const s = at(full, fraction)
      const e = full + fraction / 2 ** full
      for (let b = 11; b <= 300; b += 1) {
        const exact = b + (b * e) / 10
        assert.equal(on(DEC_7_LATE, () => scalePrimary(b, s)), Math.floor(exact), `${b} at ${full}/${fraction} before`)
        const after = on(DEC_9, () => scalePrimary(b, s))
        assert.ok(after - Math.floor(exact) === (exact - Math.floor(exact) >= 0.5 ? 1 : 0), `${b} at ${full}/${fraction} after`)
      }
    }
  }
})

test('from launch the round trip holds: every base over ten at every state scales up and works back to itself', () => {
  on(DEC_9, () => {
    for (const s of [at(1), at(1, 1), at(2, 3), at(3, 5), at(5), at(7, 100), at(9, 300), at(10)]) {
      let last = -Infinity
      for (let b = 11; b <= 400; b++) {
        const up = scalePrimary(b, s)
        assert.ok(up > last, `strictly rising at ${b}, ${s.full}/${s.fraction}: one base per number`)
        last = up
      }
    }
    for (const [b, full, fraction] of [[12, 1, 0], [13, 5, 0], [17, 1, 0], [95, 1, 0], [15, 2, 3], [130, 4, 7], [250, 9, 0]]) {
      const up = scalePrimary(b, at(full, fraction))
      assert.equal(delevel(`STR: +${up}<br>`, full, fraction).block, `STR: +${b}<br>`, `${b} -> +${up} at ${full}/${fraction} -> back`)
    }
  })
})

test('the measured windows as the fixed game should show them work back to their pages from launch', () => {
  on(DEC_9, () => {
    const g = delevel('AC: 19<br>\nHP: +143 MANA: +105 END: +105<br>\nSV VOID: +1<br>\nWT: 3.2<br>', 1, 0)
    assert.equal(g.block, 'AC: 17<br>\nHP: +130 MANA: +95 END: +95<br>\nWT: 3.5<br>')
    assert.deepEqual(g.oneLower, [], 'every one of them is .5 or more, or whole: a ceiling reads the same')
    const r = delevel('AC: 20<br>\nSTA: +21 INT: +20 DEX: +14 CHA: +18<br>', 5, 0)
    assert.equal(r.block, 'AC: 13<br>\nSTA: +14 INT: +13 DEX: +9 CHA: +12<br>')
    assert.equal(delevel('WIS: +19<br>\nDMG: 25<br>', 2, 3).block, 'WIS: +15<br>\nDMG: 20<br>')
  })
  // Before launch the old windows' numbers still work back (unchanged).
  assert.equal(delevel('AC: 18<br>\nHP: +143 MANA: +104 END: +104<br>', 1, 0).block, 'AC: 17<br>\nHP: +130 MANA: +95 END: +95<br>')
})

test('the other reading names the numbers it would take one lower, and only those', () => {
  on(DEC_9, () => {
    // 12 at +1 is 13.2: rounding 13, a ceiling 14. A window 14 works back to 13; the ceiling says 12.
    assert.equal(otherReading('STR', 12, at(1)), 14)
    assert.deepEqual(delevel('STR: +14<br>', 1, 0).oneLower, ['STR'])
    // 15 at +2 is 18 exactly: every reading agrees, so a window 19 is 16 at +0 and nothing else.
    assert.deepEqual(delevel('STR: +19<br>', 2, 0).oneLower, [])
    // DMG 20 at 2 3/4 is 25.5: the floor 25, rounding 26. A window 26 works back to 21; rounding says 20.
    assert.equal(otherReading('DMG', 20, at(2, 3)), 26)
    assert.deepEqual(delevel('DMG: 26<br>', 2, 3).oneLower, ['DMG'])
    assert.equal(otherReading('WT', 3, at(2)), undefined, 'weight and delay have no other reading')
    assert.equal(otherReading('STR', 9, at(2)), undefined, 'nor a stat of ten or less (+1 a tier)')
  })
})

const GAUNTLETS_WINDOW = ['Test Gauntlets +1', 'Magic', 'Tier 1 0/2', 'Class: ALL', 'Race: ALL', 'Strength: 14 Stamina: 17']

test('a +N window read before launch is as it was: no fix note, no one-lower list', () => {
  on(DEC_7_LATE, () => {
    const r = readItemWindow(GAUNTLETS_WINDOW)
    assert.equal(r.tier, 1)
    assert.ok(r.baseStatsblock?.includes('STR: +13  STA: +16<br>'), r.baseStatsblock)
    assert.equal(r.oneLower, undefined)
    assert.ok(!(r.checks ?? []).some((c) => c.startsWith('The Dec 8 patch')))
  })
})

test('a +N window read from launch is worked back with the rounded rule, and names what the other reading lowers', () => {
  on(DEC_9, () => {
    const r = readItemWindow(GAUNTLETS_WINDOW)
    // STA 17 at +1: 15 (16.5 rounds to 17); the floor would have said 16. STR 14: 13, or 12 by a ceiling.
    assert.ok(r.baseStatsblock?.includes('STR: +13  STA: +15<br>'), r.baseStatsblock)
    assert.deepEqual(r.oneLower, ['STR'])
    assert.equal(r.checks?.[1], windowFixNote(['STR']))
    const plain = readItemWindow(['Test Gauntlets', 'Magic', 'Class: ALL', 'Race: ALL', 'Strength: 12'])
    assert.equal(plain.oneLower, undefined, 'a +0 window is not touched')
  })
})

const read = (statsblock: string, extra: Partial<ItemWindowRead> = {}): ItemWindowRead => ({ statsblock, unread: [], ...extra })
const page = (statsBlock: string): WikiItemSide => ({ page: 'Test Item', statsBlock })

test('the compare forgives a one-point gap only on a number the other reading lowers', () => {
  const wiki = page('\nMagic<br>\nAC: 17<br>\nSTR: +12<br>\nSTA: +15<br>')
  const base = '\nMagic<br>\nAC: 18<br>\nSTR: +13<br>\nSTA: +16<br>'
  const window = '\nMagic<br>\nAC: 20<br>\nSTR: +14<br>\nSTA: +18<br>'
  // pre-Kunark (remove with the flag): no list, so every gap is a difference
  assert.deepEqual(itemWindowDiff(wiki, read(window, { tier: 1, baseStatsblock: base })).map((d) => d.field), ['STR', 'STA', 'AC'])
  // from launch: STR is on the list and one high, so it is not a difference; AC and STA are not on it
  assert.deepEqual(itemWindowDiff(wiki, read(window, { tier: 1, baseStatsblock: base, oneLower: ['STR'] })).map((d) => d.field), ['STA', 'AC'])
  // a bigger gap on a listed number still is
  const far = '\nMagic<br>\nAC: 17<br>\nSTR: +14<br>\nSTA: +15<br>'
  assert.deepEqual(
    itemWindowDiff(wiki, read(window, { tier: 1, baseStatsblock: far, oneLower: ['STR', 'AC'] })).map((d) => [d.field, d.game]),
    [['STR', '+14']]
  )
})
