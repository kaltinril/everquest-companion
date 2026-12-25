// A HOVER TEXT IS SHORT (STYLE_GUIDE.md, "Hovers and links"; owner, 2026-10-21: "a single 7-15 word sentence";
// 2026-12-24, on the 31 longest cut to one sentence: "The shoerter hover text is good though"). New text has 7 to 15
// words. This fails over 25, so the longest never come back; the ones of 16 to 25 words are old and wait for their turn.
//
// What it reads: the hovers in a `.tsx` under src/renderer: `title`, `tip`, `hint`, `hover` (and names that end so) on a
// tag, and the same names inside a tag's own value (a ViewToggle's `options`) or in a list of options typed
// `ViewChoiceOption`. Plain strings, `+`, templates, both sides of a condition, and a `const` by its name: of the same file
// or imported by it, a table's entry (`TIP[kind]`, `GOALS[g].hint`: the longest it can be) too. A value the app fills in
// counts as one word.
//
// What it cannot read: words a function builds, and words passed on through a prop, a list row or a hook. Those were
// read by hand on 2026-12-24 (docs/community/audits/2026-12-24-style-guide-gaps.md, "Long hovers").

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { posix } from 'node:path'
import ts from 'typescript'

const ROOT = 'src/renderer'
const MOST_WORDS = 25

/** `file (under src/renderer): first words` -> why it may be longer. Not for a new hover. */
const EXEMPT = new Map<string, string>([
  ['src/components/PerfRenderSection.tsx: Dev-only, and this window only', 'drawn in a dev build only; a player never sees it'],
  ["src/features/gear/BisView.tsx: Starting tiers for your classes are our reading of Almar's", 'the credit the guide is owed, and what is ours in it'],
  ['src/features/gear/UpgradeSlider.tsx: To reach +11: get the item to 512/1024', 'the whole route to +11, asked for by the owner; the page shows the short line']
])

/** The names that carry a hover. Not `onHover` (a handler) or `tailTitle` (an overlay's spoken name, never a hover). */
const isHoverName = (name: string): boolean => /^(title|tip|hint|hover)$/.test(name) || /^(?!on[A-Z]|tailTitle).+(Title|Tip|Hint|Hover)$/.test(name)

const wordCount = (text: string): number => text.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length

const longer = (a: string, b: string): string => (wordCount(b) > wordCount(a) ? b : a)

/** A parsed file, once. */
const parsed = new Map<string, ts.SourceFile>()
function parse(path: string): ts.SourceFile {
  const had = parsed.get(path)
  if (had !== undefined) return had
  const sf = ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  parsed.set(path, sf)
  return sf
}

/** The app's file an import names, or undefined (a package). */
function importedFile(from: string, spec: string): string | undefined {
  const base = spec.startsWith('@shared/') ? `src/shared/${spec.slice(8)}` : spec.startsWith('.') ? posix.join(posix.dirname(from), spec) : undefined
  return base === undefined ? undefined : [`${base}.ts`, `${base}.tsx`, `${base}/index.ts`].find((f) => existsSync(f))
}

/** What `name` is set to where `at` stands: its `const`, there or in the file it is imported from; else undefined. */
function constOf(name: string, at: ts.Node): ts.Expression | undefined {
  for (let scope: ts.Node | undefined = at.parent; scope !== undefined; scope = scope.parent) {
    // a parameter of that name hides a `const` further out
    if (ts.isFunctionLike(scope) && scope.parameters.some((p) => new RegExp(`\\b${name}\\b`).test(p.name.getText()))) return undefined
    const own = ts.isBlock(scope) || ts.isSourceFile(scope) ? constIn(scope, name) : undefined
    if (own !== undefined) return own
  }
  return importedConst(name, at.getSourceFile())
}

/** The value of a `const` the file imports by `name` from another file of the app. */
function importedConst(name: string, sf: ts.SourceFile): ts.Expression | undefined {
  for (const s of sf.statements) {
    const names = ts.isImportDeclaration(s) ? s.importClause?.namedBindings : undefined
    const hit = names !== undefined && ts.isNamedImports(names) ? names.elements.find((x) => x.name.text === name) : undefined
    if (hit === undefined) continue
    const file = importedFile(sf.fileName, ((s as ts.ImportDeclaration).moduleSpecifier as ts.StringLiteral).text)
    return file === undefined ? undefined : constIn(parse(file), (hit.propertyName ?? hit.name).text)
  }
  return undefined
}

/** The value of a `const` written directly in a block or a file. */
function constIn(scope: ts.Block | ts.SourceFile, name: string): ts.Expression | undefined {
  for (const s of scope.statements) {
    if (!ts.isVariableStatement(s) || (s.declarationList.flags & ts.NodeFlags.Const) === 0) continue
    const d = s.declarationList.declarations.find((x) => ts.isIdentifier(x.name) && x.name.text === name)
    if (d !== undefined) return d.initializer
  }
  return undefined
}

/** The values a name, a table's entry or a field can be, by the `const`s they come from; empty when not written there. */
function valuesOf(e: ts.Expression): ts.Expression[] {
  if (ts.isAsExpression(e) || ts.isSatisfiesExpression(e) || ts.isParenthesizedExpression(e) || ts.isNonNullExpression(e)) return valuesOf(e.expression)
  if (ts.isIdentifier(e)) {
    const set = constOf(e.text, e)
    return set === undefined ? [] : valuesOf(set)
  }
  if (ts.isPropertyAccessExpression(e)) {
    return valuesOf(e.expression).flatMap((o) => (ts.isObjectLiteralExpression(o) ? o.properties : [])).flatMap((p) => (ts.isPropertyAssignment(p) && p.name.getText() === e.name.text ? valuesOf(p.initializer) : []))
  }
  if (ts.isElementAccessExpression(e)) {
    return valuesOf(e.expression).flatMap((o) => (ts.isArrayLiteralExpression(o) ? [...o.elements] : ts.isObjectLiteralExpression(o) ? o.properties.flatMap((p) => (ts.isPropertyAssignment(p) ? [p.initializer] : [])) : [])).flatMap(valuesOf)
  }
  return [e]
}

/** The longest words an expression can show; what is not written there reads as one word. */
function wordsOf(e: ts.Expression): string {
  if (ts.isIdentifier(e) || ts.isPropertyAccessExpression(e) || ts.isElementAccessExpression(e)) return valuesOf(e).map(wordsOf).reduce(longer, 'X')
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
function hoversIn(sf: ts.SourceFile): Hover[] {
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

test(`no hover text written in the page or kept in a constant has more than ${String(MOST_WORDS)} words`, () => {
  const pages = readdirSync(ROOT, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.tsx'))
  const hovers = pages.flatMap((f) => hoversIn(parse(`${ROOT}/${f.replaceAll('\\', '/')}`)).map((h) => ({ ...h, file: f.replaceAll('\\', '/') })))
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
  const page = (lines: readonly string[]): ts.SourceFile => ts.createSourceFile(`${ROOT}/src/page.tsx`, lines.join('\n'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const seen = hoversIn(
    page([
      '// title="a comment is not a hover"',
      'const a = <b title="one two three" />',
      'const b = <Tip tip={on ? `one ${n} three four` : "one"} />',
      'const c = <Row hint={"one two " + (known ? "" : WHY)} label="not a hover" onHover={go} />',
      'const d = <ViewToggle options={[{ value: 1, label: "One", title: "one two" }]} />',
      'const e = <Head tailTitle="a spoken name" />',
      'const f: readonly ViewChoiceOption<Mode>[] = [{ value: 1, label: "One", tip: "one two three four" }]',
      'const g = { title: "not a hover here" }'
    ])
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
  // a constant, of this file, of a function, of another file; a table's entry; a prop hides the file's own name
  const kept = hoversIn(
    page([
      "import { DPS_MODE_HINT } from '@shared/meterDpsMode'",
      "const TIP = 'one two ' + 'three'",
      "const TIPS: Record<Kind, string> = { a: 'one', b: `one two ${n} four` } as const",
      "const GOALS = { a: { label: 'x y z', hint: 'one two' }, b: { label: 'x', hint: 'one' } }",
      'const a = <b title={TIP} />',
      'const b = <b title={on ? TIPS[kind] : TIP} />',
      'const c = <b title={GOALS[g].hint} />',
      "function D() { const own = `${TIP} four`; return <b title={own} /> }",
      'function E({ TIP }: Props) { return <b title={TIP} /> }',
      'const f = <b title={DPS_MODE_HINT[m]} />',
      'const g = <b title={built(1)} />'
    ])
  )
  assert.deepEqual(
    kept.map((h) => h.text).toSpliced(5, 1),
    ['one two three', 'one two X four', 'one two', 'one two three four', 'X', 'X']
  )
  assert.ok(wordCount(kept[5].text) > MOST_WORDS, "an imported table's longest entry (Preferences' caption, which is no hover)")
  assert.equal(wordCount('Too many events - figures marked ~ are estimates.'), 7, 'a lone sign is no word')
})
