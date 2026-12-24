// THE DONOR (itemUpgrade.ts "+11" header; MEASURED.md "Amplification takes the DONOR's numbers, and narrows the classes"):
// a player's 16 windows relayed by the owner on 2026-12-22, screenshots in
// docs/community/screenshots/2026-12-22-amplification-donors/. The exaltation in a +11's Amplification slot can be
// ANOTHER item's, and what it adds is the DONOR's: DMG 10% x (donor's +10 DMG / donor delay) x host delay, rounded with
// an exact .5 down; AC, HP, Mana, End, attributes and resists floor(20% of the donor's +0 value), even where the host
// has none; SV Void +2; the classes narrow to those both list; the donor's click comes along.
//
// The pages: Arydryidriyorn, Windstriker, Wind Saber and Hammer of Exoneration are the committed pages' statsBlock,
// verbatim (items.json), and their +11 windows read off them exactly. The GNOLL SLAYER's page is out of date (DMG 6,
// Delay 28, no resist, no click), so its block is the one its windows state: +10 DMG 30 and +11 31 on Delay 40 (page
// DMG 15), SV Disease 52 at +11 (page 25), and the Companion Spirit click its exaltation brings. The HAMMER's
// un-amplified +11 DMG 8 is INFERRED (no empty window; its page's 4 reads 8 at +11, and its self-amplified 9 fits),
// and its windows list BST BER beside its page's WAR SHD MNK SHM NEC (the narrowing reads WAR SHD either way).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseStatsBlock, type ItemStat, type ItemStatBlock } from '../src/shared/itemStats'
import { amplificationText, amplifiedDamage, amplifiedParts, amplifiedShare, donorClassFit, narrowedClassesMark, normalizeUpgradeState, scaleStatBlock, upgradeStateForTier, withAmplification, type ItemUpgradeState } from '../src/shared/itemUpgrade'
import { donorRowFor, scaleGearRow, scaleGearVector } from '../src/shared/planner/gearScale'
import type { GearRow } from '../src/shared/planner/gear'

const EMPTY: ItemUpgradeState = { full: 11, fraction: 0 }
const AMP: ItemUpgradeState = { full: 11, fraction: 0, amplified: true }

const GNOLL_SLAYER: ItemStatBlock = {
  ...parseStatsBlock('Lore Equipped, No Trade\n\nSlot: PRIMARY SECONDARY\n\nSkill: 1H Slashing Atk Delay: 40\n\nDMG: 15\n\nSV DISEASE: +25\n\nWT: 5.0 Size: MEDIUM\n\nClass: WAR PAL RNG SHD BRD ROG\n\nRace: ALL\n\nBane Dmg: Gnoll 5'),
  effects: [{ kind: 'click', name: 'Companion Spirit' }]
}
const ARYDRYIDRIYORN = parseStatsBlock(
  "Lore Equipped, No Trade, Placeable\n\nSlot: PRIMARY SECONDARY\n\nSkill: 1H Slashing Atk Delay: 21\n\nDMG: 12\n\nSTR: +8 WIS: +8 HP: +50\n\nEffect: [[Shield of Brambles|<span class='itemeff'>Shield of Brambles</span>]] (Combat) at Level 45\n\nSize: MEDIUM WT: 1.0\n\nClass: RNG\n\nRace: ALL"
)
const WINDSTRIKER = parseStatsBlock(
  "Lore Equipped, No Trade, Placeable\n\nSlot: RANGE\n\nSkill: Archery Atk Delay: 60\n\nDMG: 45\n\nRange: 200\n\nSTR: +5 AGI: +5 DEX: +5 HP: +50\n\nEffect: [[Whirlwind|<span class='itemeff'>Whirlwind</span>]] (Combat) at Level 50\n\nSize: MEDIUM WT: 4.0\n\nClass: RNG\n\nRace: ALL"
)
const WIND_SABER = parseStatsBlock('MAGIC ITEM, Lore Equipped, No Trade \n\nSlot: RANGE\n\nSkill: Archery Atk Delay: 22\n\nDMG: 13\n\nDEX: +5 WIS: +5 AGI: +5\n\nSV COLD: +10\n\nWT: 4.0 Range: 150 Size: MEDIUM\n\nClass: RNG\n\nRace: ALL')
const HAMMER = parseStatsBlock('MAGIC ITEM, Lore Equipped, No Trade\n\nSlot: PRIMARY\n\nSkill: 2H Blunt Atk Delay: 60\n\nDMG: 4 \n\nEffect: [[Bone Shatter]] (Combat, Casting Time: Instant)\n\nWT: 25.0 Size: LARGE\n\nClass: WAR SHD MNK SHM NEC\n\nRace: ALL')

const line = (b: ItemStatBlock, key: string): ItemStat | undefined => [...b.stats, ...b.saves].find((s) => s.key.toUpperCase() === key)
const drawn = (b: ItemStatBlock, key: string): string | undefined => {
  const s = line(b, key)
  if (s === undefined) return undefined
  const p = amplifiedParts(s)
  return p.apart === undefined ? p.value : `${p.value} ${p.apart}`
}
const clicks = (b: ItemStatBlock): string[] => b.effects.filter((e) => e.kind === 'click').map((e) => e.name)
/** Host with donor's exaltation, as the window draws it. */
const amp = (host: ItemStatBlock, donor: ItemStatBlock): ItemStatBlock => scaleStatBlock(host, AMP, donor)

test('THE FOUR EMPTY +11 WINDOWS (and the Hammer\'s INFERRED 8): each reads its page at level 11', () => {
  const gnoll = scaleStatBlock(GNOLL_SLAYER, EMPTY)
  assert.deepEqual([gnoll.dmg, gnoll.atkDelay, drawn(gnoll, 'SV DISEASE'), drawn(gnoll, 'SV VOID')], [31, 40, '+52', undefined])
  const ary = scaleStatBlock(ARYDRYIDRIYORN, EMPTY)
  assert.deepEqual([ary.dmg, ary.atkDelay, drawn(ary, 'HP'), drawn(ary, 'STR'), drawn(ary, 'WIS'), drawn(ary, 'SV VOID')], [25, 21, '+105', '+19', '+19', '+11'])
  const ws = scaleStatBlock(WINDSTRIKER, EMPTY)
  assert.deepEqual([ws.dmg, drawn(ws, 'HP'), drawn(ws, 'STR'), drawn(ws, 'AGI'), drawn(ws, 'DEX')], [94, '+105', '+16', '+16', '+16'])
  const saber = scaleStatBlock(WIND_SABER, EMPTY)
  assert.deepEqual([saber.dmg, drawn(saber, 'WIS'), drawn(saber, 'AGI'), drawn(saber, 'DEX'), drawn(saber, 'SV COLD'), drawn(saber, 'SV VOID')], [27, '+16', '+16', '+16', '+21', '+11'])
  // INFERRED: no empty window of the Hammer; its page's DMG 4 reads 8 at +11, and its self-amplified 9 stands on it.
  assert.equal(scaleStatBlock(HAMMER, EMPTY).dmg, 8)
})

test('GNOLL SLAYER + ITSELF: DMG 34 (+3), SV DISEASE 57, VOID 2, COMPANION SPIRIT LISTED TWICE', () => {
  const b = amp(GNOLL_SLAYER, GNOLL_SLAYER)
  assert.deepEqual([b.dmg, drawn(b, 'SV DISEASE'), drawn(b, 'SV VOID')], [34, '+57', '+2'])
  assert.deepEqual(clicks(b), ['Companion Spirit', 'Companion Spirit'])
  assert.deepEqual(scaleStatBlock(GNOLL_SLAYER, AMP), b, 'no donor named is its own exaltation')
})

test('GNOLL SLAYER + ARYDRYIDRIYORN: DMG 36 (+5; 4.57 rounds up), HP 10, STR/WIS "0 +1", VOID 2, CLASS RNG', () => {
  const b = amp(GNOLL_SLAYER, ARYDRYIDRIYORN)
  assert.deepEqual([b.dmg, drawn(b, 'HP'), drawn(b, 'STR'), drawn(b, 'WIS'), drawn(b, 'SV DISEASE'), drawn(b, 'SV VOID')], [36, '+10', '0 +1', '0 +1', '+52', '+2'])
  assert.deepEqual(b.classes, ['RNG'])
  assert.deepEqual(clicks(b), ['Companion Spirit'], 'Arydryidriyorn has no click; its proc does not come (only the Proc slot gives one)')
  assert.equal(b.effects.some((e) => e.name === 'Shield of Brambles'), false)
})

test('ARYDRYIDRIYORN + ITSELF: DMG 27 (+2; 2.4), HP 115, STR/WIS "19 +1", VOID 13', () => {
  const b = amp(ARYDRYIDRIYORN, ARYDRYIDRIYORN)
  assert.deepEqual([b.dmg, drawn(b, 'HP'), drawn(b, 'STR'), drawn(b, 'WIS'), drawn(b, 'SV VOID')], [27, '+115', '+19 +1', '+19 +1', '+13'])
})

test('ARYDRYIDRIYORN + GNOLL SLAYER: DMG 27 (+2; 1.575), SV DISEASE 5, VOID 13, GAINS COMPANION SPIRIT, CLASS RNG', () => {
  const b = amp(ARYDRYIDRIYORN, GNOLL_SLAYER)
  assert.deepEqual([b.dmg, drawn(b, 'HP'), drawn(b, 'STR'), drawn(b, 'SV DISEASE'), drawn(b, 'SV VOID')], [27, '+105', '+19', '+5', '+13'])
  assert.deepEqual(clicks(b), ['Companion Spirit'])
  assert.deepEqual(b.classes, ['RNG'])
})

test('GNOLL SLAYER + HAMMER OF EXONERATION: DMG 32 (+1; 0.53), CLASS WAR SHD', () => {
  const b = amp(GNOLL_SLAYER, HAMMER)
  assert.deepEqual([b.dmg, drawn(b, 'SV DISEASE'), drawn(b, 'SV VOID')], [32, '+52', '+2'])
  assert.deepEqual(b.classes, ['WAR', 'SHD'])
})

test('HAMMER OF EXONERATION + GNOLL SLAYER: DMG 12 (+4; EXACTLY 4.5 GOES DOWN), SV DISEASE 5, CLASS WAR SHD', () => {
  const b = amp(HAMMER, GNOLL_SLAYER)
  assert.deepEqual([b.dmg, drawn(b, 'SV DISEASE'), drawn(b, 'SV VOID')], [12, '+5', '+2'])
  assert.deepEqual(b.classes, ['WAR', 'SHD'])
  // The donor's +10 DMG (30), not its +11 (31 would be 4.65 -> 5, DMG 13). In integers, so 4.5 is exact.
  assert.equal(amplifiedDamage(15, { donor: 40, host: 60 }), 4)
  assert.equal(amplifiedDamage(15, { donor: 40, host: 61 }), 5, 'a hair over the half rounds up')
})

test('HAMMER OF EXONERATION + ITSELF: DMG 9 (+1; 0.8)', () => {
  assert.equal(amp(HAMMER, HAMMER).dmg, 9)
})

test('WINDSTRIKER + WIND SABER: DMG 101 (+7; 7.09), WIS "0 +1", AGI/DEX "+1", SV COLD 2, VOID 13, HP UNCHANGED', () => {
  const b = amp(WINDSTRIKER, WIND_SABER)
  assert.deepEqual(
    [b.dmg, drawn(b, 'HP'), drawn(b, 'STR'), drawn(b, 'WIS'), drawn(b, 'AGI'), drawn(b, 'DEX'), drawn(b, 'SV COLD'), drawn(b, 'SV VOID')],
    [101, '+105', '+16', '0 +1', '+16 +1', '+16 +1', '+2', '+13']
  )
})

test('WINDSTRIKER + ITSELF: DMG 103 (+9), HP 115, "16 +1" EACH (as 2026-12-10)', () => {
  const b = amp(WINDSTRIKER, WINDSTRIKER)
  assert.deepEqual([b.dmg, drawn(b, 'HP'), drawn(b, 'STR'), drawn(b, 'AGI'), drawn(b, 'DEX'), drawn(b, 'SV VOID')], [103, '+115', '+16 +1', '+16 +1', '+16 +1', '+13'])
})

test('WIND SABER + ITSELF: DMG 30 (+3; 2.6 ROUNDS, where the old floor of 20% of +0 read 29), "+1" EACH, COLD 23, VOID 13', () => {
  const b = amp(WIND_SABER, WIND_SABER)
  assert.deepEqual([b.dmg, drawn(b, 'WIS'), drawn(b, 'AGI'), drawn(b, 'DEX'), drawn(b, 'SV COLD'), drawn(b, 'SV VOID')], [30, '+16 +1', '+16 +1', '+16 +1', '+23', '+13'])
})

test('WIND SABER + WINDSTRIKER: DMG 30 (+3; 3.3), HP 10, STR "0 +1", AGI/DEX "+1", WIS AND COLD UNCHANGED', () => {
  const b = amp(WIND_SABER, WINDSTRIKER)
  assert.deepEqual(
    [b.dmg, drawn(b, 'HP'), drawn(b, 'STR'), drawn(b, 'WIS'), drawn(b, 'AGI'), drawn(b, 'DEX'), drawn(b, 'SV COLD'), drawn(b, 'SV VOID')],
    [30, '+10', '0 +1', '+16', '+16 +1', '+16 +1', '+21', '+13']
  )
})

test('THE SHARE IS THE DONOR\'S +0 VALUE: floor(20%), sign kept on a growing penalty; Backstab 20% of +0; Haste 10% of +11', () => {
  assert.deepEqual(['HP', 'STR', 'SV DISEASE', 'SV COLD'].map((k) => amplifiedShare(k, k === 'HP' ? 50 : k === 'SV DISEASE' ? 25 : k === 'SV COLD' ? 10 : 8, AMP)), [10, 1, 5, 2])
  assert.equal(amplifiedShare('MANA', -500, AMP, true), -100, "the Rod's Mana: 20% of its +0 -500 (10% of its +11 -1050 would say -105)")
  assert.equal(amplifiedShare('MANA', -500, AMP), 0, 'a shrinking penalty adds nothing')
  assert.deepEqual([1, 4, 5, 9, 10].map((n) => amplifiedShare('STR', n, AMP)), [0, 0, 1, 1, 2], "a stat of 1 to 4 adds nothing (Ton Po's Shoulder Wraps, 2026-12-24)")
  assert.equal(amplifiedShare('BACKSTAB', 12, AMP), 2, "Thornstinger's window: 20% of +0 (10% of its +10 18 would say 1)")
  assert.equal(amplifiedShare('HASTE', 41, AMP), 5)
  for (const k of ['ACCURACY', 'RANGE', 'BANE DMG', 'DELAY', 'DMG BON', 'SV VOID', 'HP REGEN']) assert.equal(amplifiedShare(k, 40, AMP), 0, k)
  assert.equal(amplifiedShare('HP', 50, EMPTY), 0, 'the empty slot adds nothing')
})

test('THE CLASSES NARROW TO THOSE BOTH LIST, EITHER WAY ROUND; ALL IS THE OTHER\'S LIST (planner/rules.ts socketedClasses)', () => {
  const left = (host: string[], donor: string[]): string[] => donorClassFit(host, donor, []).left
  assert.deepEqual(left(['WAR', 'PAL', 'RNG', 'SHD', 'BRD', 'ROG'], ['RNG']), ['RNG'])
  assert.deepEqual(left(['WAR', 'SHD', 'MNK', 'SHM', 'NEC', 'BST', 'BER'], ['WAR', 'PAL', 'RNG', 'SHD', 'BRD', 'ROG']), ['WAR', 'SHD'])
  assert.deepEqual(left(['ALL'], ['RNG']), ['RNG'])
  assert.deepEqual(left(['MNK'], ['ALL']), ['MNK'])
  assert.deepEqual(left(['MNK'], ['RNG']), ['NONE'])
  // The shared rule reads ALL except as its complement (the old copy read any list holding ALL as every class).
  assert.deepEqual(left(['ALL', 'EXCEPT', 'NEC', 'WIZ', 'MAG', 'ENC'], ['NEC', 'RNG']), ['RNG'])
  assert.deepEqual(left(['ALL'], ['ALL']), ['ALL'], 'nothing taken: the host keeps its own words')
  // A donor whose classes arrive normalized (a gear row's sixteen) narrows an ALL host by nothing.
  assert.equal(donorClassFit(['ALL'], ['WAR', 'CLR', 'PAL', 'RNG', 'SHD', 'DRU', 'MNK', 'BRD', 'ROG', 'SHM', 'NEC', 'WIZ', 'MAG', 'ENC', 'BST', 'BER'], []).fit, 'clean')
  const caster = donorClassFit(['ALL'], ['ALL', 'EXCEPT', 'NEC', 'WIZ', 'MAG', 'ENC'], [])
  assert.deepEqual([caster.fit, caster.removed], ['narrows', ['ENC', 'MAG', 'NEC', 'WIZ']], 'an ALL host names the shorter list: what is taken')
})

// The Donor picker and the item window mark a donor that narrows the host's classes (owner, 2026-12-22: "items you
// can't donate into are obvious in some way"): clean, narrows (what it leaves), or none (no class of yours, or none).
test('A DONOR THAT NARROWS THE CLASSES, OR LEAVES NONE OF YOURS, IS MARKED WITH A SHORT REASON', () => {
  const hammer = ['WAR', 'SHD', 'MNK', 'SHM', 'NEC', 'BST', 'BER']
  const gnoll = ['WAR', 'PAL', 'RNG', 'SHD', 'BRD', 'ROG']
  assert.deepEqual(donorClassFit(hammer, gnoll, []), { fit: 'narrows', removed: ['MNK', 'SHM', 'NEC', 'BST', 'BER'], left: ['WAR', 'SHD'], reason: 'leaves WAR SHD' })
  assert.equal(donorClassFit(hammer, gnoll, ['WAR']).fit, 'narrows', 'one of yours is left')
  assert.equal(donorClassFit(hammer, gnoll, ['MNK']).reason, 'no class of yours')
  assert.equal(donorClassFit(['MNK'], ['RNG'], []).reason, 'no class left')
  assert.equal(donorClassFit(hammer, ['ALL'], ['MNK']).fit, 'clean', 'an ALL donor narrows nothing')
  assert.equal(donorClassFit(hammer, [], ['MNK']).fit, 'clean', 'a donor with no stated classes narrows nothing')
  assert.equal(donorClassFit(hammer, ['WAR', 'SHD', 'MNK', 'SHM', 'NEC', 'BST', 'BER', 'PAL'], ['MNK']).fit, 'clean', 'a wider donor keeps every class')
  assert.deepEqual(donorClassFit(['ALL'], ['RNG'], []), { fit: 'narrows', removed: [], left: ['RNG'], reason: 'leaves RNG' })
  // No host (the Gear and Best in slot toolbars, over every item): only a donor with none of your classes is marked.
  assert.equal(donorClassFit(undefined, ['RNG'], []).fit, 'clean')
  assert.equal(donorClassFit(undefined, ['RNG'], ['MNK']).reason, 'no class of yours')
  assert.equal(donorClassFit(undefined, ['RNG', 'MNK'], ['MNK']).fit, 'clean')
})

test('THE ITEM WINDOW MARKS A CLASS LINE A DONOR NARROWED, WITH WHAT IT TOOK AWAY', () => {
  const state: ItemUpgradeState = { ...AMP, donor: 'Gnoll Slayer' }
  assert.deepEqual(narrowedClassesMark(HAMMER, state, GNOLL_SLAYER), {
    removed: ['MNK', 'SHM', 'NEC'],
    line: 'Donor removes: MNK SHM NEC',
    note: "Narrowed by Gnoll Slayer's exaltation: only the classes both items list (WAR SHD); it takes away MNK SHM NEC."
  })
  assert.equal(narrowedClassesMark(HAMMER, AMP, undefined), undefined, 'its own exaltation')
  assert.equal(narrowedClassesMark(HAMMER, { ...EMPTY, donor: 'Gnoll Slayer' }, GNOLL_SLAYER), undefined, 'not amplified')
  assert.equal(narrowedClassesMark(ARYDRYIDRIYORN, { ...AMP, donor: 'Gnoll Slayer' }, GNOLL_SLAYER), undefined, 'RNG is on both: nothing taken')
  // A host that lists ALL loses no named class: the line says what is left (review 2026-12-22: seen, not only hovered).
  const allHost = { ...GNOLL_SLAYER, classes: ['ALL'] }
  assert.equal(narrowedClassesMark(allHost, { ...AMP, donor: 'Arydryidriyorn' }, ARYDRYIDRIYORN)?.line, 'Donor leaves only: RNG')
})

test('THE ITEM WINDOW SAYS WHAT A DONOR ADDS; AMMUNITION STILL TAKES ONLY THE VOID', () => {
  assert.equal(amplificationText(HAMMER, AMP, GNOLL_SLAYER), 'Amplified: +4 Base Dmg, +5 SV Disease, +2 SV Void')
  assert.equal(amplificationText(GNOLL_SLAYER, AMP, ARYDRYIDRIYORN), 'Amplified: +5 Base Dmg, +10 HP, +2 SV Void')
  const arrows = parseStatsBlock('MAGIC ITEM\n\nSlot: AMMO\n\nDMG: 11\n\nCold DMG: 4\n\nWT: 0.1 Range: 150 Size: SMALL\n\nClass: WAR PAL RNG ROG\n\nRace: ALL')
  const b = scaleStatBlock(arrows, AMP, ARYDRYIDRIYORN)
  assert.deepEqual([b.dmg, drawn(b, 'HP'), drawn(b, 'SV VOID')], [23, undefined, '+2'])
})

test('THE GEAR TABLE, BEST IN SLOT AND WORN HASTE READ THE SAME DONOR NUMBERS OFF A ROW', () => {
  const row = (name: string, stats: GearRow['stats'], classes: GearRow['classes']): GearRow =>
    ({ key: name.toLowerCase(), name, searchKey: name.toLowerCase(), slots: ['PRIMARY'], classes, races: ['ALL'], flags: [], quest: false, playerCrafted: false, stats, effects: [] }) as GearRow
  const hammer = row('Hammer of Exoneration', { DMG: 4, DELAY: 60, WEIGHT: 25 }, ['WAR'])
  const gnoll = row('Gnoll Slayer', { DMG: 15, DELAY: 40, SV_DISEASE: 25, WEIGHT: 5 }, ['WAR'])
  const ary = row('Arydryidriyorn', { DMG: 12, DELAY: 21, STR: 8, WIS: 8, HP: 50, WEIGHT: 1 }, ['RNG'])
  assert.deepEqual(scaleGearRow(hammer, AMP, gnoll).stats, { DMG: 12, DELAY: 60, SV_DISEASE: 5, SV_VOID: 2, WEIGHT: 0.3 })
  assert.deepEqual(scaleGearRow(gnoll, AMP, ary).stats, { STR: 1, WIS: 1, HP: 10, SV_DISEASE: 52, SV_VOID: 2, DMG: 36, DELAY: 40, WEIGHT: 0.1 })
  assert.deepEqual(scaleGearRow(gnoll, AMP, gnoll).stats, scaleGearRow(gnoll, AMP).stats, 'itself is no donor')
  assert.deepEqual(scaleGearRow(gnoll, EMPTY, ary).stats, scaleGearRow(gnoll, EMPTY).stats, 'the empty slot reads no donor')
  // The slider names its donor once for every row.
  assert.equal(donorRowFor([hammer, gnoll, ary], { ...AMP, donor: 'gnoll slayer' }), gnoll)
  assert.equal(donorRowFor([hammer, gnoll, ary], { ...EMPTY, donor: 'Gnoll Slayer' }), undefined)
  assert.equal(scaleGearVector({ HASTE: 30 }, { state: AMP, donor: { stats: { HASTE: 41 } } }).HASTE, 41 + 5, 'a donor brings its haste share')
})

test('THE STATE NAMES ITS DONOR ONLY WHEN AMPLIFIED; A WORN ITEM\'S OWN SLOT REPLACES THE SLIDER\'S', () => {
  assert.deepEqual(normalizeUpgradeState({ ...AMP, donor: ' Gnoll Slayer ' }), { ...AMP, donor: 'Gnoll Slayer' })
  assert.deepEqual(normalizeUpgradeState({ ...AMP, donor: '' }), AMP)
  assert.deepEqual(normalizeUpgradeState({ ...EMPTY, donor: 'Gnoll Slayer' }), EMPTY)
  assert.deepEqual(upgradeStateForTier(11, true, 'Gnoll Slayer'), { ...AMP, donor: 'Gnoll Slayer' })
  assert.deepEqual(withAmplification({ ...AMP, donor: 'Gnoll Slayer' }, true), AMP)
  assert.deepEqual(withAmplification({ ...AMP, donor: 'Gnoll Slayer' }, true, 'Wind Saber'), { ...AMP, donor: 'Wind Saber' })
})

// THE WIKI'S RULE (EQLWiki ItemLevelSlider rules rev 6, published data, read 2026-12-22 via the competitor scan,
// docs/community/research/2026-12-22-competitors.md): weapon amplification adds 0.10 x the donor's +10 DMG x host
// delay / donor delay, rounded to nearest with halves down; donor HP, attributes and saves add floor(10% of their +10
// values); the exaltation adds SV Void +2; delay, damage bonus, Accuracy, Attack, Range and bane transfer nothing.
// The same rule as THE DONOR above, measured from windows; these pin the wiki's own worked examples beside them.
test("THE WIKI'S REV 6 EXAMPLES READ THE SAME: GNOLL SLAYER 31/34/36, ARYDRYIDRIYORN 25/27/27, HAMMER 8/9/12, GNOLL + HAMMER 32", () => {
  const read = (host: ItemStatBlock, donor?: ItemStatBlock): number | undefined => (donor === undefined ? scaleStatBlock(host, EMPTY) : amp(host, donor)).dmg
  assert.deepEqual([read(GNOLL_SLAYER), read(GNOLL_SLAYER, GNOLL_SLAYER), read(GNOLL_SLAYER, ARYDRYIDRIYORN)], [31, 34, 36])
  assert.deepEqual([read(ARYDRYIDRIYORN), read(ARYDRYIDRIYORN, ARYDRYIDRIYORN), read(ARYDRYIDRIYORN, GNOLL_SLAYER)], [25, 27, 27])
  assert.deepEqual([read(HAMMER), read(HAMMER, HAMMER), read(HAMMER, GNOLL_SLAYER)], [8, 9, 12])
  assert.equal(read(GNOLL_SLAYER, HAMMER), 32)
  // The wiki's formula in its own terms, each example's donor share: 0.10 x donor +10 DMG x host delay / donor delay.
  assert.deepEqual([amplifiedDamage(15), amplifiedDamage(12, { donor: 21, host: 40 }), amplifiedDamage(4, { donor: 60, host: 40 }), amplifiedDamage(15, { donor: 40, host: 21 })], [3, 5, 1, 2])
})

test("THE WIKI'S REV 6 TRANSFER LIST: HP, ATTRIBUTES AND SAVES TAKE floor(10% OF +10), VOID +2; DELAY, DMG BON, ACCURACY, ATTACK, RANGE, BANE NOTHING", () => {
  // HP 50 -> 105 at +10 -> 10; STR 8 -> 18 -> 1; SV Disease 25 -> 50 -> 5; a 4 reads 8 at +10 -> 0 (floor), a 5 reads 10 -> 1.
  assert.deepEqual([amplifiedShare('HP', 50, AMP), amplifiedShare('STR', 8, AMP), amplifiedShare('SV DISEASE', 25, AMP), amplifiedShare('SV FIRE', 5, AMP)], [10, 1, 5, 1])
  for (const k of ['DELAY', 'DMG BON', 'ACCURACY', 'ATTACK', 'RANGE', 'BANE DMG']) assert.equal(amplifiedShare(k, 40, AMP), 0, k)
  // On the whole block: a donor stating Attack, Accuracy, Range, Dmg Bon and Gnoll bane hands none of them over, and
  // the host keeps its own delay.
  const donor = parseStatsBlock('Slot: PRIMARY\n\nSkill: 1H Slashing Atk Delay: 40\n\nDMG: 15\n\nAttack: +10\n\nAccuracy: +5\n\nDmg Bon: 7\n\nRange: 50\n\nBane Dmg: Gnoll 5\n\nClass: ALL\n\nRace: ALL')
  const b = amp(HAMMER, donor)
  assert.equal(b.atkDelay, 60)
  assert.equal(b.dmgBonus, undefined)
  assert.equal(b.range, undefined)
  assert.deepEqual(b.stats.map((s) => s.key.toUpperCase()), ['ACCURACY'], "only the Hammer's own +11 weapon Accuracy, none of the donor's")
  assert.equal(b.stats[0].value, scaleStatBlock(HAMMER, AMP).stats[0].value)
  assert.deepEqual([b.dmg, drawn(b, 'SV VOID')], [12, '+2'])
})
