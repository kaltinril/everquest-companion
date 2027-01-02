// useWriter — the loadout dialogs' one write path (LoadoutOverride.tsx, ClassComboEditor.tsx): run a write, close on
// success, surface the main process's own refusal on failure (`failText` when it gives none).

import { useState } from 'react'

export function useWriter(
  onDone: () => void,
  failText: string
): {
  busy: boolean
  error: string | null
  run: (fn: () => Promise<{ ok: boolean; error?: string; refused?: true }>) => void
} {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const run = (fn: () => Promise<{ ok: boolean; error?: string; refused?: true }>): void => {
    setBusy(true)
    void (async () => {
      try {
        const res = await fn()
        // Refused: the range is the old character's, so the dialog closes; EditRefusedNotice says why.
        if (res.ok || res.refused === true) onDone()
        else setError(res.error ?? failText)
      } finally {
        setBusy(false)
      }
    })()
  }
  return { busy, error, run }
}
