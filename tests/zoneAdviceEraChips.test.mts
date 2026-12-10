// Where to level's expansion chips (owner, 2026-12-09): "switch the Current Era toggle to two
// separate toggles, Classic and Kunark. If only one is toggled on, it will show zones only from that
// set. If both are toggled on, it will show zones from both sets. More toggle buttons can be added
// when new expansions are released." The rule is `shared/zoneAdvice.ts` (`eras`, the chip helpers);
// the stored choice is `features/maps/useMapData.ts` (`ADVICE_ERAS_OFF_KEY`).

import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import { adviceEraChoices, adviceEraLabel, adviceErasPicked, rankZones, toggleAdviceEra } from '../src/shared/zoneAdvice'
import { zoneLevelBand, type ZoneLevelBand } from '../src/shared/zoneLevels'
import { setExpansionPrefs } from '../src/shared/eraScope'
import type { Era } from '../src/shared/planner/era'

const store = new Map<string, string>()
;(globalThis as { localStorage?: unknown }).localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k)
}
const { ADVICE_ERAS_OFF_KEY, TRAVEL_ERA_KEY, loadAdviceErasOff, loadTravelEra, saveAdviceErasOff } = await import(
  '../src/renderer/src/features/maps/useMapData'
)

after(() => setExpansionPrefs({ ticked: [], decided: [] }))

function band(low: number, high: number): ZoneLevelBand {
  const levels: number[] = []
  for (let l = low; l <= high; l++) for (let i = 0; i < 10; i++) levels.push(l)
  const made = zoneLevelBand(levels)
  assert.ok(made)
  return made
}

// Real zone-table spellings, invented bands: Old Sebilis is Kunark, The Hole classic, Lake Nerius
// classic side content (Nektropos, no era of its own), New Sebilis Expedition states no era.
const BANDS = new Map([
  ['Old Sebilis', band(40, 50)],
  ['The Hole', band(40, 50)],
  ['Lake Nerius', band(40, 50)],
  ['New Sebilis Expedition', band(40, 50)]
])
const zonesFor = (eras: readonly Era[]): string[] =>
  rankZones(BANDS, 44, { goal: 'motes', eras: new Set(eras) })
    .map((r) => r.zone)
    .sort()

test('one chip per expansion in play: Classic and Kunark on the test day, Classic alone with Kunark unticked', () => {
  setExpansionPrefs({ ticked: [], decided: [] })
  assert.deepEqual(adviceEraChoices(), ['classic', 'kunark'])
  assert.deepEqual(adviceEraChoices().map(adviceEraLabel), ['Classic', 'Kunark'])
  setExpansionPrefs({ excluded: ['kunark'] })
  assert.deepEqual(adviceEraChoices(), ['classic'])
  setExpansionPrefs({ ticked: [], decided: [] })
})

test('both on: zones of both; one on: that one only; a zone with no stated era under every choice', () => {
  setExpansionPrefs({ ticked: [], decided: [] })
  assert.deepEqual(zonesFor(['classic', 'kunark']), ['Lake Nerius', 'New Sebilis Expedition', 'Old Sebilis', 'The Hole'])
  assert.deepEqual(zonesFor(['kunark']), ['New Sebilis Expedition', 'Old Sebilis'], 'Kunark only')
  assert.deepEqual(zonesFor(['classic']), ['Lake Nerius', 'New Sebilis Expedition', 'The Hole'], 'Classic only, its side content with it')
})

test('the chips never empty the list: the last one on stays on, and an all-off store reads as all on', () => {
  const choices: Era[] = ['classic', 'kunark']
  let off: Era[] = []
  off = toggleAdviceEra(choices, off, 'classic')
  assert.deepEqual([...adviceErasPicked(choices, off)], ['kunark'])
  off = toggleAdviceEra(choices, off, 'kunark')
  assert.deepEqual([...adviceErasPicked(choices, off)], ['kunark'], 'the last chip on does not go off')
  off = toggleAdviceEra(choices, off, 'classic')
  assert.deepEqual([...adviceErasPicked(choices, off)], ['classic', 'kunark'])
  assert.deepEqual([...adviceErasPicked(choices, ['classic', 'kunark'])], ['classic', 'kunark'])
  // An era stored off that is no longer offered (Kunark unticked in Preferences) changes nothing.
  assert.deepEqual([...adviceErasPicked(['classic'], ['kunark'])], ['classic'])
})

test('stored as the eras taken off, under its own key; the old Current era switch is left to the Closest-port card', () => {
  store.set(TRAVEL_ERA_KEY, '0')
  assert.deepEqual(loadAdviceErasOff(), [], 'nothing to migrate: either old state starts with every chip on')
  assert.equal(loadTravelEra(), false, 'the card keeps its own switch')
  saveAdviceErasOff(['classic'])
  assert.equal(store.get(ADVICE_ERAS_OFF_KEY), '["classic"]')
  assert.deepEqual(loadAdviceErasOff(), ['classic'])
  saveAdviceErasOff([])
  assert.equal(store.has(ADVICE_ERAS_OFF_KEY), false, 'every chip on is the absent key')
})
