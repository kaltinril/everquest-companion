// overlay/dragRegion.ts - the styles that make a part of an overlay its drag handle, and a control inside it not one.
//
// `-webkit-app-region` hands the drag to the desktop. A window the desktop does not manage (Linux, opened locked:
// main/overlayWindowType.ts) moves itself instead: the same two styles say it with a property of our own, which children
// inherit just the same, and ResizeEdges.tsx reads it under the mouse.

import type { CSSProperties } from 'react'

const SELF_MOVED = window.eqOverlay?.selfMoved ?? false
const OWN = '--overlay-drag'

const region = (drag: boolean): CSSProperties => {
  const style: Record<string, string> = SELF_MOVED ? { [OWN]: drag ? 'move' : 'none' } : { WebkitAppRegion: drag ? 'drag' : 'no-drag' }
  return style
}

export const DRAG = region(true)
export const NO_DRAG = region(false)

const TEXT_BOX = 'input:not([type=checkbox]):not([type=radio]):not([type=range]), textarea'

/** Is this a text box in a window that moves itself, which has to ask for the keyboard? */
export function needsKeyboard(at: EventTarget | null): boolean {
  return SELF_MOVED && at instanceof Element && at.closest(TEXT_BOX) !== null
}

/** Is this the drag handle of a window that moves itself? */
export function isOwnDragHandle(at: EventTarget | null): boolean {
  return SELF_MOVED && at instanceof Element && getComputedStyle(at).getPropertyValue(OWN).trim() === 'move'
}
