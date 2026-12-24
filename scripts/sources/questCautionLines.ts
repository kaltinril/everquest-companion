/**
 * The sentences of a quest page that warn the player, in the page's own words (owner, 2026-12-24: "Fix missed warnings but
 * fix the code that misses it"). PURE, no model. questSay.ts reads a WARNING / NOTE / DO NOT sentence only between two
 * "You say" lines and never a heading; this reads the whole page: headings, bold, coloured, list and plain lines, a page
 * with no "You say" at all. Which step each goes to: questCautionPlace.ts.
 *
 * A sentence warns when it is one of a closed list (`CAUTION_SHAPES`), each a way the player loses time or items:
 *   marked      an editor's marker opens it (`WARNING:`, `ATTENTION:`, `CAUTION:`, `IMPORTANT:`, `Be warned`)
 *   do not      a capital DO NOT / Do NOT / DON'T, or a plain "do not / never" before a quest act (give, say, kill, zone ...)
 *   lost        an NPC eats or keeps the item, it is lost, not accepted or not given back, no reward, the quest starts over
 *   fails       the turn-in, the event or the quest fails; something "will not work"
 *   attacks     someone attacks or turns on the player at this point
 *   wrong one   a wrong item or NPC easily taken for the right one
 *   careful     "beware", "be careful", "watch out" with what of
 *   make sure   "make sure / be sure" about the hand-in itself, a free slot, or with what goes wrong otherwise
 * Never one: an NPC's or the player's words (a chat line, a quotation), game text (an indented line, a receipt), a table,
 * a writer's tale (first person), "you do not need to", a question.
 */
import { stripMarkup } from './questPage'
import { isChatLine } from './questSay'

/** The longest warning kept in one piece; a longer run is cut between its sentences. */
export const MAX_CAUTION = 300

export interface PageRow {
  kind: 'heading' | 'prose' | 'speech' | 'say'
  /** 0-based line of the page */
  line: number
  text: string
  /** the heading rows over it, as one number that changes at each heading */
  section: number
  /** a heading's depth */
  level?: number
}

export interface PageCaution {
  /** the page's words, trimmed to the warning, its marker and brackets off */
  text: string
  /** the page's instruction it leans on (`Then give him the spell.` before `He will attack you.`): a step says it already */
  lead?: string
  /** the warning's own sentences, without one it leans on */
  flagged: string[]
  /** the index of its row in `pageRows` */
  row: number
  /** the sentences of its own line before it, the last of them (a bracket's own sentence), and the whole line */
  before: string
  prev: string
  para: string
  shape: string
}

interface Shape {
  name: string
  re: RegExp
  /** what the same sentence says that makes it no warning */
  not?: RegExp
}

const ACTS = String.raw`giv(?:e|ing)|hand(?:ing)?|turn(?:ing)?(?! (?:at|left|right|around|off|on|back)\b)|trade|say(?:ing)?|tell|hail|loot|eat|sell|destroy|delete|drop|zone|log|camp|follow|chase|kill|attack|engage|proceed|return|start|us(?:e|ing)|hide|enter|combine|release|try|buy|trust|let`
const MARK = 'WARNING|ATTENTION|CAUTION|IMPORTANT|REMINDER|BEWARE'

/** An editor's marker: the words in capitals, or capitalised with a mark after them; first in the sentence or a bracket. */
const MARKER_RE = new RegExp(String.raw`(?:^|[([]|:)[^\w([]*(?:(?:${MARK})(?:\s+NOTE)?(?![\w'])(?!,)|(?:Warning|Attention|Caution|Important|Reminder|Beware|warning)(?:\s+[Nn]ote)?\s*(?:[:!*]|-\s))`)
/** A sentence only about standing: the step's faction marks say it. */
const FACTION_ONLY = /\b(?:lose|losing|lost|loses|mess with)\b[^.]{0,60}\b(?:faction|standing|ally)\b|(?<!\bno )\bfaction hits?\b|\bhit to\b[^.]*\bfactions?\b/i

export const CAUTION_SHAPES: readonly Shape[] = [
  { name: 'marked', re: MARKER_RE },
  { name: 'marked', re: /\b(?:be warned that|word of warning)\b|^\W*(?:be warned|fair warning)\b/i },
  { name: 'do not', re: /\b(?:DO|Do|do|MUST|must|SHOULD|You)\s+\*{0,2}NOT\b(?! improve)|\bDON'T\b|\bDon'T\b|\bNEVER\b/, not: /\bexample\b|\bbe confused\b/i },
  { name: 'do not', re: new RegExp(String.raw`(?:^\W*|[,;:(.!-]\s*|\b(?:so|and|but|then|just|please|you (?:must|should)|also|careful|sure)\s+)(?:do not|(?<!\bor just )don'?t|never|not to|must not|should not)\s+(?:\w+ly\s+|even\s+|ever\s+)?(?:${ACTS})\b`, 'i') },
  { name: 'lost', re: /\b(?:eats?|ate)\s+(?:your|my|the|it|them|any|all|these|those|an?|heads|onyx\w*)\b|\b(?:be|been|was|were|gets?|got)\s+eaten\b|\beating it\b/i, not: /\beaten by\b|\bharm touch\b|^(?!.*\b(?:if|with|will|would|may|might|at|also|doesn't|otherwise)\b).*\beats (?:it|the|an?)\b/i },
  { name: 'lost', re: /\byou(?:'ll| will| may| might| would| can)?\s+(?:also\s+)?lose\b(?=\s*(?:[.!,]|your|the|it|them|this|that|one|all))/i, not: /\bin return\b|\bcan never lose\b|\bif you lose\b|\bget (?:the |your |it )?(?:\w+ )?back\b|\bgain faction\b/i },
  { name: 'lost', re: /\bwill (?:be lost|disappear)\b(?! and reappear)|\b(?:other|rest|extra)\b[^.]*\bbe lost\b/i },
  { name: 'lost', re: /\b(?:not|n't|never)\s+(?:be\s+)?accept(?:ed|s)?\b/i },
  { name: 'lost', re: /\b(?:not|n't)\s+(?:return|give)\s+(?:the|it|your|them|you|a)\b[^.]*\b(?:back|orb|items?|note|reward|without)\b/i },
  { name: 'lost', re: /\bno reward\b|\b(?:not|n't) (?:give|get|receive) (?:you )?(?:a |any |the )?(?:reward|credit|experience|quest item)\b|\bonly (?:get|be|receive) (?:credit|rewarded)\b/i },
  { name: 'lost', re: /\b(?:have to|has to|must|need to|forced to|result in you having to)\s+(?:\w+\s+)?(?:start\b[^.]{0,30}\bover|restart|redo|repeat)\b/i },
  { name: 'fails', re: /\b(?:quest|event|war|turn[- ]?ins?|hand[- ]?ins?|trigger)\s+(?:will|to|would|may)\s+(?:\w+\s+)?fail\b|\byou will fail\b|\bquest will not be given\b/i },
  { name: 'fails', re: /\b(?:will|do|does)\s+not\s+work\b|\b(?:won't|don't|doesn't)\s+work\b/i },
  { name: 'fails', re: /\b(?:will|does|can|is) NOT\b|\b(?:WILL|CAN)(?: ?NOT)\b/, not: /\b(?:attack|aggro|assist|able to see|be confused|need|true|as good|multiquested|MQ'?d?)\b/i },
  { name: 'attacks', re: /\b(?:will|may|might)\s+(?:\w+\s+){0,2}(?:attack|aggro)\b(?! (?:on )?(?:him|her|it|them|each|the|and|if provoked|[A-Z]))|\battacks? you\b|\b(?:immediately|and) attacks\b(?! [A-Z])|\b(?:get|be) attacked\b(?! by)/i, not: /\bnone of\b|\bunless\b|\bnot (?:\w+ )?(?:attack|aggro)\b/i },
  { name: 'wrong one', re: /\bnot (?:to )?be confused with\b|\bconfused with\b|\bwrong (?:items?|npc|mobs?|ones?|golem|version|person|catman|mug|name|character)\b|\bnot the right\b|\b(?:loot|giv(?:e|ing)|click|hand|are|you want)\b[^.]{0,30}\b(?:right|correct) (?:item|one|npc|mob)s?\b|\bwill not take the\b/i, not: /\bif you choose\b|\brefuses to allow\b|\bwould be the wrong\b/i },
  { name: 'wrong one', re: /\b(?:[Ll]oot|[Gg]iv(?:e|ing)|[Cc]lick|[Hh]and|you want|get)\b[^.]{0,30}\bNOT /, not: /\bwill reward you\b/ },
  { name: 'careful', re: /^\W*(?:just\s+)?(?:beware|careful|be (?:\w+ )?careful|watch out|remember(?=,| that| to))\b|\b(?:but|so|though|and|also|must|to)\W+(?:be (?:very )?careful|watch out)\b|\bbe careful (?:of|not|with)\b|\bbeware (?:of|the|if)\b/i, not: /\bhappy \w+ing\b/i },
  { name: 'make sure', re: /\b(?:make|be) sure\b[^.]*\b(?:or|otherwise|before|at the same time|hand|turn|trade|loot the right|not to|you are (?:not )?in|slots?|inventory)\b|\bbefore\b[^.]*\b(?:make|be) sure\b/i }
]

/** Words that make a sentence no warning whatever its shape: a thing not needed, a question, a tale. */
const NOT_NEEDED_RE = /\b(?:do not|don'?t|does not|doesn't|not)\*?\s+(?:actually |really |even )?(?:need|have to|want|mind|care|worry|expect|bother|hesitate|know|think|forget)\b/i
const TALE_RE = /\b(?:I|I'm|I'll|I've|I'd|we|we're|us|our|me|my)\b|\bRemember,? [A-Z]\w+ (?:\w+ )?said\b|\b(?:was called|need confirmation|up until this part)\b|\bConfirmed \d|\b[Tt]he following is\b|^\W*Your reward\b|\bappears to be quite formidable\b|\bglowers at you\b/
const QUOTED_RE = /"[^"]*"|(?<![A-Za-z])'[^']*'(?![A-Za-z])/g

/** The shape a sentence has, or undefined when it is no warning. */
export function cautionShape(sentence: string): string | undefined {
  const bare = sentence.replace(QUOTED_RE, (q) => ' '.repeat(q.length))
  // a lead-in's words come after it; a tale is the writer's own; a hit on a faction is the faction marks' business
  if (/[?:]\s*$/.test(bare) || TALE_RE.test(bare) || FACTION_ONLY.test(bare)) return undefined
  const shape = CAUTION_SHAPES.find((s) => s.re.test(bare) && s.not?.test(bare) !== true)
  if (shape === undefined || (shape.name !== 'marked' && NOT_NEEDED_RE.test(bare))) return undefined
  return shape.name
}

const TABLE_OPEN = /^\s*[:*]*\s*\{\|/
const TABLE_CLOSE = /^\s*\|\}/
const HEADING = /^\s*(={2,})\s*(.*?)\s*=*\s*$/
const NO_PROSE = /^\s*(?:\{\{[^{}]*\}\}\s*)+$|^\s*(?:<\/?[a-z][^>]*>\s*)+$|^\s*\[\[(?:category|file|image):/i

/** The kind of one line outside tables and receipts, or undefined for a line with nothing said. */
function rowKind(raw: string, text: string): PageRow['kind'] | undefined {
  if (text === '' || NO_PROSE.test(raw)) return undefined
  if (HEADING.test(raw)) return 'heading'
  if (/^you say\b/i.test(text)) return 'say'
  // an indented line is the game's own text, a colon-led one mostly an NPC's: prose only when it is set apart
  const led = /^[ \t]/.test(raw) || (/^\s*:/.test(raw) && !/^\s*:+\s*(?:'''|''|\(|\*|<b>|NOTE|Note|WARNING)/.test(raw))
  return isChatLine(raw) || led || /^['"]/.test(text) ? 'speech' : 'prose'
}

/** Reads a page's lines in turn: is this one in a table or a faction receipt? */
function setApart(): (raw: string) => boolean {
  let table = 0
  let receipt = false
  return (raw) => {
    if (TABLE_OPEN.test(raw)) table++
    if (/<div[^>]*facblock/i.test(raw)) receipt = true
    const skip = table > 0 || receipt || /^\W*your faction standing/i.test(raw)
    if (TABLE_CLOSE.test(raw)) table = Math.max(0, table - 1)
    if (/<\/div>/i.test(raw)) receipt = false
    return skip
  }
}

/** A page's lines as rows: tables, receipts and lines that say nothing left out, each with its section. */
export function pageRows(wikitext: string): PageRow[] {
  const out: PageRow[] = []
  const apart = setApart()
  let section = 0
  wikitext.split('\n').forEach((raw, line) => {
    if (apart(raw)) return
    const heading = HEADING.exec(raw)?.[2]
    const text = stripMarkup((heading ?? raw).replace(/<\/?nowiki>/gi, '').replace(/\[\[:/g, '[[')).replace(/^[\s:;*#]+/, '').trim()
    const kind = rowKind(raw, text)
    if (kind === undefined) return
    if (kind === 'heading') section++
    const level = HEADING.exec(raw)?.[1].length
    out.push({ kind, line, text, section, ...(level === undefined ? {} : { level }) })
  })
  return out
}

const KEEP = String.fromCharCode(0xe000)
/** A line's sentences; a shortened title (`Capt. Linarius`) ends none. */
export function rowSentences(text: string): string[] {
  return text
    .replace(/\b(Capt|Lt|Sgt|St|Mr|Mrs|Dr|vs|approx|i\.e|e\.g|eg|ie|loc)\.\s/gi, `$1.${KEEP}`)
    .split(/(?<=[.!?]["')\]*]{0,2})\s+(?=["'([*]*[A-Z0-9])/)
    .map((s) => s.split(KEEP).join(' ').trim())
    .filter((s) => s !== '')
}

/** A sentence that leans on the one before it: a pronoun, or what happens otherwise. */
const LEANS_RE = /^\W*(?:he|she|it(?! is (?:be )?(?:advis|possible|recommend))|they|this|that|these|those|thus|otherwise|does not work|if (?:he|she|it|they|not|so|you do|that)|doing so|because|just be careful because)\b/i
/** The sentence before says when or what: the condition of a short one (`If he doesn't respond your faction is too low. Do
 *  not give him the pot.`), or a short one naming who "them" is (`Some quest items are edible.`). */
const sayWhen = (before: string, s: string): boolean => {
  const size = (x: string): number => x.split(' ').length
  return (/^\W*if\b/i.test(before) && size(s) <= 9 && !/\bif\b/i.test(s)) || (size(before) <= 6 && /\bthem\b/i.test(s) && !ACT_RE.test(before))
}
/** A marker with nothing after it: `WARNING!`. */
const BARE_MARK = /^\W*(?:warning|attention|caution|important|reminder|beware|watch out|note)\W*$/i

const LABEL_RE = new RegExp(String.raw`^[^A-Za-z0-9"']*(?:(?:super |duper |very )*(?:${MARK}|important|warning|attention|caution|reminder|(?:faction )?note|edit|info for \w+)(?:\s+note)?(?:\s+and change)?(?![\w'])(?:\s*[^\sA-Za-z0-9"'(,.][^A-Za-z0-9"'(]*|(?=\s+Get\b)))+`, 'i')

/** A bracket the cut left half: its closer ends the words, its opener falls. */
function unclosed(t: string): string {
  let depth = 0
  for (let i = 0; i < t.length; i++) {
    if ('(['.includes(t[i])) depth++
    if (')]'.includes(t[i]) && --depth < 0) return t.slice(0, i).trim()
  }
  return depth > 0 ? t.replace(/^\(|\s*[([][^()[\]]*$/g, '') : t
}

/** `Kill him - but don't let him run`: what comes after the dash. */
const DASHED_RE = /^([^()]{1,60}?)\s-+\s(?:but\s+)?((?:do not|don'?t|never|be careful|make sure|beware)\b.{8,})$/i

/** A sentence whose bracket, or whose end after a dash, alone warns (`Loot the crown (Do not let Natasha get the last hit ...)`): that part. */
function bracketAlone(sentence: string): string {
  const dashed = DASHED_RE.exec(sentence)
  if (dashed !== null && ACT_RE.test(dashed[1]) && cautionShape(dashed[1]) === undefined && cautionShape(dashed[2]) !== undefined) return dashed[2].charAt(0).toUpperCase() + dashed[2].slice(1)
  const inside = [...sentence.matchAll(/\(((?:[A-Z*]|(?:do|don't|never|make|be|beware|if|you|he|she|it|not|at)\b)[^()]{11,})(?:\)|$)/g)].filter((m) => cautionShape(m[1]) !== undefined)
  if (inside.length !== 1) return sentence
  const rest = sentence.replace(inside[0][0], ' ').trim()
  return rest === '' || cautionShape(rest) !== undefined ? sentence : inside[0][1].trim()
}

/** A warning's words as shown: the marker, an editor's arrows and brackets off, a capital first. */
export function cautionWords(text: string): string {
  let t = text.trim()
  const at = MARKER_RE.exec(t)
  // a marker inside a bracket of the page's instruction: the warning is the bracket's
  if (at !== null && at.index > 0) t = t.slice(at.index)
  t = unclosed(t.replace(LABEL_RE, '').replace(/^[^A-Za-z0-9"'(]+/, '')).replace(/(?:[\s<>*:-]|;-?|:\s*\()+$/, '')
  if (/^\([^()]*\)[.!]?$/.test(t)) t = t.replace(/^\(|\)(?=[.!]?$)/g, '')
  return t.charAt(0).toUpperCase() + t.slice(1)
}

/** The last sentence of the run that starts at `k`. */
function runEnd(sentences: readonly string[], shapes: readonly (string | undefined)[], k: number): number {
  // a bare "WARNING!" is about the sentence after it
  let to = BARE_MARK.test(sentences[k]) && k + 1 < sentences.length ? k + 1 : k
  while (to + 1 < sentences.length && shapes[to + 1] !== undefined) to++
  return to
}

/** The runs of warning sentences of one row, each with what it leans on, as [from, to] sentence positions. */
function runsOf(sentences: readonly string[], shapes: readonly (string | undefined)[]): [number, number][] {
  const out: [number, number][] = []
  for (let k = 0; k < sentences.length; k++) {
    const leans = k > 0 && LEANS_RE.test(sentences[k])
    // what it leans on is a writer's tale: nothing to stand on
    if (shapes[k] === undefined || (leans && TALE_RE.test(sentences[k - 1]))) continue
    const to = runEnd(sentences, shapes, k)
    const free = k > (out.at(-1)?.[1] ?? -1) + 1
    out.push([free && (leans || sayWhen(sentences[k - 1], sentences[k])) ? k - 1 : k, to])
    k = to
  }
  return out
}

/** A sentence that opens with an act: the step it stands on says it. */
const ACT_RE = /^\W*(?:(?:now|then|next|first|finally|also|again),?\s+)?(?:give|hand|turn in|take|kill|slay|loot|obtain|collect|buy|purchase|say|tell|hail|talk|speak|return|bring|combine|go|inside|head|find|run|follow|open|use|wait|begin|travel)\b/i

const joined = (xs: readonly string[]): string => cautionWords(xs.map(bracketAlone).join(' '))

type Words = Pick<PageCaution, 'text' | 'lead' | 'flagged'>

/** A run's words in pieces within MAX_CAUTION, with the instruction the first leans on apart. */
function runWords(sentences: readonly string[], shapes: readonly (string | undefined)[], [from, to]: [number, number]): Words[] {
  const out: Words[] = []
  const lead = shapes[from] === undefined && ACT_RE.test(sentences[from]) && !BARE_MARK.test(sentences[from]) ? joined([sentences[from]]) : undefined
  let at = lead === undefined ? from : from + 1
  while (at <= to) {
    let end = at
    while (end < to && joined(sentences.slice(at, end + 2)).length <= MAX_CAUTION) end++
    const flagged = sentences.slice(at, end + 1).filter((s, i) => shapes[at + i] !== undefined && !BARE_MARK.test(s)).map((s) => joined([s]))
    if (flagged.length > 0) out.push({ text: joined(sentences.slice(at, end + 1)), flagged, ...(lead !== undefined && out.length === 0 ? { lead } : {}) })
    at = end + 1
  }
  return out
}

/** The words right beside a run: the sentence before it, and for one whose bracket alone warns the rest of its sentence. */
function contextOf(sentences: readonly string[], [from]: [number, number]): string {
  const own = sentences[from]
  const alone = bracketAlone(own)
  const after = /^\([^()]*\)[.!]?$/.test(own.trim()) ? (sentences[from + 1] ?? '') : ''
  return alone === own && after === '' ? (sentences[from - 1] ?? '') : `${own.replace(alone, ' ')} ${after}`
}

/** Every warning of the page, in page order. */
export function pageCautions(rows: readonly PageRow[]): PageCaution[] {
  const out: PageCaution[] = []
  rows.forEach((r, row) => {
    if (r.kind !== 'prose' && r.kind !== 'heading') return
    const sentences = rowSentences(r.text)
    const shapes = sentences.map(cautionShape)
    for (const run of runsOf(sentences, shapes)) {
      const shape = shapes.slice(run[0], run[1] + 1).find((s) => s !== undefined) ?? ''
      const before = sentences.slice(0, run[0]).join(' ')
      for (const words of runWords(sentences, shapes, run)) if ((words.text.match(/[A-Za-z]{3,}/g) ?? []).length >= 3) out.push({ ...words, row, before, prev: contextOf(sentences, run), para: r.text, shape })
    }
  })
  return out
}
