// shared/overlayLockBox.ts - where a LOCKED overlay draws its lock, in the page's own pixels (issue #62).
//
// On Linux under X11 this is the one part of a locked overlay that takes the mouse: main gives the window an input shape
// of it (main/overlayInputShape.ts), and the page shows the lock while the pointer is in it
// (overlay/lockedMouse.ts). Both read it here. tests/e2e/overlay-footer-fit.e2e.mts measures the real locks against it.

import type { OverlayKind } from './types'

export interface LockBox {
  /** from the window's right edge to the box's */
  right: number
  top: number
  width: number
  /** Infinity: the whole height of the window */
  height: number
}

/** The lock (IconButton.tsx), and the gap to a control beside it (OverlayHeader.tsx `HeaderControls`). */
const LOCK_PX = 20
const GAP_PX = 2
/** The window's 1 px border, then the header row's padding: 8 px beside, 7 px above. */
const HEADER_RIGHT = 9
const HEADER_TOP = 8
/** Around the lock on each side: a zone too tight is a lock that does not answer at its edge. */
const SLACK_PX = 4

/** The kinds that show the camera at the right of the lock while locked (an action with `whileLocked`). */
const TWO_CONTROLS: readonly OverlayKind[] = ['events', 'gaps']

/** The alert banner has no lock: it takes the mouse over its move button and × (overlayHotZone.ts `overlayOwnZone`). */
export const overlayHasLock = (kind: OverlayKind): boolean => kind !== 'alertBanner'

/** The lock's box for a kind with a title bar, or the stat line, whose one row can be any height. */
export function overlayLockBox(kind: OverlayKind): LockBox {
  if (kind === 'statLine') return { right: 1, top: 0, width: LOCK_PX + 2 * SLACK_PX, height: Infinity }
  const beside = TWO_CONTROLS.includes(kind) ? LOCK_PX + GAP_PX : 0
  return { right: HEADER_RIGHT - SLACK_PX, top: HEADER_TOP - SLACK_PX, width: LOCK_PX + beside + 2 * SLACK_PX, height: LOCK_PX + 2 * SLACK_PX }
}

/** The lock itself in that box, without the slack or the camera beside it: where a press unlocks though no lock is drawn. */
export function overlayLockSpot(kind: OverlayKind): LockBox {
  const box = overlayLockBox(kind)
  const right = box.right + box.width - SLACK_PX - LOCK_PX
  return kind === 'statLine' ? { ...box, right, width: LOCK_PX } : { right, top: HEADER_TOP, width: LOCK_PX, height: LOCK_PX }
}

/** Is a point of the page in the box? */
export function inLockBox(box: LockBox, at: { x: number; y: number }, windowWidth: number): boolean {
  const x = windowWidth - box.right - at.x
  return x > 0 && x <= box.width && at.y >= box.top && at.y < box.top + box.height
}
