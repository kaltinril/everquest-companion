// main/overlayResize.ts - the window half of resizing an overlay by the edges its page draws (shared/overlayResize.ts).
// The rectangle is the USER's, so it is set plainly and saved like any other resize (overlayBounds.ts).

import type { BrowserWindow, Rectangle } from 'electron'
import { overlayResized, readOverlayResizeStep, type OverlayEdge } from '../shared/overlayResize'

const drags = new WeakMap<BrowserWindow, { edge: OverlayEdge; from: Rectangle }>()

/** One step of a drag. A locked overlay and one that never resizes (the toast) ignore it. */
export function stepOverlayResize(w: BrowserWindow | null, locked: boolean, raw: unknown): void {
  const step = readOverlayResizeStep(raw)
  if (w === null || w.isDestroyed() || step === null) return
  if (step.phase === 'end' || locked || !w.isResizable()) {
    drags.delete(w)
    return
  }
  if (step.phase === 'start') {
    drags.set(w, { edge: step.edge, from: w.getBounds() })
    return
  }
  const d = drags.get(w)
  if (d !== undefined) w.setBounds(overlayResized(d.from, d.edge, step, { min: w.getMinimumSize(), max: w.getMaximumSize() }))
}
