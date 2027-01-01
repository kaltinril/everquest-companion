// xpTotalRow — the XP overlay's rows that carry a TOTAL: motes, fragments, Potency and coin (LeBigNasty, fork issue
// #63, who could not find the count that stood small and dim at the right of each row). The rate stays where every row
// has its rate, and the total is a column at the right edge under one heading. Rows with no total (XP, AA, what is next)
// are drawn above the heading, never under it.
//
// THE SWITCH, Both | Hourly | Total (owner, 2027-01-01, after LeBigNasty made the ask clearer: "make it into a chip /
// button at the top with [both | hourly | total] default to both"; it replaces the ruling of 2026-12-30 for the column
// alone). Hourly drops the totals and their heading. Total drops the rate and its unit, and the total takes the rate's
// size and colour. It changes these rows only. Drawn while unlocked; the choice holds while locked.
//
// WHAT GIVES WAY WHEN THE ROW IS SHORT OF ROOM, in this order, by the layout alone:
//   1. the unit ("drops/hr"), whole: it wraps to a second line that is not drawn, so it is never cut mid-word;
//   2. the name, down to LABEL_MIN with an ellipsis;
//   3. then the figures take a line of their own under the whole name;
//   4. then the total takes a line of its own under the rate, still at the right.
// A figure the switch has on is never cut and never goes.

import type { CSSProperties, JSX } from 'react'
import { XP_FIGURES, type XpFigures } from '@shared/xpOverlay'
import { Segment, SegmentGroup, ToolsRow, type SegmentAccent } from './OverlaySegments'
import type { XpOverlayRow } from './xpRows'

/** The name column's usual width, as in every other row, and the least a name is cut to before the figures move under it. */
const LABEL_COL = 54
const LABEL_MIN = 44

export const XP_LABEL: CSSProperties = { fontSize: 9, letterSpacing: 0.4, textTransform: 'uppercase', color: 'rgba(255,255,255,0.45)' }
const NUMERIC: CSSProperties = { fontWeight: 700, fontVariantNumeric: 'tabular-nums' }
const RATE_PX = 15
const TOTAL_PX = 13
const LINE = 1.35
/** Between the rate and the total. */
const FIGURE_GAP = 8

/** How wide a figure is in `ch` (a digit): a point or a comma is about half of one. */
const widthCh = (figure: string): number => figure.length - (figure.match(/[.,\s]/g)?.length ?? 0) / 2

const FIGURES_WORDS: Record<XpFigures, { label: string; aria: string }> = {
  both: { label: 'Both', aria: 'Motes and coin: show per hour and total' },
  hourly: { label: 'Hourly', aria: 'Motes and coin: show per hour only' },
  total: { label: 'Total', aria: 'Motes and coin: show the total only' }
}

/** The switch, in the row under the title bar. */
export function XpFiguresSwitch({ figures, onPick, accent, noDrag }: { figures: XpFigures; onPick: (next: XpFigures) => void; accent: SegmentAccent; noDrag: CSSProperties }): JSX.Element {
  return (
    <ToolsRow noDrag={noDrag} testId="xp-tools">
      <SegmentGroup testId="xp-figures" label="Motes and coin figures">
        {XP_FIGURES.map((f, i) => (
          <Segment key={f} on={f === figures} testid={`xp-figures-${f}`} aria={FIGURES_WORDS[f].aria} accent={accent} divided={i > 0} onClick={() => { onPick(f) }}>
            {FIGURES_WORDS[f].label}
          </Segment>
        ))}
      </SegmentGroup>
    </ToolsRow>
  )
}

/** The column's heading, once, over the first row that has a total. */
export function XpTotalHeading(): JSX.Element {
  return (
    <div data-testid="xp-total-heading" style={{ ...XP_LABEL, color: 'rgba(255,255,255,0.7)', textAlign: 'right', padding: '3px 2px 0' }}>
      Total
    </div>
  )
}

/** The rate, and its unit when there is room for the whole of it. */
function Rate({ row, accent }: { row: XpOverlayRow; accent: string }): JSX.Element {
  return (
    <span style={{ flex: `1 0 ${String(widthCh(row.value))}ch`, minWidth: 0, display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 5, rowGap: 4, maxHeight: `${String(LINE)}em`, overflow: 'hidden' }}>
      <span data-testid="xp-value" style={{ color: accent }}>{row.value}</span>
      <span style={{ fontSize: 9, fontWeight: 400, lineHeight: 1, color: 'rgba(255,255,255,0.5)', whiteSpace: 'nowrap' }}>{row.unit}</span>
    </span>
  )
}

/** The least room the figures need on one line, in the rate's own digits. */
function figuresWidth(row: XpOverlayRow, figures: XpFigures): string {
  const rate = widthCh(row.value)
  const total = widthCh(row.total ?? '')
  if (figures === 'hourly') return `${String(rate)}ch`
  if (figures === 'total') return `${String(total)}ch`
  return `calc(${String(rate + (total * TOTAL_PX) / RATE_PX)}ch + ${String(FIGURE_GAP)}px)`
}

export function XpTotalRow({ row, figures, accent }: { row: XpOverlayRow; figures: XpFigures; accent: string }): JSX.Element {
  // Alone, the total is the row's main figure and looks like one.
  const totalLook: CSSProperties = figures === 'total' ? { color: accent } : { fontSize: TOTAL_PX, color: 'rgba(255,255,255,0.92)' }
  return (
    <div data-testid={`xp-row-${row.id}`} data-row={row.row} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', columnGap: 5, padding: '2px 2px' }}>
      <span style={{ ...XP_LABEL, flex: `1000 1 ${String(LABEL_MIN)}px`, minWidth: LABEL_MIN, maxWidth: 'max-content', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        {row.label}
        <span style={{ display: 'block', width: LABEL_COL, height: 0 }} />
      </span>
      <span style={{ ...NUMERIC, fontSize: RATE_PX, lineHeight: LINE, flex: `1 1 ${figuresWidth(row, figures)}`, minWidth: 0, display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', columnGap: FIGURE_GAP }}>
        {figures !== 'total' && <Rate row={row} accent={accent} />}
        {figures !== 'hourly' && <span data-testid="xp-total" style={{ marginLeft: 'auto', textAlign: 'right', ...totalLook }}>{row.total}</span>}
      </span>
      {row.detail !== '' && <span style={{ flexBasis: '100%', fontSize: 9.5, color: 'rgba(255,255,255,0.55)' }}>{row.detail}</span>}
    </div>
  )
}
