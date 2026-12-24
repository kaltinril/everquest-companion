/**
 * Which step each warning of a quest page (questCautionLines.ts) belongs to, on the FINAL steps whoever read them: an
 * override's too (`withPageWarnings`, at the end). PURE, no model. Decided by the page alone, by points (`pointsFor`):
 *   - the NPC the warning names (whole name, or the one proper word no other NPC of the quest has: "Anrey", "Danl"), the
 *     NPC its pronoun means (the last one named before it in its line, else in its section), an NPC of its paragraph;
 *   - the item it names (whole name, or a head noun only one item of the quest has: "the harness"), else its paragraph's;
 *   - the step whose own words stand on the warning's line, or in its section (`standsOf`);
 *   - an act that fits the step's kind (give / hand in / eat: a hand-in; say / hail: a talk).
 * A heading, or a warning naming nobody, is about the hand-in nearest to it in its own section. A tie goes to the nearest
 * line. A warning about the quest as a whole ("before starting the quest", "any of the quest turn-ins", "this quest cannot
 * be done at Indifferent"), and one no step is clearly meant by, is the quest's: `QuestDetail.warns`, shown over the steps.
 * One that leans on what is around it ("He will attack at that point") with no step is said nowhere and returned in `left`.
 * Said once: a warning the say lines carry (`QuestSayLine.warn`), or any step's `warn`, or its own step's words already say
 * is left out; a shorter warn or a quiet note of its step that it says in full gives way to it.
 */
import type { QuestDetail, QuestDetailIndex, QuestSayLine, QuestStep } from '../../src/shared/quests/types'
import { questNpcQualifier } from '../../src/shared/quests/questNpcQualifier'
import { QUEST_NPC_TITLES } from '../../src/shared/quests/questSpawn'
import { joinNotes, questStepLineRole } from '../../src/shared/quests/questStepRole'
import { MAX_CAUTION, pageCautions, pageRows, rowSentences, type PageCaution, type PageRow } from './questCautionLines'
import { nearSpelling } from './eozImport'
import { nameCore, normText } from './questReviewText'

/** The longest text of a step's `warn`, or of one of the quest's: two of the page's own warnings joined. */
export const WARN_MAX = 2 * MAX_CAUTION + 2

/** The points a step needs to be the one a warning means. */
const SURE = 6

export interface PlacedCautions {
  detail: QuestDetail
  /** warnings said nowhere: no step is meant and the words need one */
  left: string[]
}

// --- names -----------------------------------------------------------------------------------------------------------

const SPOKEN_TO = /\b(?:hail|give|hand|tell|ask)\s+(?:it to |this to )?(?:him|her)\b/i
const PRONOUN = /\b(?:he|she|him|her|his)\b/i
const ACT_KINDS: [RegExp, QuestStep['kind'][]][] = [
  [/\b(?:give|giving|hand(?:ing|ed)?|turn(?:ing|ed)?[- ]?ins?|turn in|eats?|eaten|accept|trad(?:e|ing)|reward|return|deliver|bring(?:ing)?)\b/i, ['give']],
  [/\b(?:say|hail|talk|dialogue|respond)\b/i, ['talk']],
  [/\b(?:loot|corpse|drops?)\b/i, ['loot', 'kill', 'get']],
  [/\b(?:kill|attacks?|fight|pull|engage|aggro)\b/i, ['kill', 'give', 'talk']],
  [/\b(?:combine|container)\b/i, ['craft']]
]
const HAND_IN = ACT_KINDS[0][0]
/** How a hand-in is done unseen. */
const UNSEEN = /\b(?:hide|hidden|sneak(?:ing)?|feign(?:ed)?(?: death)?)\b/i
const FINAL_HAND_IN = /\bfinal (?:hand|turn)[- ]?in\b/i

/** Words that name no one alone: titles, and plain words of NPC and item names. */
const PLAIN_NAME = new Set([...QUEST_NPC_TITLES, 'spirit', 'dark', 'knight', 'warrior', 'wizard', 'orc', 'goblin', 'gnoll', 'giant', 'froglok', 'iksar', 'slave', 'great', 'lesser', 'small', 'human', 'capt', 'kerran', 'troll', 'ogre', 'dwarf', 'deputy', 'shadow', 'quest', 'this', 'with', 'from', 'high', 'black', 'white', 'king', 'chief'])
const PLAIN_NOUN = new Set(['quest', 'item', 'items', 'reward', 'level', 'faction', 'time', 'step', 'part', 'piece', 'pieces', 'one', 'spell', 'illusion', 'form', 'person'])

const includesName = (norm: string, name: string): boolean => {
  const core = nameCore(name)
  return core !== '' && (norm.includes(` ${core} `) || norm.includes(` ${core}s `) || norm.includes(` ${core} s `))
}

/** Each step NPC's proper words no other step NPC has. */
function shortNames(npcs: readonly string[]): Map<string, string[]> {
  const wordsOf = (n: string): string[] => normText(n).trim().split(' ')
  const uses = new Map<string, number>()
  for (const n of npcs) for (const w of new Set(wordsOf(n))) uses.set(w, (uses.get(w) ?? 0) + 1)
  return new Map(npcs.map((n) => [n, /^[A-Z]/.test(n) ? wordsOf(n).filter((w) => w.length >= 4 && uses.get(w) === 1 && !PLAIN_NAME.has(w)) : []]))
}

/** An item's head noun: `Icon of the High Scale` icon. */
const headNoun = (item: string): string => normText(item.replace(/\([^)]*\)/g, '').split(/\s+(?:of|to|from|for)\s+/i)[0]).trim().split(' ').at(-1) ?? ''

interface Names {
  npcs: string[]
  short: Map<string, string[]>
  /** head nouns only one item of the quest has */
  nouns: Map<string, string>
}

const itemsOf = (s: QuestStep): string[] => [...(s.gives ?? []).map((g) => g.item), ...(s.receives ?? []), ...(s.needs ?? []).map((n) => n.item)]

function namesOf(steps: readonly QuestStep[]): Names {
  const npcs = [...new Set(steps.flatMap((s) => (s.npc ? [s.npc] : [])))]
  const byNoun = new Map<string, Set<string>>()
  for (const item of steps.flatMap(itemsOf)) byNoun.set(headNoun(item), (byNoun.get(headNoun(item)) ?? new Set()).add(nameCore(item)))
  const nouns = new Map([...byNoun].filter(([n, xs]) => n.length >= 4 && xs.size === 1 && !PLAIN_NOUN.has(n)).map(([n, xs]) => [[...xs][0], n]))
  return { npcs, short: shortNames(npcs), nouns }
}

/** Does the text name this NPC: whole, or by a proper word of its own written with a capital? */
function namesNpc(text: string, norm: string, npc: string, names: Names): boolean {
  if (includesName(norm, npc)) return true
  // or written one letter off ("Lord Soptyver" of Lord Soptyvr)
  const near = (w: string): boolean => [...text.matchAll(/\b[A-Z][a-z]{5,}\b/g)].some((m) => nearSpelling(m[0], w))
  return (names.short.get(npc) ?? []).some((w) => near(w) || (norm.includes(` ${w} `) || norm.includes(` ${w}s `)) && new RegExp(`\\b(?:${w[0].toUpperCase()}${w.slice(1)}|${w.toUpperCase()})\\b(?!['’]s)`).test(text))
}

/** 2 when the text names the item whole, 1 by its head noun alone, 0 not at all. */
function namesItem(norm: string, item: string, names: Names): number {
  if (includesName(norm, item)) return 2
  const tail = nameCore(item).split(' ')
  const end = tail.slice(-2)
  if (tail.length > 2 && end.every((x) => x.length >= 4) && norm.includes(` ${end.join(' ')} `)) return 1
  const noun = names.nouns.get(nameCore(item))
  // "the reavers" are no Jade Reaver: a plural counts only where something is handed over
  return noun !== undefined && (norm.includes(` ${noun} `) || (HAND_IN.test(norm) && norm.includes(` ${noun}s `))) ? 1 : 0
}

// --- where each step stands on the page --------------------------------------------------------------------------------

/** Does the row write the step's own words, or a part of them long enough to know it by? */
function sameWords(norm: string, text: string): boolean {
  const own = normText(text)
  const [row, step] = [norm.trim(), own.trim()]
  return step.split(' ').length >= 4 && (norm.includes(step) || (row.split(' ').length >= 5 && own.includes(row)))
}

interface RowText {
  row: PageRow
  norm: string
  /** the headings over it, as normalized words */
  heads: string
}

/** How many of the step's items the row names: one handed over counts more than one got. */
const itemHits = (norm: string, s: QuestStep, names: Names): number =>
  (s.gives ?? []).reduce((n, g) => n + namesItem(norm, g.item, names), 0) + [...(s.receives ?? []), ...(s.needs ?? []).map((n) => n.item)].filter((r) => includesName(norm, r)).length

/** How well a row says a step: its own words, its NPC, its items, its part's heading. */
function rowFit({ row, norm, heads }: RowText, s: QuestStep, names: Names): number {
  const named = s.npc !== undefined && namesNpc(row.text, norm, s.npc, names) ? 3 : 0
  const part = s.part !== undefined && s.part !== '' && heads.includes(nameCore(s.part)) ? 2 : 0
  const found = (sameWords(norm, s.text) ? 10 : 0) + named + Math.min(itemHits(norm, s, names), 6)
  return found === 0 ? 0 : found + part - (row.kind === 'speech' || row.kind === 'say' ? 2 : 0)
}

/** The headings over each row, as normalized words. */
function headsOf(rows: readonly PageRow[]): string[] {
  const stack: { level: number; text: string }[] = []
  return rows.map((r) => {
    if (r.kind === 'heading') {
      while (stack.length > 0 && (stack.at(-1)?.level ?? 0) >= (r.level ?? 2)) stack.pop()
      stack.push({ level: r.level ?? 2, text: normText(r.text) })
    }
    return stack.map((h) => h.text).join('')
  })
}

/** The rows each step stands on: the row that says it best (its home) and every other that names its NPC with an item. */
function standsOf(rows: readonly PageRow[], norms: readonly string[], steps: readonly QuestStep[], names: Names): number[][] {
  const heads = headsOf(rows)
  return steps.map((s) => {
    const fits = rows.map((r, i) => rowFit({ row: r, norm: norms[i], heads: heads[i] }, s, names))
    const top = Math.max(0, ...fits)
    return top < 3 ? [] : fits.flatMap((f, i) => (f === top || f >= 4 ? [i] : []))
  })
}

// --- points -----------------------------------------------------------------------------------------------------------

interface Page {
  rows: readonly PageRow[]
  norms: readonly string[]
  steps: readonly QuestStep[]
  /** the rows each step stands on */
  stands: readonly (readonly number[])[]
  names: Names
  /** the word that tells a step's NPC from another of its name ("mad" and "sane" Kaiaren) */
  which: readonly (string | undefined)[]
}

interface Said {
  c: PageCaution
  norm: string
  para: string
  prev: string
  /** the NPCs the warning names, or else the one its pronoun means */
  named: Set<string>
  meant?: string
}

const HIS = /\b(?:he|him|his)\b/i
const HER = /\b(?:she|her)\b/i

/** Is this NPC called by the other pronoun where the text names them ("If you ask Merko, he will tell you ... However, she's ...")? */
function otherGender(warning: string, text: string, npc: string): boolean {
  const mine = /\b(he|she)\b/i.exec(warning)?.[1].toLowerCase()
  if (mine === undefined) return false
  const own = mine === 'he' ? HIS : HER
  const said = rowSentences(text).filter((x) => includesName(normText(x), npc) || includesName(normText(x), npc.split(' ')[0]))
  const other = mine === 'he' ? HER : HIS
  return other.test(said.at(-1) ?? '') && !own.test(said.at(-1) ?? '')
}

/** The NPC last named before a place: in the words before it on its line, else in the rows over it in its section. */
function lastNamed(c: PageCaution, p: Page): string | undefined {
  // "hail him", "give him": someone a step talks or hands to
  const met = SPOKEN_TO.test(c.text) ? new Set(p.steps.flatMap((s) => (s.npc !== undefined && (s.kind === 'give' || s.kind === 'talk') ? [s.npc] : []))) : undefined
  const who = p.names.npcs.filter((n) => met?.has(n) !== false)
  const lastIn = (said: string): string | undefined => {
    // "on Lucan's orders" is about someone else
    const text = said.replace(/"[^"]*"/g, ' ').replace(/\b[A-Z][\w`]+['’]s\b/g, ' ')
    const norm = normText(text)
    const at = who.filter((n) => !otherGender(c.text, text, n)).filter((n) => namesNpc(text, norm, n, p.names)).map((n) => ({ n, at: Math.max(norm.lastIndexOf(` ${nameCore(n)} `), ...(p.names.short.get(n) ?? []).map((w) => norm.lastIndexOf(` ${w} `))) }))
    return at.sort((a, b) => b.at - a.at)[0]?.n
  }
  const own = lastIn(`${c.before} ${c.prev}`)
  if (own !== undefined || !PRONOUN.test(c.text)) return own
  for (let i = c.row - 1; i >= 0 && p.rows[i].section === p.rows[c.row].section; i--) {
    const n = lastIn(p.rows[i].text)
    if (n !== undefined) return n
  }
  return undefined
}

function saidOf(c: PageCaution, p: Page): Said {
  const norm = normText(`${c.lead ?? ''} ${c.text}`)
  const named = new Set(p.names.npcs.filter((n) => namesNpc(c.text, norm, n, p.names)))
  const meant = named.size === 0 ? lastNamed(c, p) : undefined
  return { c, norm, para: normText(c.para), prev: normText(c.prev), named, ...(meant === undefined ? {} : { meant }) }
}

/** The points for who the warning is about. */
function npcPoints(w: Said, s: QuestStep, p: Page): number {
  if (s.npc === undefined) return 0
  if (w.named.has(s.npc)) return 8
  if (w.meant === s.npc) return PRONOUN.test(`${w.c.text} ${w.c.prev}`) ? 6 : namesStranger(w.c.text, p) ? 2 : 4
  return namesNpc(w.c.para, w.para, s.npc, p.names) ? 3 : 0
}

/** The points for what it is about: an item handed over counts most. */
function itemPoints(w: Said, s: QuestStep, p: Page): number {
  const gives = (s.gives ?? []).map((g) => g.item)
  const others = itemsOf(s).filter((i) => !gives.includes(i))
  const best = (norm: string, items: readonly string[]): number => Math.max(0, ...items.map((i) => namesItem(norm, i, p.names)))
  // which of two alike to take is said where it is got, the rest where it is handed over
  const [given, got] = w.c.shape === 'wrong one' ? [5, 6] : [6, 5]
  const own = Math.max([0, given - 2, given][best(w.norm, gives)], [0, got - 2, got][best(w.norm, others)])
  if (own > 0) return own
  return Math.max([0, 3, 4][best(w.prev, gives)], [0, 2, 3][best(w.prev, others)], [0, 1, 2][best(w.para, gives)], [0, 0, 1][best(w.para, others)])
}

/** The points for one row the step stands on: the warning's own line, its section, how near. */
function rowPoints(home: number, w: Said, p: Page): number {
  const far = Math.abs(home - w.c.row)
  const near = -Math.min(far, 20) * 0.05
  if (far === 0) return 5
  if (p.rows[home].section !== p.rows[w.c.row].section) return near
  // a heading is about what comes under it
  return (p.rows[w.c.row].kind === 'heading' && home < w.c.row ? 0 : 2) + (far <= 2 ? 1 : 0) + near
}

const placePoints = (w: Said, i: number, p: Page): number => (p.stands[i].length === 0 ? 0 : Math.max(...p.stands[i].map((home) => rowPoints(home, w, p))))

/** Who spawns or attacks: `An enraged walrus spawns and attacks you.` */
const SUBJECT = /^\W*(?:an?|the) ((?:[\w`']+ ){1,3}?[\w`']+) (?:will )?(?:then )?(?:spawns?|attacks?)\b/i

/** Capitalised runs of two words or more both texts write ("Seafarer's Roost"), or who spawns. */
function sharesPhrase(a: string, b: string): boolean {
  const norm = normText(b)
  const who = SUBJECT.exec(a)?.[1]
  if (who !== undefined && norm.includes(normText(who))) return true
  return (a.match(/\b[A-Z][a-z][\w'`’]*(?:\s+(?:of|the)\s+[A-Z][\w'`’]*|\s+[A-Z][a-z][\w'`’]*)+/g) ?? []).some((run) => norm.includes(normText(run)))
}

/** 2 when the act is this kind of step's own, 1 when it can happen on it, -2 when it is another kind's. */
function fits(text: string, s: QuestStep): number {
  const acts = ACT_KINDS.filter(([re]) => re.test(text)).map(([, kinds]) => (kinds[0] === s.kind ? 2 : Number(kinds.includes(s.kind))))
  return acts.length === 0 ? 0 : Math.max(...acts) || -2
}
/** A step that draws a box of its own: no story talk, no caution line. */
const draws = (s: QuestStep): boolean => s.story !== true && (s.kind !== 'other' || questStepLineRole(s).role === 'action') && s.role !== 'story' && s.role !== 'advice'

/** Is the warning about the other of two NPCs of one name: "Sane Kaiaren" on the hand-in to the mad one? What it is not to
 *  be confused with is no sign. */
const otherOne = (w: Said, i: number, p: Page): boolean => {
  if (w.norm.includes(' confused with ')) return false
  const says = (word: string | undefined): boolean => word !== undefined && w.norm.includes(` ${word} `)
  return p.which[i] !== undefined && !says(p.which[i]) && p.steps.some((s, k) => s.npc === p.steps[i].npc && says(p.which[k]))
}

function pointsFor(w: Said, i: number, p: Page): number {
  const s = p.steps[i]
  if (otherOne(w, i, p)) return 0
  const about = npcPoints(w, s, p) + itemPoints(w, s, p) + (w.named.size === 0 && sharesPhrase(w.c.text, s.text) ? 5 : 0)
  return about + placePoints(w, i, p) + fits(w.c.text, s) + (draws(s) ? 1 : -4) + (s.optional === true ? (about < 8 ? -2 : -1) : 0)
}

/** The step nearest a warning that names nobody, in its own section: a heading's is below it, a line's above it. */
function nearestStep(w: Said, p: Page, ok: (s: QuestStep) => boolean, reach = Infinity): number {
  const row = p.rows[w.c.row]
  const down = row.kind === 'heading'
  const mine = p.steps.flatMap((s, i) => (ok(s) ? p.stands[i].filter((home) => p.rows[home].section === row.section).map((home) => ({ i, home })) : []))
  const side = mine.filter((x) => (down ? x.home >= w.c.row : x.home <= w.c.row))
  const far = (x: { home: number }): number => Math.abs(x.home - w.c.row)
  const pick = (side.length > 0 || reach < Infinity ? side : mine).filter((x) => far(x) <= reach).sort((a, b) => far(a) - far(b) || (down ? a.i - b.i : b.i - a.i))[0]
  return pick?.i ?? -1
}

/** Kinds of warning that are about the step right above them when they name nobody. */
const LOCAL = new Set(['attacks', 'fails', 'lost', 'do not', 'make sure'])

/** Does it name a party no step has: a name of two words, or a lone one past the sentence's first word that a verb follows? */
function namesStranger(text: string, p: Page): boolean {
  const norm = p.steps.map((s) => normText(`${s.text} ${s.npc ?? ''} ${s.zone ?? ''}`)).join('')
  return [...text.matchAll(/(?<=[a-z,] )[A-Z][a-z]{3,}\b/g)].some((m) => !norm.includes(normText(m[0])))
}

const isGive = (s: QuestStep): boolean => s.kind === 'give' && draws(s)

/** The step with the most points, or -1 when none is sure or two are as likely as each other. */
function likeliest(w: Said, p: Page): number {
  const pts = p.steps.map((_, i) => pointsFor(w, i, p))
  const top = Math.max(0, ...pts)
  const best = pts.indexOf(top)
  if (top < SURE || best < 0) return -1
  const aboutItem = itemPoints(w, p.steps[best], p)
  // about the NPC alone: his first step of those that fit it as well
  const b = p.steps[best]
  const same = (s: QuestStep): boolean => s.npc === b.npc && s.optional === b.optional && fits(w.c.text, s) >= fits(w.c.text, b)
  if (aboutItem === 0 && b.npc !== undefined) return pts.findIndex((x, i) => x >= top - 1 && same(p.steps[i]))
  const near = pts.findIndex((x, i) => x === top && i > best)
  if (near < 0 || placePoints(w, best, p) > 0) return best
  // no guess between two, but a warning about an item is said where the item first comes up, one NPC's two hand-ins in a row are one visit
  const visit = near <= best + 2 && b.npc !== undefined && p.steps[near].npc === b.npc
  return !NEEDS_PLACE.test(w.c.text) && (visit || aboutItem >= 5) ? best : -1
}

/** The step a warning is about, or -1. `prior`: where the warning before it on its line went. */
function stepOf(w: Said, p: Page, prior: number): number {
  // a reading that kept its words as a quiet note has placed it
  const noted = p.steps.findIndex((s) => draws(s) && w.c.flagged.some((x) => saysAlready(s.note, x, 0.9)))
  if (noted >= 0) return noted
  if (FINAL_HAND_IN.test(w.c.text)) return p.steps.map((s) => isGive(s) && s.optional !== true).lastIndexOf(true)
  if (prior >= 0 && w.named.size === 0 && w.meant === undefined) return prior
  const best = likeliest(w, p)
  if (best >= 0) return best
  if (w.named.size > 0) return -1
  const gives = p.steps.filter(isGive)
  if (HAND_IN.test(w.c.text) || UNSEEN.test(w.c.text)) return gives.length === 1 ? p.steps.indexOf(gives[0]) : nearestStep(w, p, (s) => isGive(s) || (s.kind === 'other' && draws(s) && HAND_IN.test(s.text)), 6)
  return LOCAL.has(w.c.shape) && !namesStranger(w.c.text, p) ? nearestStep(w, p, draws, 3) : -1
}

// --- the quest as a whole ----------------------------------------------------------------------------------------------

/** Words about the whole quest. */
const WHOLE_QUEST = /\b(?:start(?:ing)?|begin(?:ning)?|do|doing|complete|get|got) (?:this|the) (?:entire |whole )?(?:quest|task)\b(?! items?)|\bany of the quest\b|\b(?:this|the) (?:\w+ )?quest (?:can ?not|can not|is|has been|does not|cannot|appears|seems|doesn't)\b|\bthis (?:is not a|seems to be a broken) quest\b|\bquest (?:has been )?removed\b|\bbe completed at\b|\bno reward (?:available|for (?:bards|rogues))\b/i
/** Words that need the line around them: at quest level they say nothing. */
const NEEDS_PLACE = /^\W*(?:he|she|it|they|this(?! can ?not)|that|these|those|then|however|but|once|after|upon|also|otherwise|careful|just|watch out|be (?:very )?careful)\b|\b(?:at this point|this (?:part|one|time)|to do this|here|him|her)\b/i

const isWhole = (w: Said): boolean => WHOLE_QUEST.test(w.c.text) && !/\bstill complete\b/i.test(w.c.text) && !(w.named.size > 0 && HAND_IN.test(w.c.text))

// --- said once -----------------------------------------------------------------------------------------------------------

const PLAIN = new Set(['that', 'this', 'with', 'from', 'will', 'have', 'there', 'they', 'them', 'then', 'when', 'where', 'which', 'also', 'into', 'just', 'your', 'before', 'confused'])
/** A text's longer words, folded: a plural `s` off, one word for handing over. */
const wordsOf = (s: string): string[] =>
  normText(s)
    .replace(/ (?:turn(?:ing)?|hand(?:ing)?|give|giving) (?:ins? |into |over )?/g, ' give ')
    .trim()
    .split(' ')
    .filter((x) => (x.length >= 4 || x === 'not') && !PLAIN.has(x))
    .map((x) => (x.length > 4 && x.endsWith('s') ? x.slice(0, -1) : x))

/** Does this text say the warning already: `share` of the warning's longer words in it? */
export function saysAlready(text: string | undefined, warning: string, share = 0.7): boolean {
  if (text === undefined || text === '') return false
  const words = [...new Set(wordsOf(warning))]
  const have = new Set(wordsOf(text))
  return words.length > 0 && words.filter((x) => have.has(x)).length >= share * words.length
}

/** Every warning the say lines carry (questPageWarns.ts shows them on their step). */
const sayWarns = (lines: readonly QuestSayLine[] | undefined): string[] => (lines ?? []).flatMap((l) => [...(l.warn ?? []), ...(l.giveWarn ?? [])])

/** Does a step's warn state this sentence: most of its words, or the words it was cut from? */
export const warned = (warn: string | undefined, sentence: string): boolean => warn !== undefined && (saysAlready(warn, sentence, 0.6) || rowSentences(warn).some((x) => normText(sentence).includes(normText(x).trim())))

/** The warning without the sentences already said; undefined when nothing is left. */
function unsaid(c: PageCaution, said: (sentence: string) => boolean): string | undefined {
  const fresh = c.flagged.filter((x) => !said(x))
  if (fresh.length === 0) return undefined
  return fresh.length === c.flagged.length ? c.text : fresh.join(' ')
}

/** The step without the sentences of its quiet note that are said now. */
function lessNote(s: QuestStep, said: (sentence: string) => boolean): QuestStep {
  const all = s.note === undefined ? [] : rowSentences(s.note)
  const kept = all.filter((x) => !said(x))
  if (kept.length === all.length) return s
  const { note: _note, ...rest } = s
  return kept.length === 0 ? rest : { ...rest, note: kept.join(' ') }
}

/** Puts a warning on its step; a quiet note that says no more gives way, on another step (a story talk's) only word for word. */
function putWarn(steps: QuestStep[], at: number, text: string): void {
  steps.forEach((s, i) => (steps[i] = lessNote(s, (x) => (i === at ? saysAlready(text, x) : normText(text).includes(normText(x))))))
  steps[at] = { ...steps[at], warn: joinNotes(steps[at].warn, text) }
}

/** Kinds of warning a quiet note says well enough. */
const MILD = new Set(['fails', 'careful', 'make sure', 'wrong one'])

/** Has a reading kept a mild warning as a quiet note? Then it is shown. */
const inNote = (steps: readonly QuestStep[], c: PageCaution): boolean => MILD.has(c.shape) && c.flagged.every((x) => steps.some((s) => saysAlready(s.note, x, 0.9)))

/** Is the warning on another step for the same NPC (or for nobody the warning tells apart)? */
const elsewhere = (steps: readonly QuestStep[], w: Said, at: number, x: string): boolean =>
  steps.some((s) => warned(s.warn, x) && (normText(s.warn ?? '').includes(normText(x)) || at < 0 || w.meant === undefined || s.npc === undefined || s.npc === w.meant || s.npc === steps[at].npc))

function pageOf(steps: readonly QuestStep[], rows: readonly PageRow[]): Page {
  const norms = rows.map((r) => normText(r.text))
  const names = namesOf(steps)
  const which = steps.map((s) => questNpcQualifier({ quest: { steps: [...steps] } }, 'quest', s.id))
  return { rows, norms, steps, stands: standsOf(rows, norms, steps, names), names, which }
}

/** The page's warnings on the steps they are about, the whole quest's in `warns`. */
export function withPageCautions(detail: QuestDetail, rows: readonly PageRow[], cautions: readonly PageCaution[]): PlacedCautions {
  const p = pageOf(detail.steps ?? [], rows)
  const steps = [...p.steps]
  const quest: string[] = []
  const left: string[] = []
  // a step of its own, or a caution line shown with the step after it
  const isStep = (x: string): boolean => steps.some((s) => s.story !== true && normText(s.text).includes(normText(x)))
  const inText = (at: number, x: string): boolean => isStep(x) || (at >= 0 ? saysAlready(steps[at].text, x, 0.9) : steps.some((s) => saysAlready(s.text, x, 0.75)))
  const said = (w: Said, at: number, x: string): boolean => [...sayWarns(detail.sayLines), ...quest].some((t) => saysAlready(t, x)) || elsewhere(steps, w, at, x) || inText(at, x)
  const put = (w: Said, at: number, whole: boolean): void => {
    const text = !whole && inNote(steps, w.c) ? undefined : unsaid(w.c, (x) => said(w, at, x))
    if (text === undefined) return
    if (at >= 0) putWarn(steps, at, text)
    else if (!whole && steps.length > 0 && NEEDS_PLACE.test(text)) left.push(text)
    else quest.push(w.c.lead === undefined ? text : `${w.c.lead} ${text}`)
  }
  let prior = { row: -1, at: -1 }
  for (const c of cautions) {
    const w = saidOf(c, p)
    const whole = isWhole(w)
    const at = whole ? -1 : stepOf(w, p, prior.row === c.row ? prior.at : -1)
    prior = { row: c.row, at }
    put(w, at, whole)
  }
  const moved = steps.some((s, i) => s !== p.steps[i])
  return { detail: { ...detail, ...(moved ? { steps } : {}), ...(quest.length > 0 ? { warns: quest } : {}) }, left }
}

/**
 * Every quest with the warnings its page states, on the FINAL steps: after the overrides, the talks marked as only the
 * page's story (questTalks.ts) and the names written as our record's. A passage an owner override leaves out of the guide
 * (`guideCuts`) warns of nothing. Run by scripts/build-quest-pack.mts, not by `buildQuestPack`: the review's corpus
 * compares a reading with the rule-read steps alone, and no stored hash moves.
 */
export function withPageWarnings(details: QuestDetailIndex, textOf: (pageId: number) => string | undefined): QuestDetailIndex {
  const out: QuestDetailIndex = {}
  for (const [page, d] of Object.entries(details)) {
    const text = d.pageId === undefined ? undefined : textOf(d.pageId)
    const rows = pageRows((d.guideCuts ?? []).reduce((t, cut) => t.split(cut).join(''), text ?? ''))
    const cautions = pageCautions(rows)
    out[page] = cautions.length > 0 ? withPageCautions(d, rows, cautions).detail : d
  }
  return out
}
