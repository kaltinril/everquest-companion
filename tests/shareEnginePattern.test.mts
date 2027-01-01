// An imported alert whose pattern the engine cannot run is refused: it would look fine and never fire.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { sanitizeAlertDef } from '../src/shared/shareSchema'

const withTrigger = (trigger: unknown): unknown =>
  sanitizeAlertDef({ id: 'a', name: 'A', enabled: true, trigger, sound: { packId: 'p', soundId: 's' }, volume: 1, cooldownMs: 0 })
const imported = (regex: string): unknown => withTrigger({ type: 'raw', regex })

test('look-ahead, look-behind and back-references are refused; the same marks as plain text are not', () => {
  for (const regex of ['rat(?= dies)', '(?<!big )rat', '(rat) \\1']) assert.equal(imported(regex), null, regex)
  for (const regex of ['(?<who>\\w+) dies', '[(?=]rat', 'rat\\\\1']) assert.notEqual(imported(regex), null, regex)
})

test('a field pattern is held to the same rule as a whole-line one', () => {
  const named = (name: string): unknown => withTrigger({ type: 'event', kind: 'death', where: { name } })
  assert.equal(named('/(?<=a )rat/'), null)
  for (const name of ['/a [^]at/', 'a rat', '(?<=a )rat']) assert.notEqual(named(name), null, name)
})
