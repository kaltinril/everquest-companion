// RULERS OF KUNARK RAID TARGETS (owner 2026-12-10): the era tab's roster and each target's voidling, proven
// from the owner's log (voidling con + /loc, then the raid task / instance and the kill). See scrape-bosses.ts.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import type { BossData } from '../src/shared/types.ts'
import { CATEGORY_ORDER, categoryRank, parseEra, targetEra, voidlingLine } from '../src/renderer/src/features/bosses/raidEras.ts'

const data = JSON.parse(readFileSync(new URL('../src/renderer/src/data/eqlegends/bosses.json', import.meta.url), 'utf8')) as BossData
const kunark = data.targets.filter((t) => targetEra(t) === 'kunark')

test('the Kunark roster holds exactly the log-proven targets', () => {
  assert.deepEqual(kunark.map((t) => t.name).sort(), ['Drusella Sathir', 'Faydedar', 'Gorenaire', 'Overking Bathezid', 'Queen Velazul Di`Zok', 'Severilous', 'Talendor', 'Trakanon'])
})

test('Classic keeps its 32 targets and none of them gained an era', () => {
  const classic = data.targets.filter((t) => targetEra(t) === 'classic')
  assert.equal(classic.length, 32)
  assert.ok(classic.every((t) => t.era === undefined && t.voidling === undefined))
})

test('every Kunark target has a section in the era order and a voidling with its log source (Chardok has none)', () => {
  for (const t of kunark) {
    assert.ok(CATEGORY_ORDER.kunark.includes(t.category), t.category)
    if (t.category === 'Chardok') {
      assert.equal(t.voidling, undefined, t.name)
      continue
    }
    assert.ok(t.voidling !== undefined && t.voidling.loc?.length === 3, t.name)
    assert.match(t.voidling.source, /^owner log, voidling con \+ \/loc 2026-12-\d\d \d\d:\d\d:\d\d$/)
  }
})

test('voidling locs are /loc order (y, x, z), as the log printed them', () => {
  const by = new Map(kunark.map((t) => [t.name, t.voidling]))
  assert.deepEqual(by.get('Drusella Sathir'), { zone: 'The Dreadlands', loc: [483.52, -1854.5, 26.51], source: 'owner log, voidling con + /loc 2026-12-09 18:55:30' })
  assert.deepEqual(by.get('Trakanon')?.loc, [-1327, 93.08, -176.12])
  assert.deepEqual(by.get('Faydedar')?.loc, [-380.6, -327.86, 39.7])
  assert.deepEqual(by.get('Severilous'), by.get('Gorenaire'))
  assert.equal(voidlingLine(by.get('Drusella Sathir')!), 'Voidling: The Dreadlands /loc 484, -1854')
  assert.equal(voidlingLine({ zone: 'Chardok', source: 'x' }), 'Voidling: Chardok')
})

test('the stored era: kunark, else classic; sections sort by the era order', () => {
  assert.equal(parseEra('kunark'), 'kunark')
  assert.equal(parseEra(null), 'classic')
  assert.equal(parseEra('velious'), 'classic')
  assert.ok(categoryRank('kunark', 'Lake of Ill Omen') < categoryRank('kunark', 'Sebilis'))
  assert.equal(categoryRank('classic', 'Nope'), 99)
})
