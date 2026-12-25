// main/overlayResize.ts - the window half of moving and resizing an overlay by what its page draws (shared/overlayResize.ts).
// The rectangle is the USER's, so it is set plainly and saved like any other resize (overlayBounds.ts).

import type { BrowserWindow, Rectangle } from 'electron'
import { overlayResized, readOverlayResizeStep, type OverlayGrip } from '../shared/overlayResize'
import type { OverlayKind } from '../shared/types'
import { overlayResizes, overlaySizeLimits } from './overlayLayout'

const drags = new WeakMap<BrowserWindow, { edge: OverlayGrip; from: Rectangle }>()

/** One step of a drag. A locked overlay ignores it, and the toast moves but never resizes. The limits are the kind's own:
 *  a window that moves itself is not `resizable` to Electron (overlayWindowType.ts), which then calls its size the limit. */
export function stepOverlayResize(w: BrowserWindow | null, kind: OverlayKind, locked: boolean, raw: unknown): void {
  const step = readOverlayResizeStep(raw)
  if (w === null || w.isDestroyed() || step === null) return
  if (step.phase === 'end' || locked || (step.phase === 'start' && step.edge !== 'move' && !overlayResizes(kind))) {
    drags.delete(w)
    return
  }
  if (step.phase === 'start') {
    drags.set(w, { edge: step.edge, from: w.getBounds() })
    return
  }
  const d = drags.get(w)
  if (d !== undefined) w.setBounds(overlayResized(d.from, d.edge, step, overlaySizeLimits(kind)))
}
