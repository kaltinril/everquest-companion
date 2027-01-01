// A LOCKED OVERLAY'S PAGE UNDER X11 (issue #62; src/renderer/src/overlay/lockedMouse.ts): what it shows for the pointer goes when
// the leave never comes, and a pointer that really rests on the lock unlocks with its first press.

import { test, beforeEach, afterEach, mock } from 'node:test'
import assert from 'node:assert/strict'
import { LockedMouse, countsWhileLocked, holdFor } from '../src/renderer/src/overlay/lockedMouse'
import { HOLD_QUIET_MS, HOLD_TELL_MS } from '../src/shared/overlayMouseHold'
import type { OverlayKind } from '../src/shared/types'
import type { CaptureReason } from '../src/renderer/src/overlay/useOverlayChrome'

const ON_LOCK = { x: 361, y: 18 }
const ELSEWHERE = { x: 100, y: 200 }

function page(kind: OverlayKind = 'fight'): { mouse: LockedMouse; log: string[]; at: (ms: number) => void } {
  const log: string[] = []
  let now = 0
  const mouse = new LockedMouse({
    kind,
    width: () => 380,
    over: (inside) => log.push(inside ? 'over' : 'off'),
    quiet: () => log.push('quiet'),
    unlock: () => log.push('unlock'),
    say: (hold) => log.push(`say ${hold}`),
    now: () => now
  })
  return {
    mouse,
    log,
    at: (ms) => {
      now += ms
      mock.timers.tick(ms)
    }
  }
}

beforeEach(() => mock.timers.enable({ apis: ['setTimeout'] }))
afterEach(() => mock.timers.reset())

test('no mouseleave: the lock drawn for the pointer goes after the quiet time, and the browser\'s own moves do not bring it back', () => {
  const p = page()
  p.mouse.moved(ON_LOCK)
  p.at(HOLD_QUIET_MS.none - 1)
  p.mouse.moved(ON_LOCK) // the page changed under it: same place
  p.at(1)
  assert.deepEqual(p.log, ['over', 'quiet'])
  p.mouse.moved(ON_LOCK)
  p.at(10_000)
  assert.deepEqual(p.log, ['over', 'quiet'])
  p.mouse.moved({ ...ON_LOCK, x: ON_LOCK.x + 1 })
  assert.deepEqual(p.log, ['over', 'quiet', 'over'])
})

test('the alert banner has no lock to draw or press, and a pointer gone without a word lets its line go', () => {
  const p = page('alertBanner')
  p.mouse.moved(ON_LOCK)
  p.mouse.pressed(ON_LOCK, false)
  p.mouse.released(ON_LOCK)
  p.at(HOLD_QUIET_MS.none)
  assert.deepEqual(p.log, ['quiet'])
  // The next line comes up where the pointer was last seen: the browser says "over" there, and at times "move".
  for (const again of [() => p.mouse.crossed(), () => p.mouse.moved(ON_LOCK)]) {
    p.log.length = 0
    p.at(60_000)
    again()
    p.at(HOLD_QUIET_MS.none - 1)
    again()
    p.at(1)
    assert.deepEqual(p.log, ['quiet'])
  }
})

test('a page with a lock makes nothing of something new under a pointer at rest', () => {
  const p = page()
  p.mouse.crossed()
  p.at(60_000)
  assert.deepEqual(p.log, [])
})

test('a pointer that was seen to leave may come back at the very same place', () => {
  const p = page()
  p.mouse.moved(ON_LOCK)
  p.mouse.left()
  p.mouse.moved(ON_LOCK)
  p.mouse.moved(ELSEWHERE)
  assert.deepEqual(p.log, ['over', 'over', 'off'])
  p.mouse.stop()
})

test('resting on the lock past the quiet time, the first press unlocks though no lock is drawn', () => {
  const p = page()
  p.mouse.moved(ON_LOCK)
  p.at(HOLD_QUIET_MS.none)
  p.mouse.pressed(ON_LOCK, false)
  assert.deepEqual(p.log, ['over', 'quiet'])
  p.mouse.released(ON_LOCK)
  assert.deepEqual(p.log, ['over', 'quiet', 'unlock'])
})

test('a drawn button answers for itself, and a press or release elsewhere unlocks nothing', () => {
  const p = page()
  p.mouse.pressed(ON_LOCK, true)
  p.mouse.released(ON_LOCK)
  p.mouse.pressed(ELSEWHERE, false)
  p.mouse.released(ON_LOCK)
  p.mouse.pressed(ON_LOCK, false)
  p.mouse.released(ELSEWHERE)
  p.mouse.pressed(ON_LOCK, false)
  p.mouse.left()
  p.mouse.released(ON_LOCK)
  p.mouse.pressed({ x: 350, y: 18 }, false) // beside the lock, in the box still
  p.mouse.released({ x: 350, y: 18 })
  assert.deepEqual(p.log, [])
  p.mouse.stop()
})

test('with a camera beside it, only the lock\'s own place unlocks', () => {
  const p = page('events')
  p.mouse.pressed(ON_LOCK, false) // where the camera is
  p.mouse.released(ON_LOCK)
  assert.deepEqual(p.log, [])
  p.mouse.pressed({ x: 339, y: 18 }, false)
  p.mouse.released({ x: 339, y: 18 })
  assert.deepEqual(p.log, ['unlock'])
  p.mouse.stop()
})

test('main is told what the window is held for: at a change, then now and then while the mouse is used', () => {
  const p = page()
  p.mouse.setHold('none')
  p.mouse.setHold('mouse')
  p.mouse.setHold('mouse')
  p.mouse.active()
  p.at(HOLD_TELL_MS)
  p.mouse.active()
  p.mouse.setHold('menu')
  p.at(HOLD_QUIET_MS.menu - 1)
  assert.deepEqual(p.log, ['say mouse', 'say mouse', 'say menu'])
  p.at(1)
  p.mouse.setHold('none')
  assert.deepEqual(p.log.slice(3), ['quiet', 'say none'])
})

test('a hover the page saw itself holds nothing there; the lock alone asks main for nothing', () => {
  const all: CaptureReason[] = ['sensor', 'lock', 'window', 'selector', 'popup', 'scroll', 'interact']
  assert.deepEqual(all.filter(countsWhileLocked), ['sensor', 'lock', 'popup', 'interact'])
  assert.equal(holdFor(new Set(['lock'])), 'none')
  assert.equal(holdFor(new Set(['lock', 'sensor'])), 'mouse')
  assert.equal(holdFor(new Set(['sensor', 'popup'])), 'menu')
  assert.equal(holdFor(new Set(['popup', 'interact'])), 'interact')
})
