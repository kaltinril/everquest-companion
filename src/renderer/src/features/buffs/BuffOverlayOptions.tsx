// BuffOverlayOptions — the Buffs tab's two saved options for the Buffs overlay (fork PR #37).
//
// "Show checked buffs when missing" and "Buffs on: You | You + pets | Everyone" ride the tracking
// allow-list's own preference (`shared/buffAllow.ts`, one store, one broadcast), so the overlay follows
// a press here at once and a press is never announced there as a buff dropping (BuffsOverlay's change
// epoch). The overlay applies them in `shared/buffOverlayOptions.ts`. They ship off and on Everyone.
//
// WHOSE BUFFS is three choices since 2026-12-24 (lemurguy, fork issue #50), so it is the app's joined
// toggle (`ViewToggle`; STYLE_GUIDE.md, "Which control"), small beside the switches and chips: the lit
// one says at a glance which buffs the overlay leaves out. It was a switch, "Only show my buffs".
//
// "Missing" is the same switch, caption and hover sentence as the two switches in the header above it
// (UnknownSourceSwitch, AllowModeSwitch). "Missing" needs the opt-in mode, since only a checked
// buff can be missing, so it is greyed while the mode is off and its hover says why.

import type { JSX } from 'react'
import { FormControlLabel, Stack, Switch, Typography } from '@mui/material'
import { BUFF_WHOSE, BUFF_WHOSE_HINT, BUFF_WHOSE_LABEL, DEFAULT_BUFF_WHOSE } from '@shared/buffAllow'
import { ViewToggle } from '../../components/ViewToggle'
import { Tooltip } from '../../lib/Tooltip'
import { useBuffAllow } from './useBuffAllow'

function OptionSwitch({
  testId,
  label,
  tip,
  checked,
  disabled = false,
  onChange
}: {
  testId: string
  label: string
  tip: string
  checked: boolean
  disabled?: boolean
  onChange: (on: boolean) => void
}): JSX.Element {
  return (
    <Tooltip title={tip}>
      {/* A span, so the hover still opens while the switch is greyed (MUI gives a disabled child no events). */}
      <span>
        <FormControlLabel
          disabled={disabled}
          control={
            <Switch
              size="small"
              checked={checked}
              data-testid={testId}
              data-on={checked ? 'true' : 'false'}
              slotProps={{ input: { 'aria-label': label } }}
              onChange={(e) => {
                onChange(e.target.checked)
              }}
            />
          }
          label={
            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
              {label}
            </Typography>
          }
          sx={{ ml: 0 }}
        />
      </span>
    </Tooltip>
  )
}

const WHOSE_OPTIONS = BUFF_WHOSE.map((value) => ({
  value,
  label: BUFF_WHOSE_LABEL[value],
  title: BUFF_WHOSE_HINT[value],
  testId: `buffs-overlay-whose-${value}`
}))

export function BuffOverlayOptions(): JSX.Element {
  const { prefs, setShowMissing, setWhose } = useBuffAllow(window.eq)
  return (
    <Stack
      direction="row"
      data-testid="buffs-overlay-options"
      // The bottom room keeps the toggle's border off the "At least (s)" label under it, which floats 9 px above its box.
      sx={{ alignItems: 'center', justifyContent: 'flex-end', flexWrap: 'wrap', columnGap: 1, mb: 1.25 }}
    >
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        Buffs overlay:
      </Typography>
      <OptionSwitch
        testId="buffs-overlay-show-missing"
        label="Show checked buffs when missing"
        tip={
          prefs.optIn
            ? 'A checked buff that is not on you stays in the Buffs overlay, in red at 0s, until you recast it. Pin some (the pin beside a box) and this character is reminded of those only.'
            : 'Turn on "Only track buffs and debuffs I check" first: only a checked buff can be missing.'
        }
        checked={prefs.showMissing === true}
        disabled={!prefs.optIn}
        onChange={setShowMissing}
      />
      <Stack direction="row" sx={{ alignItems: 'center', columnGap: 1 }}>
        <Typography variant="caption" sx={{ color: 'text.secondary', whiteSpace: 'nowrap' }}>
          Buffs on:
        </Typography>
        <ViewToggle
          small
          label="Whose buffs the Buffs overlay shows"
          value={prefs.whose ?? DEFAULT_BUFF_WHOSE}
          options={WHOSE_OPTIONS}
          onChange={setWhose}
          testId="buffs-overlay-whose"
        />
      </Stack>
    </Stack>
  )
}
