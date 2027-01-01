// useLockedMouse - the page's mouse events while LOCKED, fed to lockedMouse.ts. Linux under X11 only: everywhere else a
// locked window gets none over its lock, main's hover says where the pointer is, and this leaves `mouse` null and listens to nothing.

import { useEffect, useRef, type RefObject } from 'react'
import { LockedMouse } from './lockedMouse'
import { overlayQuiet } from './pointerExit'

export interface LockedMouseHandlers {
  over: (inside: boolean) => void
  unlock: () => void
}

const at = (ev: MouseEvent): { x: number; y: number } => ({ x: ev.clientX, y: ev.clientY })

/** Listen to the whole page for `mouse`; the answer stops it. */
function listen(mouse: LockedMouse): () => void {
  const stop = new AbortController()
  // Capture: a control that keeps an event to itself must not hide the mouse from this.
  const how = { signal: stop.signal, capture: true, passive: true }
  document.addEventListener('mousemove', (ev) => mouse.moved(at(ev)), how)
  document.addEventListener('mouseover', () => mouse.crossed(), how)
  document.addEventListener('mouseout', (ev) => {
    if (ev.relatedTarget === null) mouse.left()
  }, how)
  document.addEventListener('mousedown', (ev) => {
    if (ev.button === 0) mouse.pressed(at(ev), ev.target instanceof Element && ev.target.closest('button') !== null)
    else mouse.active()
  }, how)
  document.addEventListener('mouseup', (ev) => {
    if (ev.button === 0) mouse.released(at(ev))
  }, how)
  document.addEventListener('wheel', () => mouse.active(), how)
  return () => stop.abort()
}

export function useLockedMouse(locked: boolean, mouse: RefObject<LockedMouse | null>, handlers: LockedMouseHandlers): void {
  const on = useRef(handlers)
  on.current = handlers
  useEffect(() => {
    if (!locked || !window.eqOverlay.lockTakesMouse) return undefined
    const mine = new LockedMouse({
      kind: window.eqOverlay.kind,
      width: () => window.innerWidth,
      over: (inside) => on.current.over(inside),
      quiet: overlayQuiet,
      unlock: () => on.current.unlock(),
      say: (hold) => window.eqOverlay.mouseHold(hold),
      now: () => performance.now()
    })
    mouse.current = mine
    const stop = listen(mine)
    return () => {
      stop()
      mine.stop()
      mouse.current = null
    }
  }, [locked, mouse])
}
