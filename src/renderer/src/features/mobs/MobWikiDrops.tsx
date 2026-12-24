// MobWikiDrops — the wiki drop database's numbers on the mob page, NEXT TO the page's own per-kill
// figures (owner, 2026-11-29: "sure we can consume that data, just as long as we don't lose value";
// requirements/drop-db-submit.md). The player's own "seen by you · N% per kill" stays the headline;
// the wiki's figure follows it, small and grey, "wiki 12%", its hover saying what it is: a share of
// reported loot, never a chance per kill (shared/wikiDrops.ts). Main reads, caches and folds the
// figures; this file only renders them. Laid out as the Loot item page lays its wiki figures (owner
// Q41, 2026-12-22): at most three zones then "+N more", and the items no other section lists folded
// into one line, "Also reported to the wiki: N items".
//
// Asked only while the player's switch is on (Preferences > Loot to the wiki; off by default). Off,
// the page says so in one line with a "Show them" link that turns the switch on: the player's click.
// Off or unreachable, main answers from the wiki's data pack instead (2026-12-22, shared/observedDrops.ts): the same
// figures as of the pack's build, dated in the caption and each row's tooltip; no request. On without a
// usable wiki key (2026-12-23) is the same, and the caption says why with a link to the Wiki key section.

import { type JSX, useEffect, useMemo, useState } from 'react'
import { Box, Collapse, Divider, Typography } from '@mui/material'
import { wikiOnlyShares, wikiPackDate, type WikiDropShares, type WikiDropsReply, type WikiShare } from '@shared/wikiDrops'
import { WIKI_KEY_SECTION, type WikiReadMiss } from '@shared/wikiKey'
import { zonePlaceNames } from '@shared/zones'
import { ShowAllButton } from '../../components/ShowAllButton'
import { FoldToggle } from '../../lib/FoldToggle'
import { MoreNames } from '../../lib/MoreNames'
import { usePrefsLink } from '../../lib/prefsLink'
import { SpellScrollsFold, useScrollSplit } from '../../lib/SpellScrollsFold'
import { Tooltip } from '../../lib/Tooltip'
import { ROWS_SHOWN } from '../loot/itemPage/ItemDroppers'
import { ZONES_SHOWN } from '../loot/itemPage/parts'
import { DropRow, type OpenItem } from './MobDropRow'

/** The figures as the drop rows look them up: by counting key, with the zones they counted. */
export interface WikiView {
  shares: WikiDropShares
  byKey: Map<string, WikiShare>
  /** Set when the figures are the data pack's copy: the pack's build time (ISO). */
  asOf?: string
}

export interface WikiDropsState {
  /** null until main has answered whether the switch is on. */
  on: boolean | null
  reply: WikiDropsReply | null
  view: WikiView | null
  turnOn: () => void
}

/**
 * The switch, then (once the page's lookup has settled) one read for this mob's name and its wiki page title. Main
 * asks the wiki only while the switch is on, caching each answer for a day, so reopening the page asks nothing; off,
 * it answers from the data pack's copy.
 */
export function useWikiDrops(mob: string, page: string | undefined, zone: string | undefined, ready: boolean): WikiDropsState {
  const [on, setOn] = useState<boolean | null>(null)
  const [reply, setReply] = useState<WikiDropsReply | null>(null)
  useEffect(() => {
    let alive = true
    void window.eq
      .wikiDropsOn()
      .then((v) => {
        if (alive) setOn(v)
      })
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [])
  useEffect(() => {
    setReply(null)
    if (on === null || !ready) return
    let alive = true
    void window.eq
      .wikiDropsRead(page !== undefined && page !== mob ? [mob, page] : [mob], zone)
      .then((r) => {
        if (alive) setReply(r)
      })
      .catch(() => {
        if (alive) setReply({ state: 'unavailable' })
      })
    return () => {
      alive = false
    }
  }, [mob, page, zone, on, ready])
  const turnOn = (): void => {
    void window.eq.setWikiDropsOn(true).then(setOn).catch(() => undefined)
  }
  return { on, reply, view: viewOf(reply), turnOn }
}

/** The live answer when there is one, else the data pack's copy (dated), else nothing. */
function viewOf(reply: WikiDropsReply | null): WikiView | null {
  const byKey = (s: WikiDropShares): Map<string, WikiShare> => new Map(s.items.map((x) => [x.key, x] as const))
  if (reply?.state === 'ok') return { shares: reply.shares, byKey: byKey(reply.shares) }
  if (reply?.pack !== undefined) return { shares: reply.pack.shares, byKey: byKey(reply.pack.shares), asOf: reply.pack.builtAt }
  return null
}

const quiet = { color: 'text.disabled', display: 'block', mb: 0.5 } as const

/** Where the counted reports came from: each place once, three of them, " +N more" with every one on hover. */
function ZonesText({ shares }: { shares: WikiDropShares }): JSX.Element {
  const places = useMemo(() => zonePlaceNames(shares.zones), [shares.zones])
  const shown = places.slice(0, ZONES_SHOWN)
  const other = shares.otherZones
  return (
    <>
      {shown.length > 0 && ` in ${shown.join(', ')}`}
      <MoreNames names={places} shown={shown.length} testId="mob-wiki-drops-zones-more" />
      {other > 0 && ` (+${String(other)} other zone${other === 1 ? '' : 's'})`}
    </>
  )
}

/** The data pack's total, dated: what the page shows while the live read is off or unreachable. */
function packTotal(view: WikiView): string {
  return `Wiki drop database, its copy in the data pack of ${wikiPackDate(view.asOf ?? '')}: ${view.shares.total.toLocaleString('en-US')} reported drops`
}

const PACK_TIP = "Loot every player sent to the wiki, counted per drop, as the wiki's data pack carried it (it ships with the app; no request): a share of reported loot, not a chance per kill"

/** The pack's line, when the pack has this mob. */
function PackLine({ view }: { view: WikiView | null }): JSX.Element | null {
  if (view?.asOf === undefined || view.shares.total === 0) return null
  return (
    <Typography variant="caption" sx={{ ...quiet, color: 'text.secondary', mb: 0 }} data-testid="mob-wiki-drops-pack">
      <Tooltip title={PACK_TIP}>
        <span>{packTotal(view)}</span>
      </Tooltip>
      <ZonesText shares={view.shares} />
    </Typography>
  )
}

/** A dotted link inside a caption that acts instead of navigating. */
function InlineAction({ onClick, children }: { onClick: () => void; children: string }): JSX.Element {
  return (
    <Box
      component="span"
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') onClick()
      }}
      sx={{ color: 'primary.main', cursor: 'pointer', textDecoration: 'underline dotted' }}
    >
      {children}
    </Box>
  )
}

/** On, but nothing live came: no key, a refused one, or the wiki out of reach. */
function WikiDropsMissed({ why, view }: { why: WikiReadMiss | undefined; view: WikiView | null }): JSX.Element {
  const openPrefs = usePrefsLink()
  const forKey = why === 'noKey' || why === 'keyRejected'
  const words = {
    noKey: 'The wiki asks for a key (free, from the wiki) before it gives live drop numbers.',
    keyRejected: 'The wiki refused your wiki key, so it was not asked for live drop numbers.',
    offline: "The wiki's drop database could not be reached."
  }[why ?? 'offline']
  return (
    <>
      <Typography variant="caption" sx={{ ...quiet, mb: 0 }} data-testid="mob-wiki-drops-missed" data-why={why ?? 'offline'}>
        {words}
        {forKey && openPrefs !== null && (
          <>
            {' '}
            <InlineAction onClick={() => openPrefs(WIKI_KEY_SECTION)}>{why === 'noKey' ? 'Add wiki key' : 'Replace wiki key'}</InlineAction>
          </>
        )}
      </Typography>
      <PackLine view={view} />
    </>
  )
}

/** Off, with the link that turns the switch on (the pack's figures above it when it has this mob). */
function WikiDropsOff({ turnOn, view }: { turnOn: () => void; view: WikiView | null }): JSX.Element {
  const pack = view?.asOf !== undefined
  return (
    <>
      <PackLine view={view} />
      <Typography variant="caption" sx={quiet} data-testid="mob-wiki-drops-off">
        {pack ? 'Live numbers are off.' : 'Wiki drop numbers are off.'}{' '}
        <Tooltip title="Ask the wiki about each mob you open; needs a free wiki key.">
          <span>
            <InlineAction onClick={turnOn}>{pack ? 'Show live numbers' : 'Show them'}</InlineAction>
          </span>
        </Tooltip>
      </Typography>
    </>
  )
}

/** One line under the Drops heading: off with its link, asking, unreachable, nothing yet, or the total. */
export function WikiDropsCaption({ state }: { state: WikiDropsState }): JSX.Element | null {
  const { on, reply, view } = state
  if (on === null) return null
  if (!on) return <WikiDropsOff turnOn={state.turnOn} view={view} />
  if (reply === null) return <Typography variant="caption" sx={quiet}>Asking the wiki&apos;s drop database…</Typography>
  if (reply.state === 'unavailable') return <WikiDropsMissed why={reply.why} view={view} />
  if (view === null || view.shares.total === 0) {
    return <Typography variant="caption" sx={quiet}>The wiki&apos;s drop database has no loot reported off this mob yet.</Typography>
  }
  return (
    <Typography variant="caption" sx={{ ...quiet, color: 'text.secondary' }} data-testid="mob-wiki-drops-total">
      <Tooltip title="Loot every player sent to the wiki, counted per drop: a share of reported loot, not a chance per kill">
        <span>Wiki drop database: {view.shares.total.toLocaleString('en-US')} reported drops</span>
      </Tooltip>
      <ZonesText shares={view.shares} />
    </Typography>
  )
}

/** Items the wiki's database has for this mob that neither its page nor your history lists: one folded line, "Also
 *  reported to the wiki: N items" (owner Q41, 2026-12-22, as the item page folds its mobs); open, eight then "Show all
 *  N", and the spell scrolls in one row by the level your classes learn them, as the Drops table's do (owner Q30,
 *  2026-12-22: "Go with your recommendations for as many as you can"). */
export function WikiOnlySection({
  view,
  listed,
  onOpenItem
}: {
  view: WikiView | null
  /** counting keys the page's table and your history already show */
  listed: ReadonlySet<string>
  onOpenItem: OpenItem
}): JSX.Element | null {
  // Main sends every item, most reported first; the ones the sections above show are skipped here.
  const unlisted = useMemo(() => (view === null ? [] : wikiOnlyShares(view.shares, listed)), [view, listed])
  const scrolls = useScrollSplit(unlisted, (s) => s.item)
  const [open, setOpen] = useState(false)
  const [all, setAll] = useState(false)
  if (view === null || unlisted.length === 0) return null
  const row = (s: WikiShare): JSX.Element => <DropRow key={s.key} item={s.item} wiki={s} wikiZones={view.shares.zones} onOpenItem={onOpenItem} />
  const n = unlisted.length
  const rest = scrolls.rest
  return (
    <>
      <Divider sx={{ my: 1.5 }} />
      <Box sx={{ mb: 2 }} data-testid="mob-wiki-only">
        <FoldToggle
          label={`Also reported to the wiki: ${String(n)} ${n === 1 ? 'item' : 'items'}`}
          title="Items players sent to the wiki's drop database off this mob that its wiki page and your loot do not list"
          open={open}
          onToggle={() => { setOpen(!open) }}
          testId="mob-wiki-also-open"
        />
        <Collapse in={open} unmountOnExit>
          <Box sx={{ pt: 0.5 }}>
            {(all ? rest : rest.slice(0, ROWS_SHOWN)).map(row)}
            <ShowAllButton all={all} total={rest.length} cap={ROWS_SHOWN} noun="items" less="Show fewer" testId="mob-wiki-only-all" onToggle={() => { setAll(!all) }} />
            <SpellScrollsFold split={scrolls} testId="mob-wiki-only-scrolls" rowKey={(s) => s.key} renderRow={row} />
          </Box>
        </Collapse>
      </Box>
    </>
  )
}
