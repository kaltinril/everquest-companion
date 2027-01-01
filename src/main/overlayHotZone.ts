// ============================================================================
// overlayHotZone.ts — WHICH PIXELS OF A PINNED OVERLAY STILL WANT THE MOUSE (JOS-370).
// ============================================================================
//
// A locked overlay is click-through. It is also not USELESS: it reveals a pin you can press to
// unlock it, the meters keep a working fight selector in their title bar (P3), and since JOS-138 a
// pinned list scrolls at its right edge. All three need real mouse events, and until this ticket
// the app bought them with `setIgnoreMouseEvents(true, {forward:true})` — a system-wide WH_MOUSE_LL
// hook owned by MAIN, which made every stall of ours a stall of the user's cursor and of in-game
// mouselook. The hook is gone. What replaces it is this: main names the rectangles that still want
// the mouse, the presence worker hit-tests the cursor against them off-thread, and the window's
// capture is flipped from the answer.
//
// SO THIS FILE IS THE ANSWER TO "WHICH RECTANGLES", and it is a plain function of a kind and a
// window rectangle — Electron-free, like `pointerWatch.ts` beside it, so the whole policy is a
// node test rather than something to alt-tab into and check by eye.
//
// ================================ THE THREE ANSWERS, AND WHY ================================
// They are not a taste: each one mirrors the sensor that kind's renderer ALREADY runs, because the
// promise of this change is that nothing about the interaction moves — only its plumbing.
//
//   'chrome' — the METERS and the two timer-shaped panels with a header sensor (fight, overall,
//     heal-fight, heal-overall, xp, respawn). Their renderers capture on the HEADER ROW alone
//     (`capture('selector', …)` in OverlayHeader.tsx) precisely so a pinned meter's BARS stay
//     genuinely click-through, which is what pinning is for. Two rectangles: the header strip, and
//     the scroll grip along the right edge (overlayScale.tsx `SCROLL_GRIP_W`) while the list overflows.
//   'window' — the LIST kinds (events, buffs, debuffs). Their renderers hold capture over the
//     WHOLE window while hovered (`onEnter`/`onLeave` on the root), which overlayScale.tsx already
//     names as "the same trade taken at the other extreme". One rectangle: the window.
//   'close'  — the ALERT BANNER (owner, 2026-12-10: "it should not allow clicks except on the X";
//     2026-12-24: and on the move button beside it, nothing more). A line on screen is
//     click-through everywhere but those two buttons, which sit at the right end of every line.
//     One rectangle: the right-edge column the buttons live in, full height.
//     Published only while a line is on screen (overlayHover.ts reads the strip's idle flag), so
//     an empty strip claims nothing.
//   'none'   — the other two STRIPS (toast, conCard). They have no hover sensor at all;
//     their capture comes from their QUEUE (cardQueue.ts `useQueueMouseCapture`) — a card is on
//     screen, or it is not — and they never forwarded either. Nothing to watch.
//
// ================================ THE GRIP NEEDS SOMETHING TO SCROLL ================================
// The grip band is claimed only while the page says its list is longer than its window
// (`overlay:setScrolls`, sent by overlayScale.tsx when the answer changes). Until 2026-12-26 it was
// claimed always, so a pinned meter with nothing to scroll took every click on its right edge and, on
// Linux, the game lost the keyboard with it (fork issue #55). A page that has said nothing has no grip.
//
// COORDINATES ARE THE WINDOW'S OWN (DIP), because `BrowserWindow.getBounds()` is. The conversion to
// the physical pixels the watcher speaks happens once, at the Electron boundary (overlayHover.ts).

import { isStripKind } from './overlayLayout'
import { overlayLockBox } from '../shared/overlayLockBox'
import type { OverlayKind } from '../shared/types'

/** A rectangle in the same coordinates the window reported. `Electron.Rectangle` satisfies it. */
export interface ZoneRect {
  x: number
  y: number
  width: number
  height: number
}

/** Which sensor a kind's renderer runs, and therefore which rectangles main watches for it. */
export type HotZoneStyle = 'chrome' | 'window' | 'tail' | 'close' | 'none'

/**
 * The alert banner's button column (the move button, then the ×), from the window's right edge
 * (BannerLine.tsx / AlertBannerOverlay.tsx). UNSCALED: the root's 6 px padding sits outside the
 * text-size zoom. SCALED: the line's 1 px border, 16 px right padding, the 20 px ×, the 4 px gap and
 * the 20 px move button sit inside it. Plus 4 px of slack on the safe side (CHROME_STRIP_PX's
 * argument: too narrow is a button you cannot press). tests/e2e/alert-banner.e2e.mts measures the
 * real buttons against it.
 */
export const BANNER_CLOSE_EDGE_PX = 6
export const BANNER_CLOSE_SCALED_PX = 61
export const BANNER_CLOSE_SLACK_PX = 4

/**
 * The stat line's sensor (owner, 2026-11-27): the pin at the right end of its one line, and
 * nothing else. The whole window is one line, so the chrome strip would claim all of it and a
 * pinned line would never be click-through. 8 px of row padding, the 20 px pin, the 1 px border,
 * plus slack on the safe side (CHROME_STRIP_PX's argument).
 */
export const TAIL_BAND_PX = 34

/**
 * The kinds whose renderer holds capture over its WHOLE window while hovered — the list-shaped
 * overlays, which pass no `capture` to `OverlayContent` and put `onMouseEnter={onEnter}` on their
 * root instead (EventLogOverlay.tsx, BuffsOverlay.tsx).
 */
const WHOLE_WINDOW_KINDS: OverlayKind[] = ['events', 'buffs', 'debuffs']

/**
 * HOW TALL THE CHROME STRIP IS, in the window's own px.
 *
 * MEASURED, not chosen (OVERLAY_MIN_SIZE's rule, one file over). The header row is 7 px of padding
 * per edge around a 20 px `IconButton` box plus its own 1 px bottom border — 35 px — sitting under
 * the overlay root's 1 px border, so the row ends 36 px from the top of the window. It does NOT
 * move with the text size: the overlay's scale goes on the content pane and never on the chrome
 * (useOverlayChrome.ts's opening note), which is what makes a constant honest here at all.
 *
 * 40 IS 36 PLUS SLACK, AND THE SLACK LEANS THE SAFE WAY. Too SHORT is a real defect — the bottom
 * band of the pin becomes unreachable and the user is left pressing a control that does not answer.
 * Too TALL costs the top few pixels of the bars their click-through while the pointer is in them,
 * which is a band nobody aims at through a window they pinned. `tests/e2e/overlay-sync.e2e.mts`
 * re-measures the real row and fails if it ever grows past this.
 */
export const CHROME_STRIP_PX = 40

/**
 * HOW WIDE THE SCROLL GRIP BAND IS, in the same px.
 *
 * `SCROLL_GRIP_W` is 22 (overlayScale.tsx) and is measured from the PANE's right edge, which sits
 * one pixel inside the window's own border — so 23 from the window's right edge is that same strip
 * and the border it lives against. Not a pixel more: every pixel here is click-through taken away.
 */
export const GRIP_BAND_PX = 23

/** What a window's own page has to say about its zones. Everything left out is the resting answer. */
export interface HotZonePage {
  /** the page's zoom (below) */
  zoom?: number
  /** the text size the alert banner's buttons are drawn at */
  textScale?: number
  /** the list is longer than its window, so the grip has something to scroll */
  scrolls?: boolean
}

/** Which sensor this kind runs. */
export function hotZoneStyle(kind: OverlayKind): HotZoneStyle {
  if (kind === 'alertBanner') return 'close'
  if (isStripKind(kind)) return 'none'
  if (kind === 'statLine') return 'tail'
  return WHOLE_WINDOW_KINDS.includes(kind) ? 'window' : 'chrome'
}

/**
 * The rectangles a LOCKED overlay of this kind wants the mouse in, given where its window is.
 *
 * SMALL WINDOWS DEGRADE TO THE WHOLE WINDOW rather than to nonsense. The floor every kind shares is
 * 140x90 (OVERLAY_MIN_SIZE), so a window can legitimately be shorter than the strip plus a grip
 * worth watching; clamping each rectangle to the window is what keeps a zone from claiming pixels
 * the window does not own, and the two then simply overlap, which the hit test does not mind (it
 * asks whether ANY rectangle contains the point).
 *
 * `zoom` IS THE WINDOW'S OWN PAGE ZOOM, and it is a parameter because the two constants above are
 * CSS pixels while a window rectangle is DIP. Those are the same number at zoom 1 — which every
 * overlay is, in a packaged app — but Chromium stores zoom PER HOST and the dev server serves every
 * page from one host, so a main-window `setZoomFactor` (the app's text-size control) has been
 * MEASURED reaching an accessory window before (JOS-154, the cursor ring). One multiply here costs
 * nothing and makes the strip right in both worlds instead of right in one and silently short in
 * the other. Widths and positions are the WINDOW's and are never scaled.
 */
export function overlayHotZones(kind: OverlayKind, bounds: ZoneRect, page: HotZonePage = {}): ZoneRect[] {
  const { zoom = 1, textScale = 1, scrolls = false } = page
  const style = hotZoneStyle(kind)
  if (style === 'none') return []
  if (style === 'window') return [{ ...bounds }]
  const scale = zoom > 0 ? zoom : 1
  if (style === 'close') {
    const ts = textScale > 0 ? textScale : 1
    const css = BANNER_CLOSE_EDGE_PX + BANNER_CLOSE_SCALED_PX * ts + BANNER_CLOSE_SLACK_PX
    const w = Math.min(Math.round(css * scale), bounds.width)
    return [{ x: bounds.x + bounds.width - w, y: bounds.y, width: w, height: bounds.height }]
  }
  if (style === 'tail') {
    const tailW = Math.min(Math.round(TAIL_BAND_PX * scale), bounds.width)
    return [{ x: bounds.x + bounds.width - tailW, y: bounds.y, width: tailW, height: bounds.height }]
  }
  const stripH = Math.min(Math.round(CHROME_STRIP_PX * scale), bounds.height)
  const zones: ZoneRect[] = [{ x: bounds.x, y: bounds.y, width: bounds.width, height: stripH }]
  if (!scrolls) return zones
  const gripW = Math.min(Math.round(GRIP_BAND_PX * scale), bounds.width)
  const gripH = bounds.height - stripH
  if (gripH > 0) {
    zones.push({
      x: bounds.x + bounds.width - gripW,
      y: bounds.y + stripH,
      width: gripW,
      height: gripH
    })
  }
  return zones
}

/**
 * The part of those rectangles the LOCK is drawn in: what a locked overlay takes the mouse in by itself on Linux under X11
 * (overlayInputShape.ts). Cut out of the first of them, so it never takes a click a hover would not. Null for a kind
 * with no lock to reach.
 */
export function overlayLockZone(kind: OverlayKind, bounds: ZoneRect, page: HotZonePage = {}): ZoneRect | null {
  const style = hotZoneStyle(kind)
  if (style === 'none' || style === 'close') return null
  const within = overlayHotZones(kind, bounds, page)[0]
  const scale = page.zoom !== undefined && page.zoom > 0 ? page.zoom : 1
  const box = overlayLockBox(kind)
  const right = within.x + within.width - Math.round(box.right * scale)
  const left = Math.max(within.x, right - Math.round(box.width * scale))
  const top = within.y + Math.round(box.top * scale)
  const bottom = Math.min(within.y + within.height, top + Math.round(box.height * scale))
  return right > left && bottom > top ? { x: left, y: top, width: right - left, height: bottom - top } : null
}

/**
 * What a LOCKED overlay takes the mouse in by itself on Linux under X11: its lock, or for the alert banner the column of its
 * move button and ×, which is all a hover would give it.
 */
export function overlayOwnZone(kind: OverlayKind, bounds: ZoneRect, page: HotZonePage = {}): ZoneRect | null {
  return hotZoneStyle(kind) === 'close' ? overlayHotZones(kind, bounds, page)[0] : overlayLockZone(kind, bounds, page)
}

/** `rect` without `hole`: up to four rectangles, the full rows above and below it and what is left beside it. */
export function without(rect: ZoneRect, hole: ZoneRect): ZoneRect[] {
  const [right, bottom] = [rect.x + rect.width, rect.y + rect.height]
  const left = Math.max(rect.x, hole.x)
  const top = Math.max(rect.y, hole.y)
  const holeRight = Math.min(right, hole.x + hole.width)
  const holeBottom = Math.min(bottom, hole.y + hole.height)
  if (holeRight <= left || holeBottom <= top) return [rect]
  return [
    { x: rect.x, y: rect.y, width: rect.width, height: top - rect.y },
    { x: rect.x, y: holeBottom, width: rect.width, height: bottom - holeBottom },
    { x: rect.x, y: top, width: left - rect.x, height: holeBottom - top },
    { x: holeRight, y: top, width: right - holeRight, height: holeBottom - top }
  ].filter((r) => r.width > 0 && r.height > 0)
}

/**
 * The hot zones of an overlay whose lock takes the mouse by itself (Linux under X11): without the lock, so a pointer that
 * the X server still sees there after it left never opens the window. The stat line is a lock and nothing beside it, and the
 * alert banner its two buttons.
 */
export function overlayHotZonesBesideLock(kind: OverlayKind, bounds: ZoneRect, page: HotZonePage = {}): ZoneRect[] {
  const lock = overlayLockZone(kind, bounds, page)
  const style = hotZoneStyle(kind)
  if (style === 'tail' || style === 'close') return []
  const zones = overlayHotZones(kind, bounds, page)
  return lock === null ? zones : zones.flatMap((z) => without(z, lock))
}

/**
 * Is this overlay one the hit test should be running for RIGHT NOW? PURE, so "no zones and
 * therefore no sampler" is a property a unit test holds rather than a claim about a call graph.
 *
 * Every term is a state in which a hover would be wrong rather than merely wasted:
 *
 *   - `open`/`alive` — a window that is not there has no pixels to hover.
 *   - `locked` — an INTERACTIVE overlay owns the mouse outright and its renderer gets every real
 *     event the window manager delivers. There is nothing for main to hand it.
 *   - `visible` — a hidden window (an opaque strip with nothing queued): not on screen, not hoverable.
 *   - `parked` — on screen at opacity 0 (JOS-427). This is the one that would be a BUG rather than
 *     an inefficiency: capture handed to an invisible rectangle is a click-eater over whatever the
 *     user just alt-tabbed to, which is exactly the hard gate `setOverlayIgnoreMouse` already keeps.
 *
 * ==================== WHAT IS NOT A TERM, AND WAS FOR ONE RELEASE ====================
 * WHICH APPLICATION HOLDS THE FOREGROUND. `eqFocused` shipped here as a fifth term with JOS-370 and
 * the owner overturned it the day after (ruling, 2026-08-24): presence PREFERENCES are what mean
 * "hide when EQ is not open or not in the foreground"; EQ should not impact hover state otherwise.
 * The defect it caused is small and exact — a meter pinned over a browser stopped revealing its own
 * pin, because main published no rectangle for it, where the WH_MOUSE_LL hook this replaced had
 * forwarded moves from every app on the machine.
 *
 * THE COUPLING THAT REMAINS IS THE HONEST ONE, and it is why nothing has to be re-derived here: an
 * overlay the auto-hide preferences hid is PARKED (`presenceEffects.ts onPresence`, JOS-427's
 * opacity flip), and a parked overlay already publishes nothing by the term above. So a player who
 * asked for "take them off when I leave the game" still pays no hit test the moment they alt-tab,
 * and a player who did not ask for it keeps a pin they can reach. This predicate never reads a
 * preference and never reads presence; it reads what the window IS.
 */
export function overlayWantsHoverZones(o: {
  locked: boolean
  alive: boolean
  visible: boolean
  parked: boolean
}): boolean {
  return o.locked && o.alive && o.visible && !o.parked
}
