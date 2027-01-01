// spells/usePointerMoved.ts - false until the pointer first moves. A saved suggestion opens under a resting pointer
// (fork #64), with Duplicate and Delete near where "Save as new set" was: the second half of a double click must not
// land on them, nor a spell's card open over the set.

import { useEffect, useState } from 'react'

export function usePointerMoved(): boolean {
  const [moved, setMoved] = useState(false)
  useEffect(() => {
    const on = (): void => setMoved(true)
    window.addEventListener('pointermove', on, { once: true })
    return () => window.removeEventListener('pointermove', on)
  }, [])
  return moved
}

/** The style of what waits for it. */
export const restingSx = (moved: boolean): object => (moved ? {} : { '&, & *': { pointerEvents: 'none !important' } })
