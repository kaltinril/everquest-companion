// macros/HotbarsView.tsx — the Hotbars toggle on Macros > Characters and what it shows (owner,
// 2026-12-07: "where do i see my loadout bars that use the macros?"): each hotbar the character's
// file holds, one page of its buttons at a time, each button with what it holds. Read only: the app
// never writes a hotbar section. A macro button links to that button in the grid. What each kind
// of hotbar button holds is decoded in shared/macros/hotbarEntries.ts.

import { type JSX, useEffect, useState } from 'react'
import { Box, Button, Chip, Paper, Stack, Typography } from '@mui/material'
import BoltIcon from '@mui/icons-material/Bolt'
import { type HotbarBar, type HotbarEntry, type HotbarNames, hotbarBars, hotbarRow, shownEntry, unnamedSpellIds } from '@shared/macros/hotbarEntries'
import { parseSlotKey } from '@shared/macros/socials'
import type { CharacterFileMacros } from '@shared/macros/types'
import { Tooltip } from '../../lib/Tooltip'
import { Quiet } from './macroParts'

/** The Hotbars button on the page row: shows or hides the hotbars above the buttons. */
export function HotbarsToggle({ on, onToggle }: { on: boolean; onToggle: () => void }): JSX.Element {
  return (
    <Tooltip title="Show the game's hotbars for this loadout, and which macro buttons they use.">
      <Button size="small" variant={on ? 'contained' : 'outlined'} startIcon={<BoltIcon />} aria-pressed={on} onClick={onToggle} data-testid="macro-hotbars-toggle">
        Hotbars
      </Button>
    </Tooltip>
  )
}

/** Names for the spell ids the game wrote no label on, asked of main's spell file once per set of ids. */
function useSpellNames(entries: readonly HotbarEntry[]): Record<string, string> {
  const key = unnamedSpellIds(entries).join(',')
  const [names, setNames] = useState<Record<string, string>>({})
  useEffect(() => {
    if (key === '') return undefined
    let live = true
    void window.eq.spellIdLookup({ text: '', ids: key.split(',').map(Number) }).then((reply) => {
      if (live) setNames(reply.names)
    })
    return () => {
      live = false
    }
  }, [key])
  return names
}

const SLOT_SX = {
  display: 'block',
  textAlign: 'left',
  textTransform: 'none',
  minWidth: 0,
  minHeight: 56,
  px: 0.75,
  py: 0.5,
  border: 1,
  borderColor: 'divider',
  borderRadius: 1
}

interface SlotProps {
  bar: number
  button: number
  entry: HotbarEntry | null
  names: HotbarNames
  onGo: (page: number, slot: string) => void
}

/** One hotbar button: its number, what it holds, and the kind and number it is stored as. */
function HotbarSlot({ bar, button, entry, names, onGo }: SlotProps): JSX.Element {
  if (entry === null) {
    return (
      <Box sx={{ ...SLOT_SX, borderStyle: 'dashed' }} data-testid="macro-hotbar-slot" data-kind="empty">
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {button}
        </Typography>
        <Typography variant="body2" sx={{ color: 'text.disabled' }}>
          Empty
        </Typography>
      </Box>
    )
  }
  const shown = shownEntry(entry, names)
  const body = (
    <>
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {button}
      </Typography>
      <Typography variant="body2" noWrap sx={{ fontWeight: 600 }}>
        {shown.title}
      </Typography>
      <Typography variant="caption" noWrap component="div" sx={{ color: 'text.secondary' }}>
        {shown.detail}
      </Typography>
    </>
  )
  const { slot } = shown
  const at = slot === null ? null : parseSlotKey(slot)
  if (slot !== null && at !== null) {
    return (
      <Tooltip title={`${shown.title}: ${shown.detail}. Click to show this button in the grid.`}>
        <Button
          variant="outlined"
          color="inherit"
          sx={{ ...SLOT_SX, borderColor: 'primary.main' }}
          aria-label={`Hotbar ${String(bar)} button ${String(button)}: ${shown.title}, ${shown.detail}`}
          data-testid="macro-hotbar-slot"
          data-kind={entry.kind}
          onClick={() => {
            onGo(at.page, slot)
          }}
        >
          {body}
        </Button>
      </Tooltip>
    )
  }
  return (
    <Tooltip title={`${shown.title}: ${shown.detail}. In the file: ${entry.code}.`}>
      <Box sx={SLOT_SX} data-testid="macro-hotbar-slot" data-kind={entry.kind}>
        {body}
      </Box>
    </Tooltip>
  )
}

interface BarProps {
  bar: HotbarBar
  entries: readonly HotbarEntry[]
  names: HotbarNames
  onGo: (page: number, slot: string) => void
}

/** One hotbar: its pages that hold something to pick from, and the picked page's buttons. */
function BarRow({ bar, entries, names, onGo }: BarProps): JSX.Element {
  const [picked, setPicked] = useState(bar.pages[0])
  const page = bar.pages.includes(picked) ? picked : bar.pages[0]
  const row = hotbarRow(entries, bar.bar, page)
  return (
    <Stack spacing={0.75} data-testid="macro-hotbar">
      <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
        <Typography variant="subtitle2">Hotbar {bar.bar}</Typography>
        {bar.pages.map((p) => {
          const on = p === page
          return (
            <Chip
              key={p}
              size="small"
              label={`Page ${String(p)}`}
              color={on ? 'primary' : 'default'}
              variant={on ? 'filled' : 'outlined'}
              aria-pressed={on}
              data-testid="macro-hotbar-page"
              onClick={() => {
                setPicked(p)
              }}
            />
          )
        })}
      </Stack>
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(4, minmax(0, 1fr))', sm: 'repeat(6, minmax(0, 1fr))', lg: 'repeat(12, minmax(0, 1fr))' }, gap: 0.75 }}>
        {row.map((entry, i) => (
          <HotbarSlot key={i} bar={bar.bar} button={i + 1} entry={entry} names={names} onGo={onGo} />
        ))}
      </Box>
    </Stack>
  )
}

interface ViewProps {
  file: CharacterFileMacros
  /** Show a page of the grid with one of its buttons picked. */
  onGo: (page: number, slot: string) => void
}

/** Every hotbar of the character's file, as the game held them at the last read. */
export function HotbarsView({ file, onGo }: ViewProps): JSX.Element {
  const entries = file.hotbarButtons
  const spells = useSpellNames(entries)
  const names: HotbarNames = { macros: file.macros, spells }
  const bars = hotbarBars(entries)
  return (
    <Paper variant="outlined" sx={{ p: 1.5 }} data-testid="macro-hotbars">
      <Stack spacing={1.5}>
        <Quiet>
          The game&apos;s hotbars for this loadout, as its file held them at the last read. The app never changes them. A macro button on a bar fires whatever macro sits on
          that page and button; click one to show it below.
        </Quiet>
        {bars.length === 0 && <Quiet testid="macro-hotbars-none">This loadout&apos;s file holds no hotbar buttons.</Quiet>}
        {bars.map((bar) => (
          <BarRow key={bar.bar} bar={bar} entries={entries} names={names} onGo={onGo} />
        ))}
      </Stack>
    </Paper>
  )
}
