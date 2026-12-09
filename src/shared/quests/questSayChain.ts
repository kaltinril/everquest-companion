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
import type { QuestLoc, QuestSayLine, QuestStep } from './types'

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

export const wordsKey = (say: string): string => questTalkWords(say).join(' ')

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

//   * TRAVEL AND WAIT IN PROSE (owner, 2026-12-08, Shaman Epic's Opaque Gem to Ooglyn: "our steps a bit lacking, no?"; he
//     then followed Ooglyn back to shore and left the wait spot): the parser's `go`, the first plain-prose instruction
//     after the hand-in ("Follow Ooglyn. She will swim past a ruined boat ... at location -1600, +4200. If you
//     accidentally lose her, just go to the location."), is the follow-up's lead-in. When the say line after it is a
//     "Hail" to an NPC that has no step of its own (Srafen the Soaked), the follow-up is the talk to that NPC: the hand-in
//     is the step whose NPC the hand-in line or the instruction names and whose item the hand-in line names a word of
//     ("Give her the gem."). A guide that loses you ("If you accidentally lose her") reads "She leaves after; stay at the
//     spot."

/** A hand-in's follow-up talk (`questAfterGives`): the say lines in order, the walkthrough's lead-in when short, and the
 *  NPC talked to when it is not the hand-in's (a "Hail" to an NPC with no step, after a travel or wait instruction). */
export interface QuestAfterGive {
  says: string[]
  lead?: string
  npc?: string
}

/** The lead-in as shown: `Next, wait for him ...` reads `Wait for him ...`. */
function leadText(lead: readonly string[] | undefined): string | undefined {
  const t = (lead ?? [])
    .join(' ')
    .replace(/^(?:next|then|now|after that|afterwards|afterward)\s*,?\s*/i, '')
    .trim()
  return t === '' ? undefined : t[0].toUpperCase() + t.slice(1)
}

/** "If you accidentally lose her": the guide goes on without you. */
const LOSE_RE = /\b(?:lose|lost)\s+(her|him|them)\b/i
const PRONOUN: Record<string, string> = { her: 'She leaves', him: 'He leaves', them: 'They leave' }

/** A prose instruction as a lead-in, with "She leaves after; stay at the spot." when it follows a guide who can lose you. */
export function questGoLead(go: string | undefined): string | undefined {
  const t = leadText(go === undefined ? undefined : [go])
  if (t === undefined) return undefined
  const lost = /\bfollow\b/i.test(t) ? LOSE_RE.exec(t)?.[1]?.toLowerCase() : undefined
  return lost === undefined ? t : `${t} ${PRONOUN[lost]} after; stay at the spot.`
}

/** A lead-in that sends the player to another zone. */
const TRAVEL_RE = /\b(?:head|travel|go|run|port)\s+(?:back\s+)?to\s+(?:the\s+)?[A-Z]/

/** A location in a lead-in: `location -1600, +4200` (the game's /loc order, y then x). */
export function questLeadLoc(text: string | undefined): QuestLoc | undefined {
  const m = /\b(?:loc(?:ation)?|at)\s*\(?\s*([+-]?\d+(?:\.\d+)?)\s*,\s*([+-]?\d+(?:\.\d+)?)/i.exec(text ?? '')
  return m === null ? undefined : { y: Number(m[1]), x: Number(m[2]) }
}

const STOP = new Set(['the', 'of', 'and', 'a', 'an', 'to', 'in'])
const wordsOf = (name: string): string[] => name.toLowerCase().split(/[^a-z0-9`']+/).filter((w) => w.length >= 3 && !STOP.has(w))
const hasWord = (text: string, w: string): boolean => new RegExp(`(?:^|[^a-z0-9])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:[^a-z0-9]|$)`).test(text)

/** The hand-in a "Hail"-after line's hand-in line belongs to: its NPC named in the hand-in line or the instruction, a word
 *  of its item in the hand-in line. */
function namedHandIn(steps: readonly QuestStep[], l: QuestSayLine, used: ReadonlySet<string>): QuestStep | undefined {
  const gave = (l.gave ?? '').toLowerCase()
  const raw = `${l.gave ?? ''} ${l.go ?? ''}`
  const text = raw.toLowerCase()
  return steps.find((s) => {
    if (used.has(s.id) || s.npc === undefined || (s.gives ?? []).length === 0) return false
    // the whole name, article off ("the wandering spirit"), or its first word as a name ("Follow Ooglyn"; never "spirit")
    const whole = s.npc.toLowerCase().replace(/^(?:a|an|the)\s+/, '')
    const first = s.npc.trim().split(/\s+/)[0].replace(/[^\w]/g, '')
    const named = text.includes(whole) || (/^[A-Z]/.test(first) && first.length >= 4 && new RegExp(`\\b${first}\\b`).test(raw))
    return named && (s.gives ?? []).some((g) => wordsOf(g.item).some((w) => hasWord(gave, w)))
  })
}

export interface LineKey {
  key: string
  hail: boolean
  who?: string
}

/** Each line's NPC: its own, else the one its "Hail" greets, else the line before's. */
export function lineKeys(lines: readonly QuestSayLine[]): LineKey[] {
  let who: string | undefined
  return lines.map((l) => {
    const hailed = HAIL.exec(l.say.trim())?.[1]
    who = l.npc ?? hailed ?? who
    return { key: who === undefined ? '' : questTalkNpcKey(who), hail: hailed !== undefined, ...(who === undefined ? {} : { who }) }
  })
}

/** That NPC's own hand-in step taking the item a say line's `gave` names (`Give Bondl the "Tiny Gem".`). */
function ownGaveStep(steps: readonly QuestStep[], l: QuestSayLine, k: LineKey, used: ReadonlySet<string>): QuestStep | undefined {
  if (k.hail) return undefined
  const gave = (l.gave ?? '').toLowerCase()
  return steps.find((s) => !used.has(s.id) && s.npc !== undefined && questTalkNpcKey(s.npc) === k.key && (s.gives ?? []).some((g) => g.item.trim() !== '' && gave.includes(g.item.toLowerCase())))
}

/** The hand-in step a say line's `gave` names: that NPC's own (`ownGaveStep`), else `namedHandIn`'s. */
export function gaveStep(steps: readonly QuestStep[], l: QuestSayLine, k: LineKey, used: ReadonlySet<string>): QuestStep | undefined {
  return ownGaveStep(steps, l, k, used) ?? namedHandIn(steps, l, used)
}

/** From line `i` on, the lines to its NPC, up to a "Hail", another hand-in or another NPC; at most MAX_CHAIN. */
function chainFrom(lines: readonly QuestSayLine[], keys: readonly LineKey[], i: number): string[] {
  const says: string[] = []
  for (let j = i; j < lines.length && says.length < MAX_CHAIN; j++) {
    if (j > i && (keys[j].key !== keys[i].key || keys[j].hail || lines[j].gave !== undefined)) break
    says.push(lines[j].say)
  }
  return says
}

interface AfterCtx {
  steps: readonly QuestStep[]
  lines: readonly QuestSayLine[]
  keys: LineKey[]
  taken: ReadonlySet<string>
  stepNpcs: ReadonlySet<string>
  used: Set<string>
}

/**
 * Whether line `i` opens a follow-up and of which kind: null for none (no hand-in before it, no NPC); true for another
 * NPC's talk after travel or a wait. A "Hail" after the hand-in line greets the NPC the page sent the player to: the
 * hand-in comes after it, unless the walkthrough says to travel or wait first and that NPC has no step of its own (TRAVEL
 * AND WAIT IN PROSE).
 */
function awayAt(c: AfterCtx, i: number): boolean | null {
  const l = c.lines[i]
  const { key, hail } = c.keys[i]
  if (l.gave === undefined || key === '') return null
  if (!hail) return false
  return l.go !== undefined && !c.stepNpcs.has(key) ? true : null
}

/** Line `i`'s follow-up, when it opens one: its hand-in step and the talk. */
function afterAt(c: AfterCtx, i: number): { step: QuestStep; after: QuestAfterGive } | undefined {
  const l = c.lines[i]
  const { key, who } = c.keys[i]
  const away = awayAt(c, i)
  if (away === null) return undefined
  const step = away ? namedHandIn(c.steps, l, c.used) : ownGaveStep(c.steps, l, c.keys[i], c.used)
  if (step === undefined) return undefined
  const says = chainFrom(c.lines, c.keys, i)
  if (says.some((s) => c.taken.has(`${key}\n${wordsKey(s)}`))) return undefined
  const lead = questGoLead(l.go) ?? leadText(l.lead)
  return { step, after: { says, ...(lead === undefined ? {} : { lead }), ...(away && who !== undefined ? { npc: who } : {}) } }
}

/** Each hand-in step's follow-up talk, by step id (THE RULE above). */
export function questAfterGives(steps: readonly QuestStep[], lines: readonly QuestSayLine[]): Map<string, QuestAfterGive> {
  const out = new Map<string, QuestAfterGive>()
  if (!lines.some((l) => l.gave !== undefined)) return out
  const c: AfterCtx = {
    steps,
    lines,
    keys: lineKeys(lines),
    taken: new Set(steps.flatMap((s) => (s.npc !== undefined && s.say !== undefined ? questSayPhrases(s.say).map((p) => `${questTalkNpcKey(s.npc ?? '')}\n${wordsKey(p)}`) : []))),
    stepNpcs: new Set(steps.flatMap((s) => (s.npc === undefined ? [] : [questTalkNpcKey(s.npc)]))),
    used: new Set<string>()
  }
  lines.forEach((_, i) => {
    const found = afterAt(c, i)
    if (found === undefined) return
    c.used.add(found.step.id)
    out.set(found.step.id, found.after)
  })
  return out
}

/** The id of a hand-in's follow-up step: the hand-in's own, marked (stored ticks key on it). */
export const questAfterGiveId = (handInId: string): string => `${handInId}~after`

/** The follow-up talk step for hand-in `s` at `order`. Another NPC's talk keeps neither the hand-in's spot nor, after a
 *  journey ("Head to the Rathe Mountains"), its zone. */
function afterStep(s: QuestStep, f: QuestAfterGive, order: number): QuestStep {
  const npc = f.npc ?? s.npc
  const other = f.npc !== undefined
  return {
    id: questAfterGiveId(s.id),
    order,
    kind: 'talk',
    text: `After the hand-in, talk to ${npc ?? 'the NPC'}${f.lead === undefined ? '' : `: ${f.lead}`}`,
    say: f.says[f.says.length - 1],
    ...(s.part === undefined ? {} : { part: s.part }),
    ...(npc === undefined ? {} : { npc }),
    ...(s.zone === undefined || (other && TRAVEL_RE.test(f.lead ?? '')) ? {} : { zone: s.zone }),
    ...(s.loc === undefined || other ? {} : { loc: s.loc })
  }
}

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
    after.set(questAfterGiveId(s.id), f)
    // between this step and the next in order: a fraction keeps every later order as it was
    const next = steps[i + 1]?.order
    return [s, afterStep(s, f, next !== undefined && next > s.order ? (s.order + next) / 2 : s.order + 0.5)]
  })
  return { steps: out, after }
}
