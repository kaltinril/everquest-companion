// spells/SpellPanel.tsx - THE SPELLS TO PICK FROM, BESIDE THE OPEN SET (fork #64, fork #44; design B of fork #13).
//
// What were two lists: the Spell Lines pane (after a reincarnation, "a reference with the spell lines showing the most
// recent spells you can memorize"; 2026-11-29) and the workbench's palette. One picker says whose spells (your classes,
// the saved set's own, or every class with its levels, fork #44), one where from (every spell line, or a suggested
// set), and one search finds any spell of those classes in the player's spell file.
//
// Click a spell to put it in the picked gem (the pick then moves to the next empty gem), or drag it onto a gem. The job
// of the gem being filled comes first, its older spells too on a chip: that is what Swap's list offered until fork #64.
// A Rogue's poison is listed and says it takes no gem (fork #64). Spells the set holds are faded. A click places, so a small button opens the spell's own page.
//
// NOTHING HERE FILTERS OR SORTS (ruling 4): src/shared/spellPanel.ts and spellLineReference, both node-tested.

import { type JSX, type KeyboardEvent, memo, type ReactNode, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Box, Button, Chip, IconButton, MenuItem, Stack, TextField, Typography } from '@mui/material'
import OpenInNewIcon from '@mui/icons-material/OpenInNew'
import { CLASS_ABBRS, MAX_COMBO_SLOTS, type ClassAbbr } from '@shared/classCombo'
import type { SpellIdRow } from '@shared/macros/spellIds'
import { foldName } from '@shared/spellKey'
import { classDisplayName } from '@shared/spellLevels'
import { noGemReason } from '@shared/procBuffs'
import { lineRoleOf, spellLineReference, type LineRole } from '@shared/spellLineRef'
import { everyClassPanel, linesPanel, PANEL_SEARCH_MIN, panelKey, panelNames, suggestedPanel, type PanelList, type PanelRow } from '@shared/spellPanel'
import ChipMultiSelect from '../../components/ChipMultiSelect'
import { FilterChip, FilterChips } from '../../components/FilterChip'
import { SearchField } from '../../lib/SearchField'
import { SpellTooltip } from '../../lib/SpellCard'
import { useSpellLink } from '../../lib/spellLink'
import { ClassLevelText, GainLevelText } from '../../lib/SpellLevelText'
import { useHistoryState } from '../../lib/useViewHistory'
import { startDrag } from './gemDrag'
import { TINY_CHIP } from './LoadoutRows'
import SpellIcon from './SpellIcon'
import { setSpellSetsView, useSpellSetsView, type PanelScope, type PanelSource } from './spellSetsViewPicks'
import { restingSx, usePointerMoved } from './usePointerMoved'
import { useSpellIconOf } from './useSpellIconOf'
import { seedSpellIds, useSpellIdsFor } from './useSpellIdsFor'
import type { SuggestedSets } from './useSuggestedSets'

const SEARCH_DELAY_MS = 150
const NO_ROWS: readonly SpellIdRow[] = []
const NO_NAMES: readonly string[] = []

/** The open set, as the panel fills it. */
export interface PanelTarget {
  /** the 14 gems' spells */
  names: readonly (string | null)[]
  /** where a clicked spell goes; null: no gem is picked and none is empty */
  gem: number | null
  /** the spell of the gem the player clicked last: its job comes first */
  lead: string | null
  /** a saved set holds the game's spell ids: a spell the spell file lacks cannot go in */
  needsId: boolean
  place: (gem: number, spell: { name: string; id?: number }) => void
}

/** A saved set's own classes (fork #44): what is kept, what is suggested for them, and the way to change them. */
export interface OwnClasses {
  classes: readonly ClassAbbr[] | undefined
  sets: SuggestedSets
  set: (classes: ClassAbbr[]) => void
}

interface SpellPanelProps {
  /** everything suggested for the top line's classes */
  mine: SuggestedSets
  own?: OwnClasses
  target: PanelTarget
}

/** Spells of the classes in the player's spell file whose name holds the words; of every class for none. */
function useFileSearch(text: string, classes: readonly string[], off: boolean): readonly SpellIdRow[] {
  const [rows, setRows] = useState<readonly SpellIdRow[]>(NO_ROWS)
  const asked = off ? '' : text.trim()
  const ck = classes.join(',')
  useEffect(() => {
    if (asked.length < PANEL_SEARCH_MIN) {
      setRows(NO_ROWS)
      return undefined
    }
    let live = true
    const timer = setTimeout(() => {
      const list = ck === '' ? [] : ck.split(',')
      void window.eq.spellIdLookup({ text: asked, ids: [], classes: list }).then((reply) => {
        seedSpellIds(list, reply.rows)
        if (live) setRows(reply.rows)
      })
    }, SEARCH_DELAY_MS)
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [asked, ck])
  return rows
}

interface RowProps {
  p: PanelRow
  id: number | null | undefined
  needsId: boolean
  has: boolean
  onPick: (spell: { name: string; id?: number }) => void
}

const ROW_SX = {
  display: 'flex',
  flex: '1 1 auto',
  gap: 0.75,
  alignItems: 'center',
  textAlign: 'left',
  font: 'inherit',
  color: 'text.primary',
  bgcolor: 'transparent',
  border: 0,
  borderRadius: 0.5,
  px: 0.5,
  py: 0.25,
  minWidth: 0,
  '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: '-2px' }
} as const

/** The line under a spell's name: who casts it, its line, the next spell of it, and why it goes in no gem. */
function RowWords({ p, never }: { p: PanelRow; never: string | undefined }): JSX.Element | null {
  const said = [p.casters, p.line].filter((w) => w !== undefined).join(' · ')
  if (said === '' && p.next === undefined && never === undefined) return null
  return (
    <Typography variant="caption" component="span" sx={{ color: 'text.secondary', lineHeight: 1.3 }}>
      <span data-testid="spell-lines-line">{said}</span>
      {p.next !== undefined && (
        <Box component="span" sx={{ color: 'info.main' }} data-testid="spell-lines-next">
          {`${said === '' ? '' : ' · '}next: ${p.next.name} at `}
          <ClassLevelText pair={p.next} />
        </Box>
      )}
      {never !== undefined && (
        <Box component="span" sx={{ display: 'block' }} data-testid="spell-panel-never">
          {never}
        </Box>
      )}
    </Typography>
  )
}

function RowLevel({ gainedAt, loweredAt }: { gainedAt: number; loweredAt?: number }): JSX.Element {
  const label = (
    <>
      L<GainLevelText gain={{ gainedAt, ...(loweredAt === undefined ? {} : { loweredAt }) }} />
    </>
  )
  return <Chip size="small" variant="outlined" component="span" label={label} sx={{ ...TINY_CHIP, flexShrink: 0, cursor: 'inherit' }} />
}

/** What the card adds about the spell here. */
function rowNote({ id, has }: RowProps, usable: boolean): string | undefined {
  if (!usable) return id === null ? 'Not in your EverQuest spell file' : undefined
  return has ? 'Already in this set' : undefined
}

/**
 * One spell. The card hangs on a wrapper, because a disabled button fires no pointer events; `link={false}`, because a
 * click here places the spell.
 */
const Row = memo(function Row(props: RowProps): JSX.Element {
  const { p, id, needsId, has, onPick } = props
  const openPage = useSpellLink()
  const never = noGemReason(p.name)
  const usable = never === undefined && (!needsId || typeof id === 'number')
  const spell = typeof id === 'number' ? { name: p.name, id } : { name: p.name }
  const note = never === undefined ? rowNote(props, usable) : undefined
  return (
    <Stack direction="row" sx={{ alignItems: 'center', '&:hover': { bgcolor: 'action.hover' } }}>
      <SpellTooltip name={p.name} placement="left" link={false} note={note}>
        <Box data-testid="spell-panel-cell" data-spell={p.name} sx={{ display: 'flex', flex: '1 1 auto', minWidth: 0 }}>
          <Box
            component="button"
            type="button"
            disabled={!usable}
            draggable={usable}
            onDragStart={(e) => startDrag(e, spell)}
            // The second half of a double click would put the same spell in the next gem too.
            onClick={(e) => {
              if (e.detail < 2) onPick(spell)
            }}
            data-testid="spell-panel-spell"
            data-spell={p.name}
            data-has={has ? '1' : '0'}
            sx={{ ...ROW_SX, cursor: usable ? 'grab' : 'default', pointerEvents: usable ? 'auto' : 'none', opacity: never !== undefined ? 1 : !usable ? 0.35 : has ? 0.45 : 1 }}
          >
            <SpellIcon iconId={p.iconId} />
            <Box component="span" sx={{ flex: '1 1 auto', minWidth: 0, display: 'flex', flexDirection: 'column' }}>
              <Typography variant="body2" component="span" sx={{ fontWeight: 600, lineHeight: 1.3 }}>
                {p.name}
              </Typography>
              <RowWords p={p} never={never} />
            </Box>
            {p.gainedAt !== undefined && <RowLevel gainedAt={p.gainedAt} loweredAt={p.loweredAt} />}
          </Box>
        </Box>
      </SpellTooltip>
      {openPage !== null && (
        <IconButton size="small" aria-label={`Open the page of ${p.name}`} title="Open its page" onClick={() => openPage(p.name)} data-testid="spell-panel-page" sx={{ p: 0.25, flexShrink: 0 }}>
          <OpenInNewIcon sx={{ fontSize: 14 }} />
        </IconButton>
      )}
    </Stack>
  )
})

interface PanelRead {
  scope: PanelScope
  source: PanelSource
  sets: SuggestedSets
  list: PanelList
  idOf: (name: string) => number | null | undefined
}

/** What is listed: whose spells, from where, and for which search. */
function usePanelRead({ mine, own, target }: SpellPanelProps, search: string): PanelRead {
  const view = useSpellSetsView()
  const iconOf = useSpellIconOf()
  const scope: PanelScope = view.scope === 'set' && own === undefined ? 'mine' : view.scope
  const sets = scope === 'set' && own !== undefined ? own.sets : mine
  const { classes, level, cap, data } = sets
  const picked = scope === 'all' ? undefined : sets.sets.find((s) => s.kind === view.source)
  const source: PanelSource = picked === undefined ? 'all' : picked.kind
  const { linesOnly, older } = view
  const ref = useMemo(() => spellLineReference(data.spells, classes, level, { cap, linesOnly, older }), [data.spells, classes, level, cap, linesOnly, older])
  const asked: readonly ClassAbbr[] = scope === 'all' ? [] : classes
  const file = useFileSearch(search, asked, source !== 'all' || (scope !== 'all' && classes.length === 0))
  const lead = useMemo((): LineRole | null => {
    const key = target.lead === null ? null : foldName(target.lead)
    const spell = key === null ? undefined : data.spells.find((s) => foldName(s.name) === key)
    return spell === undefined ? null : lineRoleOf(spell)
  }, [target.lead, data.spells])
  const list = useMemo((): PanelList => {
    if (picked !== undefined) return suggestedPanel(picked.label, picked.gems, search)
    return scope === 'all' ? everyClassPanel(data.spells, search, file, iconOf) : linesPanel(ref, search, { lead, file, iconOf })
  }, [picked, scope, data.spells, search, file, iconOf, ref, lead])
  const names = useMemo(() => (target.needsId ? panelNames(list) : NO_NAMES), [list, target.needsId])
  return { scope, source, sets, list, idOf: useSpellIdsFor(names, asked) }
}

const classWords = (classes: readonly ClassAbbr[]): string => (classes.length === 0 ? 'none picked' : classes.join(' / '))

/** Whose spells, and the saved set's own classes when those are the ones. */
function ScopePicker({ mine, own, scope }: Pick<SpellPanelProps, 'mine' | 'own'> & { scope: PanelScope }): JSX.Element {
  const [editing, setEditing] = useState(false)
  const options: { value: PanelScope; label: string }[] = [
    ...(own === undefined ? [] : [{ value: 'set' as const, label: own.classes === undefined ? 'This set: your classes' : `This set: ${classWords(own.classes)}` }]),
    { value: 'mine', label: `Yours: ${classWords(mine.classes)}` },
    { value: 'all', label: 'All classes' }
  ]
  return (
    <>
      <Stack direction="row" spacing={0.5} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
        <TextField
          select
          sx={{ flex: '1 1 200px', minWidth: 0 }}
          size="small"
          label="Spells of"
          value={scope}
          onChange={(e) => setSpellSetsView({ scope: e.target.value as PanelScope })}
          slotProps={{ htmlInput: { 'data-testid': 'spell-panel-scope' } }}
        >
          {options.map((o) => (
            <MenuItem key={o.value} value={o.value}>
              {o.label}
            </MenuItem>
          ))}
        </TextField>
        {scope === 'set' && own !== undefined && (
          <Button size="small" sx={{ minWidth: 0, px: 0.5, flexShrink: 0 }} aria-expanded={editing} aria-label={editing ? "Close this set's classes" : "Change this set's classes"} onClick={() => setEditing(!editing)} data-testid="spell-panel-set-classes-change">
            {editing ? 'Done' : 'Change'}
          </Button>
        )}
      </Stack>
      {scope === 'set' && own !== undefined && editing && (
        <ChipMultiSelect
          options={CLASS_ABBRS}
          value={[...(own.classes ?? [])]}
          onChange={own.set}
          label="This set's classes"
          placeholder="up to three"
          max={MAX_COMBO_SLOTS}
          optionLabel={classDisplayName}
          minWidth={0}
          testId="spell-panel-set-classes"
        />
      )}
    </>
  )
}

/** Where from, and the two chips of the lines. */
function SourcePicker({ sets, source }: { sets: SuggestedSets; source: PanelSource }): JSX.Element {
  const { linesOnly, older } = useSpellSetsView()
  return (
    <>
      <TextField
        select
        fullWidth
        size="small"
        label="From"
        value={source}
        onChange={(e) => setSpellSetsView({ source: e.target.value as PanelSource })}
        slotProps={{ htmlInput: { 'data-testid': 'spell-panel-source' } }}
      >
        <MenuItem value="all">Spell lines: all</MenuItem>
        {sets.sets.map((s) => (
          <MenuItem key={s.kind} value={s.kind}>
            {`Suggested ${s.label}`}
          </MenuItem>
        ))}
      </TextField>
      {source === 'all' && (
        <FilterChips label="Spell lines">
          <FilterChip
            label="Only spells in a line"
            on={linesOnly}
            onChange={(next) => setSpellSetsView({ linesOnly: next })}
            title="Hide spells that are not part of any spell line the app knows (one-off spells)."
            testId="spell-lines-only-lines"
          />
          <FilterChip label="Older spells too" on={older} onChange={(next) => setSpellSetsView({ older: next })} title="List the older spells of each line beside its newest." testId="spell-panel-older" />
        </FilterChips>
      )}
    </>
  )
}

/** Why the list is empty. */
function emptyText({ scope, sets }: PanelRead, search: string): string {
  if (scope === 'all' && search.trim().length < PANEL_SEARCH_MIN) return 'Type a part of a name to search the spells of every class.'
  if (scope !== 'all' && sets.classes.length === 0) return 'Pick your classes in the top line to see their spells.'
  return search.trim() === '' ? 'No spell for these classes at this level yet.' : 'No spell has that in its name.'
}

/** The line over the list: how many, and where a click puts one. */
function CountLine({ read, gem }: { read: PanelRead; gem: number | null }): JSX.Element {
  const { list } = read
  const many = `${String(list.count)} ${list.count === 1 ? 'spell' : 'spells'}${list.more > 0 ? `, ${String(list.more)} more: type more of the name` : ''}`
  return (
    <Stack direction="row" sx={{ justifyContent: 'space-between', columnGap: 1, flexWrap: 'wrap' }}>
      <Typography variant="caption" sx={{ color: 'text.secondary' }} data-testid="spell-panel-count">
        {many}
      </Typography>
      <Typography variant="caption" sx={{ color: gem === null ? 'warning.main' : 'text.secondary' }} data-testid="spell-panel-into">
        {gem === null ? 'Set full: pick a gem first' : `A click fills gem ${String(gem + 1)}`}
      </Typography>
    </Stack>
  )
}

/** The arrows step through the spells, from the search box down. */
function stepRows(e: KeyboardEvent<HTMLElement>): void {
  const step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0
  if (step === 0) return
  const from = e.target as HTMLElement
  const inSearch = from.matches('input[data-testid="spell-panel-search"]')
  const rows = [...e.currentTarget.querySelectorAll<HTMLElement>('[data-testid="spell-panel-spell"]:not(:disabled)')]
  const at = rows.indexOf(from)
  if (at === -1 && !(inSearch && step === 1)) return
  e.preventDefault()
  if (at === 0 && step === -1) e.currentTarget.querySelector<HTMLElement>('input[data-testid="spell-panel-search"]')?.focus()
  else rows.at(Math.min(at + step, rows.length - 1))?.focus()
}

/** The groups of spells in their own scroll box. */
function Rows({ read, target, children }: { read: PanelRead; target: PanelTarget; children: ReactNode }): JSX.Element {
  const moved = usePointerMoved()
  const box = useRef<HTMLDivElement>(null)
  const latest = useRef(target)
  useEffect(() => {
    latest.current = target
  })
  // Another gem was clicked: its job is at the top now.
  useLayoutEffect(() => {
    if (box.current !== null) box.current.scrollTop = 0
  }, [target.lead])
  const [onPick] = useState(() => (spell: { name: string; id?: number }): void => {
    const { gem, place } = latest.current
    if (gem !== null) place(gem, spell)
  })
  const held = new Set(target.names.flatMap((n) => (n === null ? [] : [panelKey(n)])))
  return (
    <Box ref={box} data-testid="spell-panel-list" sx={{ flex: '1 1 auto', minHeight: 0, overflow: 'auto', mt: 0.5, ...restingSx(moved) }}>
      {read.list.groups.map((g) => (
        <Box key={g.key} sx={{ mb: 0.5 }}>
          <Typography variant="overline" component="div" sx={{ color: 'text.secondary', lineHeight: 1.8 }} data-testid="spell-lines-group" data-role={g.key}>
            {`${g.label} (${String(g.rows.length)})`}
          </Typography>
          {g.rows.map((r) => (
            <Row key={r.name} p={r} id={read.idOf(r.name)} needsId={target.needsId} has={held.has(panelKey(r.name))} onPick={onPick} />
          ))}
        </Box>
      ))}
      {children}
    </Box>
  )
}

export default function SpellPanel(p: SpellPanelProps): JSX.Element {
  // the search rides the history entry a link leaves (lib/viewHistory.ts)
  const [search, setSearch] = useHistoryState('spellLines', 'panelFind', '')
  const read = usePanelRead(p, search)
  return (
    <Box data-testid="spell-panel" role="region" aria-label="Spells to pick from" onKeyDown={stepRows} sx={{ border: 1, borderColor: 'divider', borderRadius: 1, p: 1, minWidth: 0, position: 'sticky', top: 0, display: 'flex', flexDirection: 'column', maxHeight: 'max(440px, calc(100vh - 124px))' }}>
      <Stack spacing={1}>
        <ScopePicker mine={p.mine} own={p.own} scope={read.scope} />
        {read.scope !== 'all' && <SourcePicker sets={read.sets} source={read.source} />}
        <SearchField
          query={search}
          onChange={setSearch}
          placeholder="Find a spell"
          testid="spell-panel-search"
          clearTestid="spell-panel-search-clear"
          ariaLabel="Find a spell by name"
          clearLabel="Clear the spell search"
          sx={{ width: '100%' }}
        />
        <CountLine read={read} gem={p.target.gem} />
      </Stack>
      <Rows read={read} target={p.target}>
        {read.list.count === 0 && (
          <Typography variant="body2" sx={{ color: 'text.secondary', py: 1 }} data-testid="spell-panel-empty">
            {emptyText(read, search)}
          </Typography>
        )}
        {read.list.count > 0 && (
          <Typography variant="caption" component="p" sx={{ color: 'text.secondary' }}>
            {p.target.needsId ? 'Faded: already in this set, or not in your spell file.' : 'Faded: already in this set.'}
          </Typography>
        )}
      </Rows>
    </Box>
  )
}
