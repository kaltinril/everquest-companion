// Alert patterns are checked in JavaScript and run by the engine's Rust matcher. This file and the Rust
// test in alerts_js_pattern.rs read one list: what the editor lets through is what the engine compiles,
// and both match the same texts. `{C}` and `[^]` used to pass here and never fire there.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { enginePatternProblem } from '../src/shared/enginePattern'
import { triggerProblem } from '../src/renderer/src/features/alerts/conditionDraft'
import type { AlertTrigger } from '../src/shared/types'

const LIST = JSON.parse(readFileSync(new URL('fixtures/alert-patterns.json', import.meta.url), 'utf8')) as {
  texts: string[]
  patterns: { pattern: string; runs: boolean; matches?: number[] }[]
}

test('the editor lets through exactly the listed patterns the engine can run', () => {
  for (const { pattern, runs } of LIST.patterns) assert.equal(enginePatternProblem(pattern) === null, runs, pattern)
})

test('the matches the engine is held to are the ones JavaScript makes', () => {
  for (const { pattern, matches } of LIST.patterns) {
    if (matches === undefined) continue
    const re = new RegExp(pattern, 'i')
    assert.deepEqual(LIST.texts.flatMap((t, i) => (re.test(t) ? [i] : [])), matches, pattern)
  }
})

const good = { type: 'raw', regex: 'hits {C}' } as const
const bad = { type: 'raw', regex: '(?<!a )rat' } as const

test('a stored alert that can never fire says why, and one that still can says nothing', () => {
  const field = (name: string): AlertTrigger => ({ type: 'event', kind: 'death', where: { name } })
  for (const t of [bad, field('/(a)\\1/'), { type: 'all', conditions: [good, bad] }, { type: 'any', conditions: [bad, bad] }] as AlertTrigger[]) {
    assert.match(triggerProblem(t) ?? '', /do not work here/, JSON.stringify(t))
  }
  for (const t of [good, field('/[^]/'), field('(a)\\1'), { type: 'any', conditions: [good, bad] }, { type: 'app', signal: 'respawnSoon' }] as AlertTrigger[]) {
    assert.equal(triggerProblem(t), null, JSON.stringify(t))
  }
})
