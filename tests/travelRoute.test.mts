// THE CLOSEST PORT ROW AS A ROUTE (owner, 2026-12-08, of `[WIZ 19 28 37] [DRU 17 25 32] lands in Toxxulia
// Forest, then on foot and by translocator via Erudin to Erud's Crossing`: "can we make this better").
// The chips' numbers are the port spells' caster levels; the row now names the class, marks them as
// levels, and reads the walk one seam at a time. Ranking puts what the character takes alone first.

import test from 'node:test'
import assert from 'node:assert/strict'
import { casterText, needLabel, rankLandings, routeLine, walkChain } from '../src/shared/travelRoute'
import type { Landing, ZonePort } from '../src/shared/zoneTravel'

const port = (where: [string, string], via: ZonePort['via'], spell: string, extra: { level?: number; item?: string } = {}): ZonePort => ({
  zone: where[0],
  zoneName: where[1],
  via,
  spell,
  group: false,
  ...extra
})

const TOX: [string, string] = ['tox', 'Toxxulia Forest']
const BB: [string, string] = ['butcher', 'Butcherblock Mountains']

const tox: Landing = {
  zone: 'tox',
  zoneName: 'Toxxulia Forest',
  path: [
    { zone: 'erudnext', name: 'Erudin', kind: 'walk' },
    { zone: 'erudsxing', name: "Erud's Crossing", kind: 'translocator' }
  ],
  wizard: [19, 28, 37].map((l) => port(TOX, 'wizard', `Tox ${String(l)}`, { level: l })),
  druid: [17, 25, 32].map((l) => port(TOX, 'druid', `Tox ring ${String(l)}`, { level: l })),
  items: []
}

const bb: Landing = {
  zone: 'butcher',
  zoneName: 'Butcherblock Mountains',
  path: [
    { zone: 'timorous', name: 'Timorous Deep', kind: 'translocator' },
    { zone: 'erudnext', name: 'Erudin', kind: 'translocator' },
    { zone: 'erudsxing', name: "Erud's Crossing", kind: 'translocator' }
  ],
  wizard: [],
  druid: [16, 25].map((l) => port(BB, 'druid', `BB ${String(l)}`, { level: l })),
  items: []
}

const fob: Landing = {
  zone: 'fieldofbone',
  zoneName: 'The Field of Bone',
  path: [{ zone: 'erudsxing', name: "Erud's Crossing", kind: 'translocator' }],
  wizard: [],
  druid: [],
  items: [port(['fieldofbone', 'The Field of Bone'], 'item', 'Field of Bone Port', { item: '10 Dose Potion of the Bone Field' })]
}

test('the row reads as the trip: port with class levels, then one arrow per seam', () => {
  assert.equal(casterText('Wizard', tox.wizard), 'Wizard L19/28/37')
  assert.equal(casterText('Druid', []), null)
  assert.equal(walkChain(tox.path), "walk to Erudin → translocator to Erud's Crossing")
  assert.equal(
    routeLine(tox),
    "Port to Toxxulia Forest (Wizard L19/28/37, Druid L17/25/32) → walk to Erudin → translocator to Erud's Crossing"
  )
  assert.equal(
    routeLine(fob),
    "Port to The Field of Bone (item: 10 Dose Potion of the Bone Field) → translocator to Erud's Crossing"
  )
  assert.equal(routeLine({ ...bb, path: [] }), 'Port to Butcherblock Mountains (Druid L16/25)')
})

test('nothing known of the character: the search order stands, no marks', () => {
  const ranked = rankLandings([tox, bb, fob], { classes: [] })
  assert.deepEqual(ranked.map((r) => r.landing.zone), ['tox', 'butcher', 'fieldofbone'])
  assert.equal(needLabel(ranked[0]), null)
})

test('a WAR/MNK/SHM with no ports: an item he holds first, then the casts marked as needing a caster', () => {
  const owned = (item: string): boolean => item === '10 Dose Potion of the Bone Field'
  const ranked = rankLandings([tox, bb, fob], { classes: ['WAR', 'MNK', 'SHM'], owned })
  assert.deepEqual(ranked.map((r) => r.landing.zone), ['fieldofbone', 'tox', 'butcher'])
  assert.equal(needLabel(ranked[0]), 'you hold it')
  assert.equal(needLabel(ranked[1]), 'needs a Wizard or Druid')
  assert.equal(needLabel(ranked[2]), 'needs a Druid')
})

test('an item he does not hold goes after the casts; his own class casts first', () => {
  const ranked = rankLandings([fob, tox, bb], { classes: ['WAR', 'MNK', 'SHM'], owned: () => false })
  assert.deepEqual(ranked.map((r) => r.landing.zone), ['tox', 'butcher', 'fieldofbone'])
  assert.equal(needLabel(ranked[2]), 'needs the item')
  const druid = rankLandings([tox, bb], { classes: ['DRU', 'WAR', 'CLR'] })
  assert.deepEqual(druid.map((r) => [r.landing.zone, needLabel(r)]), [
    ['tox', 'you cast it'],
    ['butcher', 'you cast it']
  ])
})
