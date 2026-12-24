// BannerLine — ONE line of the alert banner (JOS-378).
//
// MUI-FREE BY LAW (AGENTS.md: the overlay bundle is plain React + inline styles), and cheaper than
// the celebration card it is a sibling of: a banner is TEXT. No icon, no reward block, no deep
// link. The whole point of the surface is that a player mid-pull can read it without stopping, so
// it is one large, high-contrast sentence on dark glass and nothing else competing for the eye.
//
// THE TEXT IS CENTRED, and the two buttons are balanced against an invisible twin so that
// centring stays true (JOS-380): this line is read at a glance over the game, from wherever the
// eyes already are, so a sentence hugging the left edge of a strip that spans a third of the
// screen reads as misplaced.
//
// THE COLOUR COMES FROM THE ALERT, NOT FROM THIS FILE. `ALERT_BANNER_COLOR_HEX` (shared/
// alertBanner.ts) is the one table, because the alert EDITOR draws the same six swatches and two
// tables of six colours is two answers to one question.
//
// THE COUNTDOWN IS A RENDER (slice 2). An early-warning firing carries `dueAt` — the deadline main
// counted back from — and this line prints the seconds remaining, recomputed on every render. The
// queue used to tick 10×/sec and redraw it; since the efficiency review (2026-12-03) the queue
// wakes only at its deadlines, so a counting line keeps one timeout of its own, set for the moment
// the shown number next changes (`useSecondTurns`). A line with no `dueAt` (nearly all of them)
// prints its text and nothing else and keeps no timer, because there is no deadline to state and
// inventing one would be the invented "remaining" world-model law 1 forbids.
//
// Enter/exit are CSS transitions on transform/opacity — compositor-only, so the animation costs
// the game nothing. Same motion the celebration card uses, deliberately: two notifiers that move
// differently read as two apps.

import { type CSSProperties, type JSX, type ReactNode, useEffect, useState } from 'react'
import { ALERT_BANNER_COLOR_HEX, type AlertBannerPayload } from '@shared/alertBanner'
import { CARD_ENTER_MS, CARD_EXIT_MS } from './cardQueue'

const MUTED = '#a8b0c6'

/** A button's side, and the gap between the two. The mouse reaches exactly this column and nothing
 *  else of the line: main/overlayHotZone.ts `BANNER_CLOSE_SCALED_PX` counts the same numbers. */
const BUTTON_PX = 20
const BUTTON_GAP_PX = 4
/** Both buttons together, and therefore the balance spacer: one number, or the text drifts. */
const BUTTONS_PX = 2 * BUTTON_PX + BUTTON_GAP_PX

/**
 * The enter/exit transition, as a style. `entering` is true for exactly one frame after mount,
 * which is what gives the browser a FROM state to animate out of — set both at once and there is
 * no transition at all, only a jump.
 */
function motionStyle(entering: boolean, exiting: boolean): CSSProperties {
  const hidden = entering || exiting
  return {
    opacity: hidden ? 0 : 1,
    transform: hidden ? 'translateY(-6px)' : 'translateY(0)',
    transition: `opacity ${String(exiting ? CARD_EXIT_MS : CARD_ENTER_MS)}ms ease-out, transform ${String(
      exiting ? CARD_EXIT_MS : CARD_ENTER_MS
    )}ms ease-out`
  }
}

/**
 * The seconds still to run on a warning, or null when this line is not counting anything down.
 *
 * Floored at zero rather than allowed to go negative: a deadline that has passed while the line
 * was pinned under the pointer says "in 0s", which is true, instead of counting upward into a
 * number that means nothing.
 */
function secondsLeft(dueAt: number | undefined, now: number): number | null {
  if (dueAt === undefined) return null
  return Math.max(0, Math.ceil((dueAt - now) / 1000))
}

/**
 * Redraw this line each time its whole-second count changes: `ceil((dueAt - now) / 1000)` drops
 * when `dueAt - now` crosses a multiple of a second, so the timeout is set for that crossing. A
 * timeout that fires a hair early finds the same number and simply sets the next one.
 */
function useSecondTurns(dueAt: number | undefined): void {
  const [turn, setTurn] = useState(0)
  useEffect(() => {
    if (dueAt === undefined) return
    const left = dueAt - Date.now()
    if (left <= 0) return
    const id = setTimeout(() => setTurn((t) => t + 1), left % 1000 || 1000)
    return () => clearTimeout(id)
  }, [dueAt, turn])
}

/**
 * One of the line's two buttons. It lights up under the pointer and says its name to a screen reader
 * only: overlays carry no tooltips (owner, 2026-08-16; tests/overlayTooltipPolicy.test.mts).
 */
function LineButton({
  testId,
  label,
  onClick,
  style,
  children
}: {
  testId: string
  label: string
  onClick: () => void
  style?: CSSProperties
  children: ReactNode
}): JSX.Element {
  const [over, setOver] = useState(false)
  return (
    <button
      type="button"
      data-testid={testId}
      aria-label={label}
      onClick={onClick}
      onMouseEnter={() => setOver(true)}
      onMouseLeave={() => setOver(false)}
      style={{
        flexShrink: 0,
        width: BUTTON_PX,
        height: BUTTON_PX,
        lineHeight: '18px',
        padding: 0,
        borderRadius: 4,
        border: `1px solid rgba(255,255,255,${over ? '0.6' : '0.18'})`,
        background: 'transparent',
        color: over ? '#fff' : MUTED,
        fontSize: 13,
        cursor: 'pointer',
        ...style
      }}
    >
      {children}
    </button>
  )
}

/** The four-arrow move mark, the one the Alerts tab's button wears (MUI's OpenWith). */
const MOVE_ICON = (
  <svg viewBox="0 0 24 24" width={14} height={14} aria-hidden="true" style={{ display: 'block', margin: 'auto' }}>
    <path
      fill="currentColor"
      d="M10 9h4V6h3l-5-5-5 5h3zm-1 1H6V7l-5 5 5 5v-3h3zm14 2-5-5v3h-3v4h3v3zm-9 3h-4v3H7l5 5 5-5h-3z"
    />
  </svg>
)

export function BannerLine({
  payload,
  testId = 'banner-line',
  exiting,
  moving,
  bgAlpha,
  onHover,
  onMove,
  onDismiss
}: {
  payload: AlertBannerPayload
  testId?: string
  exiting: boolean
  /** The banner is being moved: the whole strip is a handle, so the buttons step aside. */
  moving: boolean
  bgAlpha: number
  onHover?: (over: boolean) => void
  onMove?: () => void
  onDismiss?: () => void
}): JSX.Element {
  const [entering, setEntering] = useState(true)
  useEffect(() => {
    const id = requestAnimationFrame(() => setEntering(false))
    return () => cancelAnimationFrame(id)
  }, [])

  useSecondTurns(payload.dueAt)
  const color = ALERT_BANNER_COLOR_HEX[payload.color ?? 'default']
  const left = secondsLeft(payload.dueAt, Date.now())

  return (
    <div
      data-testid={testId}
      data-alert-id={payload.alertId}
      onMouseEnter={() => onHover?.(true)}
      onMouseLeave={() => onHover?.(false)}
      style={{
        display: 'flex',
        alignItems: 'baseline',
        gap: 10,
        marginBottom: 8,
        padding: '10px 16px',
        borderRadius: 8,
        border: `1px solid ${color}55`,
        background: `rgba(15,17,21,${String(bgAlpha)})`,
        boxShadow: '0 6px 18px rgba(0,0,0,0.45)',
        ...motionStyle(entering, exiting)
      }}
    >
      {/* THE BUTTONS' INVISIBLE TWIN. Centred text in a row that ends with 44 px of controls is not
          centred at all — it sits half of them off true — so the right edge's width is spent
          again on the left and the text span lands exactly on the line's midpoint. */}
      <span aria-hidden="true" style={{ flexShrink: 0, width: BUTTONS_PX }} />
      <span
        data-testid="banner-text"
        style={{
          color,
          fontSize: 22,
          fontWeight: 700,
          lineHeight: 1.25,
          minWidth: 0,
          flex: '1 1 auto',
          textAlign: 'center'
        }}
      >
        {payload.text}
        {/* The deadline, said the way the reporter said it ("Celerity fades in 30 s"): part of the
            same sentence rather than a second element, so the line still reads as one thought. */}
        {left !== null && (
          <span data-testid="banner-countdown" style={{ color: MUTED, fontWeight: 500 }}>
            {` in ${String(left)}s`}
          </span>
        )}
      </span>
      {/* EVERY LINE CLOSES (the celebration card's JOS-83 rule, applied) AND EVERY LINE MOVES THE
          BANNER (owner, 2026-12-24): this window is always-on-top over a game, and neither may
          send the player looking through Preferences. They are the only controls on the line. */}
      <span style={{ display: 'flex', flexShrink: 0, gap: BUTTON_GAP_PX, visibility: moving ? 'hidden' : undefined }}>
        <LineButton testId="banner-move" label="Move the alert banner" onClick={() => onMove?.()}>
          {MOVE_ICON}
        </LineButton>
        {/* The one that stands on the text's baseline; its neighbour has no text and lines up with it. */}
        <LineButton testId="banner-close" label="Dismiss this alert" onClick={() => onDismiss?.()} style={{ alignSelf: 'baseline' }}>
          ×
        </LineButton>
      </span>
    </div>
  )
}
