/**
 * Which talks a quest can do without (owner and Malkil, 2026-12-24: "Some quests you have to say something for something
 * to happen. Some quests you don't you just turn an item in or kill a mob"). Every talk that gives nothing was read on its
 * wiki page once, one verdict each with the page's own words for it (`TALKS_FILE`):
 *   story    it only tells the player what to do: the step is marked `story` and `optional`, and left out of the graph
 *            until "Optional steps" is on (src/shared/quests/questOptionalSteps.ts).
 *   needed   speaking makes something happen (an item, a spawn, a fight, a task): kept as it is.
 *   unclear  the page does not say: kept as it is, never marked.
 * A verdict is held by the step's id, the hash of its line, and by its quote: a reworded line has another id, and a quote
 * the page no longer says is not used. Either way the talk goes back to unmarked, the safe side.
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { QuestDetailIndex, QuestStep } from '../../src/shared/quests/types'

export const TALKS_FILE = 'scripts/sources/quest-talks.json'

export interface TalkVerdict {
  verdict: 'needed' | 'story' | 'unclear'
  /** the page's words that show it; empty only where it says nothing */
  quote: string
  why: string
}

/** Quest page, then step id. */
export type TalkVerdicts = Record<string, Record<string, TalkVerdict>>

export function readTalkVerdicts(root: string): TalkVerdicts {
  const path = join(root, TALKS_FILE)
  return existsSync(path) ? (JSON.parse(readFileSync(path, 'utf8')) as { pages: TalkVerdicts }).pages : {}
}

/** Letters and digits only, tags out: a quote is compared by its words. */
export const talkWords = (s: string): string => s.replace(/<[^>]*>/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '')

function isStory(s: QuestStep, v: TalkVerdict | undefined, page: string): boolean {
  return s.kind === 'talk' && (s.receives?.length ?? 0) === 0 && v?.verdict === 'story' && page.includes(talkWords(v.quote))
}

/** The story talks of every page marked. `textOf`: a page's wikitext by its id, undefined when the cache has none. */
export function withStoryTalks(details: QuestDetailIndex, verdicts: TalkVerdicts, textOf: (pageId: number) => string | undefined): QuestDetailIndex {
  const out = { ...details }
  for (const [page, byId] of Object.entries(verdicts)) {
    const d = out[page] as QuestDetailIndex[string] | undefined
    const text = d?.pageId === undefined ? undefined : textOf(d.pageId)
    if (d?.steps === undefined || text === undefined) continue
    const words = talkWords(text)
    out[page] = { ...d, steps: d.steps.map((s) => (isStory(s, byId[s.id], words) ? { ...s, optional: true, story: true } : s)) }
  }
  return out
}
