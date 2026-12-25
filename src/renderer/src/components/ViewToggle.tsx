// ViewToggle — one of a few ways to look at the same list, joined like the Quests tab's [Graph | List]: the picked
// one stays pressed. Both choices are named, so neither reads as a filter that is off (owner, 2026-12-16;
// STYLE_GUIDE.md, "Which control"). An on/off filter is `FilterChip.tsx`.
//
// ONE LOOK: as tall as a filter chip (24 px), 12 px words as written. Owner, 2026-12-24, on the 39 px one in capitals:
// "Those things are too tall now", then of this one: "All buttons should look like that yeah". A joined button that
// cannot be a ViewToggle (a group that picks several, a lone on/off button in the same row) wears `TOGGLE_SX`, never a
// height of its own. Guard: tests/viewToggle.test.mts.

import type { JSX, ReactNode } from 'react'
import { Box, ToggleButton, ToggleButtonGroup } from '@mui/material'
import { Tooltip } from '../lib/Tooltip'

export interface ViewChoiceOption<T extends string | number> {
  value: T
  label: ReactNode
  /** Dimmed words after the label: a count, how much is left. */
  note?: string
  /** The button's name where the label alone is not one: a picture, a bare number. */
  ariaLabel?: string
  title?: string
  /** A hover drawn by the app (`lib/Tooltip`), in place of `title`, which Windows draws. */
  tip?: string
  testId?: string
  /** It cannot be picked now; its `title` says why. */
  disabled?: boolean
}

export interface ViewToggleProps<T extends string | number> {
  label: string
  /** the picked one; null for none (a toggle with `onNone`) */
  value: T | null
  options: readonly ViewChoiceOption<T>[]
  onChange: (v: T) => void
  /** Pressing the picked one lets it go. Absent, one is always picked. */
  onNone?: () => void
  /** None of it can be used now. */
  disabled?: boolean
  /** One hover for the whole toggle. */
  title?: string
  testId?: string
}

/** The look of every joined button, for the few that are not a ViewToggle (the header says which). */
export const TOGGLE_SX = { height: 24, py: 0, px: 1, fontSize: 12, textTransform: 'none', whiteSpace: 'nowrap' } as const

const NOTE_SX = { ml: 0.75, color: 'text.secondary', fontWeight: 400, fontVariantNumeric: 'tabular-nums' } as const

/** `fit-content`: in a column of settings the toggle keeps its own width. */
const GROUP_SX = { flexWrap: 'wrap', width: 'fit-content', maxWidth: '100%' } as const

function choiceButton<T extends string | number>(o: ViewChoiceOption<T>): JSX.Element {
  // no `aria-label` key at all without a name of its own, or it would undo the one a `tip` gives
  const name = o.ariaLabel === undefined ? {} : { 'aria-label': o.ariaLabel }
  const button = (
    <ToggleButton key={o.value} value={o.value} disabled={o.disabled} title={o.title} data-testid={o.testId} sx={TOGGLE_SX} {...name}>
      {o.label}
      {o.note !== undefined && (
        <>
          {/* a space, so the button's name reads "Items 53 missing" */}{' '}
          <Box component="span" sx={NOTE_SX}>
            {o.note}
          </Box>
        </>
      )}
    </ToggleButton>
  )
  return o.tip === undefined ? button : <Tooltip key={o.value} title={o.tip}>{button}</Tooltip>
}

export function ViewToggle<T extends string | number>({ label, value, options, onChange, onNone, disabled, title, testId }: ViewToggleProps<T>): JSX.Element {
  return (
    <ToggleButtonGroup exclusive size="small" value={value} disabled={disabled} title={title} onChange={(_e, v: T | null) => (v === null ? onNone?.() : onChange(v))} aria-label={label} data-testid={testId} sx={GROUP_SX}>
      {options.map(choiceButton)}
    </ToggleButtonGroup>
  )
}
