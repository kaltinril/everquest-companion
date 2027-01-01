/**
 * Patterns are checked here with `new RegExp` and run by the engine (the Rust `regex` crate). Where
 * the two only spell a thing differently (`{C}`, `[^]`, `[[]`) the engine rewrites it
 * (`alerts_js_pattern.rs`). What is left has no equivalent there, and an alert with it never fires.
 * `tests/fixtures/alert-patterns.json` holds both sides to the same answers.
 */

/** The most repeats of one piece (`.{1,200}`): far above any log line, far under what the engine refuses as too big. */
const MAX_REPEAT = 1000

const LOOKAROUND = 'Look-ahead, look-behind and back-references do not work here'

/** A group name the engine takes: a letter or `_`, then letters, digits and `_`. */
const GROUP_NAME = /^[\p{Alphabetic}_][\p{Alphabetic}\p{N}_]*$/u

/** The problem with the escape whose text after the backslash is `rest`. */
function escapeProblem(rest: string, inClass: boolean): string | null {
  if (/^[1-9]/.test(rest) || (!inClass && rest.startsWith('k<'))) return LOOKAROUND
  if (/^0\d/.test(rest)) return 'Octal codes such as \\012 do not work here'
  if (/^u[dD][89a-fA-F][0-9a-fA-F]{2}/.test(rest)) return 'Half of a two-part character (\\uD83D) does not work here'
  return null
}

/** The problem with the group opening at the start of `rest`; `names` collects the names so far. */
function groupProblem(rest: string, names: Set<string>): string | null {
  if (/^\(\?<?[=!]/.test(rest)) return LOOKAROUND
  const name = /^\(\?<([^>]*)>/.exec(rest)?.[1]
  if (name === undefined) return null
  if (!GROUP_NAME.test(name)) return `Use only letters, digits and _ in the group name ${name}`
  if (names.has(name)) return `Two groups are named ${name}`
  names.add(name)
  return null
}

function repeatProblem(rest: string): string | null {
  const m = /^\{(\d+)(?:,(\d*))?\}/.exec(rest)
  return m !== null && Math.max(Number(m[1]), Number(m[2] ?? 0)) > MAX_REPEAT ? `Repeat at most ${String(MAX_REPEAT)} times` : null
}

/**
 * Why the engine cannot run a pattern JavaScript accepts, in the editor's words, or null when it can.
 * A `(?=` inside `[...]` and an escaped backslash before a digit are ordinary text, so the pattern is
 * walked rather than searched.
 */
export function enginePatternProblem(src: string): string | null {
  const names = new Set<string>()
  let inClass = false
  for (let i = 0; i < src.length; i++) {
    let problem: string | null = null
    if (src[i] === '\\') {
      problem = escapeProblem(src.slice(i + 1), inClass)
      i++
    } else if (inClass) inClass = src[i] !== ']'
    else if (src[i] === '[') inClass = true
    else if (src[i] === '(') problem = groupProblem(src.slice(i), names)
    else if (src[i] === '{') problem = repeatProblem(src.slice(i))
    if (problem !== null) return problem
  }
  return null
}

export const engineCannotRun = (src: string): boolean => enginePatternProblem(src) !== null

/** The pattern of a `/.../` field value, or null for a plain one. */
export function patternOfField(value: string): string | null {
  return value.length >= 2 && value.startsWith('/') && value.endsWith('/') ? value.slice(1, -1) : null
}
