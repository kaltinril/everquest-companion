// A quest step fills what its page leaves out from the ITEM's own data (owner, 2026-12-06: "We should be looking up the
// item if we can to get details from them, in case they are missing from the quest extraction right?"), the quest
// page's values still winning. The asks of that evening, on a small quest with its items:
//   "why do we not show the location for this item?" (Unjeweled Dragon Head Hilt: its item page says +2513, +920)
//   "why does this not say the zone?" (Get / Giant Sized Monocle / A mountain giant patriarch)
//   "why do we not list anywhere to get it, not even one place?" (BUY / Keg of Vox Tail Ale)

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { groundSpawnOf } from '../scripts/sources/questItemWhere'
import { normalizeLine } from '../scripts/sources/questLine'
import { buildQuestGraph } from '../src/shared/quests/questGraph'
import { buildQuestEvidence, questCountKey } from '../src/shared/quests/questEvidence'
import { questFocus } from '../src/shared/quests/questFocus'
import { itemStepSource, itemStepZone } from '../src/shared/quests/questItemFallback'
import { questGetSources } from '../src/shared/quests/questKillSources'
import { ITEM_PLACE_MAX } from '../src/shared/quests/questText'
import type { QuestItemIndex } from '../src/shared/quests/types'
import { detailWith, entry, step } from './questsGraphFixtures.mts'

const PAGE = 'War Quest'
const ALE = 'Keg of Ale'
const HILT = 'Unjeweled Hilt'
const steps = [
  step({ kind: 'get', text: 'Obtain a Giant Monocle', needs: [{ item: 'Giant Monocle' }] }),
  step({ kind: 'get', text: `Obtain the ${HILT}`, needs: [{ item: HILT }] }),
  step({ kind: 'buy', text: `Buy a ${ALE}`, needs: [{ item: ALE }] }),
  step({ kind: 'give', text: 'Give the monocle, the hilt and the keg to Wen', npc: 'Wen', gives: [{ item: 'Giant Monocle' }, { item: HILT }, { item: ALE }], receives: ['War Sword'] })
]
const ITEMS: QuestItemIndex = {
  'Giant Monocle': { sources: [{ kind: 'dropped', from: 'A mountain giant patriarch', zone: 'The Dreadlands' }] },
  [HILT]: { sources: [{ kind: 'groundSpawn', zone: 'Lake Rathetear', loc: { y: 2513, x: 920 } }] },
  [ALE]: {
    sources: [
      { kind: 'purchased', from: 'a clockwork merchant', zone: "Ak'Anon", loc: { y: 733, x: 153 } },
      ...['Jak', 'Tom', 'Ned'].map((from) => ({ kind: 'purchased' as const, from, zone: 'Highpass Hold' }))
    ]
  }
}

function warGraph() {
  const evidence = buildQuestEvidence({ held: {}, turnIns: [], loot: [], standings: {}, itemKey: questCountKey })
  return buildQuestGraph({ quests: [entry(PAGE, { giver: 'Wen', rewards: [{ name: 'War Sword' }] })], catalog: () => undefined, details: { [PAGE]: detailWith(steps) }, items: ITEMS, npcs: {}, inPlan: new Set([PAGE]), progress: { ticks: {}, plan: [PAGE], pins: [] }, evidence, options: { countKey: questCountKey } })
}

const itemNode = (g: ReturnType<typeof warGraph>, item: string) => {
  const n = g.nodes.find((x) => x.kind === 'item' && x.item === item)
  assert.ok(n, `${item}: its step is in the plan`)
  return n
}

// the item page as the wiki has it (revision of 2026-12-06): a bare "* Ground Spawn" list line, its place under it
const UNJEWELED = `{{Itempage
|notes       =
{{Item Lore | 'Unjeweled Dragon Head Hilt' }}<br>
Groundspawn on the lake floor at +2513, +920, underneath the aviak tower in [[Lake Rathetear]]. Appears as a small pouch on the lakebed.
|itemname    = Unjeweled Dragon Head Hilt
|dropsfrom     =
[[Lake Rathetear]]
* Ground Spawn
** {{Loc|Lake Rathetear|2513, 920|(+2513, +920)}}
|relatedquests =
* [[Warrior Epic Quest]]
}}`

test('a {{Loc}} with a shown label keeps its numbers', () => {
  assert.equal(normalizeLine('{{Loc|Lake Rathetear|2513, 920|(+2513, +920)}}'), '(2513, 920)')
  assert.equal(normalizeLine('{{Loc|Timorous Deep|-6450, 2834}}'), '(-6450, 2834)')
})

test('a bare "Ground Spawn" list line takes its zone above and its loc below', () => {
  const g = groundSpawnOf(UNJEWELED, 'Unjeweled Dragon Head Hilt')
  assert.deepEqual(g?.loc, { y: 2513, x: 920 })
  assert.deepEqual(g?.links, ['Lake Rathetear'])
  // the dropsfrom line alone, with the notes' sentence gone, still says where
  const listOnly = UNJEWELED.replace(/Groundspawn on the lake floor[^\n]*/, '')
  assert.deepEqual(groundSpawnOf(listOnly, 'Unjeweled Dragon Head Hilt')?.loc, { y: 2513, x: 920 })
})

test('an item node always says its zone, the source name cut before the zone, never the zone', () => {
  const g = warGraph()
  const monocle = itemNode(g, 'Giant Monocle')
  assert.match(monocle.lines[2], /^A mount.*Dreadlands$/)
  assert.ok(monocle.lines[2].length <= ITEM_PLACE_MAX, monocle.lines[2])
  // the hover has it in full
  assert.match(monocle.sourceWords ?? '', /A mountain giant patriarch · (The )?Dreadlands/)
  // a ground spawn has no source to name: its zone alone
  assert.equal(itemNode(g, HILT).lines[2], 'Lake Rathetear')
})

test('a quest page zone wins over the item data; the item data answers what the page left out', () => {
  assert.equal(itemStepZone({ item: ALE, zone: 'Freeport' }, ITEMS, {}), 'Freeport')
  assert.equal(itemStepZone({ item: ALE, from: 'a clockwork merchant', how: 'Buy' }, ITEMS, {}), "Ak'Anon")
  // two zones and no source of the step's own: no guess
  assert.equal(itemStepZone({ item: ALE, how: 'Buy' }, ITEMS, {}), undefined)
  assert.deepEqual(itemStepSource({ item: ALE }, ITEMS, {}), { who: 'a clockwork merchant', zone: "Ak'Anon" })
})

test('a buy step lists who sells it, with zones and locs, and its card says At: the first merchant', () => {
  const g = warGraph()
  const keg = itemNode(g, ALE)
  const get = questGetSources(keg, ITEMS)
  assert.equal(get?.title, 'Sold by')
  assert.equal(get?.sources.shown[0]?.name, 'a clockwork merchant')
  assert.equal(get?.sources.shown[0]?.zone, "Ak'Anon")
  assert.deepEqual(get?.sources.shown[0]?.loc, { y: 733, x: 153 })
  assert.equal(get?.sources.total, 4, 'every merchant is counted')
  const byKey = new Map(g.nodes.map((n) => [n.key, n]))
  const focus = questFocus(keg, { byKey, standings: {}, npcs: {}, items: ITEMS })
  assert.equal(focus.to?.word, 'At')
  assert.equal(focus.to?.who, 'a clockwork merchant')
  assert.equal(focus.to?.zone, "Ak'Anon")
})
