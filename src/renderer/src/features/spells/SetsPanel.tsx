// spells/SetsPanel.tsx - WHAT TO START FROM: THE SUGGESTED SETS AND THE SAVED ONES, IN ONE LIST (fork #64).
//
// LeBigNasty asked for the tabs to become one: start from saved or suggested, then change it. So the left of the screen
// holds both. Over them the kinds these classes have (Permanent when they have such a buff, Pet when they have a pet
// summon or a buff for one), each with how many spells it holds; under them the character file's own sets
// (SpellSetList.tsx) with the file picker, "K of 60" and Copies (backups, restore, Copy as text: SpellSetCopies.tsx).
// In a narrow window this whole panel opens from a button (SpellLinesView.tsx).

import { type JSX, useMemo } from 'react'
import { Alert, Box, ButtonBase, Chip, MenuItem, Stack, TextField, Typography } from '@mui/material'
import { isChanged, slotsNow } from '@shared/spellSetDraft'
import type { SpellSetFile, SpellSetFiles } from '@shared/spellSetsFile'
import { SPELL_SET_SLOTS, spellSetRows } from '@shared/spellSetsFile'
import type { StagedSets } from '@shared/spellSetStage'
import type { SuggestPaneKind, SuggestedSet } from '@shared/spellSetSuggest'
import { TINY_CHIP } from './LoadoutRows'
import SpellSetCopies from './SpellSetCopies'
import SpellSetList from './SpellSetList'
import { reloadSpellSetFiles } from './spellSetFilesStore'
import { setSpellSetsView } from './spellSetsViewPicks'
import { pickStaged, sayStaged } from './spellSetStageStore'
import { draftKey, useSuggestedDrafts } from './suggestedDraftStore'
import type { SpellSetEditor } from './useSpellSetEditor'
import type { SuggestedSets } from './useSuggestedSets'

const KIND_TITLE: Partial<Record<SuggestPaneKind, string>> = {
  pet: 'Your pet summon, then the buffs that land on your pet, solved apart from yours.',
  permanent: 'The buffs that last until you die or zone (Yaulp, Shielding, the coats ...), kept out of Buffs so its gems go to timed buffs.'
}

/** The saved half's parts; absent with no character file. */
export interface SavedFiles {
  file: SpellSetFile
  files: readonly SpellSetFile[]
  editor: SpellSetEditor
  staged: StagedSets
  names: Readonly<Record<string, string>>
}

interface SetsPanelProps {
  sets: SuggestedSets
  /** the kind open in the middle; null while a saved set is */
  kind: SuggestPaneKind | null
  reply: SpellSetFiles | null
  saved: SavedFiles | null
  /** the saved set open in the middle */
  picked: string | null
  /** something was opened: a panel that is over the set closes */
  onOpened: () => void
}

function KindRow({ set, on, changed, onOpen }: { set: SuggestedSet; on: boolean; changed: boolean; onOpen: () => void }): JSX.Element {
  return (
    <ButtonBase
      onClick={onOpen}
      aria-pressed={on}
      title={KIND_TITLE[set.kind]}
      data-testid={`spell-suggest-${set.kind}`}
      data-selected={on ? '1' : '0'}
      sx={{ display: 'flex', width: '100%', gap: 0.75, px: 0.75, py: 0.375, borderRadius: 1, justifyContent: 'flex-start', bgcolor: on ? 'action.selected' : undefined, '&:hover': { bgcolor: on ? 'action.selected' : 'action.hover' }, '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main' } }}
    >
      <Typography variant="body2" sx={{ flexGrow: 1, textAlign: 'left', fontWeight: on ? 600 : 400 }}>
        {set.label}
      </Typography>
      {changed && <Chip size="small" variant="outlined" color="warning" label="changed" title="Changed by you, not saved yet." sx={TINY_CHIP} />}
      <Typography variant="caption" sx={{ color: 'text.secondary', minWidth: 16, textAlign: 'right' }}>
        {set.gems.length}
      </Typography>
    </ButtonBase>
  )
}

/** The suggested kinds. */
function Kinds({ sets, kind, onOpened }: Pick<SetsPanelProps, 'sets' | 'kind' | 'onOpened'>): JSX.Element {
  const { drafts } = useSuggestedDrafts()
  const changed = (s: SuggestedSet): boolean => {
    const key = draftKey(sets.who, sets.classes, s.kind)
    return key in drafts && isChanged(slotsNow(drafts[key], s.gems), s.gems)
  }
  return (
    <Box role="group" aria-label="Suggested sets" data-testid="spell-suggest-kinds">
      <Typography variant="overline" component="div" sx={{ color: 'text.secondary', lineHeight: 1.8 }}>
        Suggested
      </Typography>
      {sets.sets.map((s) => (
        <KindRow
          key={s.kind}
          set={s}
          on={s.kind === kind}
          changed={changed(s)}
          onOpen={() => {
            setSpellSetsView({ open: 'suggested', kind: s.kind })
            onOpened()
          }}
        />
      ))}
      {sets.sets.length === 0 && (
        <Typography variant="caption" component="p" sx={{ color: 'text.secondary' }}>
          Pick your classes to see them.
        </Typography>
      )}
    </Box>
  )
}

/** The character file, how many sets of 60, and Copies. */
function FileRow({ file, files, editor, names }: SavedFiles): JSX.Element {
  const full = editor.sets.length >= SPELL_SET_SLOTS
  const text = useMemo(() => spellSetRows(file, names).map((r) => `${r.name}: ${r.spells.join(', ')}`).join('\n'), [file, names])
  return (
    <>
      <TextField
        select
        fullWidth
        size="small"
        label="Character file"
        value={file.file}
        onChange={(e) => setSpellSetsView({ file: e.target.value })}
        sx={{ mt: 1 }}
        slotProps={{ htmlInput: { 'data-testid': 'spell-sets-file' } }}
      >
        {files.map((f) => (
          <MenuItem key={f.file} value={f.file}>
            {`${f.character} (${f.server}), loadout ${String(f.loadout)} · ${String(f.sets.length)} sets`}
          </MenuItem>
        ))}
      </TextField>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
        <Typography variant="body2" sx={{ color: full ? 'warning.main' : 'text.secondary' }} data-testid="spell-sets-count">
          {`${String(editor.sets.length)} of ${String(SPELL_SET_SLOTS)}`}
        </Typography>
        <Chip size="small" color="warning" variant="outlined" label="beta" title="Writing to the game file is not yet tried in game." />
        <Box sx={{ flexGrow: 1 }} />
        <SpellSetCopies
          key={file.file}
          file={file}
          text={text}
          onRestored={(said) => {
            sayStaged(file.file, said)
            reloadSpellSetFiles()
          }}
        />
      </Stack>
    </>
  )
}

/** Why there are no saved sets to list. */
function NoFile({ reply }: { reply: SpellSetFiles | null }): JSX.Element {
  if (reply === null) return <Typography variant="body2">Reading the game folder…</Typography>
  return (
    <Alert severity="info" data-testid="spell-sets-none">
      {reply.reason === 'no-log'
        ? 'The game folder is found through your log. Once a log is attached, your saved spell sets show here.'
        : 'No character file in the game folder holds a saved spell set.'}
    </Alert>
  )
}

export default function SetsPanel({ sets, kind, reply, saved, picked, onOpened }: SetsPanelProps): JSX.Element {
  return (
    <Box data-testid="spell-sets-panel" sx={{ border: 1, borderColor: 'divider', borderRadius: 1, p: 1, minWidth: 0 }}>
      <Kinds sets={sets} kind={kind} onOpened={onOpened} />
      <Typography variant="overline" component="div" sx={{ color: 'text.secondary', lineHeight: 1.8, mt: 1, pt: 0.5, borderTop: 1, borderColor: 'divider' }}>
        Saved in the game
      </Typography>
      {saved === null ? (
        <NoFile reply={reply} />
      ) : (
        <>
          <FileRow {...saved} />
          {reply?.namesAvailable === false && (
            <Alert severity="warning" sx={{ my: 0.5 }}>
              Your EverQuest spell file could not be read, so spells show as numbers and none can be added.
            </Alert>
          )}
          <SpellSetList
            key={saved.file.file}
            editor={saved.editor}
            staged={saved.staged}
            files={saved.files}
            picked={picked}
            onPick={(key) => {
              pickStaged(saved.file.file, { key, gem: null })
              setSpellSetsView({ open: 'saved', set: saved.editor.sets.find((s) => s.key === key)?.name ?? '' })
              onOpened()
            }}
          />
        </>
      )}
    </Box>
  )
}
