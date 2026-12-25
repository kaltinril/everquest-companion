// sellWarningsOf.mts <root> <out.json> - every sell warning the build in <root> can give, by that build's own code and data:
// each quest planned alone, and each epic's keep list. Run by sell-warnings.mts, once per build, each in its own process.

import { readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import type { QuestEntry } from '../../src/shared/types'
import type { SellWarnings } from './sellWarningsLib.mjs'

const [root, out] = process.argv.slice(2)
const from = async <T,>(file: string): Promise<T> => (await import(pathToFileURL(`${root}/src/shared/quests/${file}.ts`).href)) as T
const data = (file: string): unknown => JSON.parse(readFileSync(`${root}/src/renderer/src/data/eqlegends/${file}.json`, 'utf8'))

const { buildQuestGraph } = await from<typeof import('../../src/shared/quests/questGraph')>('questGraph')
const { questCountKey } = await from<typeof import('../../src/shared/quests/questEvidence')>('questEvidence')
const { questItemAliases, questPlanItemKeys, questPlanSellNeeds } = await from<typeof import('../../src/shared/quests/questLootWarn')>('questLootWarn')
const { questEpicList } = await from<typeof import('../../src/shared/quests/questEpicKeep')>('questEpicKeep')
const { loadQuestPack } = await from<typeof import('../../src/shared/quests/questPackCodec')>('questPackCodec')

const { quests } = data('quests') as { quests: QuestEntry[] }
const pack = loadQuestPack({ details: data('questDetails'), items: data('questItems'), npcs: data('questNpcs'), quests })
const catalog = new Map(quests.map((q) => [q.page, q]))
const aliases = [...questItemAliases(pack.items, questCountKey)]

/** Each name the game can say that raises a warning, the quest's spelling and the game's own. */
function named(needs: ReadonlyMap<string, number>): Record<string, number> {
  const all = new Map(needs)
  for (const [game, spelt] of aliases) for (const k of spelt) if (!all.has(game) && needs.has(k)) all.set(game, needs.get(k) ?? 1)
  return Object.fromEntries(all)
}

const warnings: SellWarnings = {}
for (const q of quests) {
  const g = buildQuestGraph({ quests: [q], catalog: (p) => catalog.get(p), details: pack.details, items: pack.items, npcs: pack.npcs, inPlan: new Set([q.page]), options: { countKey: questCountKey } })
  // the watcher asks for the needs of an item only when it is one of the plan's keys
  const keys = questPlanItemKeys(g, [q.page], pack.items, questCountKey)
  warnings[q.page] = named(new Map([...questPlanSellNeeds(g, [q.page], pack.items, questCountKey)].flatMap(([k, n]) => (keys.has(k) ? [[k, n.need]] : []))))
}
for (const e of questEpicList({ quests, details: pack.details, items: pack.items, npcs: pack.npcs })) warnings[`epic keep list: ${e.page}`] = named(new Map(e.items.map((i) => [i.key, i.count])))
writeFileSync(out, JSON.stringify(warnings))
