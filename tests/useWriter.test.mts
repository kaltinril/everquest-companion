// The loadout dialogs' write (src/renderer/src/features/profiles/useWriter.ts). A correction refused
// because the character switched closes the dialog: its time range belongs to the old character, so a
// second press there would save it to the new one. The page's notice says it was not saved.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mountHook } from './hookHost.mjs'
import { useWriter } from '../src/renderer/src/features/profiles/useWriter'

async function write(reply: { ok: boolean; error?: string; refused?: true }): Promise<{ closed: number; error: string | null }> {
  let closed = 0
  const host = mountHook(() => useWriter(() => void (closed += 1), 'Not saved.'))
  host.value.run(() => Promise.resolve(reply))
  await new Promise((done) => setImmediate(done))
  return { closed, error: host.render().error }
}

test('a refused write closes the dialog with no error of its own', async () => {
  assert.deepEqual(await write({ ok: false, refused: true }), { closed: 1, error: null })
})

test('a write that failed keeps the dialog and says why', async () => {
  assert.deepEqual(await write({ ok: false, error: 'Invalid combo range.' }), { closed: 0, error: 'Invalid combo range.' })
  assert.deepEqual(await write({ ok: true }), { closed: 1, error: null })
})
