// spells/SpellLinesView.tsx - THE SPELL SETS SCREEN (fork #13, fork #64; view id `spellLines`, once "Lines").
//
// A player's ask (2026-11-29): after a reincarnation, finding the most recent buffs and damage spells takes too long.
// The owner, 2026-11-30: what the player wants is "at level 23, what are the best buff spells I can use". LeBigNasty,
// 2026-12-31 (fork #64): one place to start from saved or suggested, then reorder. The owner, 2027-01-01, on one screen
// in place of the tabs Suggested, Saved Set Workbench and Spell Lines: "as long as we don't lose functionliaty or give
// a worse UI/UX experience".
//
//   top     the classes and level, once, with Change; Options and a chip for each that is on
//   left    what to start from: the suggested kinds, then the character file's saved sets (SetsPanel.tsx)
//   middle  the unsent bar (SpellSetSendBar.tsx), then the open set, always editable where it is: a suggested one
//           (SuggestedSide.tsx) or a saved one (SavedSide.tsx)
//   right   the spells to pick from: the newest of every line, or a suggested set (SpellPanel.tsx)
//
// Where the window leaves no room for three columns the left one opens from a button. What is open outlives an app tab
// switch and a restart (spellSetsViewPicks.ts); a stored pane of the three tabs still opens its counterpart. The view id
// stays `spellLines`: the last view is persisted by id, and the overlay and tests name it. A stored `spellLoadout` view
// opens this one too (owner, 2026-11-30: "to me loadout and spell set should be combined into 1 no?").
//
// NOTHING HERE FILTERS OR SORTS (ruling 4). Plans: docs/community/plans/2027-01-01-spells-combine.md and
// docs/community/plans/BASICALLY_DONE/2026-11-29-spell-sets.md.

import { type JSX, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Alert, Box, Button, Chip, Paper, Popover, Stack, TextField, Typography } from '@mui/material'
import type { ClassAbbr } from '@shared/classCombo'
import type { SpellSetDraft } from '@shared/spellSetsEdit'
import type { SpellSetFile, SpellSetFiles } from '@shared/spellSetsFile'
import { openedSet, stageOf } from '@shared/spellSetStage'
import type { SuggestedSet, SuggestPaneKind } from '@shared/spellSetSuggest'
import { FoldToggle } from '../../lib/FoldToggle'
import { useElementWidth } from '../../lib/useElementWidth'
import LoadoutClasses, { ClassOffer, useLoadoutClasses, type LoadoutClassesState } from './LoadoutClasses'
import SavedSide from './SavedSide'
import SetsPanel, { type SavedFiles } from './SetsPanel'
import SpellSetSendBar from './SpellSetSendBar'
import { useFilesReadAgain } from './spellSetFilesStore'
import { bumpLinesClasses, setLinesTypedLevel } from './spellLinesPicks'
import { setSpellSetsView, useSpellSetsView } from './spellSetsViewPicks'
import { useStagedFile, useStageState } from './spellSetStageStore'
import { HideMissingWaits, OptionsOn, OptionsPanel } from './SuggestedOptions'
import SuggestedSide from './SuggestedSide'
import { useLoadoutGroup } from './useLoadoutGroup'
import { useSpellSetEditor } from './useSpellSetEditor'
import { useSpellSetLevel } from './useSpellSetSuggestInputs'
import { useSpellSetShowRanks } from './useSpellSetShowRanks'
import { useSuggestedSets, type SuggestedSets } from './useSuggestedSets'
import { useWorkbenchFile } from './useWorkbenchFile'

/** The widths of the three columns, and the room they need. */
const LEFT = 236
const RIGHT = 330
const THREE_COLUMNS = 1040
const TWO_COLUMNS = 560
/** Room for the Next motes table beside the spells. */
const TABLE_BESIDE = 940

function MyLevelChip({ mine }: { mine: number }): JSX.Element {
  return <Chip size="small" variant="outlined" color="warning" label={`use my level (${String(mine)})`} data-testid="spell-lines-my-level" onClick={() => setLinesTypedLevel(null)} />
}

/** The level box: the log's level until the player types another, and a chip to go back. */
function LevelPicker({ level, mine, cap }: { level: number; mine: number; cap: number }): JSX.Element {
  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 1.5 }}>
      <TextField
        size="small"
        type="number"
        label="Level"
        value={level}
        onChange={(e) => {
          const n = Number.parseInt(e.target.value, 10)
          if (Number.isFinite(n)) setLinesTypedLevel(Math.min(Math.max(n, 1), cap))
        }}
        slotProps={{ htmlInput: { min: 1, max: cap, 'data-testid': 'spell-lines-level' } }}
        sx={{ width: 110 }}
      />
      {level !== mine && <MyLevelChip mine={mine} />}
    </Stack>
  )
}

/**
 * The classes and level on one line with Change, and Options (owner, 2026-12-27: "Seems all messy and overwhelming").
 * The boxes open by themselves while the app knows no class, and stay open while they are being used: clearing the
 * picker to enter another build must not close it (fork issue #44). `lead`: the button for the left list, in a narrow window.
 */
function TopLine({ picked, sets, lead, showRanks }: { picked: LoadoutClassesState; sets: SuggestedSets; lead: ReactNode; showRanks: [boolean, (show: boolean) => void] }): JSX.Element {
  const { level, mine, cap } = useSpellSetLevel()
  const group = useLoadoutGroup()
  const { kind } = useSpellSetsView()
  const [opened, setOpened] = useState<boolean | null>(null)
  const [optionsOpen, setOptionsOpen] = useState(false)
  const { classes, exported } = sets
  const open = opened ?? classes.length === 0
  const state: LoadoutClassesState = {
    ...picked,
    set: (next) => {
      setOpened(true)
      picked.set(next)
    }
  }
  const options = { kind: kind ?? 'buff', undead: sets.query.undead === true, group, ranks: showRanks, exported }
  return (
    <Box sx={{ mb: 1 }}>
      <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
        {lead}
        <Typography variant="body2" sx={{ color: 'text.secondary' }} data-testid="spell-lines-who">
          {`${classes.length === 0 ? 'No classes picked' : classes.join(' / ')} · level ${String(level)}`}
        </Typography>
        <Button size="small" sx={{ minWidth: 0, px: 0.5, py: 0 }} aria-expanded={open} aria-label={open ? 'Close classes and level' : 'Change classes and level'} onClick={() => setOpened(!open)} data-testid="spell-lines-change">
          {open ? 'Done' : 'Change'}
        </Button>
        {!open && <ClassOffer state={picked} />}
        {!open && level !== mine && <MyLevelChip mine={mine} />}
        {classes.length > 0 && (
          <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap', ml: 'auto' }}>
            <OptionsOn {...options} />
            <FoldToggle strong label="Options" open={optionsOpen} onToggle={() => setOptionsOpen(!optionsOpen)} testId="spell-suggest-options" />
          </Stack>
        )}
      </Stack>
      {open && (
        <Paper variant="outlined" sx={{ px: 1.5, pt: 1.5, mt: 1 }}>
          <Stack direction="row" spacing={2} useFlexGap sx={{ flexWrap: 'wrap' }}>
            <LoadoutClasses state={state} />
            <LevelPicker level={level} mine={mine} cap={cap} />
          </Stack>
        </Paper>
      )}
      <HideMissingWaits exported={exported} />
      {optionsOpen && classes.length > 0 && <OptionsPanel {...options} />}
    </Box>
  )
}

/** A suggestion saved as a new set, then undone: back to the suggestion it was. A send takes the set's key away too, and says so. */
function useBackAfterUndo(file: string, key: string | null, found: SpellSetDraft | undefined): void {
  const { open } = useSpellSetsView()
  const { saved, said } = useStageState()
  const marked = useRef<string | null>(null)
  const isMarked = found?.key === key && (saved[file] ?? []).some((m) => m.key === key)
  const gone = open === 'saved' && found === undefined && !(file in said)
  useEffect(() => {
    if (gone && marked.current !== null && marked.current === key) setSpellSetsView({ open: 'suggested' })
    marked.current = isMarked ? key : null
  }, [gone, isMarked, key])
}

const NO_SETS: readonly SpellSetDraft[] = []

/** The saved set that is open: by its key, by its name after a send or a restart, else the first one. */
function useOpenSaved(saved: SavedFiles | null): SpellSetDraft | undefined {
  const view = useSpellSetsView()
  const { picks } = useStageState()
  const file = saved?.file.file ?? ''
  const key = picks[file]?.key ?? null
  const sets = saved?.editor.sets ?? NO_SETS
  const found = openedSet(sets, key, view.set)
  const name = found?.name
  useEffect(() => {
    if (view.open === 'saved' && name !== undefined) setSpellSetsView({ set: name })
  }, [view.open, name])
  useBackAfterUndo(file, key, found)
  return found ?? sets.at(0)
}

interface ScreenProps {
  sets: SuggestedSets
  reply: SpellSetFiles | null
  saved: SavedFiles | null
  picked: LoadoutClassesState
}

/** The middle and the right: the open set, and the spells to pick from. */
function OpenSet({ sets, saved, reply, set, standing }: Pick<ScreenProps, 'sets' | 'saved' | 'reply'> & { set: SpellSetDraft | undefined; standing: SuggestedSet | undefined }): JSX.Element {
  const group = useLoadoutGroup()
  const [showRanks] = useSpellSetShowRanks()
  // With no character file there is nothing saved to open.
  const wantsSaved = useSpellSetsView().open === 'saved' && (reply === null || saved !== null)
  const bar = saved !== null && <SpellSetSendBar key={saved.file.file} editor={saved.editor} hideWhenClean={!wantsSaved} />
  if (wantsSaved && saved !== null && set !== undefined) {
    return <SavedSide key={`${saved.file.file}|${set.key}`} sets={sets} file={saved.file} editor={saved.editor} staged={saved.staged} set={set} showRanks={showRanks} bar={bar} />
  }
  if (!wantsSaved && standing !== undefined) {
    return <SuggestedSide key={`${standing.kind}|${sets.classes.join('/')}`} sets={sets} standing={standing} group={group} showRanks={showRanks} bar={bar} />
  }
  const words = !wantsSaved ? (
    <Alert severity="info" data-testid="spell-lines-no-classes">
      Pick your classes above, or this fills in once the log has named your loadout.
    </Alert>
  ) : reply === null ? (
    <Typography variant="body2">Reading the game folder…</Typography>
  ) : (
    <Alert severity="info">No set yet. + New makes one, or save a suggested one.</Alert>
  )
  return (
    <Box sx={{ minWidth: 0 }}>
      {bar}
      {words}
    </Box>
  )
}

/** The left list behind a button, where three columns do not fit. */
function SetsButton({ name, children }: { name: string; children: (close: () => void) => ReactNode }): JSX.Element {
  const [at, setAt] = useState<HTMLElement | null>(null)
  return (
    <>
      <Button size="small" variant="outlined" aria-expanded={at !== null} onClick={(e) => setAt(e.currentTarget)} data-testid="spell-sets-open-list">
        {`Sets: ${name} ▾`}
      </Button>
      <Popover anchorEl={at} open={at !== null} onClose={() => setAt(null)} anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }} slotProps={{ paper: { sx: { width: 300, p: 0.5 } } }}>
        {children(() => setAt(null))}
      </Popover>
    </>
  )
}

const ONE_COLUMN = 'minmax(0, 1fr)'

/**
 * The columns for this width. The table of Next motes does not fit beside the spells in a small window, so while it is
 * open there they stand under the set.
 */
function columnsFor(width: number): object {
  if (width === 0 || width >= THREE_COLUMNS) return { gridTemplateColumns: `${String(LEFT)}px minmax(0, 1fr) ${String(RIGHT)}px` }
  if (width < TWO_COLUMNS) return { gridTemplateColumns: ONE_COLUMN }
  const beside = { gridTemplateColumns: 'minmax(0, 1fr) clamp(236px, 34%, 300px)' }
  return width >= TABLE_BESIDE ? beside : { ...beside, '&:has([data-fold="advice"])': { gridTemplateColumns: ONE_COLUMN } }
}

/** What the left list marks as open, and its button's word in a narrow window. */
function openNow(saved: boolean, set: SpellSetDraft | undefined, standing: SuggestedSet | undefined): { key: string | null; kind: SuggestPaneKind | null; name: string } {
  if (saved) return { key: set?.key ?? null, kind: null, name: set?.name ?? 'none' }
  return { key: null, kind: standing?.kind ?? null, name: standing?.label ?? 'none' }
}

function Screen({ sets, reply, saved, picked }: ScreenProps): JSX.Element {
  const view = useSpellSetsView()
  const showRanks = useSpellSetShowRanks()
  const box = useRef<HTMLDivElement>(null)
  const width = useElementWidth(box)
  const set = useOpenSaved(saved)
  const standing = sets.sets.find((s) => s.kind === view.kind) ?? sets.sets.at(0)
  const open = openNow(view.open === 'saved' && saved !== null, set, standing)
  const wide = width === 0 || width >= THREE_COLUMNS
  // A set opened from far down another one starts at its top.
  useLayoutEffect(() => {
    // `start`, not `nearest`: a set longer than the window already covers it, and nearest would then not move.
    // In braces: Chromium answers a promise here, and React would call it as the effect's cleanup.
    box.current?.scrollIntoView({ block: 'start' })
  }, [open.key, open.kind])
  const list = (close: () => void): JSX.Element => <SetsPanel sets={sets} kind={open.kind} reply={reply} saved={saved} picked={open.key} onOpened={close} />
  return (
    <Box ref={box} sx={{ scrollMarginTop: '24px' }}>
      <TopLine picked={picked} sets={sets} showRanks={showRanks} lead={wide ? null : <SetsButton name={open.name}>{list}</SetsButton>} />
      <Box sx={{ display: 'grid', gap: 1.5, alignItems: 'start', ...columnsFor(width) }}>
        {wide && list(() => undefined)}
        <OpenSet sets={sets} saved={saved} reply={reply} set={set} standing={standing} />
      </Box>
    </Box>
  )
}

/** The screen over one character file's staged sets. */
function ScreenWithFile({ file, files, reply, ...rest }: Omit<ScreenProps, 'saved' | 'reply'> & { file: SpellSetFile; files: readonly SpellSetFile[]; reply: SpellSetFiles }): JSX.Element {
  const editor = useSpellSetEditor(file, reply.names)
  const staged = useStagedFile(file) ?? stageOf(file)
  return <Screen {...rest} reply={reply} saved={{ file, files, editor, staged, names: reply.names }} />
}

export default function SpellLinesView(): JSX.Element {
  const picked = useLoadoutClasses()
  const classes: readonly ClassAbbr[] = picked.combo.resolved
  const sets = useSuggestedSets(classes)
  const { reply, files, file } = useWorkbenchFile()
  useFilesReadAgain(useSpellSetsView().open)
  // The overlay's feed reads the stored classes again when they change here (spellLinesPicks.ts).
  const classesKey = classes.join('/')
  useEffect(() => {
    bumpLinesClasses()
  }, [classesKey])
  return (
    <Stack sx={{ maxWidth: 1500, pb: 4 }} data-testid="spell-lines-view">
      {reply === null || file === undefined ? <Screen sets={sets} reply={reply} saved={null} picked={picked} /> : <ScreenWithFile sets={sets} reply={reply} file={file} files={files} picked={picked} />}
    </Stack>
  )
}
