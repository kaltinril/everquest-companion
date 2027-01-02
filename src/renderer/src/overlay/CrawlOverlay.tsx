// CrawlOverlay — the Dungeon Crawl kill tracker over the game (owner, 2026-12-04: "Build out a kill
// tracker for DC (Dungeon Crawls) that shows how many kills out of how many required. Make sure
// that GUARD KILLS count. (Pets of NPCs killed don't count)").
//
// It reads the engine's `crawlKills` module and derives nothing itself: shared/crawlKills.ts says
// how many kills the crawl needs (learned from completed runs) and words the line. The newest run
// stays on screen after it finishes, with the time it took, until the next instance starts. Who made
// the kills, and the NPC pets left out, is a small line under the count: overlays carry no tooltip
// (JOS-358, tests/overlayTooltipPolicy.test.mts), so the hover lives on the main window's line.
// Under it, the zone's rares with this run's ticks (CrawlRaresList.tsx, owner 2026-12-08).
// A run still going shows its clock, and every run the best time of its zone and tier, from the
// finished runs (competitor plan W6, owner 2026-12-22; shared/crawlKills.ts crawlBest). The motes and fragments stand there
// by kind from the start of a run (fork #67): on the face, because a locked overlay takes no click. A finished run also
// says what else it gave (owner, 2026-12-29; shared/crawlGains.ts).
//
// MUI-FREE, plain divs and inline styles, like every file in this bundle.

import { Fragment, type JSX, useMemo } from 'react'
import { CRAWL_KILLS_MODULE, EMPTY_CRAWL_KILLS, asCrawlKillsSnap, type CrawlKillsSnap, type CrawlRun, type CrawlStatus } from '@shared/crawlKills'
import { gainShortLine, potentialLines, type CrawlGains } from '@shared/crawlGains'
import { coinText } from '../features/leveling/rangeStatsRows'
import { useCrawlStatus } from '../lib/useCrawlStatus'
import { OVERLAY_FONT } from '../../../shared/overlayFont'
import { goodBadVar } from '../../../shared/goodBad'
import { BgFooter } from './BgFooter'
import { CrawlRaresList } from './CrawlRaresList'
import { OverlayHeader } from './OverlayHeader'
import { OverlayContent } from './overlayScale'
import { useOverlayChrome } from './useOverlayChrome'
import { useOverlayModule } from './useOverlayModule'

/** A sand gold, none of the other windows' accents. */
const ACCENT = '#e0b25a'
const ACCENT_BG = 'rgba(224,178,90,0.2)'
const DONE = goodBadVar('good', '#7fd18b')
const DIM = 'rgba(255,255,255,0.55)'

function where(s: CrawlStatus): string {
  if (s.took !== null) return `Done in ${s.took}`
  if (s.elapsed !== null) return `In progress ${s.elapsed}`
  return s.inside ? 'In progress' : 'Away from the instance'
}

/** Motes and fragments by kind. A line breaks between two kinds, never inside one. */
function PotentialLines({ gains }: { gains: CrawlGains | undefined }): JSX.Element {
  return (
    <>
      {potentialLines(gains).map((l) => (
        <div key={l.id} data-testid={`crawl-overlay-${l.id}`} style={{ fontSize: 10.5, color: l.kinds.length === 0 ? DIM : '#f2f2f2' }}>
          {l.kinds.length === 0 ? l.total : `${l.total}: `}
          {l.kinds.map((kind, i) => (
            <Fragment key={kind}>
              {i > 0 && ' '}
              <span style={{ whiteSpace: 'nowrap' }}>{i < l.kinds.length - 1 ? `${kind},` : kind}</span>
            </Fragment>
          ))}
        </div>
      ))}
    </>
  )
}

function CrawlBody({ s, run }: { s: CrawlStatus; run: CrawlRun }): JSX.Element {
  const need = s.need.required
  const pct = need ? Math.min(1, s.count / need) : 0
  return (
    <div data-testid="crawl-overlay-run" style={{ padding: '4px 2px' }}>
      <div data-testid="crawl-overlay-count" style={{ fontSize: 18, fontWeight: 600, color: s.done ? DONE : '#f2f2f2' }}>
        {`${String(s.count)} / ${need === null ? '?' : String(need)}`}
        <span style={{ fontSize: 11, fontWeight: 400, color: DIM }}>{need === null ? ' kills (learning)' : ' kills'}</span>
      </div>
      <div style={{ height: 6, borderRadius: 3, background: 'rgba(255,255,255,0.08)', overflow: 'hidden', margin: '4px 0' }}>
        <div style={{ height: '100%', width: `${String(Math.round(pct * 100))}%`, background: s.done ? DONE : ACCENT }} />
      </div>
      <div data-testid="crawl-overlay-zone" style={{ fontSize: 11, color: '#f2f2f2' }}>
        {s.title}
      </div>
      <div data-testid="crawl-overlay-where" style={{ fontSize: 10.5, color: DIM }}>
        {where(s)}
      </div>
      {s.bestLine !== null && (
        <div data-testid="crawl-overlay-best" style={{ fontSize: 10.5, color: s.newBest ? DONE : ACCENT }}>
          {s.bestLine}
        </div>
      )}
      <PotentialLines gains={run.gains} />
      {s.done && run.gains !== undefined && (
        <div data-testid="crawl-overlay-gains" style={{ fontSize: 10.5, color: '#f2f2f2' }}>
          {gainShortLine(run.gains, coinText)}
        </div>
      )}
      {s.lines.map((line) => (
        <div key={line} data-testid="crawl-overlay-breakdown" style={{ fontSize: 10, color: DIM }}>
          {line}
        </div>
      ))}
      <CrawlRaresList run={run} />
    </div>
  )
}

export default function CrawlOverlay(): JSX.Element {
  const raw = useOverlayModule<CrawlKillsSnap>(CRAWL_KILLS_MODULE, EMPTY_CRAWL_KILLS)
  const snap = useMemo(() => asCrawlKillsSnap(raw), [raw])
  const status = useCrawlStatus(snap)
  const { locked, bgAlpha, textScale, hovering, patch, toggleLock, capture, dragRegion, noDrag } = useOverlayChrome()
  const tail = status ? `${String(status.count)} / ${status.need.required === null ? '?' : String(status.need.required)}` : undefined

  return (
    <div
      data-testid="crawl-overlay"
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        fontFamily: OVERLAY_FONT,
        color: '#f2f2f2',
        background: `rgba(14,17,21,${bgAlpha})`,
        border: locked ? '1px solid rgba(255,255,255,0.04)' : `1px solid ${ACCENT}66`,
        borderRadius: 8,
        boxSizing: 'border-box',
        overflow: 'hidden'
      }}
    >
      <OverlayHeader
        tag="DC"
        title="Dungeon Crawl"
        titleColor={ACCENT}
        tail={tail}
        iconAccentBg={ACCENT_BG}
        chrome={{ locked, hovering, dragRegion, noDrag, toggleLock, capture }}
      />
      <OverlayContent textScale={textScale} testId="crawl-overlay-body" locked={locked} capture={capture}>
        {status && snap.live ? (
          <CrawlBody s={status} run={snap.live} />
        ) : (
          <div data-testid="crawl-overlay-empty" style={{ fontSize: 10.5, color: DIM, padding: '8px 2px' }}>
            Enter a Dungeon Crawl to start counting its kills.
          </div>
        )}
      </OverlayContent>
      {!locked && <BgFooter accent={ACCENT} bgAlpha={bgAlpha} textScale={textScale} patch={patch} noDrag={noDrag} />}
    </div>
  )
}
