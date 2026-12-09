// shared/quests/questSayChain.ts — A TALK STEP SHOWS THE WALKTHROUGH'S "You say" LINES TO ITS NPC (owner, 2026-12-08,
// on the Shaman Epic's first step, the Tiny Gem from a lesser spirit: "why doesn't our quest step say these? fix it if
// we can"). The page pastes the whole talk (`You say, 'Hail, a lesser spirit'`, `'Yes'`, `'He threatened my life'`,
// `'Who are you?'`, `'I wish to know more'`), a wrong answer ends it, yet the step's own line ("Begin quest by talking
// to a lesser spirit ...") gives no words, so the step showed none: the say lines sat only on the Start card. Pure.
//
// THE RULE: a talk step with an NPC and no words of its own, that starts no sub-quest and is no hail step (those tick
// from the log their own way, questTalk.ts), gets the page's say lines to that NPC, in page order, display only (the
// node's `say`, which the talk rule reads, stays the step's own).
//   * WHOSE LINE: the NPC the parser read from the reply; a line with none belongs to the NPC its "Hail X" greets, and
//     the lines after it to the same NPC until another NPC is named (`a greater spirit` has no mob page, so its replies
//     name no known speaker).
//   * A TALK is a run of lines to one NPC; a "Hail" opens a new one. A run holding words another step of the quest says
//     to that NPC is that step's ("what favor" on Kargek Redblade), never this one's.
//   * One such step for the NPC takes every run left, a run opening with "Hail" first (the Wizard Epic's short
//     walkthrough pastes only "I agree." before the long one's "Hail, Solomen"); several take one run each when the
//     counts agree, else none (no guessing which talk is which). Steps whose lines say the same, brackets aside (the
//     page's Post-Revamp and Pre-Revamp checklists both say "Talk to Solomen ..., receive a note. [OPTIONAL...") are one
//     talk; two talks getting the same item stay two (Bard Reports' watch reports and North Gate reports).
//   * At most MAX_CHAIN lines: the page's start of the talk.

import { questTalkNpcKey, questTalkWords } from './questTalk'
import { questSayPhrases } from './questSay'
import type { QuestSayLine, QuestStep } from './types'

/** The most say lines one step shows (the Shaman's lesser spirit takes 5, its greater spirits 8). */
export const MAX_CHAIN = 10

/** A greeting: `Hail, a lesser spirit`, `hail Jennus Lyklobar`, `Hail a greater spirit.` */
const HAIL = /^hail,?\s+(.+?)[.!]?$/i

interface Run {
  key: string
  says: string[]
  hail: boolean
}

/** The page's say lines as talks: runs of lines to one NPC, by its talk key. */
function runsOf(lines: readonly QuestSayLine[]): Run[] {
  const runs: Run[] = []
  let who: string | undefined
  for (const l of lines) {
    const hailed = HAIL.exec(l.say.trim())?.[1]
    const next = l.npc ?? hailed ?? who
    if (next === undefined) continue
    who = next
    const key = questTalkNpcKey(next)
    const last = runs.at(-1)
    if (last?.key === key && hailed === undefined) last.says.push(l.say)
    else runs.push({ key, says: [l.say], hail: hailed !== undefined })
  }
  return runs
}

const wordsKey = (say: string): string => questTalkWords(say).join(' ')

/** A step's line with its [bracketed] and (parenthesized) notes out, as words: two checklists' copies of one talk match. */
export function questSayChainSame(text: string): string {
  return wordsKey(text.replace(/\[[^\]]*(?:\]|$)/g, ' ').replace(/\([^)]*(?:\)|$)/g, ' '))
}

/** A talk step for `questSayChains`: `same` is its line as `questSayChainSame` gives it, so two checklists' copies of
 *  one talk are one. */
export interface QuestSayChainTalk {
  id: string
  npc: string
  same?: string
}

/**
 * Each wordless talk step's say lines (THE RULE), by step id. `talks`: the quest's talk steps with an NPC and no words,
 * no sub-quest, no hail list, in step order. `claimed`: the quest's steps that do give words, each with its NPC.
 */
export function questSayChains(talks: readonly QuestSayChainTalk[], claimed: readonly { npc: string; say: string }[], lines: readonly QuestSayLine[]): Map<string, string[]> {
  const out = new Map<string, string[]>()
  if (talks.length === 0 || lines.length === 0) return out
  const taken = new Set(claimed.flatMap((c) => questSayPhrases(c.say).map((p) => `${questTalkNpcKey(c.npc)}\n${wordsKey(p)}`)))
  const free = runsOf(lines).filter((r) => !r.says.some((s) => taken.has(`${r.key}\n${wordsKey(s)}`)))
  // per NPC, its talks in step order; each talk is the step ids getting the same thing
  const byNpc = new Map<string, Map<string, string[]>>()
  for (const t of talks) {
    const key = questTalkNpcKey(t.npc)
    if (key === '') continue
    const talksOf = byNpc.get(key) ?? new Map<string, string[]>()
    const same = t.same === undefined || t.same === '' ? `#${t.id}` : t.same
    talksOf.set(same, [...(talksOf.get(same) ?? []), t.id])
    byNpc.set(key, talksOf)
  }
  const cap = (says: readonly string[]): string[] => says.slice(0, MAX_CHAIN)
  const give = (ids: readonly string[], says: string[]): void => ids.forEach((id) => out.set(id, says))
  for (const [key, talksOf] of byNpc) {
    const runs = free.filter((r) => r.key === key)
    const steps = [...talksOf.values()]
    if (runs.length === 0) continue
    if (steps.length === 1) give(steps[0], cap([...runs.filter((r) => r.hail), ...runs.filter((r) => !r.hail)].flatMap((r) => r.says)))
    else if (steps.length === runs.length) steps.forEach((ids, i) => give(ids, cap(runs[i].says)))
  }
  return out
}

/** What `questStepSayChains` reads of a step's node. */
interface ChainNode {
  kind: string
  say?: string | undefined
  starts?: readonly string[] | undefined
  hails?: readonly string[] | undefined
}

/** A quest's steps to `questSayChains`: its wordless talk nodes (no words, sub-quest or hail list) and the steps that
 *  do give words; each chain by step id, none empty. */
export function questStepSayChains(steps: readonly QuestStep[], nodeOf: (id: string) => ChainNode | undefined, lines: readonly QuestSayLine[]): Map<string, string[]> {
  const talks = steps.flatMap((s): QuestSayChainTalk[] => {
    const n = nodeOf(s.id)
    if (s.npc === undefined || n?.kind !== 'talk' || (n.say ?? '').trim() !== '' || (n.starts?.length ?? 0) > 0 || (n.hails?.length ?? 0) > 0) return []
    return [{ id: s.id, npc: s.npc, same: questSayChainSame(s.text) }]
  })
  const claimed = steps.flatMap((s) => (s.npc !== undefined && s.say !== undefined && s.say.trim() !== '' ? [{ npc: s.npc, say: s.say }] : []))
  return questSayChains(talks, claimed, lines)
}
