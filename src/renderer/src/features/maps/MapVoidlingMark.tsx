// maps/MapVoidlingMark.tsx — the zone map's voidling (owner, 2026-12-08): a pin at the `/loc` your log read beside
// it when there is one, else a badge over the map's top-left corner, "Voidling here (seen <date>)". Both hover the
// spot's summary (shared/voidlings.ts `voidlingSummary`: when, the loc, what it opens, the wiki's words). The same
// spots as the World map's V and the Voidlings list (`useVoidlingsByStem`). Takes no pointer events but its own.

import { useMemo, type JSX } from 'react'
import { Box, Typography } from '@mui/material'
import type { ZoneShort } from '@shared/maps'
import { VOIDLING_SOURCE_LABEL, voidlingDay, voidlingSummary } from '@shared/voidlings'
import { Tooltip } from '../../lib/Tooltip'
import { mapFromLoc } from './mapGeometry'
import type { MapViewport } from './useMapViewport'
import { useVoidlingsByStem } from './useVoidlings'

const VIOLET = '#4b2a6b'
const PIN_PX = 14

export function MapVoidlingMark({ zone, vp }: { zone: ZoneShort; vp: MapViewport }): JSX.Element | null {
  const spot = useVoidlingsByStem().get(zone)
  const { toScreen } = vp
  const at = useMemo(() => {
    if (spot?.loc === undefined) return null
    const p = mapFromLoc({ ns: spot.loc[0], ew: spot.loc[1], z: spot.loc[2] })
    return toScreen(p.x, p.y)
  }, [spot, toScreen])
  if (spot === undefined) return null
  const title = voidlingSummary(spot)
  const words = spot.lastTs !== undefined ? `Voidling here (seen ${voidlingDay(spot.lastTs)})` : spot.seedLast !== '' ? `Voidling here (seen ${spot.seedLast}, ${VOIDLING_SOURCE_LABEL.seed})` : 'Voidling here (wiki)'
  return (
    <>
      <Tooltip title={title}>
        <Box data-testid="maps-voidling-badge" sx={{ position: 'absolute', left: 8, top: 8, zIndex: 2, px: 1, py: 0.25, borderRadius: 1, bgcolor: VIOLET, color: '#e7d6ff', border: '1px solid', borderColor: 'divider', cursor: 'help' }}>
          <Typography variant="caption" sx={{ fontWeight: 700 }}>
            {words}
          </Typography>
        </Box>
      </Tooltip>
      {at !== null && (
        <Tooltip title={title}>
          <Box
            data-testid="maps-voidling-pin"
            sx={{ position: 'absolute', left: at.px, top: at.py, width: PIN_PX, height: PIN_PX, transform: 'translate(-50%, -50%)', borderRadius: '50%', bgcolor: VIOLET, border: '2px solid #e7d6ff', boxShadow: '0 0 0 1px rgba(0,0,0,0.6)', zIndex: 2, cursor: 'help', display: 'grid', placeItems: 'center', fontSize: 8, fontWeight: 700, color: '#e7d6ff' }}
          >
            V
          </Box>
        </Tooltip>
      )}
    </>
  )
}
