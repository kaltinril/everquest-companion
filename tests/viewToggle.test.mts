// The app's joined toggle (components/ViewToggle.tsx) and its two sizes. `small` (owner, 2026-12-24, on the tall one in a
// card and a chip row: "Those things are too tall now") is a filter chip's height with the words as written; without it the
// look is the theme's, tall and in capitals. The chip's real height beside it: e2e `buffs-overlay`.
import assert from 'node:assert/strict'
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

test('small is 24 px high with the words as written; without it the buttons are tall and in capitals', (t) => {
  withReactGlobal(t)
  const small = draw({ small: true })
  assert.equal(drawn(small, 'height'), '24px')
  assert.equal(drawn(small, 'text-transform'), 'none')
  const tall = draw({})
  assert.equal(drawn(tall, 'height'), undefined)
  assert.equal(drawn(tall, 'text-transform'), 'uppercase')
})

test('names a player typed keep their case at either size', (t) => {
  withReactGlobal(t)
  assert.equal(drawn(draw({ asWritten: true }), 'text-transform'), 'none')
  assert.equal(drawn(draw({ asWritten: true }), 'height'), undefined)
  assert.equal(drawn(draw({ asWritten: true, small: true }), 'height'), '24px')
})

test('the picked one is pressed, the other is not, at either size', (t) => {
  withReactGlobal(t)
  for (const small of [false, true]) assert.deepEqual([...draw({ small }).matchAll(/aria-pressed="(true|false)"/g)].map((m) => m[1]), ['true', 'false'])
})
