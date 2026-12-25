// A HOVER TEXT IS SHORT (STYLE_GUIDE.md, "Hovers and links"; owner, 2026-10-21: "a single 7-15 word sentence";
// 2026-12-24, on the 31 longest cut to one sentence: "The shoerter hover text is good though"). New text has 7 to 15
// words. This fails over 25, so the longest never come back; the ones of 16 to 25 words are old and wait for their turn.
//
// What it reads: words written at the hover itself, in a `.tsx` under src/renderer: `title`, `tip`, `hint`, `hover` (and
// names that end so) on a tag, and the same names inside a tag's own value (a ViewToggle's `options`) or in a list of
// options typed `ViewChoiceOption`. Plain strings, `+`, templates and both sides of a condition; a value the app fills in
// counts as one word.
//
// What it cannot read: words kept in another constant or built by a function. Some of those are still long
// (docs/community/audits/2026-12-24-style-guide-gaps.md, "Long hovers").

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import ts from 'typescript'

const ROOT = 'src/renderer'
const MOST_WORDS = 25

/** `file (under src/renderer): first words` -> why it may be longer. Empty, and meant to stay so. */
const EXEMPT = new Map<string, string>([])

/** The names that carry a hover. Not `onHover` (a handler) or `tailTitle` (an overlay's spoken name, never a hover). */
const isHoverName = (name: string): boolean => /^(title|tip|hint|hover)$/.test(name) || /^(?!on[A-Z]|tailTitle).+(Title|Tip|Hint|Hover)$/.test(name)

const wordCount = (text: string): number => text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length

const longer = (a: string, b: string): string => (wordCount(b) > wordCount(a) ? b : a)

/** The longest words an expression can show; what is not written there reads as one word. */
function wordsOf(e: ts.Expression): string {
  if (ts.isStringLiteralLike(e)) return e.text
  if (ts.isParenthesizedExpression(e)) return wordsOf(e.expression)
  if (ts.isConditionalExpression(e)) return longer(wordsOf(e.whenTrue), wordsOf(e.whenFalse))
  if (ts.isTemplateExpression(e)) return e.templateSpans.reduce((said, s) => said + wordsOf(s.expression) + s.literal.text, e.head.text)
  if (ts.isBinaryExpression(e)) {
    const [left, right] = [wordsOf(e.left), wordsOf(e.right)]
    return e.operatorToken.kind === ts.SyntaxKind.PlusToken ? left + right : longer(left, right)
  }
  return 'X'
}

interface Hover {
  line: number
  text: string
}

/** A ViewToggle's options kept beside the component: `const MODES: readonly ViewChoiceOption<Mode>[] = [...]`. */
const isOptionList = (node: ts.Node, sf: ts.SourceFile): boolean => ts.isVariableDeclaration(node) && node.type?.getText(sf).includes('ViewChoiceOption') === true

/** Every hover text written in a source file. */
function hoversIn(source: string): Hover[] {
  const sf = ts.createSourceFile('page.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const out: Hover[] = []
  const visit = (node: ts.Node, inTag: boolean): void => {
    const add = (value: ts.Expression): void => {
      out.push({ line: sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1, text: wordsOf(value) })
    }
    if (ts.isJsxAttribute(node) && node.initializer !== undefined && isHoverName(node.name.getText(sf))) {
      const value = ts.isJsxExpression(node.initializer) ? node.initializer.expression : node.initializer
      if (value !== undefined) add(value)
    } else if (inTag && ts.isPropertyAssignment(node) && isHoverName(node.name.getText(sf))) add(node.initializer)
    ts.forEachChild(node, (child) => visit(child, inTag || ts.isJsxAttribute(node) || isOptionList(node, sf)))
  }
  visit(sf, false)
  return out
}

test(`no hover text written in the page has more than ${String(MOST_WORDS)} words`, () => {
  const pages = readdirSync(ROOT, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.tsx'))
  const hovers = pages.flatMap((f) => hoversIn(readFileSync(`${ROOT}/${f}`, 'utf8')).map((h) => ({ ...h, file: f.replaceAll('\\', '/') })))
  // A walk that finds nothing would read as a pass.
  assert.ok(hovers.length > 500, `the scan found only ${String(hovers.length)} hover texts`)
  const long = hovers.filter((h) => wordCount(h.text) > MOST_WORDS)
  const exempt = (h: { file: string; text: string }): boolean => [...EXEMPT.keys()].some((k) => `${h.file}: ${h.text}`.startsWith(k))
  assert.deepEqual(
    long.filter((h) => !exempt(h)).map((h) => `${h.file}:${String(h.line)} (${String(wordCount(h.text))} words) ${h.text}`),
    [],
    'a hover is one sentence of 7 to 15 words (STYLE_GUIDE.md, "Hovers and links")'
  )
  assert.deepEqual([...EXEMPT.keys()].filter((k) => !long.some((h) => `${h.file}: ${h.text}`.startsWith(k))), [], 'an exemption that is no longer needed goes')
})

test('the scan sees every way a hover is written, and only hovers', () => {
  const seen = hoversIn(
    [
      '// title="a comment is not a hover"',
      'const a = <b title="one two three" />',
      'const b = <Tip tip={on ? `one ${n} three four` : "one"} />',
      'const c = <Row hint={"one two " + (known ? "" : WHY)} label="not a hover" onHover={go} />',
      'const d = <ViewToggle options={[{ value: 1, label: "One", title: "one two" }]} />',
      'const e = <Head tailTitle="a spoken name" />',
      'const f: readonly ViewChoiceOption<Mode>[] = [{ value: 1, label: "One", tip: "one two three four" }]',
      'const g = { title: "not a hover here" }'
    ].join('\n')
  )
  assert.deepEqual(
    seen.map((h) => [h.line, wordCount(h.text)]),
    [
      [2, 3],
      [3, 4],
      [4, 3],
      [5, 2],
      [7, 4]
    ]
  )
  assert.equal(wordCount('Too many events - figures marked ~ are estimates.'), 7, 'a lone sign is no word')
})
