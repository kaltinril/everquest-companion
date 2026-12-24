// Issue #49: overlays on the Linux beta could not be resized by their borders (shared/overlayResize.ts), and Electron
// sends 'moved' / 'resized' on Windows and Mac only, so where the player left one was never saved (overlayBounds.ts).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { overlayResized, readOverlayResizeStep } from '../src/shared/overlayResize'

const FROM = { x: 100, y: 100, width: 300, height: 200 }
const LIM = { min: [180, 90], max: [720, 820] }

test('the edge dragged moves, the opposite one stays', () => {
  assert.deepEqual(overlayResized(FROM, 'se', { dx: 20, dy: 30 }, LIM), { x: 100, y: 100, width: 320, height: 230 })
  assert.deepEqual(overlayResized(FROM, 'nw', { dx: 20, dy: 30 }, LIM), { x: 120, y: 130, width: 280, height: 170 })
  assert.deepEqual(overlayResized(FROM, 'e', { dx: 20, dy: 30 }, LIM), { x: 100, y: 100, width: 320, height: 200 })
})

test('at the size limits the opposite edge still stays; a limit of 0 is none', () => {
  assert.deepEqual(overlayResized(FROM, 'nw', { dx: 900, dy: 900 }, LIM), { x: 220, y: 210, width: 180, height: 90 })
  assert.equal(overlayResized(FROM, 'e', { dx: 900, dy: 0 }, LIM).width, 720)
  assert.equal(overlayResized(FROM, 'e', { dx: 900, dy: 0 }, { min: [180, 90], max: [0, 0] }).width, 1200)
})

test('a message that is not a resize step is dropped', () => {
  assert.equal(readOverlayResizeStep(null), null)
  assert.equal(readOverlayResizeStep({ phase: 'start', edge: 'x' }), null)
  assert.equal(readOverlayResizeStep({ phase: 'move', dx: Number.NaN, dy: 1 }), null)
  assert.deepEqual(readOverlayResizeStep({ phase: 'start', edge: 'se' }), { phase: 'start', edge: 'se' })
})
