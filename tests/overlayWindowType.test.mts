// Issue #49: KDE refuses to resize a window of type 'toolbar', so an overlay on Linux is a 'utility' window
// (main/overlayWindowType.ts). scripts/community/linux-smoke.mts drags a real one under KDE's window manager.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { overlayMovesItself, overlayWindowType } from '../src/main/overlayWindowType'

test('an overlay is a utility window on Linux only', () => {
  assert.equal(overlayWindowType('linux'), 'utility')
  assert.equal(overlayWindowType('win32'), 'toolbar', 'Windows needs it to stay out of Alt-Tab')
  assert.equal(overlayWindowType('darwin'), 'toolbar')
})

test('the overlay windows are created with it', () => {
  const src = readFileSync(new URL('../src/main/windows.ts', import.meta.url), 'utf8')
  const body = src.slice(src.indexOf('export function createOverlayWindow('), src.indexOf('export function', src.indexOf('export function createOverlayWindow(') + 1))
  assert.match(body, /\btype: overlayWindowType\(\)/)
  assert.match(body, /\bresizable: overlayResizes\(kind\) && !selfMoved\b/)
})

test('only an overlay opened locked on Linux moves itself', () => {
  assert.equal(overlayMovesItself(true, 'linux', true), true)
  assert.equal(overlayMovesItself(false, 'linux', true), false, "an unlocked one is the desktop's to move")
  assert.equal(overlayMovesItself(true, 'linux', false), false, 'on native Wayland too')
  assert.equal(overlayMovesItself(true, 'win32', true), false)
  assert.equal(overlayMovesItself(true, 'darwin', true), false)
})
