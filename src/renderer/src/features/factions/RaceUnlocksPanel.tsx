// factions/RaceUnlocksPanel.tsx — RACE OPENING, as the server itself defines it: each
// `Race Unlock - <Race>` achievement's requirement rows read `Get maximum faction with <X>`, so
// a race unlock IS a faction checklist and it lives on the Factions tab (the achievements dump
// supplies the checklist, shared/outputs/achievements.ts raceUnlockClaims; the standings rows
// supply how far each faction has to go).
//
// THE HEADER CARD AT THE TOP (owner, 2026-12-07, the remake: "obviously there"): "Race unlocks: N open · M to earn".
// The races still to earn are cards, closest first (points left over their required factions, factionBestWays.ts
// `raceCards`), each faction a progress bar with its points to go; a click on a card shows each missing faction's
// best way (the opened row's Best ways ranking) with a Plan link into the Faction Planner. The open races collapse
// into one compact checked row. A race the log completed after the dump is open (the dump's C OR the log's line:
// useFactionRows, shared/achievementLog.ts). Renders nothing without an achievements dump: the data line above
// names the command.

import { type JSX, useMemo, useState } from 'react'
import { Box, Button, LinearProgress, Link, Paper, Stack, Typography } from '@mui/material'
import type { RaceUnlockClaim } from '@shared/outputs/achievements'
import type { PlannerTarget } from '@shared/factionPlanner'
import type { FactionWay } from '@shared/factionWays'
import { useRawPref } from '../combat/useCombatPrefs'
import { bestWay, raceCards, type RaceCard, type RaceNeed } from './factionBestWays'
import type { FactionRowVm } from './useFactionRows'

/** Where hiding the cards is remembered (a promise to every install: never rename). */
export const RACE_CARDS_KEY = 'eq.factions.raceCards'

interface CardLinks {
  /** reveal a required faction's row in the table below */
  onFind?: (name: string) => void
  waysById: ReadonlyMap<number, readonly FactionWay[]>
  onPlan?: (t: PlannerTarget) => void
}

/** One required faction: its name (a click finds its row), the standing and points to go, and the bar. */
function NeedBar({ need, onFind }: { need: RaceNeed; onFind?: (name: string) => void }): JSX.Element {
  const right = need.done ? 'done' : need.row === undefined ? 'not in your faction export' : `${String(need.row.standing)} · ${need.row.toMax.toLocaleString('en-US')} to go`
  return (
    <Box sx={{ mb: 0.75 }} data-testid="factions-race-need">
      <Stack direction="row" spacing={0.75} sx={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
        <Link
          component="button"
          variant="caption"
          underline="hover"
          color={need.done ? 'success.main' : 'inherit'}
          onClick={(e) => {
            e.stopPropagation()
            onFind?.(need.name)
          }}
          sx={{ textAlign: 'left' }}
        >
          {need.done ? '✓ ' : ''}
          {need.name}
        </Link>
        <Typography variant="caption" sx={{ color: need.done ? 'success.main' : 'text.secondary', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
          {right}
        </Typography>
      </Stack>
      <LinearProgress
        variant="determinate"
        value={need.done ? 100 : (need.row?.pct ?? 0)}
        color={need.done ? 'success' : 'primary'}
        sx={{ height: 5, borderRadius: 1, mt: 0.25 }}
      />
    </Box>
  )
}

/** The opened card's lines: each missing faction's best way and its Plan link. */
function BestLines({ card, links }: { card: RaceCard; links: CardLinks }): JSX.Element {
  return (
    <Box sx={{ borderTop: 1, borderColor: 'divider', mt: 0.5, pt: 0.75 }} data-testid="factions-race-best">
      {card.needs
        .filter((n) => !n.done)
        .map((n) => {
          const best = n.row === undefined ? null : bestWay(links.waysById.get(n.row.id) ?? [])
          return (
            <Stack key={n.name} direction="row" spacing={1} sx={{ justifyContent: 'space-between', alignItems: 'baseline', py: 0.25 }}>
              <Typography variant="caption" sx={{ minWidth: 0 }}>
                <b>{n.name}:</b>{' '}
                <Box component="span" sx={{ color: 'text.secondary' }}>
                  {best === null ? 'no known way with these filters' : `${best.way.name}, ${best.cost}`}
                </Box>
              </Typography>
              {best !== null && links.onPlan !== undefined && (
                <Link
                  component="button"
                  variant="caption"
                  underline="hover"
                  data-testid="factions-race-plan"
                  onClick={(e) => {
                    e.stopPropagation()
                    links.onPlan?.({ faction: n.name, kind: best.way.kind, name: best.way.name, page: best.way.page })
                  }}
                  sx={{ fontWeight: 600, whiteSpace: 'nowrap' }}
                >
                  Plan →
                </Link>
              )}
            </Stack>
          )
        })}
    </Box>
  )
}

/** One race to earn: its name and points left, how many factions it still needs, a bar per faction. */
function RaceCardBox({ card, first, links }: { card: RaceCard; first: boolean; links: CardLinks }): JSX.Element {
  const [open, setOpen] = useState(false)
  const toggle = (): void => setOpen((v) => !v)
  return (
    <Paper
      variant="outlined"
      role="button"
      tabIndex={0}
      aria-expanded={open}
      data-testid="factions-race-card"
      data-race={card.race}
      onClick={toggle}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          toggle()
        }
      }}
      sx={{ p: 1.25, cursor: 'pointer', borderColor: open ? 'primary.main' : 'divider', '&:hover': { borderColor: 'primary.main' } }}
    >
      <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
        <Typography variant="subtitle2">{card.race}</Typography>
        <Typography variant="caption" sx={{ color: 'warning.main', fontVariantNumeric: 'tabular-nums' }}>
          {card.unknown ? 'points left unknown' : `${card.pointsLeft.toLocaleString('en-US')} pts left`}
        </Typography>
      </Stack>
      <Typography variant="caption" component="div" sx={{ color: 'text.secondary', mb: 0.75 }}>
        needs {card.missing} of {card.needs.length} factions{first ? ' · closest' : ''}
      </Typography>
      {card.needs.map((n) => (
        <NeedBar key={n.name} need={n} onFind={links.onFind} />
      ))}
      {open && <BestLines card={card} links={links} />}
    </Paper>
  )
}

/** The open races as one compact checked row. */
function OpenRow({ open }: { open: readonly string[] }): JSX.Element | null {
  if (open.length === 0) return null
  return (
    <Typography variant="caption" component="div" sx={{ color: 'text.secondary', mt: 1 }} data-testid="factions-races-open">
      <Box component="b" sx={{ color: 'text.primary', mr: 1 }}>
        Open ({open.length})
      </Box>
      {open.map((r) => (
        <Box key={r} component="span" sx={{ color: 'success.main', mr: 1.25, whiteSpace: 'nowrap' }}>
          ✓ {r}
        </Box>
      ))}
    </Typography>
  )
}

/** The panel. `races` undefined ⇒ no achievements dump on record ⇒ nothing at all. */
export default function RaceUnlocksPanel({
  races,
  rows,
  ...links
}: {
  races?: RaceUnlockClaim[]
  rows: readonly FactionRowVm[]
} & CardLinks): JSX.Element | null {
  const cards = useMemo(() => (races === undefined ? null : raceCards(races, rows)), [races, rows])
  const [rawHide, setRawHide] = useRawPref(RACE_CARDS_KEY)
  const shown = rawHide !== 'off'
  if (cards === null || (cards.open.length === 0 && cards.toEarn.length === 0)) return null
  return (
    <Paper variant="outlined" sx={{ px: 1.5, py: 1, mb: 1 }} data-testid="factions-races">
      <Stack direction="row" spacing={1.5} useFlexGap sx={{ alignItems: 'baseline', flexWrap: 'wrap', mb: shown ? 1 : 0 }}>
        <Typography variant="h6" component="h2" sx={{ fontSize: 17, fontWeight: 700 }}>
          Race unlocks
        </Typography>
        <Typography variant="body2" data-testid="factions-races-summary">
          <Box component="span" sx={{ color: 'success.main' }}>{cards.open.length} open</Box>
          <Box component="span" sx={{ color: 'text.secondary' }}> · </Box>
          <Box component="span" sx={{ color: 'warning.main' }}>{cards.toEarn.length} to earn</Box>
        </Typography>
        <Box sx={{ flexGrow: 1 }} />
        {shown && cards.toEarn.length > 0 && (
          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
            Each race needs every listed faction at max. Closest first; click a card for the best ways.
          </Typography>
        )}
        <Button
          size="small"
          variant="text"
          data-testid="factions-races-toggle"
          aria-expanded={shown}
          onClick={() => setRawHide(shown ? 'off' : null)}
          sx={{ textTransform: 'none', py: 0, minWidth: 0, color: 'text.secondary' }}
        >
          {shown ? 'Hide' : 'Show'}
        </Button>
      </Stack>
      {shown && (
        <>
          <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 1.25, alignItems: 'start' }}>
            {cards.toEarn.map((c, i) => (
              <RaceCardBox key={c.race} card={c} first={i === 0 && !c.unknown} links={links} />
            ))}
          </Box>
          <OpenRow open={cards.open} />
        </>
      )}
    </Paper>
  )
}
