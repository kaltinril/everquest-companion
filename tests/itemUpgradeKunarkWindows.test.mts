// ITEM UPGRADE WINDOWS READ AFTER THE RULERS OF KUNARK PATCH (2026-12-08): src/shared/itemUpgrade.ts against the
// owner's post-launch item windows (plans/2026-12-08-patch-check.md Q3). The patch fixed "upgraded stats showing
// one point low": a primary stat over ten and weapon DMG now take the fraction on the merge curve,
// log2(totalProgression), floored; a whole tier reads as before; a stated SV VOID is +1 a tier. The older
// fixtures (pre-patch windows and the slider port) are in itemUpgrade.test.mts.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { damageRatio, parseStatsBlock, wikiDefaultBackstab, type ItemStatBlock } from '../src/shared/itemStats'
import { setEraClock } from '../src/shared/eraScope'
import { scaleStatBlock, upgradeStatClass, type ItemUpgradeState } from '../src/shared/itemUpgrade'

const at = (full: number, fraction = 0): ItemUpgradeState => ({ full, fraction })
const statOf = (b: ItemStatBlock, key: string): string | undefined =>
  [...b.stats, ...b.saves].find((s) => s.key.toUpperCase() === key)?.value

// ---- read off the game AFTER THE KUNARK PATCH, 2026-12-08: the owner's four item windows ---------
// The patch fixed "upgraded stats showing one point low" (plans/2026-12-08-patch-check.md Q3). The base
// blocks are the committed pages' statsBlock, verbatim (items.json). What the windows settle: a whole tier
// still FLOORS (Seahorse SV Cold 45.5 reads 45; rounding and a ceiling say 46), and between tiers a stat over
// ten takes the MERGE CURVE, log2(totalProgression) (Bloodsoaked +8 at 79/256: HP 239 and AC 31 together,
// which no rounding of the straight line gives). Before launch the straight line stays.

const AFTER_PATCH = new Date('2026-12-09T12:00:00Z')
function afterPatch<T>(fn: () => T): T {
  setEraClock(() => new Date(AFTER_PATCH.getTime()))
  try {
    return fn()
  } finally {
    setEraClock(null)
  }
}

const BLOODSOAKED = parseStatsBlock('Lore Equipped, No Trade\n\nSlot: HANDS\n\nAC: 17\n\nHP: +130 Mana: +95 END: +95\n\nSize: SMALL WT: 3.5\n\nClass: WAR PAL SHD BER\n\nRace: ALL')
const SEAHORSE = parseStatsBlock('MAGIC ITEM LORE ITEM\n\nSlot: BACK\n\nAC: 8\n\nDEX: +6\n\nSV COLD: +35\n\nWT: 3.5 Size: LARGE\n\nClass: WAR PAL RNG SHD MNK BRD ROG\n\nRace: ALL')
const BLOODS_UNITY = parseStatsBlock(
  'Lore Equipped, No Trade\n\nSlot: PRIMARY\n\nSkill: 1H Slashing Atk Delay: 20\n\nDMG: 11\n\nDmg Bon: 10\n\n' +
    'STR: +15 STA: +15 AGI: +15 DEX: +15 WIS: +15 INT: +15 CHA: +15\n\n' +
    'SV MAGIC: +15 SV FIRE: +15 SV COLD: +15 SV DISEASE: +15 SV POISON: +15 SV VOID: +25\n\nSize: MEDIUM WT: 5.0\n\nClass: WAR PAL RNG SHD ROG\n\nRace: ALL'
)
const TORRID = parseStatsBlock(
  'Lore Equipped, No Trade, Quest, QuestReward\n\nSlot: PRIMARY\n\nSkill: 2H Slashing ATK Delay: 44\n\nDMG: 33 DMG Bonus: 20\n\n\n\n' +
    'STR: +16 INT: +5 WIS: +5 DEX: +5 CHA: -30 HP: +30 MANA: +30\n\n' +
    'SV Fire: +5 SV Disease: +5 SV Cold: +5 SV Magic: +5 SV Poison: +5\n\n' +
    "Effect: [[Oathbreaker's Curse]] (Combat Req Level 45)\n\nEffect: [[Unrighteous Bash (Worn)]]\n\n\n\nSize: LARGE WT: 0.1\n\n\n\nClass: PAL, SHD\n\nRace: ALL"
)

test('BLOODSOAKED GAUNTLETS +8 AT 79/256 AFTER THE PATCH: A STAT OVER TEN TAKES THE MERGE CURVE BETWEEN TIERS, FLOORED', () => {
  // AC 31, HP 239, Mana 174, End 174, SV Void 8, Weight 0.9.
  const s = afterPatch(() => scaleStatBlock(BLOODSOAKED, at(8, 79)))
  assert.equal(s.ac, 31)
  assert.deepEqual(['HP', 'MANA', 'END', 'SV VOID'].map((k) => statOf(s, k)), ['+239', '+174', '+174', '+8'])
  assert.equal(s.weight, '0.9')
  // Before the patch the straight line (effective 8.309) read HP 238, Mana and End 173: the "one point low".
  const old = scaleStatBlock(BLOODSOAKED, at(8, 79))
  assert.equal(old.ac, 31)
  assert.deepEqual(['HP', 'MANA', 'END'].map((k) => statOf(old, k)), ['+238', '+173', '+173'])
})

test('SEAHORSE SCALE CLOAK +3 AT 0/8 AFTER THE PATCH: A WHOLE TIER STILL FLOORS (35 -> 45.5 READS 45)', () => {
  // AC 11, Dexterity 9, SV Cold 45, SV Void 3, Weight 2.6.
  for (const s of [afterPatch(() => scaleStatBlock(SEAHORSE, at(3))), scaleStatBlock(SEAHORSE, at(3))]) {
    assert.equal(s.ac, 11)
    assert.deepEqual(['DEX', 'SV COLD', 'SV VOID'].map((k) => statOf(s, k)), ['+9', '+45', '+3'])
    assert.equal(s.weight, '2.6')
  }
})

test("BLOOD'S UNITY +10 AFTER THE PATCH: DMG, DMG BON, RATIO, ACCURACY AND EVERY 15 AS THE RULES GIVE THEM", () => {
  // Accuracy +25%, Base Dmg 22, Delay 20, Dmg Bon 10, Ratio 1.1, every attribute and save 30, Weight 0.5.
  // SV Void 40: +1 a tier from the game's base 30 (the next test); the page's +25 is a wiki gap and reads 35.
  const s = afterPatch(() => scaleStatBlock(BLOODS_UNITY, at(10)))
  assert.equal(statOf(s, 'SV VOID'), '+35', "the page's 25, +10: the page is five short of the game's 30")
  assert.equal(s.dmg, 22)
  assert.equal(s.dmgBonus, 10)
  assert.equal(s.atkDelay, 20)
  assert.equal(damageRatio(s.dmg!, s.atkDelay!), 1.1)
  assert.deepEqual(s.stats.find((st) => st.key === 'Accuracy'), { key: 'Accuracy', value: '+25%' })
  for (const k of ['STR', 'STA', 'INT', 'WIS', 'AGI', 'DEX', 'CHA', 'SV MAGIC', 'SV FIRE', 'SV COLD', 'SV DISEASE', 'SV POISON']) assert.equal(statOf(s, k), '+30', k)
  assert.equal(s.weight, '0.5')
})

test('TORRID CORRUPTOR (+0, A QUEST REWARD): THE PAGE MATCHES THE WINDOW BUT FOR DMG BON', () => {
  // HP 30, Mana 30, Base Dmg 33, Delay 44, Ratio 0.75, STR 16, INT/WIS/DEX 5, CHA -30, five saves 5, Weight 0.1.
  // The window reads Dmg Bon 30 where the page states 20: a page fact, not upgrade math, left to the wiki.
  const s = afterPatch(() => scaleStatBlock(TORRID, at(0)))
  assert.equal(s.dmg, 33)
  assert.equal(s.atkDelay, 44)
  assert.equal(damageRatio(s.dmg!, s.atkDelay!), 0.75)
  assert.deepEqual(['HP', 'MANA', 'STR', 'INT', 'WIS', 'DEX', 'CHA'].map((k) => statOf(s, k)), ['+30', '+30', '+16', '+5', '+5', '+5', '-30'])
  assert.deepEqual(['SV MAGIC', 'SV FIRE', 'SV COLD', 'SV DISEASE', 'SV POISON'].map((k) => statOf(s, k)), ['+5', '+5', '+5', '+5', '+5'])
  assert.equal(s.weight, '0.1')
  assert.equal(s.dmgBonus, 20)
})

// ---- the owner's answers, 2026-12-08 (after the patch): Blood's Unity at +0 and +5, Bloodmoon +8 ----------
// Blood's Unity at +0 reads SV Void 30 (its page says 25: a wiki gap), so its block here carries the game's 30.

const BLOODS_UNITY_GAME = parseStatsBlock(
  'Lore Equipped, No Trade\n\nSlot: PRIMARY\n\nSkill: 1H Slashing Atk Delay: 20\n\nDMG: 11\n\nDmg Bon: 10\n\n' +
    'STR: +15 STA: +15 AGI: +15 DEX: +15 WIS: +15 INT: +15 CHA: +15\n\n' +
    'SV MAGIC: +15 SV FIRE: +15 SV COLD: +15 SV DISEASE: +15 SV POISON: +15 SV VOID: +30\n\nSize: MEDIUM WT: 5.0\n\nClass: WAR PAL RNG SHD ROG\n\nRace: ALL'
)
const SEVEN = ['STR', 'STA', 'INT', 'WIS', 'AGI', 'DEX', 'CHA', 'SV MAGIC', 'SV FIRE', 'SV COLD', 'SV DISEASE', 'SV POISON']

test("A STATED SV VOID IS +1 A TIER FROM KUNARK: BLOOD'S UNITY 30 AT +0, 35 AT +5 (13/32), 40 AT +10", () => {
  assert.equal(afterPatch(() => upgradeStatClass('SV VOID')), 'flat')
  const voidAt = (s: ItemUpgradeState): string | undefined => afterPatch(() => statOf(scaleStatBlock(BLOODS_UNITY_GAME, s), 'SV VOID'))
  assert.deepEqual([voidAt(at(0)), voidAt(at(5, 13)), voidAt(at(10))], ['+30', '+35', '+40'])
  // Before launch it stays a primary stat (no window before the patch measured one): 46 and 60.
  assert.equal(upgradeStatClass('SV VOID'), 'primary')
  assert.deepEqual([at(5, 13), at(10)].map((s) => statOf(scaleStatBlock(BLOODS_UNITY_GAME, s), 'SV VOID')), ['+46', '+60'])
})

test("BLOOD'S UNITY +0 AND +5 AT 13/32 AFTER THE PATCH: EVERY NUMBER", () => {
  // +0: Base Dmg 11, Delay 20, Dmg Bon 10, Ratio 0.55, every 15, Void 30, Weight 5.0, no Accuracy line.
  const zero = afterPatch(() => scaleStatBlock(BLOODS_UNITY_GAME, at(0)))
  assert.equal(zero.dmg, 11)
  assert.equal(damageRatio(zero.dmg!, zero.atkDelay!), 0.55)
  for (const k of SEVEN) assert.equal(statOf(zero, k), '+15', k)
  assert.equal(zero.stats.some((st) => st.key === 'Accuracy'), false)
  assert.equal(zero.weight, '5.0')
  // +5 at 13/32: Base Dmg 17, Ratio 0.85, Accuracy +13.7%, Dmg Bon 10, every 23, Void 35, Weight 2.6.
  // DMG 11 on the merge curve: 11 * log2(45) / 10 = 6.04, floored 17 (the straight line's floor said 16).
  const five = afterPatch(() => scaleStatBlock(BLOODS_UNITY_GAME, at(5, 13)))
  assert.equal(five.dmg, 17)
  assert.equal(damageRatio(five.dmg!, five.atkDelay!), 0.85)
  assert.equal(scaleStatBlock(BLOODS_UNITY_GAME, at(5, 13)).dmg, 16, 'before launch: the line')
  assert.deepEqual(five.stats.find((st) => st.key === 'Accuracy'), { key: 'Accuracy', value: '+13.7%' })
  assert.equal(five.dmgBonus, 10)
  for (const k of SEVEN) assert.equal(statOf(five, k), '+23', k)
  assert.equal(five.weight, '2.6')
})

test('BLOODMOON +8 AT 7/256 AFTER THE PATCH: DMG 32, STR 18, ACCURACY 20%, WEIGHT 0.9, NO VOID (ONE TRIGGER STAT)', () => {
  // Page: DMG 18, Atk Delay 28, STR +10, WT 3.0. The window's Dmg Bon 13 is not on the page (a wiki gap).
  const bloodmoon = parseStatsBlock('Lore Equipped, No Trade, Placeable\n\nSlot: PRIMARY\n\nSkill: 1H Slashing Atk Delay: 28\n\nDMG: 18\n\nSTR: +10\n\nSize: MEDIUM WT: 3.0\n\nClass: SHD\n\nRace: ALL')
  const s = afterPatch(() => scaleStatBlock(bloodmoon, at(8, 7)))
  assert.equal(s.dmg, 32)
  assert.equal(s.atkDelay, 28)
  assert.equal(statOf(s, 'STR'), '+18')
  assert.deepEqual(s.stats.find((st) => st.key === 'Accuracy'), { key: 'Accuracy', value: '+20%' })
  assert.equal(s.weight, '0.9')
  assert.equal(statOf(s, 'SV VOID'), undefined)
})

// ---- the owner's third windows, 2026-12-08 (after the patch): weapon DMG between tiers, Backstab, base data -------
// Base blocks are the committed pages' statsBlock, verbatim (items.json). DMG takes the primary stats' fix: the
// floor on the merge curve (Dagas rules out rounding, the arrows and Blood's Unity the straight line).

test('MITHRIL CHAMPION ARROWS +4 AT 0/16 AND 8/16 AFTER THE PATCH: DMG 15 THEN 16, FIRE DMG 3, RANGE 190', () => {
  const arrows = parseStatsBlock('Attunable\n\nSlot: AMMO\n\nSkill: Archery\n\nDMG: 11 Fire DMG: 3\n\nRange: 150\n\nSize: SMALL WT: 0.1\n\nClass: WAR PAL RNG SHD\n\nRace: ALL')
  const whole = afterPatch(() => scaleStatBlock(arrows, at(4)))
  const part = afterPatch(() => scaleStatBlock(arrows, at(4, 8)))
  // 11 * 4 / 10 = 4.4 -> 15; 11 * log2(24) / 10 = 5.04 -> 16 (the line's 4.95 said 15).
  assert.deepEqual([whole.dmg, part.dmg], [15, 16])
  for (const s of [whole, part]) {
    assert.equal(statOf(s, 'FIRE DMG'), '3')
    assert.equal(s.range, '190')
    assert.equal(s.weight, '0.1')
    assert.equal(s.stats.some((st) => st.key === 'Accuracy'), false, 'ammo gains none')
  }
})

test('DAGAS +6 AT 2/64 AFTER THE PATCH: DMG 17 IS THE FLOOR (ROUNDING SAYS 18), AC 32, HP 160, ACCURACY 15.1%', () => {
  // AC 32, HP 160, Accuracy +15.1%, Base Dmg 17, Delay 21, Ratio 0.81, STR 9, AGI 8, SV Void 6, Weight 1.2.
  // The window's Dmg Bon 10 is not on the page (a wiki gap).
  const dagas = parseStatsBlock('Lore Equipped, No Trade\n\nSlot: PRIMARY SECONDARY\n\nSkill: 1H Slashing Atk Delay: 21\n\nDMG: 11 AC: 20\n\nSTR: +3 AGI: +2 HP: +100\n\nWT: 2.5 Size: MEDIUM\n\nClass: WAR\n\nRace: ALL')
  const s = afterPatch(() => scaleStatBlock(dagas, at(6, 2)))
  assert.equal(s.dmg, 17, '11 * log2(66) / 10 = 6.65')
  assert.equal(damageRatio(s.dmg!, s.atkDelay!).toFixed(2), '0.81')
  assert.equal(s.ac, 32)
  assert.deepEqual(['HP', 'STR', 'AGI', 'SV VOID', 'Accuracy'].map((k) => statOf(s, k.toUpperCase())), ['+160', '+9', '+8', '+6', '+15.1%'])
  assert.equal(s.weight, '1.2')
})

test('THORNSTINGER +5 AT 4/32 AFTER THE PATCH: BACKSTAB 15 FROM THE ROGUE DEFAULT 12, DMG 18, HP 75, SMALL STATS +5', () => {
  // HP 75, Accuracy +12.9%, Base Dmg 18, Backstab Dmg 15, Delay 19, Ratio 0.947, STR/AGI/DEX 10, SV Void 5, Weight 1.1.
  // Its page states no Backstab; a rogue piercer's defaults to its DMG (`wikiDefaultBackstab`), 12, which fits.
  // The window's Dmg Bon 9 is not on the page (a wiki gap).
  const thorn = wikiDefaultBackstab(
    parseStatsBlock("MAGIC ITEM LORE ITEM NO DROP\n\nSlot: PRIMARY SECONDARY\n\nSkill: Piercing Atk Delay: 19\n\nDMG: 12 \n\nSTR: +5 DEX: +5 AGI: +5 HP: +50\n\nEffect: [[Rampage]] (Combat, Casting Time: Instant) at Level 45\n\nWT: 2.0 Size: SMALL\n\nClass: ROG\n\nRace: ALL")
  )
  const s = afterPatch(() => scaleStatBlock(thorn, at(5, 4)))
  assert.equal(s.dmg, 18)
  assert.equal(s.backstab, 15)
  assert.equal(Number(damageRatio(s.dmg!, s.atkDelay!).toFixed(3)), 0.947)
  assert.deepEqual(['HP', 'STR', 'AGI', 'DEX', 'SV VOID', 'ACCURACY'].map((k) => statOf(s, k)), ['+75', '+10', '+10', '+10', '+5', '+12.9%'])
  assert.equal(s.weight, '1.1')
})

test('FANGOL (+0): THE PAGE MATCHES THE WINDOW BUT FOR DMG BON 25, WHICH IT LACKS', () => {
  // Base Dmg 29, Delay 35, Ratio 0.829, STR 3, STA 10, DEX 10, SV Poison 5, Weight 8.0, GIANT.
  const fangol = parseStatsBlock("MAGIC ITEM LORE ITEM NO DROP\n\nSlot: PRIMARY\n\nSkill: 2H Slashing Atk Delay: 35\n\nDMG: 29 \n\nSTR: +3 DEX: +10 STA: +10\n\nSV POISON: +5\n\nEffect: [[Fangol's Breath]] (Combat, Casting Time: Instant) at Level 50\n\nWT: 8.0 Size: GIANT\n\nClass: WAR\n\nRace: ALL")
  const s = afterPatch(() => scaleStatBlock(fangol, at(0)))
  assert.deepEqual([s.dmg, s.atkDelay, Number(damageRatio(s.dmg!, s.atkDelay!).toFixed(3))], [29, 35, 0.829])
  assert.deepEqual(['STR', 'STA', 'DEX', 'SV POISON'].map((k) => statOf(s, k)), ['+3', '+10', '+10', '+5'])
  assert.equal(s.weight, '8.0')
  assert.equal(s.dmgBonus, undefined)
})

// ---- the owner's fourth windows, 2026-12-08: the first +11, and a penalty item between tiers ----------------

test('FUNGUS COVERED SCALE TUNIC +2 (NO TIER BAR SHOWN): ONLY 3/4 FITS, AND THE PENALTIES SHRINK BY THE TIER', () => {
  // AC 26, STR 4, INT 4, AGI -8, DEX -8, SV Void 2, HP Regen 32, Weight 1.5. HP Regen is not on the page (its
  // base would be 30, +1 a tier), nor BST in the class list: wiki gaps.
  const tunic = parseStatsBlock('LORE ITEM\n\nSlot: CHEST\n\nAC: 21\n\nSTR: +2 DEX: -10 INT: +2 AGI: -10\n\nEffect: [[Fungal Regrowth]] (Worn) \n\nWT: 2.0 Size: SMALL\n\nClass: WAR CLR PAL RNG SHD DRU MNK BRD ROG SHM\n\nRace: ALL')
  const fits = [0, 1, 2, 3].filter((x) => {
    const s = afterPatch(() => scaleStatBlock(tunic, at(2, x)))
    return s.ac === 26 && s.weight === '1.5'
  })
  assert.deepEqual(fits, [3], 'AC 26 needs 2/4 or more, Weight 1.5 needs 3/4')
  const s = afterPatch(() => scaleStatBlock(tunic, at(2, 3)))
  assert.deepEqual(['STR', 'INT', 'AGI', 'DEX', 'SV VOID'].map((k) => statOf(s, k)), ['+4', '+4', '-8', '-8', '+2'])
})

test('THORNSTINGER +11, THE FIRST +11 WINDOW: RECORDED, NOT BUILT (ONE AMPLIFIED ITEM CANNOT SAY WHICH RULE)', () => {
  // The window (no tier bar): HP 115, Accuracy +27.5%, Base Dmg 27, Backstab 20, Delay 19, Ratio 1.421, STR/AGI/DEX
  // 16 (each with a yellow +1, the amplification's heroic stat), SV Void 13, Weight 0.1. Its Amplification
  // Exaltation is Thornstinger itself. Base (page, rogue Backstab default): DMG 12, Backstab 12, HP 50, STR/AGI/DEX 5.
  // Candidates (plans/2026-12-08-patch-check.md Q3):
  //   tier 11 on the +10 rules: STR 16, Accuracy 27.5, Weight 0.1 fit; HP 105, DMG 25, Backstab 18, Void 11 miss.
  //   +11 worth 13 levels to a percentage stat: HP 115, DMG 27, Void 13 fit; Backstab 19, STR 18, Accuracy 32.5 miss.
  //   No one level fits HP (13 to 13.2) and Backstab (13.33 to 15) together, so something item-specific adds
  //   (the amplification), and one window cannot part the +11 from it. Until then +11 reads +10's numbers:
  const thorn = wikiDefaultBackstab(
    parseStatsBlock("MAGIC ITEM LORE ITEM NO DROP\n\nSlot: PRIMARY SECONDARY\n\nSkill: Piercing Atk Delay: 19\n\nDMG: 12 \n\nSTR: +5 DEX: +5 AGI: +5 HP: +50\n\nEffect: [[Rampage]] (Combat, Casting Time: Instant) at Level 45\n\nWT: 2.0 Size: SMALL\n\nClass: ROG\n\nRace: ALL")
  )
  const s = afterPatch(() => scaleStatBlock(thorn, at(11)))
  assert.deepEqual(s, afterPatch(() => scaleStatBlock(thorn, at(10))), '+11 holds at +10 (ITEM_STATS_KNOWN_MAX_TIER)')
  const window: [string, string | number | undefined, string | number][] = [
    ['DMG', s.dmg, 27], ['Backstab', s.backstab, 20], ['HP', statOf(s, 'HP'), '+115'], ['STR', statOf(s, 'STR'), '+16'],
    ['SV VOID', statOf(s, 'SV VOID'), '+13'], ['Accuracy', statOf(s, 'ACCURACY'), '+27.5%'], ['WT', s.weight, '0.1']
  ]
  // Every number the window shows differs from what the app shows at +11 today.
  assert.deepEqual(window.filter(([, app, game]) => app === game).map(([k]) => k), [])
  assert.deepEqual([s.dmg, s.backstab, statOf(s, 'HP'), statOf(s, 'SV VOID')], [24, 18, '+100', '+10'])
})
