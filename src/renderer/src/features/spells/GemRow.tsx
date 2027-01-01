// spells/GemRow.tsx - ONE GEM OF A SET ON ONE LINE, ITS DETAIL ON A CLICK (fork #13); suggested or saved (fork #64).
//
// Owner, 2026-12-27: "Seems all messy and overwhelming", then of the first mockup "Spell level and effective
// use level are missing": so a row is number, icon, name with its rank, the level badge ("L47 (46)", the
// level it can be used at in green, SpellLevelText.tsx), its job in plain words, a cast gem's figures, its
// tag and its buttons, all in columns. What a player must not miss stays under the row without a click: a
// swapped spell, what it does not stack with, the upgrades it needs, an older spell that beats it. The
// spell line, the next rank and where to get it open under the row.
//
// EVERY SET IS EDITABLE WHERE IT IS (fork #64, 2026-12-31). A click picks the gem, and a spell clicked in the panel
// then lands there; the x empties it; dragged onto another gem the two swap, dropped between two it moves there. From
// the keyboard: the gem's number is a button (Enter picks it and goes to the spell search), the arrows step from gem
// to gem, Alt and the arrows move the spell, Delete empties the gem. A click on the name picks the gem too (owner,
// 2026-12-01), so the spell's own page is a link in the detail. A group-mate's gem has none of this: it is theirs.

import { type DragEvent, type JSX, type KeyboardEvent, type MouseEvent, type ReactNode, useState } from 'react'
import { Box, ButtonBase, Chip, IconButton, Stack, type Theme, Typography } from '@mui/material'
import CloseIcon from '@mui/icons-material/Close'
import DragIndicatorIcon from '@mui/icons-material/DragIndicator'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import { gapTarget } from '@shared/spellSetDraft'
import type { SetRow } from '@shared/spellSetRows'
import { SPELL_SET_GEMS } from '@shared/spellSetsFile'
import { gemFiguresText, gemJobText, gemPlace, moteDownNeedText, upgradeHintText } from '@shared/spellSetSuggest'
import { SpellTooltip } from '../../lib/SpellCard'
import { GainLevelText } from '../../lib/SpellLevelText'
import { TINY_CHIP } from './LoadoutRows'
import { casterChipSx } from './partyPaint'
import { romanRank } from './spellbookFormat'
import SpellIcon from './SpellIcon'
import { needMotes, NextRank, useSpellSources, type AdviceAt } from './SuggestedAdvice'
import { dropZone, readDrop, startDrag, type DropZone } from './gemDrag'
import { ContestNote } from './SuggestedSwap'
import { UnseenChip } from './UnseenChip'

/** What can be done to the gems of the open set, suggested or saved. */
export interface GemEdits {
  pick: (gem: number | null) => void
  swap: (a: number, b: number) => void
  move: (from: number, to: number) => void
  empty: (gem: number) => void
  /** a spell of the panel put in this gem */
  put: (gem: number, spell: { name: string; id?: number }) => void
}

/** A row of the open set: where it is, and what its own set adds to it. */
export interface RowEdit {
  i: number
  selected: boolean
  edits: GemEdits
  /** words and buttons only this kind of set has: Exclude, "yours, not X" */
  actions?: ReactNode
  notes?: ReactNode
}

export interface GemRowProps {
  /** null: an empty gem */
  gem: SetRow | null
  /** the gem's number; absent: it is no gem (a poison) */
  n?: number
  at: AdviceAt
  showRanks: boolean
  paint: (caster: string) => string
  /** a saved set's row, or a suggested one's */
  testId?: string
  /** absent on a group-mate's gem: it is theirs to change */
  edit?: RowEdit
  /** buttons of a row that is no gem to edit */
  actions?: ReactNode
}

/**
 * The rows' columns: number, icon, name, level, job, figures, tag, buttons. Where the list is narrow the job,
 * tag and figures share one column and wrap in it, so the names and buttons keep their room; where the spells to
 * pick from leave it narrower still, they go on a line of their own under the name.
 */
const LEAD = 'max-content 20px minmax(96px, max-content) max-content'
const COLUMNS = `${LEAD} minmax(0, max-content) max-content minmax(max-content, 1fr) max-content`
const NARROW = '@container (max-width: 860px)'
const SLIM = '@container (max-width: 560px)'

/** The rows of one list, lined up. */
export function GemRows({ children }: { children: ReactNode }): JSX.Element {
  const columns = { gridTemplateColumns: COLUMNS, [NARROW]: { gridTemplateColumns: `${LEAD} minmax(0, 1fr) max-content` }, [SLIM]: { gridTemplateColumns: 'max-content 20px minmax(0, 1fr) max-content max-content' } }
  return (
    <Box data-gem-list sx={{ containerType: 'inline-size' }}>
      <Box sx={{ display: 'grid', columnGap: 1, ...columns }}>{children}</Box>
    </Box>
  )
}

const LINE_SX = { display: 'grid', gridTemplateColumns: 'subgrid', gridColumn: '1 / -1', alignItems: 'center', borderBottom: 1, borderColor: 'divider', py: 0.375 } as const
/** The job, tag and figures: a column each, or one where the list is narrow. */
const WHAT_SX = { display: 'contents', [NARROW]: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', columnGap: 1, minWidth: 0 }, [SLIM]: { gridRow: 2, gridColumn: '3 / -1', contain: 'inline-size' } } as const
/** Under a row, lined up with its name. Its own width must not widen the columns: a long stacking note would squeeze the rest. */
const UNDER_SX = { gridColumn: '3 / -1', contain: 'inline-size' } as const

function Name({ gem, showRanks, link, details }: { gem: SetRow; showRanks: boolean; link: boolean; details: JSX.Element }): JSX.Element {
  const rank = showRanks ? (gem.rank ?? 0) : 0
  return (
    <Stack direction="row" spacing={0.25} sx={{ alignItems: 'center', minWidth: 0 }}>
      <SpellTooltip name={gem.name} placement="right" link={link}>
        <Typography variant="body2" sx={{ fontWeight: 600 }} data-testid="spell-set-gem-name">
          {gem.name}
        </Typography>
      </SpellTooltip>
      {rank > 0 && (
        <Typography variant="body2" title={`Rank ${romanRank(rank)}, from your log`} data-testid="spell-suggest-rank" sx={{ color: 'text.secondary', pl: 0.25 }}>
          {romanRank(rank)}
        </Typography>
      )}
      {details}
    </Stack>
  )
}

/** The two tags a row can wear: a spell nothing shows you have, and a buff cast on an enemy. */
function Tags({ gem, exported }: { gem: SetRow; exported: boolean }): JSX.Element {
  return (
    <Stack direction="row" spacing={0.5}>
      {gem.seen === false && <UnseenChip exported={exported} />}
      {gem.enemy === true && <Chip size="small" variant="outlined" label="cast on enemy" title="You cast it on an enemy; this is what it gives you." sx={TINY_CHIP} />}
    </Stack>
  )
}

/** What must be seen without a click, under the row; nothing for most gems. */
function Notes({ gem, at, paint, own }: { gem: SetRow; at: AdviceAt; paint: (caster: string) => string; own?: ReactNode }): JSX.Element | null {
  const { needs, upgrade, cannot, alsoBy = [] } = gem
  const stacks = gem.contests === undefined && gem.stackUnknown !== true
  if (own === undefined && stacks && [needs, upgrade, cannot].every((x) => x === undefined) && alsoBy.length === 0) return null
  return (
    <Stack direction="row" spacing={1} useFlexGap sx={{ ...UNDER_SX, alignItems: 'center', flexWrap: 'wrap' }}>
      {own}
      <ContestNote gem={gem} />
      {cannot !== undefined && (
        <Typography variant="caption" sx={{ color: 'warning.main' }} data-testid="spell-set-gem-cannot">
          {cannot}
        </Typography>
      )}
      {needs !== undefined && (
        <Chip
          size="small"
          color="info"
          variant="outlined"
          label={moteDownNeedText(needs, at.level)}
          data-testid="spell-suggest-needs"
          title="Above your level: every 2 upgrades lower the level it needs by 1."
          sx={TINY_CHIP}
        />
      )}
      {needs !== undefined && (
        <Typography variant="caption" sx={{ color: 'info.main' }} data-testid="spell-suggest-needs-motes">
          {needMotes(at, needs)}
        </Typography>
      )}
      {upgrade !== undefined && (
        <Typography variant="caption" sx={{ color: 'warning.main' }} data-testid="spell-suggest-upgrade">
          {upgradeHintText(gem.name, upgrade, at.exported && gem.seen === false)}
        </Typography>
      )}
      {alsoBy.map((name) => (
        <Chip key={name} size="small" variant="outlined" data-testid="spell-suggest-also-by" label={`or ${name}`} title="They can cast it too." sx={{ ...TINY_CHIP, ...casterChipSx(paint(name)) }} />
      ))}
    </Stack>
  )
}

/** The row's detail: its place among its kind, its spell line, its next rank and where to get it. */
function Details({ gem, at, page }: { gem: SetRow; at: AdviceAt; page: boolean }): JSX.Element {
  const [source] = useSpellSources([gem.name], at.data)
  const place = gemPlace(gem)
  const row = (label: string, value: ReactNode): JSX.Element => (
    <>
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {label}
      </Typography>
      <Typography variant="caption" component="div">
        {value}
      </Typography>
    </>
  )
  return (
    <Box data-testid="spell-suggest-details" sx={{ ...UNDER_SX, display: 'grid', gridTemplateColumns: 'max-content minmax(0, 1fr)', columnGap: 1.5, rowGap: 0.25, py: 0.5 }}>
      {place !== undefined && row('Among its kind', `Number ${String(place)} of your spells`)}
      {gem.unknown !== true && row('Spell line', gem.line ?? 'Not part of a line')}
      {gem.unknown !== true && row('Next rank', <NextRank gem={gem} at={at} />)}
      {row('Where to get it', source.known ? source.words : 'Not known')}
      {page &&
        row(
          'Its page',
          <SpellTooltip name={gem.name} placement="right">
            <span data-testid="spell-set-gem-page">{gem.name}</span>
          </SpellTooltip>
        )}
    </Box>
  )
}

/** The gem's number: the grip a drag starts from, and the row's keyboard. */
function Grip({ n, name, edit }: { n: number | undefined; name: string | undefined; edit?: RowEdit }): JSX.Element {
  if (n === undefined) return <span />
  const number = (
    <Typography variant="caption" sx={{ color: 'text.secondary', textAlign: 'right', minWidth: 16 }}>
      {n}
    </Typography>
  )
  if (edit === undefined) return number
  return (
    <ButtonBase
      aria-pressed={edit.selected}
      aria-label={`Gem ${String(n)}, ${name ?? 'empty'}`}
      title="Click to pick this gem. Drag to move its spell. Keyboard: Alt and the arrows."
      data-testid="spell-set-gem-grip"
      // A click with no pointer (Enter, Space) goes on to the search: the spell to put here is what comes next.
      onClick={(e) => {
        edit.edits.pick(edit.i)
        if (e.detail === 0) document.querySelector<HTMLInputElement>('input[data-testid="spell-panel-search"]')?.focus()
      }}
      sx={{ borderRadius: 0.5, cursor: name === undefined ? 'pointer' : 'grab', '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main' } }}
    >
      <DragIndicatorIcon sx={{ fontSize: 14, color: 'text.disabled', visibility: name === undefined ? 'hidden' : 'visible' }} />
      {number}
    </ButtonBase>
  )
}

/** The gem a key moves the focus to, once the list is drawn again. */
function focusGem(from: HTMLElement, gem: number): void {
  const list = from.closest('[data-gem-list]')
  requestAnimationFrame(() => list?.querySelector<HTMLElement>(`[data-gem="${String(gem)}"] [data-testid="spell-set-gem-grip"]`)?.focus())
}

/** The row's keys: the arrows step between gems, with Alt they move the spell; Delete empties the gem. */
function gemKey(e: KeyboardEvent<HTMLElement>, edit: RowEdit, filled: boolean): void {
  const { i, edits } = edit
  const step = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0
  const to = i + step
  const onGrip = (e.target as HTMLElement).closest('[data-testid="spell-set-gem-grip"]') !== null
  if (step !== 0 && (e.altKey || onGrip)) {
    e.preventDefault()
    if (to < 0 || to >= SPELL_SET_GEMS) return
    if (e.altKey) edits.move(i, to)
    focusGem(e.currentTarget, to)
  } else if (onGrip && filled && (e.key === 'Delete' || e.key === 'Backspace')) {
    e.preventDefault()
    edits.empty(i)
  }
}

/** The row's drag, drop, click and keys; none on a group-mate's gem. */
function useRowEdit(edit: RowEdit | undefined, filled: boolean): { zone: DropZone | null; props: object } {
  const [zone, setZone] = useState<DropZone | null>(null)
  if (edit === undefined) return { zone: null, props: {} }
  const { i, edits } = edit
  const drop = (e: DragEvent<HTMLElement>): void => {
    const at = dropZone(e)
    const got = readDrop(e)
    setZone(null)
    if (at === null || got === null) return
    e.preventDefault()
    if (!('gem' in got)) edits.put(i, got)
    else if (at === 'on') edits.swap(got.gem, i)
    else edits.move(got.gem, gapTarget(got.gem, at === 'before' ? i : i + 1))
  }
  const props = {
    draggable: filled,
    onDragStart: (e: DragEvent) => startDrag(e, { gem: i }),
    onDragOver: (e: DragEvent<HTMLElement>) => {
      const at = dropZone(e)
      if (at !== null) e.preventDefault()
      setZone(at)
    },
    onDragLeave: () => setZone(null),
    onDrop: drop,
    onClick: (e: MouseEvent<HTMLElement>) => {
      if ((e.target as HTMLElement).closest('button, a, input, [role="button"], [role="link"]') === null) edits.pick(i)
    },
    onKeyDown: (e: KeyboardEvent<HTMLElement>) => gemKey(e, edit, filled)
  }
  return { zone, props }
}

const EDGE_LINE = { before: 'inset 0 2px', after: 'inset 0 -2px', on: '' } as const

/** The picked row, and where a dragged spell would land: a line between two gems, or a dashed box around one. */
function markSx(edit: RowEdit | undefined, zone: DropZone | null): object {
  if (edit === undefined) return {}
  const on = edit.selected
  return {
    cursor: 'pointer',
    borderRadius: 0.5,
    bgcolor: on ? 'action.selected' : undefined,
    outline: zone === 'on' ? '2px dashed' : on ? '1px solid' : 'none',
    outlineOffset: '-1px',
    outlineColor: 'primary.main',
    boxShadow: zone === null || zone === 'on' ? 'none' : (t: Theme) => `${EDGE_LINE[zone]} ${t.palette.primary.main}`
  }
}

/** The level badge; none for a spell the app has no page for. */
function Level({ gem }: { gem: SetRow }): JSX.Element {
  if (gem.unknown === true) return <span />
  return (
    <Chip
      size="small"
      variant="outlined"
      data-testid="spell-suggest-level"
      label={
        <>
          L<GainLevelText gain={{ gainedAt: gem.level, ...(gem.loweredAt === undefined ? {} : { loweredAt: gem.loweredAt }) }} />
        </>
      }
      sx={{ ...TINY_CHIP, height: 20, fontSize: 12, justifySelf: 'start' }}
    />
  )
}

/** The job, a cast spell's figures, and the tags. */
function What({ gem, exported }: { gem: SetRow; exported: boolean }): JSX.Element {
  return (
    <Box sx={WHAT_SX}>
      <Typography variant="caption" sx={{ color: 'info.main' }} data-testid="spell-suggest-job">
        {gem.unknown === true ? 'The app has no page for it.' : gemJobText(gem)}
      </Typography>
      <Typography variant="caption" sx={{ color: 'text.secondary', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', [NARROW]: { order: 1 } }} {...(gem.figures === undefined ? {} : { 'data-testid': 'spell-suggest-figures' })}>
        {gem.figures === undefined ? '' : gemFiguresText(gem.figures)}
      </Typography>
      <Tags gem={gem} exported={exported} />
    </Box>
  )
}

/** The x at the row's end. */
function Empty({ n, edit }: { n: number; edit: RowEdit }): JSX.Element {
  return (
    <IconButton size="small" aria-label={`Empty gem ${String(n)}`} title="Empty this gem, in this set only." data-testid="spell-sets-slot-clear" onClick={() => edit.edits.empty(edit.i)} sx={{ p: 0.25 }}>
      <CloseIcon sx={{ fontSize: 14 }} />
    </IconButton>
  )
}

export function GemRow({ gem, n, at, showRanks, paint, testId = 'spell-suggest-gem', edit, actions }: GemRowProps): JSX.Element {
  const [open, setOpen] = useState(false)
  const { zone, props } = useRowEdit(edit, gem !== null)
  const where = edit === undefined ? {} : { 'data-gem': edit.i, 'data-selected': edit.selected ? '1' : '0' }
  if (gem === null) {
    return (
      <Box data-testid="spell-sets-slot" data-spell="" {...where} {...props} sx={{ ...LINE_SX, ...markSx(edit, zone) }}>
        <Grip n={n} name={undefined} edit={edit} />
        <Box sx={{ width: 20, height: 20, border: '1px dashed', borderColor: 'divider', borderRadius: 0.5 }} />
        <Typography variant="body2" sx={{ color: 'text.disabled', gridColumn: '3 / -1' }}>
          empty
        </Typography>
      </Box>
    )
  }
  const details = (
    <IconButton size="small" aria-expanded={open} aria-label={`Details of ${gem.name}`} onClick={() => setOpen(!open)} data-testid="spell-suggest-details-toggle" sx={{ p: 0 }}>
      <ExpandMoreIcon sx={{ fontSize: 18, transition: 'transform 120ms', transform: open ? 'rotate(180deg)' : undefined }} />
    </IconButton>
  )
  return (
    <Box data-testid={testId} data-spell={gem.name} {...where} {...props} sx={{ ...LINE_SX, ...markSx(edit, zone) }}>
      <Grip n={n} name={gem.name} edit={edit} />
      <SpellIcon iconId={gem.iconId} />
      <Name gem={gem} showRanks={showRanks} link={edit === undefined} details={details} />
      <Level gem={gem} />
      <What gem={gem} exported={at.exported} />
      <Stack direction="row" sx={{ justifyContent: 'flex-end', alignItems: 'center', [SLIM]: { gridRow: 1, gridColumn: -2 } }}>
        {edit?.actions ?? actions}
        {edit !== undefined && n !== undefined && <Empty n={n} edit={edit} />}
      </Stack>
      <Notes gem={gem} at={at} paint={paint} own={edit?.notes} />
      {open && <Details gem={gem} at={at} page={edit !== undefined} />}
    </Box>
  )
}
