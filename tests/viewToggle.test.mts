// The app's joined toggle (components/ViewToggle.tsx) and its one look: a filter chip's height, 12 px words as written
// (owner, 2026-12-24, on the 39 px one in capitals: "Those things are too tall now", then on this one: "All buttons should
// look like that yeah"). The chip's real height beside it: e2e `buffs-overlay`. The guards at the end keep it the only one.
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { withReactGlobal } from './reactGlobal.mts'
import { ViewToggle, type ViewToggleProps } from '../src/renderer/src/components/ViewToggle'

type Rows = 'item' | 'each'
const draw = (p: Partial<ViewToggleProps<Rows>>): string =>
  renderToStaticMarkup(createElement(ViewToggle<Rows>, { label: 'Rows', value: 'item', options: [{ value: 'item', label: 'By item' }, { value: 'each', label: 'Every loot' }], onChange: () => undefined, ...p }))

/** The last value a button's own style gives a property: what the browser draws. */
function drawn(html: string, prop: string): string | undefined {
  const own = /MuiToggleButton-root\{([^}]*)\}/.exec(html)?.[1] ?? ''
  return own.split(';').map((d) => d.split(':')).filter((d) => d[0] === prop).at(-1)?.[1]
}

const pressed = (html: string): string[] => [...html.matchAll(/aria-pressed="(true|false)"/g)].map((m) => m[1])
const buttons = (html: string): string[] => [...html.matchAll(/<button[^>]*>.*?<\/button>/g)].map((m) => m[0])

test('it is 24 px high, in 12 px words as written', (t) => {
  withReactGlobal(t)
  const html = draw({})
  assert.equal(drawn(html, 'height'), '24px')
  assert.equal(drawn(html, 'font-size'), '12px')
  assert.equal(drawn(html, 'text-transform'), 'none')
})

test('the picked one is pressed, the other is not, and none is while nothing is picked', (t) => {
  withReactGlobal(t)
  assert.deepEqual(pressed(draw({})), ['true', 'false'])
  assert.deepEqual(pressed(draw({ value: null })), ['false', 'false'])
})

test('a value can be a number', (t) => {
  withReactGlobal(t)
  const html = renderToStaticMarkup(createElement(ViewToggle<number>, { label: 'Width', value: 2, options: [1, 2].map((n) => ({ value: n, label: String(n) })), onChange: () => undefined }))
  assert.deepEqual(pressed(html), ['false', 'true'])
})

test('a note follows its label after a space, and a picture has a name', (t) => {
  withReactGlobal(t)
  const [first, second] = buttons(draw({ options: [{ value: 'item', label: 'Kills', note: '2' }, { value: 'each', label: createElement('svg'), ariaLabel: 'Star' }] }))
  assert.equal(first.replace(/<style.*?<\/style>|<[^>]*>/g, ''), 'Kills 2')
  assert.match(second, /aria-label="Star"/)
})

test('one choice, or the whole toggle, can be switched off', (t) => {
  withReactGlobal(t)
  const off = (html: string): boolean[] => buttons(html).map((b) => / disabled=""/.test(b))
  assert.deepEqual(off(draw({ options: [{ value: 'item', label: 'By item' }, { value: 'each', label: 'Every loot', disabled: true }] })), [false, true])
  assert.deepEqual(off(draw({ disabled: true })), [true, true])
})

// A few named views are a ViewToggle (STYLE_GUIDE.md, "Which control"). A file here draws the group itself, with its reason.
const OWN_GROUP = new Map([
  ['components/ViewToggle.tsx', 'the toggle itself'],
  ['features/combat/CombatHeader.tsx', "the Combat tab's pill track"],
  ['features/combat/DpsModeSwitch.tsx', "the Combat tab's pill track"],
  ['features/combat/ScopeStatus.tsx', "the Combat tab's pill track"],
  ['features/combat/SegmentPanel.tsx', "the Combat tab's pill track, in a card"],
  ['features/gear/VoidMotePanel.tsx', "the Combat tab's pill track, outside Combat (style guide gaps, item 2)"],
  ['features/maps/MapToolbar.tsx', 'the map layers: several at once; wears TOGGLE_SX'],
  ['features/timeslice/RateBasisBar.tsx', 'the time strip'],
  ['features/timeslice/SliceBar.tsx', 'the time strip'],
  ['features/timeslice/ZoneScopeBar.tsx', 'the time strip']
])
/** Those whose buttons have a look of their own. */
const OWN_LOOK = /^features\/(combat|timeslice)\/|^features\/gear\/VoidMotePanel/

function sources(dir = 'src/renderer/src', at = ''): { rel: string; text: string }[] {
  return readdirSync(join(dir, at)).flatMap((f) => {
    const rel = at === '' ? f : `${at}/${f}`
    if (statSync(join(dir, rel)).isDirectory()) return sources(dir, rel)
    return /\.tsx?$/.test(f) ? [{ rel, text: readFileSync(join(dir, rel), 'utf8') }] : []
  })
}

const SOURCES = sources()

test('no screen draws a joined toggle by hand', () => {
  assert.deepEqual(SOURCES.filter((s) => /<ToggleButtonGroup\b/.test(s.text)).map((s) => s.rel).sort(), [...OWN_GROUP.keys()].sort())
})

test("a toggle button outside a ViewToggle wears the toggle's look, and nothing restyles it", () => {
  const own = SOURCES.filter((s) => !OWN_LOOK.test(s.rel))
  const count = (text: string, re: RegExp): number => text.match(re)?.length ?? 0
  const bare = own.filter((s) => count(s.text, /<ToggleButton\b/g) !== count(s.text, /<ToggleButton\b(?:(?!<).)*?\bsx=\{TOGGLE_SX\}/gs))
  assert.deepEqual(bare.map((s) => s.rel), [])
  assert.deepEqual(own.filter((s) => s.text.includes('.MuiToggleButton')).map((s) => s.rel), [])
})
