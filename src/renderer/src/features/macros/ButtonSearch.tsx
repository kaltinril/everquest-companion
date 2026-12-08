// macros/ButtonSearch.tsx — what opens on a character's button for the library beside it (owner, 2026-12-07, on the
// mockup: "build the macro drag and search stuff"). A click on an empty button opens a small search on it: typing
// narrows the list, the arrow keys move through it, Enter or a click puts the macro there, Escape or a click outside
// closes it. A library macro dropped on a used button asks Replace (the old one stays in the library) or Swap. Each
// placement is one ordinary change (Undo, the bottom bar, Review and send); shared/macros/shelf.ts does it.

import { type JSX, type KeyboardEvent, useEffect, useState } from 'react'
import { ClickAwayListener, List, ListItemText, Menu, MenuItem, Paper, Popper, TextField } from '@mui/material'
import { BUILT_IN_MACROS, ensureBuiltIns } from '@shared/macros/builtIns'
import { systemMint } from '@shared/macros/library'
import { type ButtonDrop, type DropHow, type ShelfPick, canSwap, dropPlan, pickName, pickedMacro, placeOnButton, shelfList, shelfPicks, swapText } from '@shared/macros/shelf'
import { parseSlotKey } from '@shared/macros/socials'
import type { MacroSet } from '@shared/macros/types'
import { ShelfRows } from './LibraryShelf'
import type { MacroStore } from './useMacroLibrary'

/** What is open on a button: the search on an empty one, or the choice a drop on a used one asks. */
export type ShelfAsk = { kind: 'search'; slot: string; anchor: HTMLElement } | { kind: 'drop'; slot: string; anchor: HTMLElement; pick: ShelfPick }

/** Put a shelf row on a button of the layout, as one Undo step; false when nothing changed. */
export function placeShelfPick(store: MacroStore, set: MacroSet, drop: Omit<ButtonDrop, 'setId'>): boolean {
  const next = placeOnButton(store.library, { ...drop, setId: set.id })
  if (next === store.library) return false
  store.change(() => next)
  return true
}

function buttonName(slot: string): string {
  const at = parseSlotKey(slot)
  return at === null ? 'this button' : `page ${String(at.page)}, button ${String(at.button)}`
}

interface AskProps {
  store: MacroStore
  set: MacroSet
  /** The macro went on the button. */
  onPlaced: (slot: string) => void
  onClose: () => void
}

const OPTION_ID = 'macro-button-search-option'

/** The search on an empty button. */
function ButtonSearch({ store, set, slot, anchor, onPlaced, onClose }: AskProps & { slot: string; anchor: HTMLElement }): JSX.Element {
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const list = shelfList(store.library, query)
  const picks = shelfPicks(list)
  const at = Math.min(active, picks.length - 1)
  useEffect(() => {
    document.getElementById(`${OPTION_ID}-${String(at)}`)?.scrollIntoView({ block: 'nearest' })
  }, [at])
  const close = (): void => {
    onClose()
    anchor.focus()
  }
  const place = (pick: ShelfPick): void => {
    placeShelfPick(store, set, { slot, pick })
    onPlaced(slot)
    anchor.focus()
  }
  const onKey = (e: KeyboardEvent): void => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key]
    if (step !== undefined && picks.length > 0) setActive((at + step + picks.length) % picks.length)
    else if (e.key === 'Enter' && at >= 0) place(picks[at])
    else if (e.key === 'Escape') close()
    else return
    e.preventDefault()
    e.stopPropagation()
  }
  return (
    <Popper open anchorEl={anchor} placement="bottom-start" sx={{ zIndex: (t) => t.zIndex.modal }}>
      <ClickAwayListener
        // A click on a button of the grid is the grid's own: it opens another button's search or picks a filled one.
        onClickAway={(e) => {
          if (e.target instanceof Element && e.target.closest('[data-testid="macro-slot"]') !== null) return
          onClose()
        }}
      >
        <Paper elevation={8} onKeyDown={onKey} sx={{ p: 1, width: 'min(320px, 90vw)', border: 1, borderColor: 'primary.main' }} data-testid="macro-button-search">
          <TextField
            size="small"
            autoFocus
            fullWidth
            placeholder="Search macros, commands or tags"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setActive(0)
            }}
            slotProps={{
              htmlInput: {
                'data-testid': 'macro-button-search-input',
                'aria-label': `Search macros to put on ${buttonName(slot)}`,
                role: 'combobox',
                'aria-expanded': true,
                'aria-controls': 'macro-button-search-list',
                'aria-activedescendant': at >= 0 ? `${OPTION_ID}-${String(at)}` : undefined
              }
            }}
          />
          <List dense disablePadding role="listbox" id="macro-button-search-list" aria-label="Macros" sx={{ maxHeight: 280, overflow: 'auto', mt: 0.5 }}>
            <ShelfRows list={list} testid="macro-button-search-row" active={{ index: at, idPrefix: OPTION_ID }} onPick={place} />
          </List>
        </Paper>
      </ClickAwayListener>
    </Popper>
  )
}

/** Replace or Swap, for a library macro dropped on a used button. */
function DropChoice({ store, set, slot, anchor, pick, onPlaced, onClose }: AskProps & { slot: string; anchor: HTMLElement; pick: ShelfPick }): JSX.Element {
  const plan = dropPlan(store.library, set, slot, pick)
  const holder = plan.holder === null || plan.holder.name === '' ? 'The old macro' : plan.holder.name
  const choose = (how: DropHow): void => {
    placeShelfPick(store, set, { slot, pick, how })
    onPlaced(slot)
  }
  return (
    <Menu open anchorEl={anchor} onClose={onClose} data-testid="macro-drop-choice" slotProps={{ list: { 'aria-label': `Put ${pickName(store.library, pick)} on ${buttonName(slot)}` } }}>
      <MenuItem
        onClick={() => {
          choose('replace')
        }}
        data-testid="macro-drop-replace"
      >
        <ListItemText primary={`Replace with ${pickName(store.library, pick)}`} secondary={`${holder} stays in your library`} />
      </MenuItem>
      <MenuItem
        disabled={!canSwap(plan)}
        onClick={() => {
          choose('swap')
        }}
        data-testid="macro-drop-swap"
      >
        <ListItemText primary="Swap" secondary={swapText(plan)} />
      </MenuItem>
      <MenuItem onClick={onClose} data-testid="macro-drop-cancel">
        Cancel
      </MenuItem>
    </Menu>
  )
}

/** Whatever is open on a button, or nothing. */
export function ShelfAskView({ ask, ...props }: AskProps & { ask: ShelfAsk | null }): JSX.Element | null {
  // A button left the page (another page shown): what was open on it goes with it.
  if (ask?.anchor.isConnected !== true) return null
  if (ask.kind === 'search') return <ButtonSearch key={ask.slot} slot={ask.slot} anchor={ask.anchor} {...props} />
  return <DropChoice key={ask.slot} slot={ask.slot} anchor={ask.anchor} pick={ask.pick} {...props} />
}

/**
 * A clicked shelf row as the library macro the next clicked button takes (the Library's own placing): a built-in is
 * added to the library first when it is not there. Null for a row that is gone.
 */
export function shelfPickId(store: MacroStore, pick: ShelfPick): string | null {
  const have = pickedMacro(store.library, pick)
  if (have !== null || pick.kind === 'macro') return have?.id ?? null
  const builtIn = BUILT_IN_MACROS.find((b) => b.id === pick.id)
  if (builtIn === undefined) return null
  const made = ensureBuiltIns(store.library, systemMint, [builtIn])
  store.change(() => made.library)
  return made.ids[0]
}

export interface ShelfPlacing {
  /** An empty button was clicked: its search opens, or closes when it was open already. */
  search: (slot: string, anchor: HTMLElement) => void
  /** A library row was dropped on a button: an empty one takes it, a used one asks Replace or Swap. */
  drop: (pick: ShelfPick, slot: string, anchor: HTMLElement) => void
  close: () => void
  /** What is open on a button, to draw beside the grid. */
  view: JSX.Element | null
}

/** The search and the drop choice on a layout's buttons. `onPlaced` shows the button a macro went on. */
export function useShelfPlacing(store: MacroStore, set: MacroSet, onPlaced: (slot: string) => void): ShelfPlacing {
  const [ask, setAsk] = useState<ShelfAsk | null>(null)
  const close = (): void => {
    setAsk(null)
  }
  const placed = (slot: string): void => {
    setAsk(null)
    onPlaced(slot)
  }
  return {
    search: (slot, anchor) => {
      setAsk((open) => (open?.kind === 'search' && open.anchor === anchor ? null : { kind: 'search', slot, anchor }))
    },
    drop: (pick, slot, anchor) => {
      const plan = dropPlan(store.library, set, slot, pick)
      if (plan.same) return
      if (plan.holder !== null) {
        setAsk({ kind: 'drop', slot, anchor, pick })
        return
      }
      placeShelfPick(store, set, { slot, pick })
      placed(slot)
    },
    close,
    view: <ShelfAskView ask={ask} store={store} set={set} onPlaced={placed} onClose={close} />
  }
}
