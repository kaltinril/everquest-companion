// overlay/ResizeEdges.tsx - the fallback edges and corners an overlay is resized by on Linux (issue #49). Electron takes
// the outer 5 px of the window itself and asks the window manager to resize; these catch what lies inside that, for a
// window manager that refuses. On a window no window manager manages (main/overlayWindowType.ts, `overlayMovesItself`) they
// are the only ones, and its header is dragged and its text boxes get the keyboard here too. On Windows the window's own border does it and this draws nothing.

import { useEffect, useRef, useState, type CSSProperties, type JSX, type RefObject } from 'react'
import { OVERLAY_EDGES, type OverlayEdge, type OverlayGrip } from '@shared/overlayResize'
import { isOwnDragHandle, needsKeyboard } from './dragRegion'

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

/** Where the pointer took hold, on the SCREEN: the window moves under it when its header, top or left edge is dragged. */
type Hold = RefObject<{ x: number; y: number } | null>

function grab(from: Hold, edge: OverlayGrip, e: PointerEvent, holder: Element): void {
  if (e.button !== 0) return
  e.preventDefault()
  holder.setPointerCapture(e.pointerId)
  from.current = { x: e.screenX, y: e.screenY }
  window.eqOverlay.resizeStep({ phase: 'start', edge })
}

function drag(from: Hold, e: PointerEvent): void {
  if (from.current !== null) window.eqOverlay.resizeStep({ phase: 'move', dx: e.screenX - from.current.x, dy: e.screenY - from.current.y })
}

function letGo(from: Hold): void {
  if (from.current === null) return
  from.current = null
  window.eqOverlay.resizeStep({ phase: 'end' })
}

export function ResizeEdges(): JSX.Element | null {
  const from: Hold = useRef(null)
  // drawn once the overlay is known to be unlocked: a locked one lets the mouse through to the game
  const [unlocked, setUnlocked] = useState(false)
  useEffect(() => {
    if (!ON_LINUX) return undefined
    void window.eqOverlay.getConfig().then((c) => setUnlocked(!c.locked))
    return window.eqOverlay.onConfig((c) => setUnlocked(!c.locked))
  }, [])
  // The header and text boxes of a window that moves itself. The whole page holds the mouse, so a header drawn again keeps the drag.
  useEffect(() => {
    if (!unlocked) return undefined
    const page = document.documentElement
    const down = (e: PointerEvent): void => {
      if (needsKeyboard(e.target)) window.eqOverlay.takeKeyboard()
      else if (isOwnDragHandle(e.target)) grab(from, 'move', e, page)
    }
    const move = (e: PointerEvent): void => drag(from, e)
    const end = (): void => letGo(from)
    page.addEventListener('pointerdown', down)
    page.addEventListener('pointermove', move)
    page.addEventListener('pointerup', end)
    page.addEventListener('lostpointercapture', end)
    return () => {
      end()
      page.removeEventListener('pointerdown', down)
      page.removeEventListener('pointermove', move)
      page.removeEventListener('pointerup', end)
      page.removeEventListener('lostpointercapture', end)
    }
  }, [unlocked])
  if (!unlocked) return null
  return (
    <>
      {OVERLAY_EDGES.map((edge) => (
        <div
          key={edge}
          data-testid={`overlay-resize-${edge}`}
          onPointerDown={(e) => grab(from, edge, e.nativeEvent, e.currentTarget)}
          // never part of the header's drag region
          style={{ ...placeOf(edge), WebkitAppRegion: 'no-drag' } as CSSProperties}
        />
      ))}
    </>
  )
}
