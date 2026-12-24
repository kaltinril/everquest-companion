// useBannerOverlay — is the ALERT BANNER overlay switched on (JOS-378), and is it being moved?
//
// WHY THE ALERTS TAB ASKS AT ALL. The owner's second ruling is that the per-alert "Show on screen"
// controls are VISIBLE ONLY WHILE THE OVERLAY IS ON. That is not decoration: a switch that
// silently does nothing is worse than a missing one, and an alert editor that grew three
// permanent controls for a window most installs never open would be paying every user for a
// feature they have not asked for.
//
// …AND WHERE IT IS MOVED FROM (owner, 2026-12-24: "when it appears there is no way to adjust it's
// position permanently"). The toolbar's button opens the banner's own drag frame, which is its LOCK:
// the one state the frame's Done and Preferences' "Move it" also change. Main sends every change of
// it here (windows.ts `pushBannerLock`), so the three always say the same.
//
// ONE READER FOR THE WHOLE TAB. AlertsView calls this once and hands the answer to the toolbar, the
// list and the dialog, so the surfaces cannot disagree — the "both surfaces" rule, sourced rather
// than duplicated.
//
// IT LISTENS, because the state genuinely changes while the tab is on screen: Preferences is a
// click away in the same window, and the overlay can close itself (its own controls, the app
// quitting). The ToastSetting card's arrangement, from the other end of the same channel.
//
// IT STARTS FALSE, and that is the honest default here rather than a flicker to paper over: the
// overlay ships OFF, so false is what the overwhelming majority of installs will resolve to, and
// a control that appears a beat late is a much smaller lie than one that appears and vanishes.

import { useEffect, useState } from 'react'

export interface BannerOverlay {
  on: boolean
  /** Its drag frame is showing. */
  moving: boolean
  setMoving: (moving: boolean) => void
}

export function useBannerOverlay(): BannerOverlay {
  const [enabled, setEnabled] = useState(false)
  const [locked, setLocked] = useState(true)
  useEffect(() => {
    let alive = true
    const hydrate = (): void => {
      void Promise.all([window.eq.getOverlayState(), window.eq.getAlertBannerConfig()]).then(([s, cfg]) => {
        if (!alive) return
        setEnabled(s.alertBanner)
        setLocked(cfg.locked)
      })
    }
    hydrate()
    // A user who turns the overlay on in another window (or in Preferences, then alt-tabs) must
    // find the controls waiting when they come back — the alert player's focus-refresh precedent.
    window.addEventListener('focus', hydrate)
    const off = window.eq.onOverlayState((s) => {
      if (s.kind !== 'alertBanner') return
      setEnabled(s.open)
      if (s.locked !== undefined) setLocked(s.locked)
    })
    return () => {
      alive = false
      window.removeEventListener('focus', hydrate)
      off()
    }
  }, [])
  const setMoving = (moving: boolean): void => {
    setLocked(!moving)
    window.eq.setAlertBannerLocked(!moving)
  }
  return { on: enabled, moving: enabled && !locked, setMoving }
}
