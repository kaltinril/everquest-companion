// WHAT LEVEL IS THIS ZONE FOR (owner ask, kaltinril 2026-09-11: "also to show the level range of
// the map area?").
//
// The whole design argument is one measured zone: Befallen's catalog rows run 4 to 61, and a
// caption reading "Befallen: 4-61" is useless to the level 20 it is for. The band below says 6-26.

import test from 'node:test'
import assert from 'node:assert/strict'
import { levelBandHover, zoneFit, zoneLevelBand, REACH } from '../src/shared/zoneLevels'
import mobsJson from '../src/renderer/src/data/eqlegends/mobs.json'

test('one wandering named does not redefine the zone', () => {
  // Thirty level-25 mobs and one level-60 named IS a level-25 zone.
  const levels = [...Array<number>(30).fill(25), 60]
  const band = zoneLevelBand(levels)
  assert.ok(band)
  assert.deepEqual(band.typical, [25, 25], 'the band is what the zone is FOR')
  assert.equal(band.max, 60, '...and the extreme is still stated, because it can still kill you')
  assert.equal(band.n, 31)
})

test('a zone the catalog says nothing about answers nothing, never a zero', () => {
  assert.equal(zoneLevelBand([]), null)
  // Rows with an unusable level are not levels (law 1).
  assert.equal(zoneLevelBand([0, Number.NaN]), null)
})

test('the fit table is the one both the map and the mote advice read', () => {
  const band = zoneLevelBand([20, 22, 24, 26])
  assert.ok(band)
  assert.equal(zoneFit(band, 40), 'green', 'the zone is below you')
  assert.equal(zoneFit(band, 22), 'even', 'you are inside it')
  assert.equal(zoneFit(band, 19), 'even', 'one under the band still counts as even')
  assert.equal(zoneFit(band, 17), 'hard', 'above you, but within reach - the owner`s "not crazy higher"')
  assert.equal(zoneFit(band, 20 - REACH - 1), 'deadly', 'somebody else`s zone')
})

test('the committed bestiary answers for the zone the ask named', () => {
  const levels = new Map<string, number[]>()
  for (const mob of mobsJson.mobs) {
    const level = Number.parseInt(String(mob.level), 10)
    if (!Number.isFinite(level)) continue
    for (const zone of mob.zones ?? []) {
      const held = levels.get(zone) ?? []
      held.push(level)
      levels.set(zone, held)
    }
  }
  // The census, so a rescrape that thins the bestiary is visible rather than silent.
  assert.ok(levels.size > 150, `expected a broad bestiary, saw ${String(levels.size)} zones`)

  const befallen = zoneLevelBand(levels.get('Befallen') ?? [])
  assert.ok(befallen, 'Befallen is in the catalog')
  // THE GAP BETWEEN THE BAND AND THE EXTREMES IS WHY THIS MODULE EXISTS (measured 2026-09-11: band
  // 7-25, rows 4 to 61). The wiki moves the numbers by one now and then (6-24 on 2026-12-23), so the
  // live zone is held to the shape and the exact percentiles to the fixed rows below.
  const [low, high] = befallen.typical
  assert.ok(low >= 4 && low <= 10, `a low-level dungeon starts low, saw ${String(low)}`)
  assert.ok(high >= 20 && high <= 30, `the band is the level 20's zone, saw ${String(high)}`)
  assert.ok(befallen.max >= high + 20, `the wandering named stays out of the band, saw ${String(befallen.max)}`)
  assert.ok(befallen.outliers > 0, 'and is counted as an outlier')
})

test('the band is the nearest-rank 10th and 90th percentile, exactly', () => {
  // Levels 1 to 20, one mob each: 10% and 90% of the way along 19 steps are 1.9 and 17.1, which round
  // to the 3rd and the 18th. Taking the floor instead would read 2.
  const band = zoneLevelBand(Array.from({ length: 20 }, (_, i) => i + 1))
  assert.ok(band)
  assert.deepEqual(band.typical, [3, 18])
  assert.deepEqual([band.min, band.max, band.outliers], [1, 20, 0])
})

test('the level line\'s hover is right for one mob, a few, and a zone with one far above the rest', () => {
  const hover = (levels: number[]): string => {
    const band = zoneLevelBand(levels)
    assert.ok(band)
    return levelBandHover(band)
  }
  assert.equal(hover([35]), 'This comes from just one mob here, level 35.')
  assert.equal(hover([20, 22]), 'All 2 mobs here are in this range; the highest is level 22.')
  assert.equal(hover([30, 30, 30]), 'All 3 mobs here are at this level; the highest is level 30.')
  assert.equal(hover([...Array<number>(30).fill(25), 60]), 'Most of the 31 mobs here are at this level; the highest is level 60.')
  assert.equal(hover([...Array.from({ length: 20 }, (_, i) => i + 1), 60]), 'Most of the 21 mobs here are in this range; the highest is level 60.')
})
