// useResistsMoved: ask again when this mob's resist numbers move, so an open card follows the fight.
//
// Main says which mobs (every spelling of each, as keys) at most every 2 s while lines come in
// (main/resist/live.ts). The rows never cross; the card asks for its own answer again.

import { useEffect, useRef } from 'react'
import { mobKey } from '@shared/mobKey'

export function useResistsMoved(mob: string, again: () => void): void {
  const latest = useRef(again)
  latest.current = again
  useEffect(() => {
    const key = mobKey(mob)
    return window.eq.onResistsMoved((moved) => {
      if (moved.includes(key)) latest.current()
    })
  }, [mob])
}
