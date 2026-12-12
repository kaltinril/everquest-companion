// BossInfo — the circle-i on every boss in both views, and the context that ties it to the detail panel
// (detailStore.ts holds the rules). Hover previews the boss in the panel; a click pins it, a second click
// unpins; the pinned i wears a ring. The i stops its click, so the row or tile under it does not also open
// the mob page. No tooltip: the panel is the answer.

import { createContext, type JSX, useContext, useSyncExternalStore } from 'react'
import { Box } from '@mui/material'
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined'
import { createDetailStore, shownBoss, type DetailStore } from './detailStore'
import { overlaySide } from './raidBoard'

export interface DetailContextValue {
  store: DetailStore
  /** Tile: the panel keeps the last boss hovered (sticky); List: a preview closes when the pointer leaves */
  sticky: boolean
}

const FALLBACK: DetailContextValue = { store: createDetailStore(), sticky: true }

export const DetailContext = createContext<DetailContextValue>(FALLBACK)

/** The board's detail store and whether it is sticky. */
export const useDetail = (): DetailContextValue => useContext(DetailContext)

/** One boss's place in the store: shown in the panel now, and pinned. Re-renders only when either flips. */
export function useDetailFlags(name: string): { shown: boolean; pinned: boolean } {
  const { store } = useDetail()
  const code = useSyncExternalStore(store.subscribe, () => {
    const s = store.get()
    return (shownBoss(s) === name ? 1 : 0) + (s.pinned === name ? 2 : 0)
  })
  return { shown: (code & 1) === 1, pinned: (code & 2) === 2 }
}

const sideOf = (clientX: number): 'left' | 'right' => overlaySide(clientX, window.innerWidth)

/**
 * @param mine  a quest offered to one of your classes needs this boss: the i turns gold
 */
export function BossInfoButton({ name, size = 16, mine = false }: { name: string; size?: number; mine?: boolean }): JSX.Element {
  const { store, sticky } = useDetail()
  const { shown, pinned } = useDetailFlags(name)
  return (
    <Box
      component="span"
      role="button"
      tabIndex={0}
      data-testid="boss-info"
      data-pinned={pinned ? 'true' : undefined}
      data-mine={mine ? 'true' : undefined}
      aria-pressed={pinned}
      aria-label={mine ? `Details for ${name} (a quest for your class needs it)` : `Details for ${name}`}
      onMouseEnter={(e) => store.enter(name, sideOf(e.clientX))}
      onMouseLeave={() => store.leave(sticky)}
      // the keyboard's hover: focus previews, leaving ends the preview
      onFocus={(e) => store.enter(name, sideOf(e.currentTarget.getBoundingClientRect().left))}
      onBlur={() => store.leave(sticky)}
      onClick={(e) => {
        e.stopPropagation()
        store.togglePin(name, sideOf(e.clientX))
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          store.close()
          return
        }
        if (e.key !== 'Enter' && e.key !== ' ') return
        e.preventDefault()
        e.stopPropagation()
        store.togglePin(name)
      }}
      sx={{
        width: size + 4,
        height: size + 4,
        flexShrink: 0,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: '50%',
        cursor: 'pointer',
        color: mine ? 'primary.main' : shown ? 'secondary.main' : 'text.disabled',
        bgcolor: shown ? (mine ? 'rgba(217,178,95,0.2)' : 'rgba(111,179,210,0.18)') : 'transparent',
        boxShadow: pinned ? (mine ? '0 0 0 1.5px #d9b25f' : '0 0 0 1.5px #6fb3d2') : 'none',
        '&:hover': mine ? { bgcolor: 'rgba(217,178,95,0.2)' } : { color: 'secondary.main', bgcolor: 'rgba(111,179,210,0.18)' }
      }}
    >
      <InfoOutlinedIcon sx={{ fontSize: size }} />
    </Box>
  )
}
