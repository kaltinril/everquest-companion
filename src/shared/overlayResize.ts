// shared/overlayResize.ts - RESIZING AN OVERLAY BY ITS EDGES WHERE THE DESKTOP DOES NOT (issue #49, the Linux beta: "unable
// to resize the overlay windows by dragging at the borders"). The page draws the edges (overlay/ResizeEdges.tsx) and says
// how far the pointer went; main moves the window (overlayResize.ts). Pure: which rectangle a drag gives.

export const OVERLAY_EDGES = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'] as const
export type OverlayEdge = (typeof OVERLAY_EDGES)[number]
/** What the mouse holds: an edge, or the whole window (a header, on a window that moves itself). */
export type OverlayGrip = OverlayEdge | 'move'

/** What the page sends: the edge taken, then how far the pointer is from there (DIP), then let go. */
export type OverlayResizeStep = { phase: 'start'; edge: OverlayGrip } | { phase: 'move'; dx: number; dy: number } | { phase: 'end' }

interface Rect {
  x: number
  y: number
  width: number
  height: number
}

/** Smallest and largest sizes, [width, height]; 0 in `max` is no limit (Electron's own reading). */
export interface OverlayResizeLimits {
  min: readonly number[]
  max: readonly number[]
}

const clamp = (v: number, min = 0, max = 0): number => Math.max(min, max > 0 ? Math.min(max, v) : v)

/** `from` with `edge` dragged by (dx, dy): the opposite edge stays where it is, at the size limits too. */
export function overlayResized(from: Rect, edge: OverlayGrip, by: { dx: number; dy: number }, lim: OverlayResizeLimits): Rect {
  if (edge === 'move') return { ...from, x: Math.round(from.x + by.dx), y: Math.round(from.y + by.dy) }
  const west = edge.includes('w')
  const north = edge.includes('n')
  const dw = west ? -by.dx : edge.includes('e') ? by.dx : 0
  const dh = north ? -by.dy : edge.includes('s') ? by.dy : 0
  const width = Math.round(clamp(from.width + dw, lim.min[0], lim.max[0]))
  const height = Math.round(clamp(from.height + dh, lim.min[1], lim.max[1]))
  return { x: west ? from.x + from.width - width : from.x, y: north ? from.y + from.height - height : from.y, width, height }
}

/** The page's message, or null when it is not one (renderer input). */
export function readOverlayResizeStep(raw: unknown): OverlayResizeStep | null {
  if (typeof raw !== 'object' || raw === null) return null
  const r = raw as Record<string, unknown>
  if (r.phase === 'end') return { phase: 'end' }
  if (r.phase === 'start') {
    const edge = r.edge === 'move' ? r.edge : OVERLAY_EDGES.find((e) => e === r.edge)
    return edge === undefined ? null : { phase: 'start', edge }
  }
  if (r.phase !== 'move' || !Number.isFinite(r.dx) || !Number.isFinite(r.dy)) return null
  return { phase: 'move', dx: r.dx as number, dy: r.dy as number }
}
