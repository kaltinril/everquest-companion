// spells/SuggestedSave.tsx - SAVE THE SUGGESTION INTO A SET OF THE CHARACTER FILE (fork #13).
//
// Owner, 2026-12-01: "Suggested sets to be able to be "Saved to" a set (either overwriting or a new set)". So beside
// the suggested set's name: "Save as new set" (one click, the name prefilled `SH:Buff`, editable) and "Overwrite" (the
// sets closest first). What is saved is what is on screen, the player's own changes with it (spellSetDraft.ts). The
// saved set is then the one that is open, with its name to change and its gems to move (fork #64: "start with
// recommend and then reorder or readjust from there"), and it remembers the classes it was made for (fork #44).
//
// The comparison with a saved set, and its one-click Overwrite, is behind the first fold over the list (SetCompare.tsx).
//
// Saves are staged with every other edit (spellSetStageStore.ts); nothing reaches the game without Send. The ranking
// is src/shared/spellSetStage.ts `compareChoices` / `closestSets`; node-tested.

import { type JSX, useMemo, useState } from 'react'
import { Box, Button, Menu, MenuItem, TextField, Typography } from '@mui/material'
import type { CharacterSnap } from '@shared/characterTypes'
import type { ClassAbbr } from '@shared/classCombo'
import type { LevelUnlockData } from '@shared/levelUnlocks'
import { addSet, fillSet, SPELL_SET_NAME_MAX, suggestedIds, suggestedSetName } from '@shared/spellSetsEdit'
import type { SpellSetFile } from '@shared/spellSetsFile'
import { compareChoices, holdsGems, olderRungs, overwriteChoices, type CompareChoice } from '@shared/spellSetStage'
import { savedSetChoices } from '@shared/spellSetPairing'
import type { SuggestedGem, SuggestedSet } from '@shared/spellSetSuggest'
import { swapId } from '@shared/spellSetCompare'
import { changesLabel, type SpellSwapList } from '@shared/spellSetSwaps'
import { useModule } from '../../lib/useModule'
import InfoTip from '../../lib/InfoTip'
import { CompareButton, ComparePicker, Same, SwapRow, useSwaps } from './SetCompare'
import { setSpellSetsView, useSpellSetsView } from './spellSetsViewPicks'
import { markSaved, pickStaged } from './spellSetStageStore'
import { useSpellIdsFor } from './useSpellIdsFor'
import { type SpellSetEditor, useSpellSetEditor } from './useSpellSetEditor'
import { useWorkbenchFile } from './useWorkbenchFile'

/** What a save and the changes are worked out from. */
export interface SaveQuestion {
  set: SuggestedSet
  /** the 14 gems as they are on screen, empty ones included */
  gems: readonly (string | null)[]
  data: LevelUnlockData
  classes: readonly ClassAbbr[]
  level: number
  cap: number
  /** it was saved: the player's own changes are in the set now */
  onSaved: () => void
}

/** The names of some gems as the file's ids (`exact` lookup), learned for the names shown. */
export function useGemIds(gems: readonly (string | null)[], classes: readonly ClassAbbr[], editor: SpellSetEditor) {
  const names = useMemo(() => gems.filter((n): n is string => n !== null), [gems])
  const idOf = useSpellIdsFor(names, classes)
  const ready = names.every((n) => idOf(n) !== undefined) && names.some((n) => typeof idOf(n) === 'number')
  const take = (): { ids: (number | null)[]; missing: string[] } => {
    const known: Record<string, number> = {}
    const learned: Record<string, string> = {}
    for (const n of names) {
      const id = idOf(n)
      if (typeof id === 'number') {
        known[n] = id
        learned[String(id)] = n
      }
    }
    editor.learn(learned)
    return suggestedIds(gems, known)
  }
  return { ready, take, idOf }
}

/** The compared set against the suggestion, for the fold's words and its panel. */
export interface SuggestedChanges {
  label: string
  picked: CompareChoice
  list: SpellSwapList<SuggestedGem>
}

/** The picked saved set (the closest until another is) against the suggestion; null with no saved set. */
export function useChanges(p: SaveQuestion, choices: readonly CompareChoice[]): SuggestedChanges | null {
  const stored = useSpellSetsView().compare
  const picked = choices.find((c) => c.key === stored) ?? choices.at(0)
  const list = useSwaps({ saved: picked?.spells, gems: p.set.gems, spells: p.data.spells, classes: p.classes, level: p.level, cap: p.cap })
  if (picked === undefined || list === null) return null
  return { label: changesLabel(picked.name, list.swaps.length), picked, list }
}

/** The changes fold: the picker, Overwrite, the rows that differ, what both hold. */
export function ChangesPanel({ diff, save, exported }: { diff: SuggestedChanges; save: SuggestedSaving; exported: boolean }): JSX.Element {
  const stored = useSpellSetsView().compare
  const { picked, list } = diff
  const { choices, editor } = save
  const target = picked.draftKey === undefined ? undefined : editor.sets.find((s) => s.key === picked.draftKey)
  return (
    <Box data-testid="spell-suggest-compare">
      <ComparePicker label={picked === choices.at(0) && stored !== picked.key ? 'Closest saved set' : 'Compare with'} value={picked.key} options={choices} onPick={(compare) => setSpellSetsView({ compare })}>
        {target !== undefined && list.swaps.length > 0 && <CompareButton outlined text={`Overwrite ${target.name}`} disabled={!save.ready} onClick={() => save.overwrite(target.key)} testId="spell-suggest-closest-overwrite" />}
      </ComparePicker>
      <Box data-testid="spell-suggest-swaps">
        {list.swaps.map((s) => (
          <SwapRow key={swapId(s)} s={s} exported={exported} />
        ))}
      </Box>
      <Same gems={list.same} />
    </Box>
  )
}

/** What the set's name row, its notes and the changes fold share: the file's staged sets and the two saves. */
export interface SuggestedSaving {
  editor: SpellSetEditor
  choices: CompareChoice[]
  /** every spell of the suggestion has been looked up in the spell file */
  ready: boolean
  /** the name a new set takes: what was typed, else the standard one */
  name: string
  setName: (name: string) => void
  saveNew: () => void
  overwrite: (key: string) => void
  /** the set an Overwrite was asked for that held these very gems already: nothing to save */
  already: string | null
}

export function useSuggestedSave(p: SaveQuestion, file: SpellSetFile, names: Readonly<Record<string, string>>): SuggestedSaving {
  const editor = useSpellSetEditor(file, names)
  const me = useModule<CharacterSnap>('character')?.character?.name
  const reply = useWorkbenchFile().reply
  const [typed, setTyped] = useState<string | null>(null)
  const [held, setHeld] = useState<{ name: string; asked: string } | null>(null)
  const { ready, take } = useGemIds(p.gems, p.classes, editor)
  const name = typed ?? suggestedSetName(editor.sets, p.classes, p.set.kind)
  const suggestedNames = useMemo(() => p.gems.filter((n): n is string => n !== null), [p.gems])
  // "Already held these spells" is about this suggestion and this file: another level or character drops it.
  const asked = [file.file, ...suggestedNames].join('|')
  const staged = useMemo(
    () => editor.sets.map((s) => ({ key: s.key, name: s.name, spells: s.gems.filter((g): g is number => g !== null).map(editor.nameOf) })),
    [editor.sets, editor.nameOf]
  )
  const allNames = useMemo(() => staged.flatMap((s) => s.spells), [staged])
  const newer = useMemo(() => olderRungs(allNames, p.data.spells, { classes: p.classes, level: p.level, cap: p.cap }), [allNames, p.data.spells, p.classes, p.level, p.cap])
  const choices = useMemo(
    () => compareChoices(file.file, staged, savedSetChoices(reply, me), { suggested: suggestedNames, newer }),
    [file.file, staged, reply, me, suggestedNames, newer]
  )
  /** The set is the one on screen now, for the classes it was suggested for. */
  const opened = (key: string, setName: string, got: { ids: (number | null)[]; missing: string[] }): void => {
    markSaved(file.file, { key, ...got, classes: p.classes })
    pickStaged(file.file, { key, gem: null })
    p.onSaved()
    setSpellSetsView({ open: 'saved', set: setName })
  }
  const saveNew = (): void => {
    const got = take()
    const next = addSet(editor.sets, name, got.ids)
    editor.edit(() => next)
    const made = next.at(-1)
    setHeld(null)
    setTyped(null)
    if (made !== undefined) opened(made.key, made.name, got)
  }
  const overwrite = (key: string): void => {
    const got = take()
    const was = editor.sets.find((s) => s.key === key)
    if (was === undefined) return
    const same = holdsGems(was, got.ids)
    setHeld(same ? { name: was.name, asked } : null)
    if (same) return
    editor.edit((s) => fillSet(s, key, got.ids))
    opened(key, was.name, got)
  }
  return { editor, choices, ready, name, setName: setTyped, saveNew, overwrite, already: held?.asked === asked ? held.name : null }
}

/** "9/15": how much of a set's name is used, red past the limit (`known`: a longer one the game itself wrote). */
export function NameCount({ name, known = false }: { name: string; known?: boolean }): JSX.Element {
  const len = name.trim().length
  return (
    <Typography variant="caption" sx={{ color: len > SPELL_SET_NAME_MAX && !known ? 'error.main' : 'text.secondary', minWidth: 34 }} data-testid="spell-sets-name-count">
      {`${String(len)}/${String(SPELL_SET_NAME_MAX)}`}
    </Typography>
  )
}

/** The new set's name, Save as new set, Overwrite, and which file they save into. */
export function SaveActions({ save, file }: { save: SuggestedSaving; file: SpellSetFile }): JSX.Element {
  const [menu, setMenu] = useState<HTMLElement | null>(null)
  const own = useMemo(() => overwriteChoices(save.choices), [save.choices])
  const into = `Saves into ${file.character}, loadout ${String(file.loadout)}, in the app only. Send to game puts it in the game.`
  return (
    <>
      {/* Wide enough for a full 15-character name, like WR/MK/SH:Combat. */}
      <TextField
        size="small"
        value={save.name}
        onChange={(e) => save.setName(e.target.value)}
        slotProps={{ htmlInput: { 'aria-label': 'Name for the new set', 'data-testid': 'spell-suggest-save-name' }, input: { sx: { fontSize: 14 } } }}
        sx={{ width: 170, '& input': { py: 0.625 } }}
      />
      <NameCount name={save.name} />
      <Button size="small" variant="contained" disabled={!save.ready} onClick={save.saveNew} data-testid="spell-suggest-save-new">
        Save as new set
      </Button>
      <Button size="small" variant="outlined" disabled={!save.ready || own.length === 0} onClick={(e) => setMenu(e.currentTarget)} data-testid="spell-suggest-overwrite">
        Overwrite ▾
      </Button>
      <InfoTip title={into} label={into} testId="spell-suggest-save-into" />
      <Menu anchorEl={menu} open={menu !== null} onClose={() => setMenu(null)}>
        {own.map((c) => (
          <MenuItem
            key={c.key}
            onClick={() => {
              save.overwrite(c.draftKey ?? '')
              setMenu(null)
            }}
            data-testid="spell-suggest-overwrite-item"
            data-set={c.label}
          >
            {c.label}
          </MenuItem>
        ))}
      </Menu>
    </>
  )
}

/** The suggested spells a set went without: they are not in the player's spell file. */
export function LeftOutNote({ missing }: { missing: readonly string[] }): JSX.Element | null {
  if (missing.length === 0) return null
  return (
    <Typography variant="caption" component="p" sx={{ color: 'warning.main' }} data-testid="spell-suggest-left-out-note">
      {`Not in your spell file, left out: ${missing.join(', ')}.`}
    </Typography>
  )
}

/** An Overwrite with nothing to change says so; every other save opens the set. */
export function SaveNotes({ save }: { save: SuggestedSaving }): JSX.Element | null {
  if (save.already === null) return null
  return (
    <Typography variant="caption" component="p" sx={{ color: 'text.secondary' }} data-testid="spell-suggest-already">
      {`${save.already} already held these spells. Nothing changed.`}
    </Typography>
  )
}
