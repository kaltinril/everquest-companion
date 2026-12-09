// maps/useVoidlings.ts — the voidling spots every Maps view reads (shared/voidlings.ts): the engine's `voidlings`
// module, merged across the archives by main like every module with a merge rule, joined with the wiki's notes.
// One derivation, so the World map's mark, the zone map's badge and the Voidlings list always agree.

import { useMemo } from 'react'
import { VOIDLINGS_MODULE, voidlingSpots, voidlingsByStem, type VoidlingSpot, type VoidlingsSnap } from '@shared/voidlings'
import type { ZoneShort } from '@shared/maps'
import { useModule } from '../../lib/useModule'

export function useVoidlingSpots(): VoidlingSpot[] {
  const snap = useModule<VoidlingsSnap>(VOIDLINGS_MODULE)
  return useMemo(() => voidlingSpots(snap), [snap])
}

/** The spots by map stem, for the World map and the zone map. */
export function useVoidlingsByStem(): ReadonlyMap<ZoneShort, VoidlingSpot> {
  const spots = useVoidlingSpots()
  return useMemo(() => voidlingsByStem(spots), [spots])
}
