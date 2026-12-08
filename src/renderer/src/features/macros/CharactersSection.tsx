// macros/CharactersSection.tsx — the Characters section: pick a character, click a button to edit
// it, press Send. Top to bottom: the characters found in the game folder, the pages, the page's
// twelve buttons with the picked one beside them (ButtonPanel.tsx) and the library to drag from or
// search (LibraryShelf.tsx, ButtonSearch.tsx), the game's hotbars folded under them
// (HotbarsView.tsx), and the bar that says whether the buttons match the game, sends them or
// discards them (GameFileSend.tsx).

import { type JSX, type ReactNode, useRef, useState } from 'react'
import { Alert, Box, Button, Stack, Tab, Tabs } from '@mui/material'
import { type PageTab, gameChanges, gridPage, moveSlot, pageTabs } from '@shared/macros/buttons'
import { discardChanges, gameConflicts } from '@shared/macros/gameMerge'
import { findMacro } from '@shared/macros/library'
import { heldSelection } from '@shared/macros/groups'
import { FIRST_EDITABLE_PAGE } from '@shared/macros/limits'
import { assignSlot, chosenSet } from '@shared/macros/sets'
import { characterFileKey } from '@shared/macros/socials'
import type { CharacterFileMacros, GameFilesReason, MacroSet } from '@shared/macros/types'
import { BuiltInsOffer } from './BuiltIns'
import { ButtonGrid } from './ButtonGrid'
import { ButtonPanel } from './ButtonPanel'
import { shelfPickId, useShelfPlacing } from './ButtonSearch'
import { SelectToggle, SelectionBar, useSelection } from './ButtonSelection'
import { CharacterPicker } from './CharacterPicker'
import { GameBar } from './GameFileSend'
import { HotbarsPanel } from './HotbarsView'
import { CopyFromCharacter, LayoutsMenu } from './LayoutsMenu'
import { LibraryShelf } from './LibraryShelf'
import { Quiet, UndoRedo } from './macroParts'
import { GroupsButton } from './TagGroups'
import type { GameFilesState } from './useGameFiles'
import { useGameWriter } from './useGameWriter'
import type { MacroStore } from './useMacroLibrary'

const NO_FOLDER: Record<GameFilesReason, string> = {
  'no-log': 'No game folder found yet. Set the EverQuest install folder in Preferences, then read again.',
  unreadable: 'The game folder could not be read. Check the EverQuest install folder in Preferences, then read again.'
}

/** The page shown and the button picked on it. */
export interface Spot {
  page: number
  slot: string | null
}

export const FIRST_SPOT: Spot = { page: FIRST_EDITABLE_PAGE, slot: null }

interface CharactersProps {
  store: MacroStore
  game: GameFilesState
  /** The picked file's key (shared `characterFileKey`); the first file when it names none. */
  selected: string | null
  onSelect: (key: string) => void
  spot: Spot
  onSpot: (spot: Spot) => void
  /** A library macro waiting to be put on a button ("Put on a button..." in the Library). */
  placing: string | null
  onPlaced: () => void
  /** Stop placing: the macros still waiting stay in the library. */
  onPlaceCancel: () => void
  /** The built-ins are offered over the buttons ("Add as in-game buttons" in the Exports menu). */
  offer: boolean
  onOfferClose: () => void
  /** Put these library macros on buttons the player clicks, one after another. */
  onPlaceAll: (ids: string[]) => void
}

/** Why there is no character to show: still reading, no folder, or a folder with no character file. */
function listStatus(game: GameFilesState): string {
  const { reply } = game
  if (reply === null) return 'Reading the game folder.'
  if (reply.gameFolder === null) return NO_FOLDER[reply.reason ?? 'unreadable']
  return 'No character file in the game folder yet. Log in to a character once, then read again.'
}

function NoCharacters({ game }: { game: GameFilesState }): JSX.Element {
  return (
    <Stack spacing={1} sx={{ alignItems: 'flex-start' }}>
      <Quiet testid="macro-files-status">{listStatus(game)}</Quiet>
      {game.reply !== null && (
        <Button size="small" variant="outlined" onClick={game.reload} disabled={game.reading} data-testid="macro-files-reload">
          Read again
        </Button>
      )}
    </Stack>
  )
}

interface PageRowProps {
  tabs: PageTab[]
  page: number
  onPage: (page: number) => void
  /** What stands at the row's right end. */
  children: ReactNode
}

/** "Page 2" to "Page 10", each with how many of its buttons are filled. */
function PageRow({ tabs, page, onPage, children }: PageRowProps): JSX.Element {
  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
      <Tabs
        value={page}
        variant="scrollable"
        scrollButtons="auto"
        onChange={(_e, next: number) => {
          onPage(next)
        }}
        sx={{ minHeight: 32, flexGrow: 1, minWidth: 0, '& .MuiTab-root': { minHeight: 32, py: 0.5, minWidth: 0 } }}
      >
        {tabs.map((t) => (
          <Tab key={t.page} value={t.page} label={t.filled > 0 ? `Page ${String(t.page)} (${String(t.filled)})` : `Page ${String(t.page)}`} data-testid="macro-set-page" />
        ))}
      </Tabs>
      {children}
    </Stack>
  )
}

interface DetailProps extends Omit<CharactersProps, 'selected' | 'onSelect'> {
  file: CharacterFileMacros
  files: CharacterFileMacros[]
  /** The character's own layout. */
  set: MacroSet
  /** The hotbars under the buttons are open; kept while another character is picked. */
  hotbars: boolean
  onHotbars: (open: boolean) => void
  /** The library beside the buttons is open; kept while another character is picked. */
  shelf: boolean
  onShelf: (open: boolean) => void
}

/** The buttons, the picked one's panel and the library: three columns wide, the library under the buttons narrower. */
const BUTTONS_SX = {
  display: 'grid',
  gap: 2,
  alignItems: 'start',
  gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'minmax(0, 1fr) minmax(340px, 440px)', xl: 'minmax(0, 1fr) minmax(340px, 440px) auto' },
  gridTemplateAreas: { xs: '"grid" "shelf" "panel"', md: '"grid panel" "shelf panel"', xl: '"grid panel shelf"' },
  gridTemplateRows: { md: 'auto 1fr', xl: 'auto' }
} as const

/** What the panel beside the buttons says while none is open. */
function panelHint(selecting: boolean, none: boolean): string {
  if (selecting) return 'Click buttons to select them, on any page.'
  return none ? 'No macros yet. Click a button to add one, or use Copy from character.' : 'Click a button to edit it.'
}

interface ShelfAreaProps {
  store: MacroStore
  open: boolean
  onOpen: (open: boolean) => void
  selecting: boolean
  onPlaceAll: (ids: string[]) => void
}

/** The library beside the buttons; a clicked row is placed like the Library's "Put on a button...". */
function ShelfArea({ store, open, onOpen, selecting, onPlaceAll }: ShelfAreaProps): JSX.Element {
  return (
    <Box sx={{ gridArea: 'shelf', minWidth: 0 }}>
      <LibraryShelf
        store={store}
        open={open}
        onOpen={onOpen}
        disabled={selecting}
        onPick={(row) => {
          const id = selecting ? null : shelfPickId(store, row)
          if (id !== null) onPlaceAll([id])
        }}
      />
    </Box>
  )
}

/** A library macro is waiting for a button: say so, with Cancel. */
function PlacingAlert({ name, onCancel }: { name: string; onCancel: () => void }): JSX.Element {
  return (
    <Alert
      severity="info"
      data-testid="macro-placing"
      action={
        <Button color="inherit" size="small" onClick={onCancel} data-testid="macro-placing-cancel">
          Cancel
        </Button>
      }
    >
      Click a button to put {name === '' ? 'the macro' : name} on it.
    </Alert>
  )
}

/** One character: its pages, the page's buttons, the picked button beside them, and the game bar. */
function CharacterDetail(props: DetailProps): JSX.Element {
  const { store, game, file, files, set, spot, onSpot, placing, onPlaced, onPlaceCancel, hotbars, onHotbars, shelf, onShelf } = props
  const writer = useGameWriter(file.file, game.reload)
  /** The macro New just made on a button: its name box takes the focus once. */
  const [fresh, setFresh] = useState<string | null>(null)
  /** The buttons, scrolled back into view when a hotbar's macro button is clicked below them. */
  const gridRef = useRef<HTMLDivElement>(null)
  const selection = useSelection()
  const { library } = store
  const tabs = pageTabs(library, set, file.macros)
  const page = tabs.some((t) => t.page === spot.page) ? spot.page : FIRST_EDITABLE_PAGE
  const cells = gridPage(library, set, page, file.macros)
  const changes = gameChanges(library, set, file.macros)
  const clashes = gameConflicts(library, characterFileKey(file))
  const toPlace = findMacro(library, placing)
  const selected = heldSelection(library, set, selection.slots)
  const go = (nextPage: number, slot: string | null): void => {
    setFresh(null)
    onSpot({ page: nextPage, slot })
  }
  const shelfPlacing = useShelfPlacing(store, set, (slot) => {
    go(page, slot)
  })
  const pick = (slot: string, anchor: HTMLElement): void => {
    if (selection.on) {
      selection.toggle(slot)
      return
    }
    go(page, slot)
    const empty = cells.find((c) => c.slot === slot)?.macro === null
    if (toPlace === null && empty) shelfPlacing.search(slot, anchor)
    else shelfPlacing.close()
    if (toPlace === null) return
    store.change((current) => assignSlot(current, set.id, slot, toPlace.id))
    onPlaced()
  }
  const move = (from: string, to: string): void => {
    store.change((current) => moveSlot(current, set.id, from, to))
    go(page, to)
  }
  const none = changes.macros.length === 0 && file.macros.length === 0
  const discard = (): void => {
    store.change((current) => discardChanges(current, characterFileKey(file), file.macros))
  }
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', flexGrow: 1, minHeight: 0 }} data-testid="macro-file-detail">
      <Box sx={{ flexGrow: 1, minHeight: 0, overflow: 'auto', overscrollBehavior: 'contain' }}>
        <Stack spacing={1.5}>
          <PageRow
            tabs={tabs}
            page={page}
            onPage={(next) => {
              go(next, null)
            }}
          >
            <SelectToggle
              selection={selection}
              disabled={toPlace !== null}
              onStart={() => {
                go(page, null)
              }}
            />
            <GroupsButton store={store} set={set} disabled={selection.on || toPlace !== null} />
            <CopyFromCharacter store={store} game={game} file={file} files={files} set={set} macros={changes.macros} />
            <LayoutsMenu store={store} game={game} file={file} files={files} set={set} macros={changes.macros} />
            <UndoRedo store={store} />
          </PageRow>
          {selection.on && <SelectionBar store={store} file={file} files={files} set={set} page={page} selection={selection} selected={selected} />}
          {props.offer && toPlace === null && <BuiltInsOffer store={store} file={file} set={set} onPlaceAll={props.onPlaceAll} onGo={go} onClose={props.onOfferClose} />}
          {toPlace !== null && <PlacingAlert name={toPlace.name} onCancel={onPlaceCancel} />}
          <Box sx={BUTTONS_SX}>
            <Box ref={gridRef} sx={{ gridArea: 'grid', minWidth: 0 }}>
              <ButtonGrid buttons={cells} selected={spot.slot} clashes={clashes} checked={selection.on ? selected : null} hotbars={file.hotbars} onPick={pick} onMove={move} onDropMacro={shelfPlacing.drop} />
            </Box>
            <ShelfArea store={store} open={shelf} onOpen={onShelf} selecting={selection.on} onPlaceAll={props.onPlaceAll} />
            {shelfPlacing.view}
            <Box sx={{ gridArea: 'panel', minWidth: 0 }}>
              <ButtonPanel
                store={store}
                set={set}
                cell={cells.find((c) => c.slot === spot.slot) ?? null}
                clash={spot.slot !== null && clashes.includes(spot.slot)}
                page={page}
                pages={tabs}
                hint={panelHint(selection.on, none)}
                file={file}
                files={files}
                fresh={fresh}
                onFresh={setFresh}
                onGo={go}
              />
            </Box>
          </Box>
          <HotbarsPanel
            file={file}
            open={hotbars}
            onOpen={onHotbars}
            onGo={(nextPage, slot) => {
              go(nextPage, slot)
              gridRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
            }}
          />
        </Stack>
      </Box>
      <GameBar file={file} changes={changes} clashes={clashes} writer={writer} game={game} onDiscard={discard} />
    </Box>
  )
}

export function CharactersSection({ store, game, selected, onSelect, ...rest }: CharactersProps): JSX.Element {
  const [hotbars, setHotbars] = useState(false)
  const [shelf, setShelf] = useState(true)
  const files = game.reply?.files ?? []
  const picked = files.find((f) => characterFileKey(f) === selected) ?? files.at(0) ?? null
  if (picked === null) return <NoCharacters game={game} />
  const set = chosenSet(store.library, characterFileKey(picked))
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', flexGrow: 1, minHeight: 0, gap: 1.5 }}>
      <CharacterPicker store={store} files={files} picked={picked} onSelect={onSelect} />
      {set === null ? (
        <Quiet testid="macro-file-loading">Reading this character&apos;s macros.</Quiet>
      ) : (
        <CharacterDetail
          key={picked.file}
          store={store}
          game={game}
          file={picked}
          files={files}
          set={set}
          hotbars={hotbars}
          onHotbars={setHotbars}
          shelf={shelf}
          onShelf={setShelf}
          {...rest}
        />
      )}
    </Box>
  )
}
