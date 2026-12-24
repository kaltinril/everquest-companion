// ViewToggle — one of a few ways to look at the same list, joined like the Quests tab's [Graph | List]: the picked
// one stays pressed. Both choices are named, so neither reads as a filter that is off (owner, 2026-12-16;
// STYLE_GUIDE.md, "Which control"). An on/off filter is `FilterChip.tsx`.
//
// TWO SIZES. `small` is as tall as a filter chip (24 px), its words as written: beside chips and switches, in cards and
// settings. Without it, 39 px and in capitals: only in a row with a search box of that height (owner, 2026-12-24, shown the
// tall one in Preferences and on Maps: "Those things are too tall now").

import type { JSX } from 'react'
import { ToggleButton, ToggleButtonGroup } from '@mui/material'

export interface ViewChoiceOption<T extends string> {
  value: T
  label: string
  title?: string
  testId?: string
  /** It cannot be picked now; its `title` says why. */
  disabled?: boolean
}

export interface ViewToggleProps<T extends string> {
  label: string
  /** the picked one; null for none (a toggle with `onNone`) */
  value: T | null
  options: readonly ViewChoiceOption<T>[]
  onChange: (v: T) => void
  /** Pressing the picked one lets it go. Absent, one is always picked. */
  onNone?: () => void
  testId?: string
  /** Labels a player typed: drawn as written, not in the buttons' capitals. */
  asWritten?: boolean
  /** As tall as a filter chip, words as written: beside chips and switches, in cards and settings. */
  small?: boolean
}

/** The small size: the Maps zone list's own toggle (MapLootHere.tsx `PaneViewToggle`), to the pixel. */
const SMALL_SX = { height: 24, py: 0, px: 1, fontSize: 12, textTransform: 'none' } as const

export function ViewToggle<T extends string>({ label, value, options, onChange, onNone, testId, asWritten = false, small = false }: ViewToggleProps<T>): JSX.Element {
  return (
    <ToggleButtonGroup exclusive size="small" value={value} onChange={(_e, v: T | null) => (v === null ? onNone?.() : onChange(v))} aria-label={label} data-testid={testId} sx={{ flexWrap: 'wrap' }}>
      {options.map((o) => (
        <ToggleButton key={o.value} value={o.value} disabled={o.disabled} title={o.title} data-testid={o.testId} sx={{ whiteSpace: 'nowrap', ...(asWritten ? { textTransform: 'none' } : {}), ...(small ? SMALL_SX : {}) }}>
          {o.label}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  )
}
