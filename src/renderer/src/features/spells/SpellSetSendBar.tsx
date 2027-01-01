// spells/SpellSetSendBar.tsx - THE UNSENT BAR (fork #13, design B; owner 2026-12-01).
//
// "N unsent changes  Undo · Undo all · Send to game", or "All sets match the game file." One bar for the staged sets of
// one character file, sticky over the open set; over a suggestion only while something is unsent. Send opens the
// existing confirm (SpellSetSendDialog.tsx) and goes through main's write path unchanged. A good send keeps the sets'
// classes (useSetClasses.ts), drops the staged state and reads the files again; a refusal stays on the bar, the changes
// still staged. Another character file with unsent changes is named, with the way to it.

import { type JSX, useState } from 'react'
import { Alert, Box, Button, Stack, Typography } from '@mui/material'
import { problemText, writeResultText, type SpellSetWriteResult } from '@shared/spellSetsEdit'
import { otherUnsent } from '@shared/spellSetStage'
import SpellSetSendDialog from './SpellSetSendDialog'
import { reloadSpellSetFiles } from './spellSetFilesStore'
import { dropStaged, sayStaged, useStageState } from './spellSetStageStore'
import { setSpellSetsView } from './spellSetsViewPicks'
import { keepClassesAsSent } from './useSetClasses'
import type { SpellSetEditor } from './useSpellSetEditor'

/** What the last send or restore said for this file. */
function Written({ fileName }: { fileName: string }): JSX.Element | null {
  const said = useStageState().said[fileName]
  if (said === undefined) return null
  return (
    <Alert severity="success" sx={{ mt: 0.75 }} onClose={() => sayStaged(fileName, null)} data-testid="spell-sets-written">
      {said}
    </Alert>
  )
}

/** Why a send cannot go or did not: the file changed on disk, a name or gem problem, a refusal. */
function Warnings({ editor, refused, onDismiss }: { editor: SpellSetEditor; refused: SpellSetWriteResult | null; onDismiss: () => void }): JSX.Element {
  return (
    <>
      {editor.stale && (
        <Alert severity="warning" sx={{ mt: 0.75 }} data-testid="spell-sets-stale">
          The game changed this file since these edits began, so Send will refuse. Undo all drops them and shows the file as it is now.
        </Alert>
      )}
      {editor.problems.length > 0 && (
        <Alert severity="warning" sx={{ mt: 0.75 }} data-testid="spell-set-edit-problems">
          {editor.problems.map((p) => (
            <Typography key={`${p.kind}|${p.name}`} variant="body2">
              {problemText(p)}
            </Typography>
          ))}
        </Alert>
      )}
      {refused !== null && (
        <Alert severity="warning" sx={{ mt: 0.75 }} onClose={onDismiss} data-testid="spell-set-edit-result">
          {writeResultText(refused)}
        </Alert>
      )}
    </>
  )
}

/** The bar's status words. */
function statusText(editor: SpellSetEditor): string {
  const n = editor.changes.length
  return n === 0 ? 'All sets match the game file.' : `${String(n)} unsent change${n === 1 ? '' : 's'}`
}

/** Unsent changes wait in another character file too: Send is for the one that is shown. */
function OtherFiles({ shown }: { shown: string }): JSX.Element | null {
  const { files } = useStageState()
  const others = otherUnsent(files, shown)
  if (others.length === 0) return null
  return (
    <Stack direction="row" spacing={0.5} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }} data-testid="spell-sets-other-files">
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        Also unsent, in another file:
      </Typography>
      {others.map((base) => (
        <Button key={base.file} size="small" sx={{ minWidth: 0, py: 0 }} onClick={() => setSpellSetsView({ file: base.file })}>
          {`${base.character}, loadout ${String(base.loadout)}`}
        </Button>
      ))}
    </Stack>
  )
}

export default function SpellSetSendBar({ editor, hideWhenClean = false }: { editor: SpellSetEditor; hideWhenClean?: boolean }): JSX.Element | null {
  const [refused, setRefused] = useState<SpellSetWriteResult | null>(null)
  const fileName = editor.file.file
  const said = useStageState().said[fileName]
  const n = editor.changes.length
  if (hideWhenClean && n === 0 && said === undefined && refused === null) return null
  const done = (r: SpellSetWriteResult): void => {
    if (!r.ok) {
      setRefused(r)
      sayStaged(fileName, null)
      if (r.reason === 'changed-since-read') reloadSpellSetFiles()
      return
    }
    setRefused(null)
    keepClassesAsSent(editor.file, editor.sets)
    dropStaged(fileName)
    sayStaged(fileName, writeResultText(r))
    reloadSpellSetFiles()
  }
  // The words are about a send of edits that are gone now.
  const undoAll = (): void => {
    setRefused(null)
    sayStaged(fileName, null)
    editor.undoAll()
  }
  return (
    <Box
      data-testid="spell-sets-bar"
      data-changes={n}
      sx={{ position: 'sticky', top: 0, zIndex: 2, bgcolor: 'background.paper', border: 1, borderColor: n > 0 ? 'warning.main' : 'divider', borderRadius: 1, px: 1.25, py: 0.75, mb: 1 }}
    >
      <Stack direction="row" spacing={0.5} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap', '& .MuiButton-text': { minWidth: 0, px: 0.75 } }}>
        {n > 0 && <Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: 'warning.main' }} />}
        <Typography variant="body2" sx={{ color: n > 0 ? 'text.primary' : 'text.secondary', fontWeight: n > 0 ? 600 : 400 }} data-testid="spell-sets-status">
          {statusText(editor)}
        </Typography>
        <Box sx={{ flexGrow: 1 }} />
        <Button size="small" disabled={!editor.canUndo} onClick={editor.undo} data-testid="spell-sets-undo">
          Undo
        </Button>
        <Button size="small" disabled={n === 0 && !editor.stale} onClick={undoAll} data-testid="spell-sets-undo-all">
          Undo all
        </Button>
        <SpellSetSendDialog editor={editor} onDone={done} />
      </Stack>
      <OtherFiles shown={fileName} />
      <Warnings editor={editor} refused={refused} onDismiss={() => setRefused(null)} />
      <Written fileName={fileName} />
    </Box>
  )
}
