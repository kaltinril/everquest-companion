// spells/gemDrag.ts - WHAT A DRAG CARRIES ON THE SPELL SETS SCREEN: a gem of the open set, or a spell of the panel.

import type { DragEvent } from 'react'

const DRAG_TYPE = 'application/x-eq-spell-set'
/** On a gem's drag only. A drag over a row can read the types it carries, not what is in them. */
const GEM_TYPE = 'application/x-eq-spell-gem'

export type SpellDrop = { gem: number } | { name: string; id?: number }

export function startDrag(e: DragEvent, drop: SpellDrop): void {
  e.dataTransfer.setData(DRAG_TYPE, JSON.stringify(drop))
  if ('gem' in drop) e.dataTransfer.setData(GEM_TYPE, '1')
}

export function readDrop(e: DragEvent): SpellDrop | null {
  try {
    const v: unknown = JSON.parse(e.dataTransfer.getData(DRAG_TYPE))
    if (typeof v !== 'object' || v === null) return null
    const o = v as { gem?: unknown; id?: unknown; name?: unknown }
    if (typeof o.gem === 'number') return { gem: o.gem }
    if (typeof o.name !== 'string') return null
    return typeof o.id === 'number' ? { name: o.name, id: o.id } : { name: o.name }
  } catch {
    return null
  }
}

/** Where on a row the pointer is: over it (`on`: swap, or put there), or at its edge (between two gems: move there). */
export type DropZone = 'before' | 'on' | 'after'

/** The share of a row at each edge that means "between". A spell from the panel has no between: it goes in a gem. */
const EDGE = 0.28

export function dropZone(e: DragEvent<HTMLElement>): DropZone | null {
  const { types } = e.dataTransfer
  if (!types.includes(DRAG_TYPE)) return null
  if (!types.includes(GEM_TYPE)) return 'on'
  const box = e.currentTarget.getBoundingClientRect()
  const at = (e.clientY - box.top) / box.height
  return at < EDGE ? 'before' : at > 1 - EDGE ? 'after' : 'on'
}
