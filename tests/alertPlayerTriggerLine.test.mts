import test from 'node:test'
import assert from 'node:assert/strict'
import { playerTriggerLine } from '../src/renderer/src/features/alerts/conditionDraft'

// UI review 2026-12-11: alert rows printed internal ids (`event:uncharm`, `app:bossDefeat`) under the name.
test('a bare event or app trigger shows no internal id', () => {
  assert.equal(playerTriggerLine({ type: 'event', kind: 'uncharm' } as never), null)
  assert.equal(playerTriggerLine({ type: 'app', signal: 'bossDefeat' } as never), null)
})
test('an event filter shows the filter alone; a regex shows itself', () => {
  assert.equal(playerTriggerLine({ type: 'event', kind: 'buffExpired', where: { spell: 'Reckless Strength' } } as never), '{spell=Reckless Strength}')
  assert.equal(playerTriggerLine({ type: 'raw', regex: 'xyz' } as never), 'raw:/xyz/i')
})
