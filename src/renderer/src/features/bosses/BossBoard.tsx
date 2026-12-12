// BossBoard — the roster's scroll area and the detail panel, in the place the layout puts it (owner-approved
// mockup, 2026-12-11). TILE: the panel is a fixed column on the right of the scrolling roster. LIST: the
// roster takes the full width, and the panel is an overlay docked on the side away from the pointer, drawn
// only while an i is hovered or a boss is pinned. The board owns the detail store (detailStore.ts) and hands
// it down by context, so a hover re-renders the panel and the i icons, never the roster.

import { type JSX, type ReactNode, useEffect, useMemo, useSyncExternalStore } from 'react'
import { Box, Paper, Stack } from '@mui/material'
import { BossDetailContent, type PanelProps } from './BossDetailPanel'
import { DetailContext, useDetail } from './BossInfo'
import { createDetailStore, shownBoss } from './detailStore'
import type { BossLayout } from './raidBoard'

const PANEL_WIDTH = 340

/** The List's overlay: only while something is shown, on the side the store chose. */
function ListOverlay({ panel }: { panel: PanelProps }): JSX.Element | null {
  const { store } = useDetail()
  const state = useSyncExternalStore(store.subscribe, store.get)
  if (shownBoss(state) === null) return null
  return (
    <Paper
      variant="outlined"
      data-testid="boss-detail-panel"
      data-side={state.side}
      onMouseEnter={() => store.hold()}
      onMouseLeave={() => store.leave(false)}
      sx={{
        position: 'absolute',
        top: 4,
        zIndex: 30,
        width: PANEL_WIDTH,
        maxHeight: 'calc(100% - 12px)',
        overflow: 'auto',
        p: 1.5,
        borderColor: 'rgba(255,255,255,0.2)',
        boxShadow: '0 10px 30px rgba(0,0,0,0.65)',
        ...(state.side === 'left' ? { left: 4 } : { right: 18 })
      }}
    >
      <BossDetailContent props={panel} summary={false} />
    </Paper>
  )
}

export function BossBoard({ layout, panel, children }: { layout: BossLayout; panel: PanelProps; children: ReactNode }): JSX.Element {
  const store = useMemo(() => createDetailStore(), [])
  // A new layout starts clean: a pin from the other layout would open an overlay nobody asked for.
  useEffect(() => store.close(), [layout, store])
  // Escape closes a pinned panel (and a preview): the keyboard's way out of the overlay.
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape' && shownBoss(store.get()) !== null) store.close()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [store])
  const value = useMemo(() => ({ store, sticky: layout === 'tile' }), [store, layout])
  return (
    <DetailContext.Provider value={value}>
      {layout === 'tile' ? (
        <Stack direction="row" spacing={1.75} sx={{ flexGrow: 1, minHeight: 0 }}>
          <Box sx={{ flex: 1, minWidth: 0, overflow: 'auto' }}>{children}</Box>
          <Paper
            variant="outlined"
            data-testid="boss-detail-panel"
            onMouseEnter={() => store.hold()}
            sx={{ width: PANEL_WIDTH, flexShrink: 0, alignSelf: 'flex-start', maxHeight: '100%', overflow: 'auto', p: 1.5 }}
          >
            <BossDetailContent props={panel} summary />
          </Paper>
        </Stack>
      ) : (
        <Box sx={{ flexGrow: 1, minHeight: 0, position: 'relative', display: 'flex' }}>
          <Box sx={{ flex: 1, minWidth: 0, overflow: 'auto' }}>{children}</Box>
          <ListOverlay panel={panel} />
        </Box>
      )}
    </DetailContext.Provider>
  )
}
