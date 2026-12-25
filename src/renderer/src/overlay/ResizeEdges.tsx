// overlay/ResizeEdges.tsx - the fallback edges and corners an overlay is resized by on Linux (issue #49). Electron takes
// the outer 5 px of the window itself and asks the window manager to resize; these catch what lies inside that, for a
// window manager that refuses. On Windows the window's own border does it and this draws nothing.

import { useEffect, useRef, useState, type CSSProperties, type JSX, type PointerEvent } from 'react'
import { OVERLAY_EDGES, type OverlayEdge } from '@shared/overlayResize'

/** px from the edge that take the pointer; a corner reaches further. No wider: the footer's buttons start 6 px from the
 *  bottom, the header's 8 from the top, and the list's 12 px scrollbar stands 1 px from the right (measured on every
 *  kind, 2026-12-25). */
const EDGE = 6
const CORNER = 14

const ON_LINUX = /\bLinux\b/.test(navigator.userAgent)

function placeOf(edge: OverlayEdge): CSSProperties {
  const corner = edge.length === 2
  const s: CSSProperties = { position: 'fixed', zIndex: corner ? 10001 : 10000, cursor: `${edge}-resize`, touchAction: 'none' }
  if (edge.includes('n')) s.top = 0
  if (edge.includes('s')) s.bottom = 0
  if (edge.includes('w')) s.left = 0
  if (edge.includes('e')) s.right = 0
  if (corner) return { ...s, width: CORNER, height: CORNER }
  return edge === 'n' || edge === 's' ? { ...s, left: 0, right: 0, height: EDGE } : { ...s, top: 0, bottom: 0, width: EDGE }
}

export function ResizeEdges(): JSX.Element | null {
  // the pointer on the SCREEN: the window moves under it when its top or left edge is dragged
  const from = useRef<{ x: number; y: number } | null>(null)
  // drawn once the overlay is known to be unlocked: a locked one lets the mouse through to the game
  const [unlocked, setUnlocked] = useState(false)
  useEffect(() => {
    if (!ON_LINUX) return undefined
    void window.eqOverlay.getConfig().then((c) => setUnlocked(!c.locked))
    return window.eqOverlay.onConfig((c) => setUnlocked(!c.locked))
  }, [])
  if (!unlocked) return null
  const start = (edge: OverlayEdge) => (e: PointerEvent<HTMLDivElement>): void => {
    if (e.button !== 0) return
    e.preventDefault()
    e.currentTarget.setPointerCapture(e.pointerId)
    from.current = { x: e.screenX, y: e.screenY }
    window.eqOverlay.resizeStep({ phase: 'start', edge })
  }
  const move = (e: PointerEvent<HTMLDivElement>): void => {
    if (from.current !== null) window.eqOverlay.resizeStep({ phase: 'move', dx: e.screenX - from.current.x, dy: e.screenY - from.current.y })
  }
  const end = (): void => {
    if (from.current === null) return
    from.current = null
    window.eqOverlay.resizeStep({ phase: 'end' })
  }
  return (
    <>
      {OVERLAY_EDGES.map((edge) => (
        <div
          key={edge}
          data-testid={`overlay-resize-${edge}`}
          onPointerDown={start(edge)}
          onPointerMove={move}
          onPointerUp={end}
          onLostPointerCapture={end}
          // never part of the header's drag region
          style={{ ...placeOf(edge), WebkitAppRegion: 'no-drag' } as CSSProperties}
        />
      ))}
    </>
  )
}
