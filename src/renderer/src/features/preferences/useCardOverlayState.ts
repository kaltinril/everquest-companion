// useCardOverlayState — the state of one Preferences card that drives an overlay window of its own (the celebration
// toast, the alert banner, the con card): its open-state, lock and knobs, SEEDED from the pane's hydration snapshot,
// then kept current by the two channels that can change them behind the card's back: the overlay's own Done button
// (the lock lives in the other window, re-read on focus; the alert banner's is pushed too, because the Alerts tab shows
// it as well) and an overlay closing itself. The snapshot is written back
// in ONE place, an effect, because a `useState` updater has to be pure and the value moves several ways.

import { useCallback, useEffect, useState } from 'react'
import type { OverlayConfig } from '@shared/types'
import { recordPref, usePrefsSeed, type PrefsSnapshot } from './prefsHydration'

type CardKind = 'toast' | 'alertBanner' | 'conCard'

/** `readConfig` and `fromConfig` are module-level functions, so the subscription is made once per mount. */
export function useCardOverlayState<K extends CardKind>(
  kind: K,
  readConfig: () => Promise<OverlayConfig>,
  fromConfig: (open: boolean, cfg: OverlayConfig) => PrefsSnapshot[K]
): [PrefsSnapshot[K], (patch: Partial<PrefsSnapshot[K]>) => void] {
  const [state, setState] = useState<PrefsSnapshot[K]>(usePrefsSeed()[kind])

  useEffect(() => {
    recordPref(kind, state)
  }, [kind, state])

  useEffect(() => {
    let alive = true
    const hydrate = (): void => {
      void Promise.all([window.eq.getOverlayState(), readConfig()]).then(([open, cfg]) => {
        if (alive) setState(fromConfig(open[kind], cfg))
      })
    }
    window.addEventListener('focus', hydrate)
    const off = window.eq.onOverlayState((s) => {
      if (s.kind === kind) setState((cur) => ({ ...cur, open: s.open, locked: s.locked ?? cur.locked }))
    })
    return () => {
      alive = false
      window.removeEventListener('focus', hydrate)
      off()
    }
  }, [kind, readConfig, fromConfig])

  const update = useCallback((patch: Partial<PrefsSnapshot[K]>) => {
    setState((cur) => ({ ...cur, ...patch }))
  }, [])
  return [state, update]
}
