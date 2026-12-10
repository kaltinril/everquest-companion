// COMBAT SKILL MODS (owner, 2026-12-09, his screenshot of Pawbusting Gloves: `Skill Mod: Offense 5 %`;
// "make sure our app can display, search, recommend, and also update wiki gaps section code").
//
// WHAT IS PINNED HERE:
//
//   1. THE PARSER reads a combat skill and the window's spaced percent (`Offense 5 %`).
//   2. THE SCREENSHOT READER (the Gaps tab's item page) writes `Skill Mod: Offense +5%` under the slot,
//      where it once wrote `Skill: Mod: Offense 5` (the weapon's Skill label swallowed it and the junk rule
//      dropped the lone `%`), and a skill that is also a label (`Backstab`) stays the mod's skill.
//   3. THE ITEM WINDOW's split: a readable skill mod comes off the flag line; `Skill Mod: ?` stays a flag.
//   4. THE SCORE carries a skill mod at weight 0 until a weight is ruled, and prices it once one is.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseSkillMods, splitSkillModFlags } from '../src/shared/planner/skillMod'
import { readItemWindow } from '../src/shared/itemWindow'
import { parseStatsBlock } from '../src/shared/itemStats'
import { itemPage } from '../src/shared/wikiPage'
import { roleValue, skillModCredit } from '../src/shared/planner/roleWeights'

/** The owner's Pawbusting Gloves window (2026-12-09), line by line as OCR would hand it over. */
const PAWBUSTING = [
  'Pawbusting Gloves',
  'Altunable',
  'Class: WAR CLR PAL RNG SHD BRD ROG SHM BER',
  'Race: ALL',
  'Hands',
  'Size: SMALL AC: 11',
  'Weight: 4.0',
  'Strength: 10 SV. Disease: 7',
  'Dexterity: 10 SV. Poison: 7',
  'Unmodified Pawbusting Gloves',
  'Ornamentation: empty',
  'Skill Mod: Offense 5 %',
  'Value: 11 platinum 8 gold 1 silver'
]

test('the parser reads combat skills and the window spaced percent', () => {
  assert.deepEqual(parseSkillMods(['Skill Mod: Offense 5 %']), [{ skill: 'Offense', percent: 5 }])
  assert.deepEqual(parseSkillMods(['Skill Mod: 1H Blunt +3%']), [{ skill: '1H Blunt', percent: 3 }])
  assert.deepEqual(parseSkillMods(['Skill Mod: Defense 2% (10 Max)']), [{ skill: 'Defense', percent: 2, cap: 10 }])
})

test('the screenshot reader writes the skill mod as the pages do, under the slot', () => {
  const read = readItemWindow(PAWBUSTING)
  assert.equal(read.name, 'Pawbusting Gloves')
  assert.match(read.statsblock, /\nSlot: HANDS<br>\nSkill Mod: Offense \+5%<br>\nAC: 11<br>/)
  assert.doesNotMatch(read.statsblock, /Skill: Mod/)
  assert.deepEqual(read.unread, [])
  assert.equal(read.valueCopper, 11810)
  const page = itemPage({ name: 'Pawbusting Gloves', drops: [], soldBy: [], crafted: false }, { statsblock: read.statsblock, valueCopper: read.valueCopper })
  assert.match(page, /\|merchant_value = 11p 8g 1s/)
  assert.match(page, /Skill Mod: Offense \+5%<br>/)
})

test('a skill mod whose skill is also a label stays the mod (no BACKSTAB number)', () => {
  const read = readItemWindow(['Some Dagger', 'Magic', 'Class: ROG', 'Race: ALL', 'Primary', 'Skill: 1H Piercing Delay: 20', 'Base Dmg: 8', 'Skill Mod: Backstab 5 %', 'Weight: 1.0'])
  assert.match(read.statsblock, /Skill Mod: Backstab \+5%/)
  assert.doesNotMatch(read.statsblock, /BACKSTAB:/)
  assert.match(read.statsblock, /Skill: 1H Piercing {2}Atk Delay: 20/)
})

test('the item window draws a readable skill mod off the flag line; a bare one stays a flag', () => {
  const block = parseStatsBlock('Attunable<br>\nSlot: HANDS<br>\nSkill Mod: Offense +5%<br>\nAC: 11<br>')
  assert.deepEqual(block.flags, ['Attunable', 'Skill Mod: Offense +5%'])
  assert.deepEqual(splitSkillModFlags(block.flags), { flags: ['Attunable'], mods: [{ skill: 'Offense', percent: 5 }] })
  assert.deepEqual(splitSkillModFlags(['Skill Mod: ?']), { flags: ['Skill Mod: ?'], mods: [] })
})

test('a skill mod scores 0 until a weight is ruled, and is priced once one is', () => {
  const mods = [{ skill: 'Offense', percent: 5 }]
  assert.equal(skillModCredit(mods), 0)
  assert.equal(skillModCredit(mods, { offense: 2 }), 10)
  assert.equal(skillModCredit(undefined, { offense: 2 }), 0)
  const stats = { AC: 11, STR: 10, DEX: 10 }
  assert.equal(roleValue(stats, 'tank', { skillMods: mods }), roleValue(stats, 'tank'))
})
