// Overlay text follows the player's text size (owner, 2026-12-24: "As long as it's all relative to
// the font size the user choses it's fine"). In an overlay only what is inside `ScaledContent`
// follows (overlay/overlayScale.tsx), and a line drawn beside it is easy to miss: at the default
// size it looks right. This reads each overlay window's JSX from its surface down through the parts
// it draws, and fails on text outside the scaled pane that is not one of the controls listed below.
//
// "Text" here is words written in the JSX, or a style that states a `font` or `fontSize`.
// WHAT IT CANNOT SEE: an element handed on in a variable (`{children}`, `{crawl.feed}`); a part that
// lives outside overlay/; a font size kept in a shared style constant; whether a listed control has
// grown a line to read. `tests/e2e/overlayTextSteps.mts` measures the lines this was written for.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import ts from 'typescript'

const DIR = new URL('../src/renderer/src/overlay/', import.meta.url)

/** Drawn at one size on purpose: controls, which must fit the real window at any text size
 *  (AGENTS.md, "TWO TEXT SIZES"). A line to READ never goes here: put it in `ScaledContent`. */
const FIXED: Readonly<Record<string, string>> = {
  OverlayHeader: 'the title bar, its list and its buttons',
  HeaderControls: 'the pin and close buttons, where there is no title bar',
  DragFrame: 'the frame that moves a strip',
  Segment: 'a switch in the tools row',
  MeterDpsTools: "the damage meter's switches",
  HealMeterTools: "the healing meter's switches",
  ZoneLootTools: 'the filter box and switches',
  StatLinePicker: 'the stat line’s picker',
  BgFooter: 'the footer: background and text size',
  TextScaleStepper: 'the text size buttons',
  BuffsFooter: 'a footer',
  XpFooter: 'a footer',
  LayerChips: 'the Map pins footer',
  GlyphButton: "the respawn footer's buttons",
  RankToggle: "the spell set footer's button",
  IconsChip: "the Sky quests footer's button",
  ScopeFloor: 'the word at the foot of both meters, kept small on purpose (scopeFloor.tsx)'
}

/** The parts that draw their children at the player's text size. */
const SCALERS: ReadonlySet<string> = new Set(['ScaledContent', 'OverlayContent', 'MeterPane'])

const sources = new Map<string, ts.SourceFile>()
function sourceOf(file: string): ts.SourceFile {
  const held = sources.get(file)
  if (held) return held
  const sf = ts.createSourceFile(file, readFileSync(new URL(file, DIR), 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  sources.set(file, sf)
  return sf
}

/** The overlay/ file a component is imported from, or null: it comes from somewhere else. */
function importedFrom(sf: ts.SourceFile, name: string): string | null {
  for (const s of sf.statements) {
    if (!ts.isImportDeclaration(s) || !ts.isStringLiteral(s.moduleSpecifier) || !s.moduleSpecifier.text.startsWith('./')) continue
    const named = s.importClause?.namedBindings
    const file = `${s.moduleSpecifier.text.slice(2)}.tsx`
    if (named && ts.isNamedImports(named) && named.elements.some((e) => e.name.text === name) && existsSync(new URL(file, DIR))) return file
  }
  return null
}

/** A component's own function: `name`, or the file's default export. */
function componentIn(sf: ts.SourceFile, name: string): ts.Node | null {
  for (const s of sf.statements) {
    if (!ts.isFunctionDeclaration(s)) continue
    const isDefault = s.modifiers?.some((m) => m.kind === ts.SyntaxKind.DefaultKeyword) === true
    if (name === 'default' ? isDefault : s.name?.text === name) return s
  }
  return null
}

interface Walk {
  seen: Set<string>
  /** `file component: the text` for each piece of text drawn at a fixed size */
  out: string[]
  /** the listed controls the walk met */
  met: Set<string>
}

const inStyle = (n: ts.Node): boolean => ts.findAncestor(n, ts.isJsxAttribute)?.name.getText() === 'style'
const statesText = (n: ts.Node): boolean =>
  (ts.isJsxText(n) && n.text.trim() !== '') || (ts.isPropertyAssignment(n) && ['font', 'fontSize'].includes(n.name.getText()) && inStyle(n))

function walkComponent(file: string, name: string, w: Walk): void {
  const sf = sourceOf(file)
  const fn = componentIn(sf, name)
  if (fn === null) {
    const from = importedFrom(sf, name)
    if (from !== null) walkComponent(from, name, w)
    return
  }
  const key = `${file} ${name}`
  if (w.seen.has(key)) return
  w.seen.add(key)
  const visit = (n: ts.Node): void => {
    if (statesText(n)) w.out.push(`${key}: ${n.getText().trim()}`)
    if (ts.isJsxElement(n) || ts.isJsxSelfClosingElement(n)) visitElement(n)
    else ts.forEachChild(n, visit)
  }
  const visitElement = (el: ts.JsxElement | ts.JsxSelfClosingElement): void => {
    const open = ts.isJsxElement(el) ? el.openingElement : el
    const tag = open.tagName.getText()
    if (tag in FIXED) {
      w.met.add(tag)
      return
    }
    // The stat line zooms its one row itself: its pin shares the row and must not grow.
    if (/\bzoom: textScale\b/.test(open.attributes.getText())) return
    // A prop is drawn where the part puts it, so it is read even on a scaler; its children are not.
    ts.forEachChild(open.attributes, visit)
    if (/^[A-Z]/.test(tag)) walkComponent(file, tag, w)
    if (ts.isJsxElement(el) && !SCALERS.has(tag)) el.children.forEach(visit)
  }
  visit(fn)
}

const main = readFileSync(new URL('main.tsx', DIR), 'utf8')
const SURFACES = [...main.matchAll(/lazy\(\(\) => import\('\.\/(\w+)'\)\)/g)].map((m) => `${m[1]}.tsx`)
const met = new Set<string>()

for (const file of SURFACES) {
  test(`${file}: words outside the scaled content are controls, not lines to read`, () => {
    const w: Walk = { seen: new Set(), out: [], met }
    walkComponent(file, 'default', w)
    assert.ok(w.seen.size > 0, 'the surface was read')
    assert.deepEqual(w.out, [], 'wrap these in ScaledContent (overlayScale.tsx), or list the control in FIXED with its reason')
  })
}

test('the walk covers every overlay window, and every listed control is still drawn', () => {
  assert.ok(SURFACES.length >= 19, SURFACES.join(', '))
  assert.deepEqual(Object.keys(FIXED).filter((k) => !met.has(k)), [])
})
