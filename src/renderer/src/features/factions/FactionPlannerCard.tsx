// factions/FactionPlannerCard.tsx — the Faction Planner's card (Malkil's idea, owner-approved 2026-12-07; the mockup's
// "Turn-in planner" / "Kill planner"): the faction picker (every faction the turn-in or kill raises, the clicked one
// first picked), how many (a slider, To max by default, and a To max button), the left box the caller fills (Buy for
// a quest, Kill for a mob) and "After": every faction it moves and where that many leave it, capped at max and
// floored at -2000. The math is shared/factionPlanner.ts; the standings are the Factions tab's live rows.

import { type JSX, type ReactNode, useState } from 'react'
import { Box, Button, MenuItem, Slider, Stack, TextField, Typography } from '@mui/material'
import { plannerAfter, plannerAfterWords, plannerPicks, plannerToMax, type PlanAfter, type PlanSide } from '@shared/factionPlanner'
import { sameFaction } from '@shared/quests/questFactionNames'

const small = { fontSize: 13, color: 'text.secondary' } as const
const BOX = { p: 1.25, border: 1, borderColor: 'divider', borderRadius: 1, bgcolor: 'action.hover', minWidth: 0 } as const
const num = (n: number): string => n.toLocaleString('en-US')
const signed = (n: number): string => (n > 0 ? `+${num(n)}` : num(n))

/** How far the slider runs when no count to max can be said (the standing or the change is unknown). */
const NO_MAX_RANGE = 100

export interface PlannerCardProps {
  /** "Turn-in planner" / "Kill planner" */
  title: string
  /** "turn-in" / "kill": the unit the count and the per-line speak in */
  unit: string
  /** what is planned, for the line ("the Bat Wing turn-in", "killing a Teir'Dal infiltrator") */
  doing: string
  /** every faction it moves (`plannerSides`) */
  sides: readonly PlanSide[]
  /** the faction picked first: the one whose Ways line was clicked */
  faction: string
  /** the left box for `count` (Buy or Kill) */
  left: (count: number) => ReactNode
  /** a note under the card: where the change per turn-in comes from */
  note?: string
}

function AfterLine({ a }: { a: PlanAfter }): JSX.Element {
  const color = a.state === 'max' ? 'success.main' : a.up ? 'text.primary' : 'error.main'
  return (
    <Stack direction="row" spacing={1} sx={{ justifyContent: 'space-between', fontSize: 14 }} data-testid="planner-after-line" data-faction={a.faction}>
      <span>
        {a.faction}
        {a.each !== undefined && (
          <Box component="span" sx={{ ...small, ml: 0.75 }}>
            {signed(a.each)} each
          </Box>
        )}
      </span>
      <Box component="span" sx={{ color, fontWeight: 600, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }} title={a.from === undefined ? undefined : `now ${num(a.from)}`}>
        {plannerAfterWords(a)}
      </Box>
    </Stack>
  )
}

/** "Raise Keepers of the Art (-60 → max) by the Bat Wing turn-in: +5 a turn-in" */
function planLine(side: PlanSide | undefined, doing: string, unit: string): string {
  if (side === undefined) return `Nothing it raises can be planned: the page states no raise.`
  const from = side.row === undefined ? 'not in your export' : `${num(side.row.standing)} → max`
  const per = side.each === undefined ? 'the page states no amount' : `${signed(side.each)} a ${unit}`
  return `Raise ${side.faction} (${from}) by ${doing}: ${per}`
}

/** The picker over the factions it raises; one faction reads as text. */
function FactionPick({ picks, value, onPick }: { picks: readonly PlanSide[]; value: string; onPick: (f: string) => void }): JSX.Element | null {
  if (picks.length <= 1) return null
  return (
    <TextField
      select
      size="small"
      label="Faction"
      value={value}
      onChange={(e) => onPick(e.target.value)}
      slotProps={{ htmlInput: { 'data-testid': 'planner-faction' } }}
      sx={{ minWidth: 260, mt: 1.5 }}
    >
      {picks.map((s) => (
        <MenuItem key={s.faction} value={s.faction}>
          {s.faction}
        </MenuItem>
      ))}
    </TextField>
  )
}

export default function FactionPlannerCard(p: PlannerCardProps): JSX.Element {
  const picks = plannerPicks(p.sides)
  const [pick, setPick] = useState(() => picks.find((s) => sameFaction(s.faction, p.faction))?.faction ?? picks[0]?.faction ?? p.faction)
  // null: To max (follows the standing as the log moves it)
  const [count, setCount] = useState<number | null>(null)
  const side = picks.find((s) => s.faction === pick)
  const toMax = plannerToMax(side)
  const n = Math.max(1, count ?? toMax ?? 1)
  const top = Math.max(1, toMax ?? NO_MAX_RANGE, n)
  return (
    <Box data-testid="planner-card" data-faction={pick} sx={{ ...BOX, bgcolor: 'background.paper', p: 2 }}>
      <Typography variant="h6" component="h3" sx={{ fontSize: 17 }}>
        {p.title}
      </Typography>
      <Typography sx={small} data-testid="planner-line">
        {planLine(side, p.doing, p.unit)}
      </Typography>
      <FactionPick
        picks={picks}
        value={pick}
        onPick={(f) => {
          setPick(f)
          setCount(null)
        }}
      />
      <Typography sx={{ ...small, mt: 1.5 }}>How many {p.unit}s</Typography>
      <Slider size="small" min={1} max={top} value={n} onChange={(_e, v: number | number[]) => setCount(typeof v === 'number' ? v : (v[0] ?? 1))} aria-label={`how many ${p.unit}s`} sx={{ maxWidth: 520 }} data-testid="planner-slider" />
      <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
        <Typography sx={{ fontSize: 22, fontWeight: 700, color: 'primary.main', fontVariantNumeric: 'tabular-nums' }} data-testid="planner-count">
          {num(n)}
        </Typography>
        <Button size="small" variant="outlined" disabled={toMax === undefined} onClick={() => setCount(null)} data-testid="planner-tomax">
          To max
        </Button>
        {toMax === undefined && <Typography sx={small}>No count to max: the standing or the change is unknown.</Typography>}
      </Stack>
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0,1fr)', md: 'minmax(0,1fr) minmax(0,1fr)' }, gap: 1.5, mt: 1.5 }}>
        <Box sx={BOX}>{p.left(n)}</Box>
        <Box sx={BOX} data-testid="planner-after">
          <Typography sx={small}>After</Typography>
          {plannerAfter(p.sides, n).map((a) => (
            <AfterLine key={a.faction} a={a} />
          ))}
        </Box>
      </Box>
      {p.note !== undefined && p.note !== '' && (
        <Typography sx={{ ...small, fontSize: 12, mt: 1 }} data-testid="planner-note">
          {p.note}
        </Typography>
      )}
    </Box>
  )
}
