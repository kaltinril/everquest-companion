// OverlayResetDialog.tsx — the title bar Overlay menu's resets, one per overlay row and one for all
// (owner asks, 2026-10-14; shared/overlayReset.ts says what a reset keeps). A reset button opens a
// popup that names what will be reset; nothing changes until its Reset is pressed. Its own file
// because TitleBar.tsx sits at the 400-line ceiling.

import { type JSX, useState } from 'react'
import { Button, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle } from '@mui/material'
import type { OverlayKind } from '@shared/types'
import { OVERLAY_KIND_LABEL } from '@shared/overlayLabels'
import { OVERLAY_RESET_OFF_NOTE, clearOverlayLocalKeys, localPrefixesOf, resetKinds } from '@shared/overlayReset'

/** What a reset names: one overlay (its row's button) or all of them (the foot row). */
export type ResetTarget = OverlayKind | 'all'

export interface OverlayReset {
  /** The reset waiting on the popup, if any. */
  pending: ResetTarget | null
  /** The one overlay it names is off: the popup says so and offers to turn it on (fork issue #52). */
  off: boolean
  ask: (target: ResetTarget) => void
  cancel: () => void
  confirm: () => void
  /** Reset the one overlay that is off, then open it. */
  confirmOn: () => void
}

/** Main resets the named overlays (closing the open ones); their own localStorage keys are cleared
 *  while they are closed; then the ones that were open are opened again. */
async function runReset(target: ResetTarget, turnOn: boolean): Promise<void> {
  const kinds = target === 'all' ? undefined : [target]
  const open = await window.eq.resetOverlays(kinds)
  try {
    clearOverlayLocalKeys(localStorage, localPrefixesOf(resetKinds(kinds)))
  } catch {
    // A blocked store has nothing of ours to clear.
  }
  if (turnOn && kinds !== undefined) open.push(...kinds.filter((k) => !open.includes(k)))
  for (const kind of open) await window.eq.toggleOverlay(kind)
}

/** The reset waiting on its popup. `onAsk` runs when one is asked for (the menu closes). */
export function useOverlayReset(onAsk: () => void): OverlayReset {
  const [pending, setPending] = useState<ResetTarget | null>(null)
  const [off, setOff] = useState(false)
  const finish = (turnOn: boolean): void => {
    if (pending != null) void runReset(pending, turnOn)
    setPending(null)
  }
  return {
    pending,
    off,
    ask: (target) => {
      onAsk()
      setOff(false)
      setPending(target)
      if (target !== 'all') {
        void window.eq.getOverlayState().then((open) => {
          setOff(!open[target])
        })
      }
    },
    cancel: () => {
      setPending(null)
    },
    confirm: () => {
      finish(false)
    },
    confirmOn: () => {
      finish(true)
    }
  }
}

/** The confirming popup. */
export function OverlayResetDialog({ reset }: { reset: OverlayReset }): JSX.Element {
  const { pending, off } = reset
  const all = pending === 'all'
  const name = pending == null || all ? '' : OVERLAY_KIND_LABEL[pending]
  return (
    <Dialog open={pending != null} onClose={reset.cancel} data-testid="overlay-reset-dialog">
      <DialogTitle>{all ? 'Reset all overlays?' : `Reset ${name}?`}</DialogTitle>
      <DialogContent>
        <DialogContentText>
          {all ? 'Every overlay goes' : `${name} goes`} back to its default place, size, lock, transparency and
          text size. Open overlays stay open{all ? ', the others stay off' : ''}; what each one shows is kept.
        </DialogContentText>
        {off && (
          <DialogContentText sx={{ mt: 1, color: 'text.primary' }} data-testid="overlay-reset-off">
            {OVERLAY_RESET_OFF_NOTE}
          </DialogContentText>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={reset.cancel}>Cancel</Button>
        {off && (
          <Button color="warning" data-testid="overlay-reset-turn-on" onClick={reset.confirmOn}>
            Reset and turn on
          </Button>
        )}
        <Button color="warning" variant="contained" data-testid="overlay-reset-confirm" onClick={reset.confirm}>
          Reset
        </Button>
      </DialogActions>
    </Dialog>
  )
}
