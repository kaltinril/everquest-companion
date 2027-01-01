// spells/SpellSetList.tsx - THE CHARACTER FILE'S SAVED SETS, IN THE LEFT LIST (fork #13, design B; fork #64).
//
// Find a set, "+ New", and the staged sets: name, spell count, a dot when unsent, the look-alike tag
// ("same" spells as another set, or "≈N" apart: the "I have way too many spell sets saved" half of
// fork #13), and a box each, with one for all, for deleting several at once. Clicking a set opens it in the middle.
// "Copy in" adds a set from any character file (or duplicates one of this file's), as the editor
// page did before 2026-12-01 (`copySources`).
// Every change is staged (spellSetStageStore.ts) until Send.

import { type JSX, type RefObject, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Box, Button, ButtonBase, Checkbox, Chip, FormControlLabel, Menu, MenuItem, Stack, Typography } from '@mui/material'
import { addSet, copySources, deleteSets, type SpellSetDraft } from '@shared/spellSetsEdit'
import { SPELL_SET_SLOTS, type SpellSetFile } from '@shared/spellSetsFile'
import { findSets, likenessTags, stagedStatus, type LikenessTag, type StagedSets } from '@shared/spellSetStage'
import { SearchField } from '../../lib/SearchField'
import { TINY_CHIP } from './LoadoutRows'
import { useFilterState } from '../../lib/useViewHistory'
import { ClearFilters } from '../../lib/ClearFilters'
import ClearSpellSets from './ClearSpellSets'
import { classesInFile, setClassesFor } from './useSetClasses'
import type { SpellSetEditor } from './useSpellSetEditor'

interface ListProps {
  editor: SpellSetEditor
  staged: StagedSets
  /** Every character file with sets, for Copy in. */
  files: readonly SpellSetFile[]
  picked: string | null
  onPick: (key: string) => void
}

/** "Copy in": a set from another character file (or this one) added as a new set. */
function CopyIn({ editor, files, onPick, disabled }: { editor: SpellSetEditor; files: readonly SpellSetFile[]; onPick: (key: string) => void; disabled: boolean }): JSX.Element {
  const [at, setAt] = useState<HTMLElement | null>(null)
  const sources = useMemo(() => copySources(files, editor.file.file), [files, editor.file.file])
  return (
    <>
      <Button size="small" disabled={disabled || sources.length === 0} onClick={(e) => setAt(e.currentTarget)} data-testid="spell-sets-copy-in">
        Copy in ▾
      </Button>
      <Menu anchorEl={at} open={at !== null} onClose={() => setAt(null)} slotProps={{ paper: { sx: { maxHeight: 420 } } }}>
        {sources.map((c) => (
          <MenuItem
            key={c.key}
            data-testid="spell-sets-copy-in-item"
            onClick={() => {
              const next = addSet(editor.sets, c.set.name, c.set.gems)
              editor.edit(() => next)
              const made = next.at(-1)
              if (made !== undefined) {
                // The classes kept with it go along (fork #44).
                const classes = classesInFile(c.file, c.set.name)
                if (classes !== undefined) setClassesFor(editor.file, made.key, classes)
                onPick(made.key)
              }
              setAt(null)
            }}
          >
            {c.label}
          </MenuItem>
        ))}
      </Menu>
    </>
  )
}

/** Delete the ticked sets, or clear the ticks. */
function CheckedBar({ count, onDelete, onClear }: { count: number; onDelete: () => void; onClear: () => void }): JSX.Element | null {
  if (count === 0) return null
  return (
    <Stack direction="row" spacing={1} sx={{ mt: 0.75 }}>
      <Button size="small" color="error" variant="outlined" onClick={onDelete} data-testid="spell-sets-delete-checked">
        {`Delete ${String(count)} set${count === 1 ? '' : 's'}`}
      </Button>
      <Button size="small" onClick={onClear}>
        Clear
      </Button>
    </Stack>
  )
}

/** The picked set's row in view when it was picked from elsewhere (+ New, a saved suggestion): a new set is at the end of up to 60. */
function useShowPicked(picked: string | null): RefObject<HTMLDivElement | null> {
  const box = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const row = box.current?.querySelector('[data-selected="1"]')
    if (box.current === null || !row) return
    // The list's own scroll only: `scrollIntoView` would move the page too.
    const list = box.current.getBoundingClientRect()
    const at = row.getBoundingClientRect()
    if (at.top < list.top) box.current.scrollTop -= list.top - at.top
    else if (at.bottom > list.bottom) box.current.scrollTop += at.bottom - list.bottom
  }, [picked])
  return box
}

/** One set: its tick, name, unsent dot, look-alike tag and how many spells it holds. The name opens it. */
function SetRow(p: { s: SpellSetDraft; on: boolean; ticked: boolean; status: 'new' | 'edited' | undefined; tag: LikenessTag | undefined; onPick: (key: string) => void; onTick: (key: string) => void }): JSX.Element {
  const { s, on, status, tag } = p
  const count = s.gems.reduce<number>((n, g) => (g === null ? n : n + 1), 0)
  const name = s.name.trim() === '' ? '(no name)' : s.name
  return (
    <Stack
      direction="row"
      spacing={0.5}
      data-testid="spell-sets-set"
      data-set={s.name}
      data-count={count}
      data-selected={on ? '1' : '0'}
      sx={{ alignItems: 'center', px: 0.5, borderRadius: 1, bgcolor: on ? 'action.selected' : undefined, '&:hover': { bgcolor: on ? 'action.selected' : 'action.hover' } }}
    >
      <Checkbox size="small" checked={p.ticked} onChange={() => p.onTick(s.key)} slotProps={{ input: { 'aria-label': `Tick ${s.name}`, 'data-testid': 'spell-sets-set-check' } as Record<string, string> }} sx={{ p: 0.25 }} />
      <ButtonBase
        aria-pressed={on}
        onClick={() => p.onPick(s.key)}
        data-testid="spell-sets-set-open"
        sx={{ flexGrow: 1, minWidth: 0, gap: 0.5, py: 0.25, justifyContent: 'flex-start', borderRadius: 0.5, '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main' } }}
      >
        <Typography variant="body2" noWrap title={name} sx={{ flexGrow: 1, minWidth: 0, textAlign: 'left', fontWeight: on ? 600 : 400 }}>
          {name}
        </Typography>
        {status !== undefined && (
          <Box title={status === 'new' ? 'New, not in the game yet' : 'Changed, not in the game yet'} sx={{ width: 7, height: 7, borderRadius: '50%', flexShrink: 0, bgcolor: status === 'new' ? 'success.main' : 'warning.main' }} />
        )}
        {tag !== undefined && (
          <Chip size="small" variant="outlined" color="info" label={tag.tag} title={tag.apart === 0 ? `Same spells as ${tag.other}` : `${String(tag.apart)} apart from ${tag.other}`} sx={{ ...TINY_CHIP, cursor: 'inherit' }} />
        )}
        <Typography variant="caption" sx={{ color: 'text.secondary', minWidth: 16, textAlign: 'right' }}>
          {count}
        </Typography>
      </ButtonBase>
    </Stack>
  )
}

/** One box for every set listed: with a search, for the ones it found. */
function TickAll({ shown, ticks, onTicks }: { shown: readonly string[]; ticks: readonly string[]; onTicks: (keys: string[]) => void }): JSX.Element | null {
  if (shown.length < 2) return null
  const on = shown.filter((k) => ticks.includes(k)).length
  const all = on === shown.length
  return (
    <FormControlLabel
      sx={{ ml: 0.5, mr: 0, gap: 0.5 }}
      control={
        <Checkbox
          size="small"
          checked={all}
          indeterminate={on > 0 && !all}
          onChange={() => onTicks(all ? ticks.filter((k) => !shown.includes(k)) : [...new Set([...ticks, ...shown])])}
          slotProps={{ input: { 'data-testid': 'spell-sets-tick-all' } as Record<string, string> }}
          sx={{ p: 0.25 }}
        />
      }
      label={<Typography variant="caption">{`Tick all ${String(shown.length)}`}</Typography>}
    />
  )
}

export default function SpellSetList({ editor, staged, files, picked, onPick }: ListProps): JSX.Element {
  // the search rides the history entry a link leaves (lib/viewHistory.ts)
  const [find, setFind] = useFilterState('spellLines', 'find', '')
  const [checked, setChecked] = useState<string[]>([])
  const box = useShowPicked(picked)
  const shown = useMemo(() => findSets(editor.sets, find), [editor.sets, find])
  const tags = useMemo(() => likenessTags(editor.sets), [editor.sets])
  const status = useMemo(() => stagedStatus(staged), [staged])
  const live = new Set(editor.sets.map((s) => s.key))
  const ticks = checked.filter((k) => live.has(k))
  const full = editor.sets.length >= SPELL_SET_SLOTS
  const toggle = (key: string): void => setChecked((c) => (c.includes(key) ? c.filter((k) => k !== key) : [...c, key]))
  const add = (): void => {
    const next = addSet(editor.sets, 'New set')
    editor.edit(() => next)
    const made = next.at(-1)
    if (made !== undefined) onPick(made.key)
  }
  return (
    <Box data-testid="spell-sets-list-panel" sx={{ mt: 0.5, minWidth: 0 }}>
      <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
        <SearchField
          query={find}
          onChange={setFind}
          placeholder="Find a set"
          testid="spell-sets-find"
          clearTestid="spell-sets-find-clear"
          ariaLabel="Find a set by name"
          clearLabel="Clear the set search"
          sx={{ flexGrow: 1, minWidth: 0 }}
        />
        <Button size="small" variant="outlined" disabled={full} onClick={add} data-testid="spell-sets-new" sx={{ flexShrink: 0 }}>
          + New
        </Button>
      </Stack>
      {/* What is done to the list as a whole. Clear filters is here because the search's row is too narrow for it. */}
      <Stack direction="row" useFlexGap sx={{ flexWrap: 'wrap', mt: 0.5, columnGap: 0.5, '& .MuiButton-root': { minWidth: 0 } }} data-testid="spell-sets-menu">
        <CopyIn editor={editor} files={files} onPick={onPick} disabled={full} />
        <ClearSpellSets files={files} />
        <ClearFilters view="spellLines" />
      </Stack>
      <TickAll shown={shown.map((s) => s.key)} ticks={ticks} onTicks={setChecked} />
      <CheckedBar
        count={ticks.length}
        onDelete={() => {
          editor.edit((s) => deleteSets(s, ticks))
          setChecked([])
        }}
        onClear={() => setChecked([])}
      />
      <Box ref={box} sx={{ mt: 0.5, maxHeight: 'max(200px, calc(100vh - 560px))', overflow: 'auto' }}>
        {shown.map((s) => (
          <SetRow key={s.key} s={s} on={s.key === picked} ticked={ticks.includes(s.key)} status={status[s.key]} tag={tags[s.key]} onPick={onPick} onTick={toggle} />
        ))}
      </Box>
      <Typography variant="caption" component="p" sx={{ color: 'text.secondary', mt: 0.75 }} data-testid="spell-sets-save-confirm">
        {'The game can ask before you save over a set: Options > Automations > "Save Set".'}
      </Typography>
    </Box>
  )
}
