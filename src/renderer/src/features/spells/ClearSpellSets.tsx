// spells/ClearSpellSets.tsx - "CLEAR ALL SETS…": EMPTY THE SPELL SETS OF THE CHARACTERS PICKED (fork #64).
//
// The player asked for "something with double warnings to clear ALL spell lists across all characters". The owner: two
// prompts, and something to type. Three steps in one dialog: tick the character files (none to begin with), a first
// question naming what goes, a second with words to type. Cancel has the focus in each, and no step is a form, so
// Enter never goes on. Then what was done, file by file.
//
// It stands alone: it takes the file list and is mounted in one place (SpellSetList.tsx). The rules and words are
// src/shared/spellSetsClear.ts; main/spellSetClear.ts writes.

import { type JSX, type ReactNode, useState } from 'react'
import { Alert, Box, Button, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, Stack, TextField, Typography } from '@mui/material'
import {
  clearableFiles,
  clearedFiles,
  clearGroups,
  clearPhrase,
  clearReasonText,
  clearStateText,
  clearTitle,
  clearTyped,
  setCount,
  setsText,
  tickedFiles,
  toggleTicks,
  type ClearGroup,
  type ClearRow,
  type SpellSetClearResult
} from '@shared/spellSetsClear'
import type { SpellSetFile } from '@shared/spellSetsFile'
import { Line } from '../macros/GameFileSend'
import { reloadSpellSetFiles } from './spellSetFilesStore'
import { dropStaged, sayStaged, useStageState } from './spellSetStageStore'

const PUT_BACK = 'To put a file back: pick it under Character file, then press Copies and Restore this copy.'
const BLOCKED: Readonly<Record<'no-sets' | 'unsent', string>> = { 'no-sets': 'no sets', unsent: 'unsent changes: send or undo them first' }

function whoText(f: Pick<SpellSetFile, 'character' | 'server'>): string {
  return `${f.character} (${f.server})`
}

function fileText(f: SpellSetFile): string {
  return `${whoText(f)}, loadout ${String(f.loadout)}`
}

/** A box over some files: ticked, part ticked or not. */
function TickBox({ names, ticks, onTicks, label, testid, indent = 0 }: { names: readonly string[]; ticks: readonly string[]; onTicks: (t: string[]) => void; label: ReactNode; testid: string; indent?: number }): JSX.Element {
  const on = names.filter((n) => ticks.includes(n)).length
  return (
    <FormControlLabel
      disabled={names.length === 0}
      sx={{ ml: indent, mr: 0, display: 'flex' }}
      control={
        <Checkbox
          size="small"
          sx={{ p: 0.5 }}
          checked={names.length > 0 && on === names.length}
          indeterminate={on > 0 && on < names.length}
          onChange={() => onTicks(toggleTicks(ticks, names))}
          slotProps={{ input: { 'data-testid': testid } as Record<string, string> }}
        />
      }
      label={<Typography variant="body2">{label}</Typography>}
    />
  )
}

function rowText({ file, blocked }: ClearRow): string {
  return `Loadout ${String(file.loadout)}: ${blocked === null ? setsText(file.sets.length) : BLOCKED[blocked]}`
}

/** Step 1: every character and its files, nothing ticked. */
function PickStep({ groups, ticks, onTicks }: { groups: readonly ClearGroup[]; ticks: readonly string[]; onTicks: (t: string[]) => void }): JSX.Element {
  const namesOf = (gs: readonly ClearGroup[]): string[] => clearableFiles(gs).map((f) => f.file)
  return (
    <>
      <Line>Tick the characters whose spell sets you want to clear. You are asked twice before anything is written.</Line>
      <TickBox names={namesOf(groups)} ticks={ticks} onTicks={onTicks} label="All characters" testid="spell-sets-clear-all" />
      <Box sx={{ maxHeight: 320, overflow: 'auto', borderTop: 1, borderColor: 'divider', pt: 0.5 }}>
        {groups.map((g) => (
          <Box key={g.key} data-testid="spell-sets-clear-character" data-character={g.character}>
            <TickBox names={namesOf([g])} ticks={ticks} onTicks={onTicks} label={<b>{whoText(g)}</b>} testid="spell-sets-clear-character-tick" />
            {g.rows.map((r) => (
              <TickBox
                key={r.file.file}
                names={r.blocked === null ? [r.file.file] : []}
                ticks={ticks}
                onTicks={onTicks}
                label={rowText(r)}
                testid={`spell-sets-clear-file-${r.file.file}`}
                indent={3}
              />
            ))}
          </Box>
        ))}
      </Box>
    </>
  )
}

/** The first question: every file and its number of sets. */
function ReviewStep({ chosen }: { chosen: readonly SpellSetFile[] }): JSX.Element {
  return (
    <>
      <Line>Every spell set in these files is removed:</Line>
      <Box sx={{ maxHeight: 220, overflow: 'auto' }}>
        {chosen.map((f) => (
          <Box key={f.file} sx={{ mb: 0.75 }} data-testid="spell-sets-clear-review" data-file={f.file}>
            <Typography variant="body2">
              <b>{fileText(f)}</b>
              {`: ${setsText(f.sets.length)}`}
            </Typography>
            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
              {f.file}
            </Typography>
          </Box>
        ))}
      </Box>
      <Line>Macros, hotbars and every other setting stay as they are.</Line>
      <Alert severity="info">
        {`EverQuest must be fully closed, the launcher too. The app keeps a copy of each file first. ${PUT_BACK} Beta: not yet tried in game.`}
      </Alert>
    </>
  )
}

/** The second question: the words to type. */
function TypeStep({ chosen, typed, onTyped, busy }: { chosen: readonly SpellSetFile[]; typed: string; onTyped: (t: string) => void; busy: boolean }): JSX.Element {
  const phrase = clearPhrase(chosen)
  return (
    <>
      <Line>
        {'To go on, type '}
        <b data-testid="spell-sets-clear-phrase">{phrase}</b>
        {' below.'}
      </Line>
      <TextField
        size="small"
        label={`Type ${phrase}`}
        value={typed}
        disabled={busy}
        onChange={(e) => onTyped(e.target.value)}
        autoComplete="off"
        // Room for the label above the box: the dialog's content starts at its top edge.
        sx={{ mt: 1 }}
        slotProps={{ htmlInput: { 'data-testid': 'spell-sets-clear-typed', spellCheck: false } }}
      />
      <Line>{`A copy of each file is kept first. ${PUT_BACK}`}</Line>
    </>
  )
}

/** What was done, file by file, and how to put it back. */
function DoneStep({ result, chosen }: { result: SpellSetClearResult; chosen: readonly SpellSetFile[] }): JSX.Element {
  const nameOf = (file: string): string => {
    const f = chosen.find((c) => c.file === file)
    return f === undefined ? file : fileText(f)
  }
  const at = result.at === undefined ? '' : `${nameOf(result.at)}: `
  return (
    <Box data-testid="spell-sets-clear-result" data-reason={result.reason ?? ''}>
      {result.reason !== null && <Alert severity="warning" sx={{ mb: 1 }}>{`${at}${clearReasonText(result)}`}</Alert>}
      <Box sx={{ maxHeight: 260, overflow: 'auto', mb: 1 }}>
        {result.files.map((f) => (
          <Typography key={f.file} variant="body2" data-testid="spell-sets-clear-done" data-file={f.file} data-state={f.state}>
            {`${nameOf(f.file)}: `}
            <b>{clearStateText(f.state)}</b>
          </Typography>
        ))}
      </Box>
      {result.files.some((f) => f.state !== 'not-cleared') && <Line>{`The app kept a copy of each file. ${PUT_BACK}`}</Line>}
      {clearedFiles(result).length > 0 && <Line>The game shows the change the next time it starts.</Line>}
    </Box>
  )
}

type Step = 'pick' | 'review' | 'type' | 'done'

const NOT_DONE: SpellSetClearResult = { reason: 'unexpected', files: [] }

/** The dialog's steps and the one call to main. `chosen` is what the questions named: a later read does not change it. */
function useClearSteps(files: readonly SpellSetFile[]): {
  step: Step
  groups: ClearGroup[]
  ticks: string[]
  setTicks: (t: string[]) => void
  chosen: SpellSetFile[]
  typed: string
  setTyped: (t: string) => void
  busy: boolean
  result: SpellSetClearResult
  toReview: () => void
  toType: () => void
  clear: () => void
} {
  const staged = useStageState().files
  const [step, setStep] = useState<Step>('pick')
  const [ticks, setTicks] = useState<string[]>([])
  const [chosen, setChosen] = useState<SpellSetFile[]>([])
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<SpellSetClearResult>(NOT_DONE)
  const groups = clearGroups(files, staged)
  const finish = (r: SpellSetClearResult): void => {
    for (const file of clearedFiles(r)) {
      dropStaged(file)
      sayStaged(file, null)
    }
    setResult(r)
    setBusy(false)
    setStep('done')
    reloadSpellSetFiles()
  }
  return {
    step,
    groups,
    ticks,
    setTicks,
    chosen,
    typed,
    setTyped,
    busy,
    result,
    toReview: () => {
      setChosen(tickedFiles(groups, ticks))
      setStep('review')
    },
    toType: () => setStep('type'),
    clear: () => {
      setBusy(true)
      void window.eq
        .spellSetClear(chosen.map((f) => ({ file: f.file, expect: f.stamp ?? '' })), typed)
        .catch(() => NOT_DONE)
        .then(finish)
    }
  }
}

/** The dialog, mounted fresh each time it is opened. */
function ClearDialog({ files, onClose }: { files: readonly SpellSetFile[]; onClose: () => void }): JSX.Element {
  const s = useClearSteps(files)
  const { step, busy, chosen } = s
  const ticked = tickedFiles(s.groups, s.ticks)
  const title: Readonly<Record<Step, string>> = {
    pick: 'Clear spell sets',
    review: `Clear ${setsText(setCount(chosen))}?`,
    type: `Are you sure? ${setsText(setCount(chosen))} will be removed`,
    done: clearTitle(s.result)
  }
  return (
    <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth="sm" data-testid="spell-sets-clear-dialog" data-step={step}>
      <DialogTitle>{title[step]}</DialogTitle>
      <DialogContent>
        <Stack spacing={1}>
          {step === 'pick' && <PickStep groups={s.groups} ticks={s.ticks} onTicks={s.setTicks} />}
          {step === 'review' && <ReviewStep chosen={chosen} />}
          {step === 'type' && <TypeStep chosen={chosen} typed={s.typed} onTyped={s.setTyped} busy={busy} />}
          {step === 'done' && <DoneStep result={s.result} chosen={chosen} />}
        </Stack>
      </DialogContent>
      <DialogActions>
        {/* A new button each step, so the focus comes back to it: Enter never goes on. */}
        <Button key={step} autoFocus disabled={busy} onClick={onClose} data-testid="spell-sets-clear-cancel">
          {step === 'done' ? 'Close' : 'Cancel'}
        </Button>
        {step === 'pick' && (
          <Button variant="contained" disabled={ticked.length === 0} onClick={s.toReview} data-testid="spell-sets-clear-next">
            {ticked.length === 0 ? 'Next' : `Next: ${setsText(setCount(ticked))}`}
          </Button>
        )}
        {step === 'review' && (
          <Button variant="outlined" color="error" onClick={s.toType} data-testid="spell-sets-clear-continue">
            Continue
          </Button>
        )}
        {step === 'type' && (
          <Button variant="contained" color="error" disabled={busy || !clearTyped(s.typed, clearPhrase(chosen))} onClick={s.clear} data-testid="spell-sets-clear-confirm">
            {busy ? 'Clearing…' : `Clear ${setsText(setCount(chosen))}`}
          </Button>
        )}
      </DialogActions>
    </Dialog>
  )
}

export default function ClearSpellSets({ files }: { files: readonly SpellSetFile[] }): JSX.Element {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button
        size="small"
        onClick={() => {
          // The list as the files are now: a set saved in game since the tab opened is counted.
          reloadSpellSetFiles()
          setOpen(true)
        }}
        data-testid="spell-sets-clear-open"
      >
        Clear all sets…
      </Button>
      {open && <ClearDialog files={files} onClose={() => setOpen(false)} />}
    </>
  )
}
