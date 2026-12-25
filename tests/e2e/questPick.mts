// Quests picked for what their graph HAS, read from the shipped pack when the spec runs: the wiki rewrites its pages, so a
// spec that names one page and its steps breaks on every rewrite while the app is fine. A data lookup, never a second copy
// of the model: the graph is the app's own (`buildQuestGraph`), and what the window draws is asserted on screen.
//
// Loaded only by the specs that pick a quest, so the others do not read the pack.

import questDetailsJson from '../../src/renderer/src/data/eqlegends/questDetails.json'
import questItemsJson from '../../src/renderer/src/data/eqlegends/questItems.json'
import questNpcsJson from '../../src/renderer/src/data/eqlegends/questNpcs.json'
import questsJson from '../../src/renderer/src/data/eqlegends/quests.json'
import { browseQuests, EMPTY_QUEST_FILTERS } from '../../src/shared/quests/questBrowse'
import { questWithEarlier } from '../../src/shared/quests/questEarlier'
import { buildQuestEvidence, questCountKey } from '../../src/shared/quests/questEvidence'
import { buildQuestGraph } from '../../src/shared/quests/questGraph'
import type { QuestGraph } from '../../src/shared/quests/questGraphTypes'
import { hydrateQuestPack, type QuestPackFiles } from '../../src/shared/quests/questPackCodec'
import type { QuestEntry } from '../../src/shared/types'

const files: QuestPackFiles = { details: questDetailsJson as never, items: questItemsJson as never, npcs: questNpcsJson as never, quests: questsJson.quests }
export const pack = hydrateQuestPack(files)
/** Every quest of the catalog. */
export const entries = files.quests as readonly QuestEntry[]
const catalog = new Map<string, QuestEntry>(entries.map((q) => [q.page, q]))

export interface DrawnOptions {
  /** items in the inventory export, by name */
  held?: Readonly<Record<string, number>>
  /** the switches of the steps bar */
  optional?: boolean
  combine?: boolean
  earlier?: boolean
  /** boxes folded by hand while the earlier quests are open */
  shut?: readonly string[]
  ticks?: Record<string, boolean>
}

/** The graph of a quest page, or of a plan of several quests, as the app builds it. */
export function drawnGraph(at: string | readonly string[], o: DrawnOptions = {}): QuestGraph {
  const plan = typeof at === 'string' ? [] : at
  const quests = (typeof at === 'string' ? [at] : at).flatMap((page) => catalog.get(page) ?? [])
  const held = Object.fromEntries(Object.entries(o.held ?? {}).map(([item, n]) => [questCountKey(item), n]))
  const evidence = buildQuestEvidence({ held, turnIns: [], loot: [], standings: {}, itemKey: questCountKey })
  const build = (open: Record<string, boolean>): QuestGraph =>
    buildQuestGraph({
      quests,
      catalog: (p) => catalog.get(p),
      details: pack.details,
      items: pack.items,
      npcs: pack.npcs,
      open,
      inPlan: new Set(plan),
      progress: { ticks: o.ticks ?? {}, plan: [...plan], pins: [] },
      evidence,
      options: { countKey: questCountKey, combineYields: o.combine === true, optionalSteps: o.optional === true }
    })
  const r = questWithEarlier(build, { open: {}, shut: Object.fromEntries((o.shut ?? []).map((k) => [k, true])), expand: o.earlier === true })
  return { ...r.graph, earlier: r.earlier }
}

/** The quests the list shows with no filter, in catalog order: those a spec can open by their name. */
export const QUESTS: readonly string[] = [...catalog.values()]
  .filter((q) => browseQuests([q], { ...EMPTY_QUEST_FILTERS, query: q.page }, { details: pack.details, pins: [], myClasses: [] }).rows.length === 1)
  .map((q) => q.page)

/** The first quest `look` finds something in; throws, naming what was asked, when the shipped pack has none. */
export function pickQuest<T>(what: string, look: (page: string) => T | null | undefined | false): { page: string; found: T } {
  for (const page of QUESTS) {
    const found = look(page)
    if (found !== null && found !== undefined && found !== false) return { page, found }
  }
  throw new Error(`the shipped quest pack has no listed quest with ${what}`)
}
