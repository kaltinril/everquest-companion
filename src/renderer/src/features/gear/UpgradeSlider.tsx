// gear/UpgradeSlider.tsx — THE GLOBAL PLUS-STATE SELECTOR: every number in the table, at +N.
//
// AND THE ITEM CARD'S (fork, kaltinril 2026-09-13): the Loot drill-down mounts this same control
// under a wearable item's window (ItemDetailDialog.tsx), where its state is local to the item
// rather than remembered. `testId` and `wrap` are the whole difference between the two mounts.
//
// WHAT IT IS. `ItemUpgradeState` is the in-game item window's `Tier N   x / y` row (phase 0,
// src/shared/itemUpgrade.ts): `full` is the tier 0..10 and `fraction` is the merge exp banked
// toward the next one, out of `2^full`. So the control is TWO sliders and not one — a single
// slider over the 1,024 reachable states would put nine of its eleven tiers in the last third of
// its travel, because the states are not evenly distributed. The tier slider is the one anybody
// drags; the fraction slider appears only where a fraction exists (tier 0 has no denominator, and
// merge exp stops at tier 10 (+11, from Kunark, is the raid item), so neither banks partial exp —
// `normalizeUpgradeState` states that rule and this control obeys it rather than restating it).
//
// WHY A LIVE SLIDER IS ALLOWED HERE. Scaling all 6,766 rows at one state is measured at ~18 ms
// (tests/gearIndex.test.mts prints it on every run), which is inside a frame — that measurement is
// the whole reason the ticket could ask for a live selector instead of an Apply button. The table
// still reads the state through `useDeferredValue` (GearView), so the THUMB is never waiting on a
// re-sort of six thousand rows: the control echoes instantly and the numbers follow, which is the
// same law the search box has obeyed since the beginning.
//
// AND AT TIER 11 AN "AMPLIFIED" BOX (2026-12-12): a +11 item's Amplification slot may hold an exaltation, which adds
// 20% of the +0 DMG, HP, AC, Mana, End, Backstab and attributes and SV Void +2 (itemUpgrade.ts "THE AMPLIFIED +11").
// Off by default, so a +11 reads its slot empty; ticked, every item on the surface reads amplified. It is remembered
// with the slider (`amplified` rides on the same state, kept below +11 so the box comes back ticked at +11, where
// alone it counts: `normalizeUpgradeState`). A WORN item's own slot is the dump's word, not this box's (BisView).
// The Donor box marks donors that take classes away (owner, 2026-12-22: "items you can't donate into are obvious in
// some way"; `donorClassFit`): on the item card, one that narrows the item's classes is dimmed with what it leaves and
// listed after the clean ones; one that leaves none of your classes (or none) is marked so and listed last. On a
// toolbar over every item only the last kind is marked. The Gear table's class filter is unchanged (owner to see first).
// On the item card a donor that shares no equip slot with the item is not offered (donorPick.ts, the planner's
// `slotFits`); a donor already named (a worn item's export) still shows as picked.
// Opened empty it suggests (donorPick.ts: itself, then the best for your classes, then a few marked ones); each option
// is its name over a second line saying why (review 2026-12-22, owner: "Sure let's do whatever you think").
// On the item card it also says what a donor is WORTH against the item's own exaltation (2026-12-23, DonorCompare.tsx).
//
// AND IT SAYS WHAT IT IS SIMULATING. The percent label is `percentLabel` — phase 0's own spelling
// of the number the wiki's item slider displays (`+27.5%`) — beside the raw `Tier 2 · 3/4`, so the
// row can be read against the item window in the game without translating anything.
//
// AND A COMPACT FORM FOR A BUSY TOOLBAR (owner, 2026-12-13, Best in slot: "clean up the top part so it uses less
// words"): `compact` labels it "Upgrade" and moves the +11 route and the caller's `note` into one info icon's hover,
// so the row holds the controls and the numbers only. The Gear toolbar and the item card keep the route on screen.

import { useMemo, useState, type HTMLAttributes, type JSX } from 'react'
import { Autocomplete, Box, Checkbox, FormControlLabel, Slider, Stack, TextField, Typography } from '@mui/material'
import { itemMaxTierNow } from '@shared/eraScope'
import { ITEM_MERGE_MAX_TIER, PLUS11_HOW_TO, PLUS11_HOW_TO_FULL } from '@shared/itemStats'
import { ITEM_UPGRADE_BASE, isAmplified, isPlus11, percentLabel, type ItemUpgradeState } from '@shared/itemUpgrade'
import InfoTip from '../../lib/InfoTip'
import { useCurrentClasses } from '../profiles/ClassComboData'
import { normalizeSlotTokens } from '@shared/planner/normalize'
import { useDonors } from './gearData'
import { DonorCompare } from './DonorCompare'
import { donorDefaultList, donorGroupLabel, donorRankBy, donorSearch, donorSecondLine, fitDonors, type DonorChoice, type DonorFitted, type DonorRankBy } from './donorPick'

/** The tier ticks — every whole level up to the day's cap (+10, +11 from Kunark), read at render. */
function tierMarks(max: number): { value: number }[] {
  return Array.from({ length: max + 1 }, (_, i) => ({ value: i }))
}

/** The same state with the donor named, or none: the item's own exaltation (2026-12-23: the box's x put the old donor back). */
function withDonor(state: ItemUpgradeState, donor: string | undefined): ItemUpgradeState {
  return { full: state.full, fraction: state.fraction, amplified: true, ...(donor === undefined ? {} : { donor }) }
}

/** The same state with the Amplified box as given (the flag kept at any tier; it counts at +11 only), its donor kept. */
function withBox(state: ItemUpgradeState, on: boolean): ItemUpgradeState {
  if (!on) return { full: state.full, fraction: state.fraction }
  return withDonor(state, state.donor)
}

/** The donor box's hover (itemUpgrade.ts "THE DONOR"). */
const DONOR_TITLE =
  "Whose exaltation fills the Amplification slot; empty is each item's own. A worn item counts the one it really holds."

/** The list's popper: wider than the field (review 2026-12-22: 220px wrapped names 2 to 4 lines), up to a long name. */
const DONOR_POPPER_SX = { width: 'max-content !important', minWidth: 340, maxWidth: 460 } as const

/**
 * Each donor that fits the host's slot, fitted to the host's classes and to yours (donorPick.ts), by name, and the rank
 * the empty box reads. `host` undefined: the toolbar, over every item. `hostSlot` is the item window's slot text.
 */
interface DonorFits {
  fitted: DonorFitted[]
  byName: Map<string, DonorFitted>
  by: DonorRankBy
  /** the item itself, on the item card */
  self?: DonorChoice
}

function useDonorFits(host: readonly string[] | undefined, hostSlot: string | undefined, hostName: string | undefined): DonorFits {
  const donors = useDonors()
  const mine = useCurrentClasses()
  return useMemo(() => {
    const slots = host === undefined ? undefined : normalizeSlotTokens(hostSlot).slots
    const self = hostName === undefined ? undefined : donors.find((d) => d.name.toLowerCase() === hostName.toLowerCase())
    const fitted = fitDonors(donors, host, mine, { slots, row: self?.row })
    const byName = new Map(fitted.map((d) => [d.choice.name, d]))
    return { fitted, byName, by: donorRankBy(self, host === undefined), self }
  }, [donors, host, hostSlot, hostName, mine])
}

/** One option: the name, and under it what it does to the classes and its DMG/delay (donorPick.ts `donorSecondLine`). */
function DonorOption({ li, d }: { li: HTMLAttributes<HTMLLIElement>; d: DonorFitted | undefined }): JSX.Element {
  const fit = d?.fit.fit ?? 'clean'
  const second = d === undefined ? '' : donorSecondLine(d)
  return (
    <Box component="li" {...li} data-donor-fit={fit} sx={{ flexDirection: 'column', alignItems: 'flex-start !important' }}>
      <Box component="span" sx={{ opacity: fit === 'clean' ? 1 : 0.6 }}>
        {fit === 'none' && <span aria-hidden>⚠ </span>}
        {d?.choice.name}
      </Box>
      {second !== '' && (
        <Typography component="span" variant="caption" sx={{ color: fit === 'none' ? 'warning.main' : 'text.secondary', lineHeight: 1.3 }}>
          {second}
        </Typography>
      )}
    </Box>
  )
}

/** The Donor field's width: wide enough for the picked name (review 2026-12-22: "Hammer of Exoneratio"). */
function donorFieldWidth(name: string | undefined): number {
  return Math.max(220, Math.min(380, 64 + (name?.length ?? 0) * 10))
}

/**
 * The Amplification's donor, by item name (`ItemUpgradeState.donor`); cleared is the item's own exaltation. Opened empty
 * it lists donorPick.ts's suggestions; typed, a search of every name. Grouped by fit, each group headed.
 */
function DonorPick({ state, onChange, testId, hostClasses, hostSlot, hostName }: { state: ItemUpgradeState; onChange: (next: ItemUpgradeState) => void; testId: string; hostClasses?: readonly string[]; hostSlot?: string; hostName?: string }): JSX.Element {
  const { fitted, byName, by, self } = useDonorFits(hostClasses, hostSlot, hostName)
  const [input, setInput] = useState('')
  const fresh = input.trim() === '' || input === state.donor
  const toolbar = hostClasses === undefined
  // The options: the donors that fit, and the one already named even when it does not (a worn item's export is the game's word).
  const names = useMemo(() => {
    const fits = fitted.map((d) => d.choice.name)
    return state.donor === undefined || byName.has(state.donor) ? fits : [...fits, state.donor]
  }, [fitted, byName, state.donor])
  // The empty box's list (donorPick.ts); a typed search reads every name.
  const suggested = useMemo(() => donorDefaultList(fitted, hostName, by).map((d) => d.choice.name), [fitted, hostName, by])
  const pick = (name: string | undefined): void => { onChange(withDonor(state, name)) }
  return (
    <>
    <Autocomplete
      size="small"
      options={names}
      filterOptions={(_opts, { inputValue }) => (inputValue.trim() === '' || inputValue === state.donor ? suggested : donorSearch(fitted, inputValue).map((d) => d.choice.name))}
      groupBy={(name) => donorGroupLabel(byName.get(name)?.fit.fit ?? 'clean', { fresh, toolbar, by })}
      value={state.donor ?? null}
      inputValue={input}
      onInputChange={(_e, v) => setInput(v)}
      onChange={(_e, name) => pick(name ?? undefined)}
      title={DONOR_TITLE}
      sx={{ width: donorFieldWidth(state.donor), flexShrink: 0 }}
      slotProps={{ popper: { placement: 'bottom-start', sx: DONOR_POPPER_SX } }}
      data-testid={`${testId}-donor`}
      renderOption={(props, name) => {
        const { key, ...li } = props
        return <DonorOption key={key} li={li} d={byName.get(name)} />
      }}
      renderInput={(params) => <TextField {...params} variant="standard" placeholder="Donor: itself" slotProps={{ ...params.slotProps, htmlInput: { ...params.slotProps.htmlInput, 'aria-label': 'Amplification donor' } }} />}
    />
    {self?.row !== undefined && <DonorCompare host={self.row} fitted={fitted} donor={state.donor} donorRow={state.donor === undefined ? undefined : byName.get(state.donor)?.choice.row} onPick={pick} testId={testId} />}
    </>
  )
}

/** The box's hover: what ticking it counts. What an exaltation adds is on the Character tab's filled +11 slot (AMPLIFIED_STATS_NOTE). */
const AMPLIFIED_TITLE = 'Counts each item as if its +11 Amplification slot held an exaltation, its own or the donor you pick.'

/** `2^full` — the denominator the game prints, and the fraction slider's ceiling (none from +10). */
function fractionMax(full: number): number {
  return full <= 0 || full >= ITEM_MERGE_MAX_TIER ? 0 : 2 ** full - 1
}

/** The label's tail: ` · amplified`, ` · amplified with Gnoll Slayer` when a donor is named, nothing un-amplified. */
function amplifiedLabel(state: ItemUpgradeState): string {
  if (!isAmplified(state)) return ''
  return state.donor === undefined ? ' · amplified' : ` · amplified with ${state.donor}`
}

/**
 * +11 (Kunark): the Amplification slot, empty unless ticked (itemUpgrade.ts "THE AMPLIFIED +11"), and once ticked whose
 * exaltation it is (itemUpgrade.ts "THE DONOR"): empty is each item's own.
 */
function AmplifiedControls({ state, onChange, testId, hostClasses, hostSlot, hostName }: { state: ItemUpgradeState; onChange: (next: ItemUpgradeState) => void; testId: string; hostClasses?: readonly string[]; hostSlot?: string; hostName?: string }): JSX.Element {
  const amplified = isAmplified(state)
  return (
    <>
      <FormControlLabel
        control={<Checkbox size="small" checked={amplified} onChange={(e) => onChange(withBox(state, e.target.checked))} data-testid={`${testId}-amplified`} />}
        label={<Typography variant="caption">Amplified</Typography>}
        title={AMPLIFIED_TITLE}
        sx={{ mr: 0, flexShrink: 0 }}
      />
      {amplified && <DonorPick state={state} onChange={onChange} testId={testId} hostClasses={hostClasses} hostSlot={hostSlot} hostName={hostName} />}
    </>
  )
}

export interface UpgradeSliderProps {
  state: ItemUpgradeState
  onChange: (next: ItemUpgradeState) => void
  /** testid prefix: `gear` on the Gear toolbar (the e2e's spelling), `item` on the item card */
  testId?: string
  /** let the label and the fraction slider fall to a second line — a 340px card, not a toolbar */
  wrap?: boolean
  /** "Upgrade" for a label, and the +11 route and `note` behind one info icon (Best in slot's toolbar) */
  compact?: boolean
  /** with `compact`: a sentence for the info icon's hover, before the +11 route */
  note?: string
  /** the one item the slider draws (the item card): its classes, so the Donor box marks donors that narrow them */
  hostClasses?: readonly string[]
  /** the one item the slider draws (the item card): its slot text, so the Donor box offers only donors that share a slot */
  hostSlot?: string
  /** the one item the slider draws (the item card): its name, so the Donor box suggests it first */
  hostName?: string
}

/** The control's name: "Simulate upgrade", or "Upgrade" in the compact form (its hover says the rest). */
function UpgradeName({ compact }: { compact: boolean }): JSX.Element {
  return (
    <Typography variant="caption" sx={{ color: 'text.secondary', flexShrink: 0 }} title={compact ? 'Simulate an upgrade: every item scored at this tier.' : undefined}>
      {compact ? 'Upgrade' : 'Simulate upgrade'}
    </Typography>
  )
}

/**
 * +11 (Kunark): how it is reached, in the app's own sourced words, beside the +11 numbers. It WRAPS at its spaces
 * (owner, 2026-12-12, cut to "…Void Fragment of the B…" in a narrow Best in slot panel): no `noWrap`, no
 * `minWidth: 0`, so the line shrinks to its longest word and goes on under itself.
 */
function RouteLine({ plus11, testId }: { plus11: boolean; testId: string }): JSX.Element | null {
  if (!plus11) return null
  return (
    <Typography variant="caption" title={PLUS11_HOW_TO_FULL} data-testid={`${testId}-upgrade-how-to-11`} sx={{ color: 'primary.main', fontWeight: 600, flex: '1 1 auto', lineHeight: 1.3 }}>
      {PLUS11_HOW_TO}
    </Typography>
  )
}

/** The compact form's info icon: the caller's note, then at +11 the route and how it is reached. */
function UpgradeInfo({ note, plus11, testId }: { note?: string; plus11: boolean; testId: string }): JSX.Element | null {
  const lines = [note, plus11 ? PLUS11_HOW_TO : undefined, plus11 ? PLUS11_HOW_TO_FULL : undefined].filter((l): l is string => l !== undefined && l !== '')
  if (lines.length === 0) return null
  return (
    <InfoTip
      title={<Box component="span" sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>{lines.map((l) => <span key={l}>{l}</span>)}</Box>}
      label={lines.join(' ')}
      testId={`${testId}-upgrade-info`}
    />
  )
}

export default function UpgradeSlider({ state, onChange, testId = 'gear', wrap = false, compact = false, note, hostClasses, hostSlot, hostName }: UpgradeSliderProps): JSX.Element {
  const max = fractionMax(state.full)
  const maxTier = itemMaxTierNow()
  const base = state.full === ITEM_UPGRADE_BASE.full && state.fraction === ITEM_UPGRADE_BASE.fraction
  const plus11 = isPlus11(state)
  return (
    <Stack
      direction="row"
      spacing={1.5}
      useFlexGap={wrap}
      sx={{ alignItems: 'center', flexWrap: wrap ? 'wrap' : 'nowrap', minWidth: 0 }}
      data-testid={`${testId}-upgrade`}
    >
      <UpgradeName compact={compact} />

      <Box sx={{ width: 180, flexShrink: 0, px: 1 }}>
        <Slider
          size="small"
          min={0}
          max={maxTier}
          step={1}
          marks={tierMarks(maxTier)}
          value={state.full}
          data-testid={`${testId}-tier-slider`}
          aria-label="Simulated upgrade tier"
          // The fraction is re-clamped by the TIER move, not left to drift: dropping from tier 5 to
          // tier 1 with 17 banked would state a fraction its own denominator (2) cannot hold.
          onChange={(_e, v) => {
            const full = typeof v === 'number' ? v : v[0]
            onChange(withBox({ full, fraction: Math.min(state.fraction, fractionMax(full)) }, state.amplified === true))
          }}
        />
      </Box>

      <Typography
        variant="caption"
        data-testid={`${testId}-upgrade-label`}
        sx={{ color: base ? 'text.secondary' : 'primary.main', flexShrink: 0, fontVariantNumeric: 'tabular-nums', minWidth: 132 }}
        title="What the table is showing: every stat scaled to this upgrade state, the way the item window reads it."
      >
        Tier {state.full}
        {max > 0 && ` · ${String(state.fraction)}/${String(max + 1)}`} · {percentLabel(state)}
        {amplifiedLabel(state)}
      </Typography>

      {plus11 && <AmplifiedControls state={state} onChange={onChange} testId={testId} hostClasses={hostClasses} hostSlot={hostSlot} hostName={hostName} />}

      {!compact && <RouteLine plus11={plus11} testId={testId} />}

      {/* Only where a fraction can exist. An empty slot is not a disabled control: tier 0 and tier
          10 bank nothing at all, so there is no value to disable. */}
      {max > 0 && (
        <Box sx={{ width: 110, flexShrink: 0, px: 1 }}>
          <Slider
            size="small"
            min={0}
            max={max}
            step={1}
            value={state.fraction}
            data-testid={`${testId}-fraction-slider`}
            aria-label="Merge exp banked toward the next tier"
            onChange={(_e, v) => {
              onChange(withBox({ full: state.full, fraction: typeof v === 'number' ? v : v[0] }, state.amplified === true))
            }}
          />
        </Box>
      )}
      {compact && <UpgradeInfo note={note} plus11={plus11} testId={testId} />}
    </Stack>
  )
}
