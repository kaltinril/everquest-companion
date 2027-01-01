// spells/SavedSide.tsx - A SAVED SET, OPEN IN THE MIDDLE, WITH THE SPELLS TO PICK FROM (fork #13, fork #64).
//
// "I have way too many spell sets saved, and often I save over important spell sets by accident" (fork #13). The owner,
// 2026-12-01: "there are just way to many steps to go through"; "you havve to click edit sets, then click gems, then
// change, just feels combersome". So there is no "Edit sets" step: the open set IS the editor. Its name, Duplicate and
// Delete are over its 14 gems, and the gems wear the same rows as a suggested set's (spellSetRows.ts).
//
// A SET CAN HAVE ITS OWN CLASSES (fork #44): then its rows, its suggestions and the spells on the right are theirs, so
// another build's set is edited without touching the top line.
//
// Against the suggested set of its classes each change has Use and Keep mine (fork #64). A change is never made by
// itself: a saved set is the player's.
//
// Every edit is staged (spellSetStageStore.ts) with Undo until Send, which goes through main's write path unchanged
// (main/spellSetSend.ts). The rules are src/shared/spellSetStage.ts and spellSetsEdit.ts (node-tested).

import { type JSX, type ReactNode, useMemo, useState } from 'react'
import { Box, Button, Chip, Stack, TextField, Typography } from '@mui/material'
import type { ClassAbbr } from '@shared/classCombo'
import { noGemReason } from '@shared/procBuffs'
import { deleteSets, moveGem, renameSet, setGem, type SpellSetDraft } from '@shared/spellSetsEdit'
import type { SpellSetFile } from '@shared/spellSetsFile'
import { duplicateSet, likenessTags, placeSpell, stagedStatus, swapGems, type StagedSets } from '@shared/spellSetStage'
import { heldRows, knownRows, savedSetText, setRows, type SetRow } from '@shared/spellSetRows'
import { sameClassSet } from '@shared/loadoutPins'
import { CopySet } from './CopySet'
import { GemRow, GemRows, type GemEdits } from './GemRow'
import { TINY_CHIP } from './LoadoutRows'
import { useSavedCompare } from './SavedCompare'
import { Folds, useAdviceFolds } from './SetFolds'
import SpellPanel, { type OwnClasses } from './SpellPanel'
import { pickStaged, useStageState } from './spellSetStageStore'
import { useSpellSetsView } from './spellSetsViewPicks'
import type { AdviceAt } from './SuggestedAdvice'
import { LeftOutNote, NameCount } from './SuggestedSave'
import { restingSx, usePointerMoved } from './usePointerMoved'
import { setClassesFor, useSetClassesOf } from './useSetClasses'
import { useSpellMotes } from './useSpellMotes'
import type { SpellSetEditor } from './useSpellSetEditor'
import { useSuggestedSets, type SuggestedSets } from './useSuggestedSets'

export interface SavedSideProps {
  sets: SuggestedSets
  file: SpellSetFile
  editor: SpellSetEditor
  staged: StagedSets
  set: SpellSetDraft
  showRanks: boolean
  /** the unsent bar, over the set */
  bar: ReactNode
}

const NO_CLASSES: readonly ClassAbbr[] = []

/** The set's own classes, and everything suggested for them (the top line's when it has none of its own). */
function useOwnClasses({ sets, file, set }: Pick<SavedSideProps, 'sets' | 'file' | 'set'>): OwnClasses {
  const classes = useSetClassesOf()(file, set.key)
  const other = classes === undefined || sameClassSet([...classes], [...sets.classes]) ? NO_CLASSES : classes
  // One value while the classes stay the same, so the suggestions are asked once.
  const key = other.join('/')
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const asked = useMemo(() => other, [key])
  const theirs = useSuggestedSets(asked)
  return { classes, sets: asked.length === 0 ? sets : theirs, set: (next) => setClassesFor(file, set.key, next) }
}

/** What the middle does to the set's gems; the pick follows the spell. */
function gemEdits(p: SavedSideProps, onPick: (gem: number | null) => void): GemEdits {
  const { editor, set, file } = p
  const pick = (gem: number | null): void => pickStaged(file.file, { key: set.key, gem })
  return {
    pick: (gem) => {
      pick(gem)
      onPick(gem)
    },
    swap: (a, b) => {
      editor.edit((s) => swapGems(s, set.key, a, b))
      pick(b)
    },
    move: (from, to) => {
      editor.edit((s) => moveGem(s, set.key, from, to))
      pick(to)
    },
    empty: (gem) => editor.edit((s) => setGem(s, set.key, gem, null)),
    put: (gem, { name, id }) => {
      if (id === undefined || noGemReason(name) !== undefined) return
      editor.learn({ [String(id)]: name })
      const { sets, next } = placeSpell(editor.sets, set.key, gem, id)
      editor.edit(() => sets)
      pick(next)
    }
  }
}

/** The set's name, how full it is, whether the game has it yet, and Copy as text. */
function TitleRow({ p, rows, classes }: { p: SavedSideProps; rows: readonly (SetRow | null)[]; classes: readonly ClassAbbr[] | undefined }): JSX.Element {
  const { set, staged } = p
  const held = heldRows(rows)
  const status = stagedStatus(staged)[set.key]
  const name = set.name.trim() === '' ? '(no name)' : set.name.trim()
  const text = savedSetText(name, rows)
  return (
    <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap', mt: 1 }}>
      <Typography variant="h6" data-testid="spell-sets-title">
        {name}
      </Typography>
      <Typography variant="body2" sx={{ color: 'text.secondary' }} data-testid="spell-sets-gems">
        {`${String(held.length)} of ${String(rows.length)} gems`}
      </Typography>
      {status === undefined ? (
        <Chip size="small" variant="outlined" label="saved" sx={TINY_CHIP} />
      ) : (
        <Chip size="small" variant="outlined" color={status === 'new' ? 'success' : 'warning'} label={status === 'new' ? 'new, not in the game yet' : 'changed, not in the game yet'} data-testid="spell-sets-state" sx={TINY_CHIP} />
      )}
      {classes !== undefined && <Chip size="small" variant="outlined" label={`for ${classes.join(' / ')}`} title="Kept by the app. Change them beside Spells of, on the right." data-testid="spell-sets-for" sx={TINY_CHIP} />}
      {held.length > 0 && <CopySet text={text} testId="spell-sets-copy-set" />}
    </Stack>
  )
}

/** The name, its counter, Duplicate and Delete. */
function NameRow({ p, classes }: { p: SavedSideProps; classes: readonly ClassAbbr[] | undefined }): JSX.Element {
  const { editor, set, file } = p
  const moved = usePointerMoved()
  const open = (key: string | null): void => pickStaged(file.file, { key, gem: null })
  const duplicate = (): void => {
    const next = duplicateSet(editor.sets, set.key)
    editor.edit(() => next)
    const made = next.at(-1)
    if (made === undefined || made.key === set.key) return
    if (classes !== undefined) setClassesFor(file, made.key, classes)
    open(made.key)
  }
  const remove = (): void => {
    const at = editor.sets.findIndex((s) => s.key === set.key)
    const left = deleteSets(editor.sets, [set.key])
    editor.edit(() => left)
    open((left.at(at) ?? left.at(-1))?.key ?? null)
  }
  return (
    <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap', mt: 0.75 }}>
      <TextField
        size="small"
        value={set.name}
        onChange={(e) => editor.edit((s) => renameSet(s, set.key, e.target.value), `rename:${set.key}`)}
        slotProps={{ htmlInput: { 'aria-label': 'Set name', 'data-testid': 'spell-sets-name' }, input: { sx: { fontSize: 14 } } }}
        sx={{ width: 170, '& input': { py: 0.625 } }}
      />
      <NameCount name={set.name} known={editor.file.sets.some((s) => s.name === set.name.trim())} />
      {/* It can open under a resting pointer, right after Save as new set. */}
      <Stack direction="row" spacing={0.5} sx={{ '& .MuiButton-root': { minWidth: 0 }, ...restingSx(moved) }}>
        <Button size="small" onClick={duplicate} data-testid="spell-sets-duplicate">
          Duplicate
        </Button>
        <Button size="small" color="error" onClick={remove} data-testid="spell-sets-delete">
          Delete
        </Button>
      </Stack>
    </Stack>
  )
}

/** The other set that holds the same spells, or nearly. */
function LikeLine({ editor, set }: Pick<SavedSideProps, 'editor' | 'set'>): JSX.Element | null {
  const tags = useMemo(() => likenessTags(editor.sets), [editor.sets])
  if (!(set.key in tags)) return null
  const like = tags[set.key]
  return (
    <Typography variant="caption" component="p" sx={{ color: 'info.main' }} data-testid="spell-sets-like">
      {like.apart === 0 ? `Same spells as ${like.other}` : `${String(like.apart)} apart from ${like.other}`}
    </Typography>
  )
}

/** The set's gems as rows, read for its own classes. */
function useRows({ editor, set }: SavedSideProps, sets: SuggestedSets): (SetRow | null)[] {
  const { tier } = useSpellSetsView()
  const { data, classes, level, query } = sets
  const { nameOf } = editor
  return useMemo(
    () => setRows(set.gems.map((g) => (g === null ? null : nameOf(g))), data.spells, { classes, level, ranks: query.ranks ?? null, known: query.known ?? null, simulate: tier }),
    [set.gems, nameOf, data.spells, classes, level, query, tier]
  )
}

const noPaint = (): string => 'grey'

/** The middle and the right of the screen for one saved set. Keyed by its file and draft key. */
export default function SavedSide(p: SavedSideProps): JSX.Element {
  const { file, set, showRanks, editor } = p
  const own = useOwnClasses(p)
  const rows = useRows(p, own.sets)
  const motes = useSpellMotes()
  const { picks, saved } = useStageState()
  const [lead, setLead] = useState<string | null>(null)
  const held = useMemo(() => heldRows(rows), [rows])
  const known = useMemo(() => knownRows(rows), [rows])
  const { data, classes, level, query, exported } = own.sets
  const at = useMemo((): AdviceAt => ({ data, classes, level, ranks: query.ranks ?? null, exported, motes, gems: known, views: query.views }), [data, classes, level, query, exported, motes, known])
  const pick = picks[file.file]
  const picked = pick?.key === set.key ? pick.gem : null
  const empty = set.gems.indexOf(null)
  const gem = picked ?? (empty === -1 ? null : empty)
  const edits = gemEdits(p, (g) => setLead(g === null ? null : (rows[g]?.name ?? null)))
  const names = useMemo(() => rows.map((r) => r?.name ?? null), [rows])
  const compare = useSavedCompare({ editor, set, names, sets: own.sets })
  const advice = useAdviceFolds(known, at, undefined)
  const missing = saved[file.file]?.find((m) => m.key === set.key)?.missing ?? []
  return (
    <>
      <Box sx={{ minWidth: 0 }} data-testid="spell-sets-slots-panel">
        {p.bar}
        <TitleRow p={p} rows={rows} classes={own.classes} />
        <NameRow p={p} classes={own.classes} />
        <LikeLine editor={editor} set={set} />
        <LeftOutNote missing={missing} />
        {held.length > 0 && <Folds folds={[...(compare === null ? [] : [compare]), ...advice]} />}
        <GemRows>
          {rows.map((r, i) => (
            <GemRow
              key={r === null || names.indexOf(r.name) !== i ? `gem ${String(i)}` : r.name}
              testId="spell-sets-slot"
              gem={r}
              n={i + 1}
              at={at}
              showRanks={showRanks}
              paint={noPaint}
              edit={{ i, selected: gem === i, edits }}
            />
          ))}
        </GemRows>
        <Typography variant="caption" component="p" sx={{ color: 'text.secondary', mt: 0.75 }}>
          Click a gem, then a spell on the right. Drag a gem onto another to swap them, or between two to move it.
        </Typography>
      </Box>
      <SpellPanel mine={p.sets} own={own} target={{ names, gem, lead, needsId: true, place: edits.put }} />
    </>
  )
}
