// shared/quests/questPageWarns.ts — THE WALKTHROUGH'S WARNINGS ON THE STEP THEY BELONG TO (owner, 2026-12-08, Shaman Epic: he
// followed Ooglyn back toward shore and left the wait spot because no step told him not to: "again our steps are lacking
// important information and warnings"). Every WARNING, NOTE, "DO NOT" or "Do NOT" sentence of the walkthrough's own prose
// (bold or not; the parser, scripts/sources/questSay.ts `warningsOf`) is kept on the say line it sits nearest after in page
// order (`warn`), or, after a part's heading and before its hand-in line, on that hand-in (`giveWarn`). Here each goes to
// the step that says that line (its own words, its say chain, a hand-in's follow-up) or to the hand-in step the line's
// `gave` names (questSayChain.ts `gaveStep`). Shown visibly on the step panel and as one short line on the overlay, never
// behind a fold or a hover. A travel instruction after a hand-in whose say line another step already owns becomes that
// step's lead-in. Pure.

import { gaveStep, lineKeys, questAfterGiveId, questGoLead, wordsKey } from './questSayChain'
import { questTalkNpcKey } from './questTalk'
import { questNodeSays } from './questSay'
import type { TNode } from './questTemplate'
import type { QuestSayLine, QuestStep } from './types'

/** The short line for a wait the walkthrough warns NPCs will try to pull you off ("Do NOT move from this spot", "Some of
 *  the following NPC's will tell you to follow them ... DO NOT."). */
export const QUEST_WARN_LURE = "Don't move: NPCs will try to lure you away"

const MOVE_RE = /\b(?:do not|don't)\s+(?:move|leave)\b/i
const FOLLOW_RE = /\bnpc'?s?\b[^.]*\bfollow\b|\bfollow\b[^.]*\bnpc'?s?\b/i
/** The overlay's longest warning. */
const SHORT = 90

/** The step's warnings as shown: `QUEST_WARN_LURE` first when they say both "don't move" and that NPCs ask you to follow. */
export function questWarnLines(warns: readonly string[] | undefined): string[] {
  const all = [...(warns ?? [])]
  if (all.length === 0) return []
  const lure = all.some((w) => MOVE_RE.test(w)) && all.some((w) => FOLLOW_RE.test(w) || /\blure|\btrick/i.test(w))
  return lure ? [QUEST_WARN_LURE, ...all] : all
}

/** The overlay's one short warning line: the first shown, cut, with how many more ('' when none). */
export function questWarnShort(warns: readonly string[] | undefined): string {
  const lines = questWarnLines(warns)
  if (lines.length === 0) return ''
  const first = lines[0].length <= SHORT ? lines[0] : lines[0].slice(0, SHORT - 1).trimEnd() + '…'
  return lines.length > 1 ? `${first} (+${String(lines.length - 1)} more)` : first
}

export interface QuestStepPageWarns {
  /** the walkthrough's warnings, by step id, in page order */
  warns: Map<string, string[]>
  /** a travel instruction after a hand-in, by the step that says the line after it (no follow-up of its own) */
  leads: Map<string, string>
}

/** Each step's warnings and travel lead-in (THE RULE above). `saysOf` is a step's say lines (questSay.ts `questNodeSays`). */
export function questStepPageWarns(steps: readonly QuestStep[], saysOf: (id: string) => readonly string[], lines: readonly QuestSayLine[]): QuestStepPageWarns {
  const warns = new Map<string, string[]>()
  const leads = new Map<string, string>()
  if (!lines.some((l) => l.warn !== undefined || l.giveWarn !== undefined || l.go !== undefined)) return { warns, leads }
  const keys = lineKeys(lines)
  // each say line's step: the first in step order that says it to that NPC, else the first that says it at all
  const byNpc = new Map<string, string>()
  const byWords = new Map<string, string>()
  for (const s of steps) {
    const npc = s.npc === undefined ? '' : questTalkNpcKey(s.npc)
    for (const say of saysOf(s.id)) {
      const w = wordsKey(say)
      if (w === '') continue
      if (!byNpc.has(`${npc}\n${w}`)) byNpc.set(`${npc}\n${w}`, s.id)
      if (!byWords.has(w)) byWords.set(w, s.id)
    }
  }
  const add = (id: string | undefined, xs: readonly string[] | undefined): void => {
    if (id === undefined || xs === undefined) return
    warns.set(id, [...new Set([...(warns.get(id) ?? []), ...xs])])
  }
  const after = new Set(steps.map((s) => s.id).filter((id) => id.endsWith(questAfterGiveId(''))))
  const orderOf = new Map(steps.map((s) => [s.id, s.order]))
  // a line no step says: the first step to its NPC at or after the step of the last line one did say (page order)
  let at = -Infinity
  const nearest = (key: string): string | undefined => {
    if (key === '') return undefined
    const same = steps.filter((s) => s.npc !== undefined && questTalkNpcKey(s.npc) === key)
    return (same.find((s) => s.order >= at) ?? same.at(-1))?.id
  }
  lines.forEach((l, i) => {
    const w = wordsKey(l.say)
    const said = byNpc.get(`${keys[i].key}\n${w}`) ?? byWords.get(w)
    if (said !== undefined) at = Math.max(at, orderOf.get(said) ?? at)
    const owner = said ?? (l.warn !== undefined || l.giveWarn !== undefined ? nearest(keys[i].key) : undefined)
    add(owner, l.warn)
    if (l.giveWarn !== undefined) add(gaveStep(steps, l, keys[i], new Set())?.id ?? owner, l.giveWarn)
    const lead = questGoLead(l.go)
    if (lead !== undefined && owner !== undefined && !after.has(owner)) leads.set(owner, lead)
  })
  return { warns, leads }
}

/** A step's own node, not a shared gate or another quest's. */
function ownNode(nodes: ReadonlyMap<string, TNode>, id: string): TNode | undefined {
  const n = nodes.get(id)
  return n === undefined || n.kind === 'gate' || n.kind === 'quest' ? undefined : n
}

/** The step tree's nodes get their warnings (`pageWarns`) and, with none of their own, a travel lead-in (`afterLead`). */
export function questAddPageWarns(steps: readonly QuestStep[], nodes: ReadonlyMap<string, TNode>, lines: readonly QuestSayLine[]): void {
  const saysOf = (id: string): string[] => {
    const n = ownNode(nodes, id)
    return n === undefined ? [] : questNodeSays(n)
  }
  const { warns, leads } = questStepPageWarns(steps, saysOf, lines)
  for (const [id, w] of warns) {
    const n = ownNode(nodes, id)
    if (n !== undefined) n.pageWarns = [...new Set([...(n.pageWarns ?? []), ...w])]
  }
  for (const [id, lead] of leads) {
    const n = ownNode(nodes, id)
    if (n !== undefined && n.afterLead === undefined) n.afterLead = lead
  }
}
