// ============================================================================
// overlayBounds — WHERE AN OVERLAY WINDOW IS, HOW TALL IT IS, AND WHICH OF THAT IS WRITTEN DOWN.
// ============================================================================
//
// One subject, two rulings, and they only make sense beside each other:
//
//   JOS-187 — the store keeps the rectangle THE USER CHOSE; the screen gets the one that FITS.
//   JOS-386 — …except a con card's HEIGHT, which is never anybody's choice at all: it follows
//             the card, every time, and is derived rather than remembered.
//
// It is its own module because windows.ts is AT the repo's 400-code-line ceiling and this is the
// part of it that was never about Electron's window factory — it is a policy about persistence,
// with three `setBounds`-shaped lines at the bottom. Same split, and the same argument, as
// OVERLAY_TITLE moving to overlayLayout.ts (JOS-194) and the snap moving to overlaySnapDrag.ts.
// windows.ts HANDS this file each window as it is created; nothing here reaches back for a
// registry, so the dependency runs one way and there is no cycle to reason about.
//
// ---- JOS-187: WHAT IS SHOWN vs WHAT IS STORED -------------------------------------------------
//
// THE STORE KEEPS THE RECTANGLE THE USER CHOSE. THE SCREEN GETS THE ONE THAT FITS. That is the
// whole policy, and it is what makes a docking round trip lossless: undock the widescreen and the
// overlay is DRAWN on the laptop panel while `overlays.<kind>.bounds` still says "x: 2600, on the
// right-hand monitor"; plug the monitor back in and the same fit puts it back where it was, on the
// display the user actually put it on. Persisting the corrected rectangle instead would silently
// destroy that layout the first time a cable came out — and it would do it on a laptop screen the
// user may only be on for the length of a train journey.
//
// The mechanism is one remembered rectangle: the last one there is nothing to write about. Every
// rectangle the APP applies to a window itself is recorded here first, a user's own is recorded once
// it is written down, and the move handler refuses to persist the one it recognises — so the only
// writes that reach the store are the user's own moves and resizes. Each of those takes the marker's
// place, so a user who later drags a window back onto an old spot still has it saved. Deliberately
// not a timer or a re-entrancy flag: Electron may emit 'moved'/'resized' synchronously from
// `setBounds` or a tick later, and a policy that depended on which would be a policy that worked on
// one platform.
//
// A PIXEL OF SLACK, because `setBounds` is not always an identity: on a scaled display the value
// makes a round trip through physical pixels and can come back one off. The cost is that a 1px
// nudge off the last spot is not persisted — which is not a position anyone is expressing — and it
// is paid only until the window next moves anywhere else.
//
// ---- JOS-386: THE WINDOW FITS THE CARD --------------------------------------------------------
//
// The con card was a 520x300 window whatever it drew, and the card is a few lines of chips and
// drops, so most of that window was an EMPTY APRON: invisible while the overlay is transparent, a
// dark box under the card in the JOS-40 opaque mode, and in BOTH modes a rectangle that captures
// the mouse for as long as a card is on screen.
//
// THREE PARTS, THREE PROCESSES, AND NONE OF THEM DOES TWO JOBS:
//
//   renderer/overlay/overlayFit.ts + ConCardOverlay — MEASURES what was drawn. It has to be the
//     renderer: the card's height is a layout result at whatever text scale the user chose, and
//     `getBoundingClientRect` is the only thing that can read it (it already carries the `zoom`
//     ScaledContent applies, so the measurement is in the same pixels a window is).
//   overlayLayout.ts `fittedOverlayHeight` — the POLICY. Pure, node-tested: the request, clamped
//     up to the floor every kind shares and down to the room below the window's TOP EDGE, so a
//     card too tall for the space under it SHRINKS and never slides the window up the screen.
//   this file — the WINDOW. It owns no geometry rule of its own; it applies one.
//
// AND THE HEIGHT NEVER REACHES THE STORE, which is where the two rulings meet:
//
//   * the fit's own resize goes through `applyOverlayBounds`, so it is marked as OURS and the move
//     handler below refuses to write it down — the JOS-187 mechanism, unchanged. ONLY THE HEIGHT IS
//     OURS, though: a card drawn again in the middle of a drag, or before its save, is fitted at the
//     width the user has just dragged, so then the marker stays where it was and the drag is still
//     saved (issue #49, `holdsUnsavedDrag`);
//   * and `storedOverlayBounds` strips the height from the rectangle that IS written down, so a
//     user's MOVE persists with the kind's default height. Otherwise one tall card would become
//     the size of every empty window from then on. What persists for a fit kind is position and
//     WIDTH; the height is re-derived on every card.
//
// ---- JOS-406: A STRIP'S STORED RECTANGLE IS A LAYOUT BOX, NOT A WINDOW ------------------------
//
// A third ruling, and it composes with both of the above rather than replacing either: for the
// three STRIPS — the toast, the alert banner and the con card, the kinds whose window IS the card —
// what is written down is the box AT 100% TEXT, and what reaches the screen is that box times the
// kind's effective text scale. The arithmetic (centre-preserving, work-area clamped) is
// `scaledStripBounds` / `stripLayoutBounds` in overlayLayout.ts, node-tested there; this file is
// where the three moments it applies live:
//
//   OPEN and DISPLAY-CHANGE — `overlayAppliedBounds` scales the stored layout on the way to a
//     window (windows.ts `overlayPlacement` / `reconcileOverlayDisplays`).
//   A TEXT-SIZE CHANGE — `refitStripsForTextScale`, from the two IPC routes that can move a scale
//     (ipc/windowControls.ts). Every open strip is re-placed through `applyOverlayBounds`, so the
//     move is marked as OURS and the handler below does not write it down as a drag.
//   A USER RESIZE — `storedOverlayBounds` divides it back out, so the box somebody drags at 150%
//     is remembered as the box it is at 100%.
//
// The two earlier rulings are untouched by it: the store still keeps what the user chose (it is
// now expressed at one fixed scale rather than at whatever the text happened to be), and a con
// card's height is still the card's — `stripLayoutBounds` leaves a fit kind's height alone and
// `storedOverlayBounds` then replaces it with the placeholder exactly as before.

import type { BrowserWindow, Rectangle } from 'electron'
import {
  STRIP_KINDS,
  fitsHeightToContent,
  grownOverlayRect,
  overlayGrowOf,
  overlayMinHeight,
  isStripKind,
  overlayDefaultSize,
  placedOverlayBounds,
  scaledStripBounds,
  storedGrowBounds,
  stripLayoutBounds,
  unheldStripBounds
} from './overlayLayout'
import { getOverlayConfig, setOverlayConfig } from './store'
import { getOverlayTextSize } from './storeOverlayTextSize'
import { effectiveOverlayTextScale } from '../shared/overlayTextScale'
import { overlayDragFit, overlayFittedBounds, workAreaFor } from './windowPlacement'
import type { OverlayKind } from '../shared/types'

/** The live window per kind, as windows.ts creates them. Replaced on re-open, never read stale:
 *  every consumer below asks `isDestroyed()` first. */
const overlayWindows = new Map<OverlayKind, BrowserWindow>()

/** The rectangle the APP last applied to each kind, or the user's own once it is written down — the
 *  JOS-187 marker (see the header). */
const appliedBounds = new Map<OverlayKind, Rectangle>()

/** Linux only: end a kind's wait for a still window now, saving the drag it may hold (`installOverlayBounds`). */
const endWait = new Map<OverlayKind, () => void>()

/** The kinds whose window `refitOverlay` has sized since their last drag ended. */
const fittedSinceDrag = new Set<OverlayKind>()

/**
 * THE LAST HEIGHT EACH FIT KIND'S RENDERER ASKED FOR.
 *
 * Remembered, rather than applied once and forgotten, because two later events have to re-derive
 * from it: a drag onto a display with a different work area, and a drag of the window's own bottom
 * edge (which the OS allows — a fit kind stays `resizable` for its WIDTH, and Electron's flag is
 * both-axes-or-neither). Both land in the move handler below.
 *
 * Never cleared on close: a re-opened window has a fresh renderer that measures again within a
 * frame of its first card, so a stale entry can only ever produce the height that renderer is about
 * to ask for anyway — and until it does, it is the better of the two guesses.
 */
const requestedHeight = new Map<OverlayKind, number>()

/** The four fields a rectangle comparison walks. Exported for the cursor ring's exact-match twin. */
export const RECT_KEYS = ['x', 'y', 'width', 'height'] as const

/** Same rectangle, within the pixel of slack the header argues for. */
const sameSpot = (a: Rectangle, b: Rectangle): boolean =>
  RECT_KEYS.every((k) => Math.abs(a[k] - b[k]) <= 1)

/** How long a window stands still before its drag counts as over, on Linux. */
const LINUX_STILL_MS = 600

/**
 * Take ownership of a freshly created overlay window: remember it, and persist the USER's moves and
 * resizes off it (never one of ours — the marker above).
 *
 * The two listeners are installed here rather than in windows.ts because everything they consult is
 * here. `refitOverlay` runs after the write on purpose: the move may have carried the window onto a
 * display with a different work area, or the user may have just dragged a bottom edge that is not
 * theirs to set, and both are answered by re-deriving from the last measurement.
 */
export function installOverlayBounds(kind: OverlayKind, w: BrowserWindow): void {
  overlayWindows.set(kind, w)
  const save = (scale = stripTextScale(kind)): void => {
    if (w.isDestroyed()) return
    const dropped = w.getBounds()
    const applied = appliedBounds.get(kind)
    if (applied && sameSpot(applied, dropped)) return
    // A drag that left the window off a screen is put back at its end (item 8, plan U9): the launch's
    // own fit, so a parked bottom edge stays; the rescued spot is what is written down.
    const fit = overlayDragFit(dropped)
    const b = fit ?? dropped
    setOverlayConfig(kind, { bounds: storedOverlayBounds(kind, b, scale) })
    appliedBounds.set(kind, b)
    if (b !== dropped) applyOverlayBounds(kind, b)
    refitOverlay(kind)
  }
  if (process.platform !== 'linux') {
    const letGo = (): void => {
      save()
      // Electron on Windows keeps the last rectangle the app set during a drag and sets it AGAIN once the mouse is let
      // go, so the window went back to where its card was fitted on the way (measured 2026-12-24). The last one set has
      // to be where the user let go.
      if (!fittedSinceDrag.delete(kind) || w.isDestroyed()) return
      refitOverlay(kind)
      w.setBounds(w.getBounds())
    }
    w.on('moved', letGo)
    w.on('resized', letGo)
    return
  }
  // Electron sends those two on Windows and Mac only, so on Linux nothing was ever saved (issue #49): the drag is over
  // once the window has been still for a moment. What would lose it in that moment ends the wait instead: the window
  // closing, and a new text size, which re-places it from the store (`refitStripsForTextScale`).
  let still: NodeJS.Timeout | undefined
  /** The text size the drag is made at: by the time it is saved the store may hold another. */
  let scale = 1
  const end = (): void => {
    if (still === undefined) return
    clearTimeout(still)
    still = undefined
    save(scale)
  }
  const settle = (): void => {
    if (still === undefined) scale = stripTextScale(kind)
    clearTimeout(still)
    still = setTimeout(end, LINUX_STILL_MS)
  }
  endWait.set(kind, end)
  w.on('move', settle)
  w.on('resize', settle)
  w.on('close', end)
  w.on('closed', () => clearTimeout(still))
}

/**
 * A GROW DIRECTION JUST CHANGED (item 8, plan U9): write the live window's spot down again under the
 * new direction, because a fit kind's stored top means its top edge growing down and the top of its
 * placeholder above the bottom edge growing up. Without it the next open would read the old spot under
 * the new rule and the window would jump by its height.
 */
export function restoreOverlayGrowBounds(kind: OverlayKind): void {
  const w = overlayWindows.get(kind)
  if (!w || w.isDestroyed() || !fitsHeightToContent(kind)) return
  setOverlayConfig(kind, { bounds: storedOverlayBounds(kind, w.getBounds()) })
}

/**
 * "The app itself put this window here" — for the one placement that happens before the window
 * exists, at construction (windows.ts `overlayPlacement`). Everywhere else `applyOverlayBounds`
 * records it as a side effect of doing it.
 */
export function markAppliedBounds(kind: OverlayKind, b: Rectangle): void {
  appliedBounds.set(kind, b)
}

/** Move a kind's overlay onto `b` without that move being mistaken for the user's own (header). A window already there
 *  is marked too: the desktop may have moved it first, off a screen that went away. */
export function applyOverlayBounds(kind: OverlayKind, b: Rectangle): void {
  const w = overlayWindows.get(kind)
  if (!w || w.isDestroyed()) return
  appliedBounds.set(kind, b)
  if (!sameSpot(w.getBounds(), b)) w.setBounds(b)
}

/**
 * Is this window, at `b`, where the user has dragged it and nothing has saved that yet (issue #49)? Asked of what would
 * be written down, so a fit kind's height, which is never theirs, is no answer.
 */
function holdsUnsavedDrag(kind: OverlayKind, b: Rectangle): boolean {
  const applied = appliedBounds.get(kind)
  return applied !== undefined && !sameSpot(storedOverlayBounds(kind, applied, 1), storedOverlayBounds(kind, b, 1))
}

/**
 * "What I drew is this tall" — the renderer's request, clamped and applied to the live window.
 *
 * REFUSED FOR ANYTHING THAT IS NOT A POSITIVE FINITE NUMBER, because this arrives from a renderer
 * and is validated here rather than trusted (the posture every other renderer input on this
 * boundary takes). Zero or less is not a request for a tiny window, it is a bug or an empty
 * measurement — and an empty queue is explicitly none of this feature's business: what a con-card
 * window does when no card is showing is unchanged, so the renderer stays silent and the window
 * keeps whatever height it had.
 */
export function fitOverlayHeight(kind: OverlayKind, height: unknown): void {
  if (!fitsHeightToContent(kind)) return
  if (typeof height !== 'number' || !Number.isFinite(height) || height <= 0) return
  requestedHeight.set(kind, height)
  refitOverlay(kind)
}

/**
 * Re-derive a fit kind's height from the last request and apply it.
 *
 * A no-op until a renderer has measured something, and a no-op when there is no display information
 * to clamp against (headless, or before Electron is ready) — "we cannot know, so change nothing",
 * which is the same answer `overlayFittedBounds` gives for the same reason.
 */
function refitOverlay(kind: OverlayKind): void {
  const w = overlayWindows.get(kind)
  const want = requestedHeight.get(kind)
  if (!w || w.isDestroyed() || want === undefined) return
  const b = w.getBounds()
  const workArea = workAreaFor(b)
  if (!workArea) return
  const next = grownOverlayRect(b, want, workArea, { floor: overlayMinHeight(kind), grow: overlayGrowOf(kind, getOverlayConfig(kind).grow) })
  if (next.height === b.height && next.y === b.y) return
  fittedSinceDrag.add(kind)
  // A drag nothing has saved yet stays the user's: marked as ours by `applyOverlayBounds`, it never would be.
  if (holdsUnsavedDrag(kind, b)) w.setBounds(next)
  else applyOverlayBounds(kind, next)
}

/**
 * The rectangle that goes in the STORE for a move or resize the user made (see the header):
 *
 *   * a STRIP's is divided back down to its 100% layout box (JOS-406), so the width somebody drags
 *     at 150% is remembered as the width it would be at 100% — and re-applying the same scale
 *     returns exactly the window they let go of;
 *   * a FIT kind's height then reverts to its first-open placeholder (JOS-386), because the height
 *     of that window was never anybody's choice to record.
 *
 * In that order, and the order does not actually matter — `stripLayoutBounds` leaves a fit kind's
 * height alone precisely so these two rules cannot fight over the same number.
 */
function storedOverlayBounds(kind: OverlayKind, b: Rectangle, scale = stripTextScale(kind)): Rectangle {
  const layout = isStripKind(kind) ? stripLayoutBounds(kind, b, scale) : b
  if (!fitsHeightToContent(kind)) return layout
  return storedGrowBounds({ ...layout, height: overlayDefaultSize(kind).height }, layout, overlayGrowOf(kind, getOverlayConfig(kind).grow))
}

/** The text scale one kind is actually drawing at — the shared preference, or its own while the
 *  JOS-405 switch is on. The single decider is `effectiveOverlayTextScale`; nothing here has a
 *  second opinion about it. */
function stripTextScale(kind: OverlayKind): number {
  return effectiveOverlayTextScale(getOverlayTextSize(), getOverlayConfig(kind).textScale)
}

/**
 * WHERE A KIND'S WINDOW BELONGS RIGHT NOW: its stored rectangle fitted to the displays that exist
 * (JOS-187), and — for a strip — grown to the text size it is drawing at (JOS-406).
 *
 * `null` means there is no display information to place against, which every caller reads as "we
 * cannot know, so change nothing" (windowPlacement.ts). A strip with no work area to clamp inside
 * gets its layout box unscaled rather than a guess: that is the headless path, where nothing is on
 * a screen to be the wrong size on.
 *
 * THE ALERT BANNER OPENS WHERE IT WAS LEFT (owner, 2026-12-24: "adjust it's position permanently"), so
 * the rule its drag ended by (`overlayDragFit`) is asked first. The clamp below stops at the work area,
 * and a banner left over the taskbar, past an edge or across two screens moved or shrank on every open.
 */
export function overlayAppliedBounds(kind: OverlayKind): Rectangle | null {
  const stored = getOverlayConfig(kind).bounds
  if (kind === 'alertBanner' && stored) {
    const left = unheldStripBounds(stored, stripTextScale(kind))
    if (overlayDragFit(left) === left) return left
  }
  const layout = overlayFittedBounds(kind, stored)
  if (!layout || !isStripKind(kind)) return layout
  const workArea = workAreaFor(layout)
  if (!workArea) return layout
  return scaledStripBounds(kind, layout, stripTextScale(kind), workArea)
}

/**
 * RE-PLACE EVERY OPEN STRIP AFTER A TEXT-SIZE CHANGE (JOS-406).
 *
 * The scale can move from any of three places — a strip's own A− / A+ in Move-it mode, another
 * window's stepper while the sizes are synced, or Preferences — and none of them is a window this
 * one can observe, so main re-applies rather than each renderer asking. Through
 * `applyOverlayBounds`, so the JOS-187 marker is dropped on it and the 'moved'/'resized' handler
 * does not mistake it for a drag and write it back down at the new size.
 *
 * A FIT KIND KEEPS THE HEIGHT IT IS WEARING. The stored height for the con card is the first-open
 * placeholder, and slamming the window to that for the frame or two before the renderer re-measures
 * would be a visible collapse-and-grow under a card that is standing still. The renderer measures
 * on every render and the zoom just changed, so the real height arrives on its own (`fitOverlayHeight`).
 */
export function refitStripsForTextScale(): void {
  for (const kind of STRIP_KINDS) {
    endWait.get(kind)?.()
    replaceOverlay(kind)
  }
}

/**
 * Put one open overlay where it belongs now: the one rule for a text-size change, a monitor change
 * and the Recover key (windows.ts `reconcileOverlayDisplays`). A fit kind keeps the height it is
 * wearing (`placedOverlayBounds`); the fit then runs again, because a new screen can leave less
 * room below the window's top edge than its card was given on the old one.
 */
export function replaceOverlay(kind: OverlayKind): void {
  const w = overlayWindows.get(kind)
  if (!w || w.isDestroyed()) return
  const next = overlayAppliedBounds(kind)
  if (!next) return
  applyOverlayBounds(kind, placedOverlayBounds(kind, next, w.getBounds().height, overlayGrowOf(kind, getOverlayConfig(kind).grow)))
  refitOverlay(kind)
}
