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

// ---- after a hand-in ---------------------------------------------------------------------------------------------
//
// A HAND-IN'S FOLLOW-UP IS ITS OWN STEP (owner, 2026-12-08, Shaman Epic: he gave Bondl Felligan the Tiny Gem, Bondl walked
// out of the sewers and asked "Are you gonna let me buy some booze with this or not?"; he said "not" and Bondl left: "did
// we not scrape something, he disappeared on me?"; then, on the hand-in marked Done: "i feel like this needs to be a 2nd
// step. turn in, and then the messages, or at least show me the messages"). The walkthrough's say lines to the hand-in's
// NPC that come after the hand-in (the parser's `gave`: the hand-in line between a say line and the one before it,
// scripts/sources/questSay.ts) become a talk step right after the hand-in: the NPC, the short bold lines between the
// hand-in and the say as its lead-in, the say lines in order (each a /say copy), its own Done.
//   * WHICH HAND-IN: a step with that NPC whose items the `gave` line names (`Give Bondl the "Tiny Gem".`); the first such
//     step in step order, once.
//   * A "Hail" right after the hand-in line is no follow-up: the page sent the player to the NPC (Warrior Epic's "Take
//     the book over to his brother ... Tenal Redblade", then "Hail, Tenal Redblade"), the hand-in comes after the talk.
//   * WHICH LINES: from that say line on, the lines to the same NPC (a line naming no NPC follows the one before it), up to
//     a "Hail", another hand-in or another NPC; at most MAX_CHAIN. Lines another step already says are that step's.

/** A hand-in's follow-up talk (`questAfterGives`): the say lines in order, and the walkthrough's lead-in when short. */
export interface QuestAfterGive {
  says: string[]
  lead?: string
}

/** The lead-in as shown: `Next, wait for him ...` reads `Wait for him ...`. */
function leadText(lead: readonly string[] | undefined): string | undefined {
  const t = (lead ?? [])
    .join(' ')
    .replace(/^(?:next|then|now|after that|afterwards|afterward)\s*,?\s*/i, '')
    .trim()
  return t === '' ? undefined : t[0].toUpperCase() + t.slice(1)
}

/** Each hand-in step's follow-up talk, by step id (THE RULE above). */
export function questAfterGives(steps: readonly QuestStep[], lines: readonly QuestSayLine[]): Map<string, QuestAfterGive> {
  const out = new Map<string, QuestAfterGive>()
  if (!lines.some((l) => l.gave !== undefined)) return out
  const taken = new Set(steps.flatMap((s) => (s.npc !== undefined && s.say !== undefined ? questSayPhrases(s.say).map((p) => `${questTalkNpcKey(s.npc ?? '')}\n${wordsKey(p)}`) : [])))
  // each line's NPC: its own, else the one its "Hail" greets, else the line before's
  let who: string | undefined
  const keys = lines.map((l) => {
    const hailed = HAIL.exec(l.say.trim())?.[1]
    who = l.npc ?? hailed ?? who
    return { key: who === undefined ? '' : questTalkNpcKey(who), hail: hailed !== undefined }
  })
  const used = new Set<string>()
  lines.forEach((l, i) => {
    const key = keys[i].key
    // a "Hail" after the hand-in line greets the NPC the page sent the player to: the hand-in comes after it
    if (l.gave === undefined || key === '' || keys[i].hail) return
    const gave = l.gave.toLowerCase()
    const step = steps.find((s) => !used.has(s.id) && s.npc !== undefined && questTalkNpcKey(s.npc) === key && (s.gives ?? []).some((g) => g.item.trim() !== '' && gave.includes(g.item.toLowerCase())))
    if (step === undefined) return
    const says: string[] = []
    for (let j = i; j < lines.length && says.length < MAX_CHAIN; j++) {
      if (j > i && (keys[j].key !== key || keys[j].hail || lines[j].gave !== undefined)) break
      says.push(lines[j].say)
    }
    if (says.some((s) => taken.has(`${key}\n${wordsKey(s)}`))) return
    used.add(step.id)
    const lead = leadText(l.lead)
    out.set(step.id, lead === undefined ? { says } : { says, lead })
  })
  return out
}

/** The id of a hand-in's follow-up step: the hand-in's own, marked (stored ticks key on it). */
export const questAfterGiveId = (handInId: string): string => `${handInId}~after`

/**
 * The quest's steps with each hand-in's follow-up talk right after it (`questAfterGives`): a talk step to the same NPC
 * whose words are the last say line (the talk rule ticks it from the log, questTalk.ts) and whose `chain` is them all.
 */
export function questStepsWithAfterGives(steps: readonly QuestStep[], lines: readonly QuestSayLine[]): { steps: QuestStep[]; after: Map<string, QuestAfterGive> } {
  const found = questAfterGives(steps, lines)
  if (found.size === 0) return { steps: [...steps], after: new Map() }
  const after = new Map<string, QuestAfterGive>()
  const out = steps.flatMap((s, i): QuestStep[] => {
    const f = found.get(s.id)
    if (f === undefined) return [s]
    const id = questAfterGiveId(s.id)
    after.set(id, f)
    // between this step and the next in order: a fraction keeps every later order as it was
    const next = steps[i + 1]?.order
    const order = next !== undefined && next > s.order ? (s.order + next) / 2 : s.order + 0.5
    const text = `After the hand-in, talk to ${s.npc ?? 'the NPC'}${f.lead === undefined ? '' : `: ${f.lead}`}`
    const talk: QuestStep = {
      id,
      order,
      kind: 'talk',
      text,
      say: f.says[f.says.length - 1],
      ...(s.part === undefined ? {} : { part: s.part }),
      ...(s.npc === undefined ? {} : { npc: s.npc }),
      ...(s.zone === undefined ? {} : { zone: s.zone }),
      ...(s.loc === undefined ? {} : { loc: s.loc })
    }
    return [s, talk]
  })
  return { steps: out, after }
}
