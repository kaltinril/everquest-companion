// pets/PetsWish.tsx: the pet wishlist (owner F4, 2026-12-04): what the pets could use that the
// character does not own, biggest gain for the pet's whole set first (petWish.ts), with where it drops (the
// mob opens on Mobs, the zone on Maps, both with a Back). Add puts it on the app's own Wish list,
// so it shows on the Wish list tab and the World map's Wish list layer.

import { memo, useContext, useDeferredValue, useMemo, type JSX } from 'react'
import { Box, CircularProgress, Paper, Stack, Table, TableBody, TableCell, TableHead, TableRow, Typography } from '@mui/material'
import { memoLast } from '@shared/gapMemo'
import { petSlotCount } from '@shared/pets/petFacts'
import { filterPetWish, petWishView, type PetWishRow, type PetWishView } from '@shared/pets/petWish'
import { wornCandidates } from '@shared/pets/petPlan'
import { namesUpNumbersDown, sortByColumn, TABLE_SORT_KEYS, type SortValue } from '@shared/tableSort'
import { useColumnSort, type ColumnSortSpec } from '../../lib/useTableSort'
import { SortHeadCell } from '../../lib/SortHeadCell'
import { CellLink } from '../../lib/CellLink'
import { useGearIndex } from '../gear/gearData'
import { EraFilterChip } from '../../components/EraFilterChip'
import { HiddenByFiltersNote } from '../../components/HiddenByFiltersNote'
import { usePetEra } from './usePetEra'
import { dropMobTarget, dropZoneTarget } from '../gear/dropLinks'
import { useWishlist } from '../wishlist/useWishlist'
import WishToggle from '../wishlist/WishToggle'
import { wishFromGear } from '../wishlist/wishSearch'
import { CopyButton } from '../combat/CopyButton'
import { ITEM_NAME_EXTRA, ItemName, MODE_WORD, PetsNavContext, type PetsFilter } from './petsBits'
import type { PetsData } from './usePets'
import { MUI_TABLE_METRICS, type FitColumn } from '../../lib/columnFit'
import { TABLE_WIDTH_KEYS } from '../../lib/columnResize'
import { ColumnResizeScope, useColumnWidths } from '../../lib/useColumnResize'
import { useColumnFit } from '../../lib/useColumnFit'
import { FitColGroup, fitTableSx } from '../../lib/FitColGroup'

type Col = 'item' | 'wears' | 'score' | 'gain' | 'mob' | 'zone' | 'wish'
const SORT: ColumnSortSpec<Col> = { keys: ['item', 'wears', 'score', 'gain', 'mob', 'zone', 'wish'], initial: null, natural: namesUpNumbersDown<Col>(['item', 'wears', 'mob', 'zone']) }

/** A score as the cards say it; one decimal under 10, so a small gain never reads as +0. */
const points = (n: number): string => (n < 10 ? n.toFixed(1) : String(Math.round(n)))
const gainText = (gain: number): string => `+${points(gain)}`

/** Each column as wide as its header and widest cell, up to its kind's max (`lib/columnFit.ts`, owner 2026-12-12). */
const WISH_IDS: readonly Col[] = ['item', 'wears', 'score', 'gain', 'mob', 'zone', 'wish']
/** The copy button after a zone (24) and the compact wish button (66, "Remove"). */
const COPY_PX = 28
const WISH_FIT: readonly FitColumn<PetWishRow>[] = [
  { id: 'item', label: 'Item', kind: 'name', sortable: true, extra: ITEM_NAME_EXTRA, cell: (r) => r.row.name },
  { id: 'wears', label: 'Wears', kind: 'place', sortable: true, cell: (r) => r.slot },
  { id: 'score', label: 'Score', kind: 'number', sortable: true, cell: (r) => points(r.score) },
  { id: 'gain', label: 'Gain', kind: 'number', sortable: true, cell: (r) => gainText(r.gain) },
  { id: 'mob', label: 'Drops from', kind: 'place', sortable: true, cell: (r) => r.row.dropMobs?.[0] ?? 'not on a mob page' },
  { id: 'zone', label: 'Zone', kind: 'place', sortable: true, extra: COPY_PX, cell: (r) => r.row.dropZones?.[0] ?? '' },
  { id: 'wish', label: 'Wish list', kind: 'control', sortable: true, extra: 66 }
]

function DropCells({ r }: { r: PetWishRow }): JSX.Element {
  const nav = useContext(PetsNavContext)
  const mob = r.row.dropMobs?.[0]
  const zone = r.row.dropZones?.[0]
  const zoneTarget = zone ? dropZoneTarget(zone) : null
  const where = [mob, zone].filter(Boolean).join(', ')
  return (
    <>
      <TableCell>
        {mob ? (nav.openMob ? <CellLink text={mob} onOpen={() => nav.openMob?.(dropMobTarget(mob, r.row.dropPages?.[0] ?? ''))} /> : mob) : <Typography variant="caption" color="text.secondary">not on a mob page</Typography>}
      </TableCell>
      <TableCell sx={{ whiteSpace: 'nowrap' }}>
        {zone && zoneTarget && nav.openZone ? <CellLink text={zone} onOpen={() => nav.openZone?.(zoneTarget)} /> : (zone ?? '')}
        {where && <CopyButton getText={() => `${r.row.name} - ${where}`} title="Copy where it drops" />}
      </TableCell>
    </>
  )
}

/** Why the list is empty. */
function noneText({ refused, listed, notOut }: { refused: boolean; listed: number; notOut: number }): string {
  if (refused) return 'The item data could not be read, so nothing can be listed.'
  if (listed > 0) return 'No wishlist item matches. Clear the search and slot to see them all.'
  return `Nothing ${notOut > 0 ? 'that is out yet' : 'you could go get'} beats your pet's best set.`
}

const LAST = memoLast<PetWishView>()

/** The list for these pets, kept outside React like Best gear's plan (usePetPlan.ts): it searches a set for every item in the game. */
function useWishView(d: PetsData, rows: ReturnType<typeof useGearIndex>['rows'], era: ReturnType<typeof usePetEra>): PetWishView {
  const owned = useMemo(() => [...d.storage, ...wornCandidates(d.worn)], [d.storage, d.worn])
  const slots = petSlotCount(d.mine)
  const { rule, ctx } = d.setup
  const { mode } = d
  return useMemo(
    // Nothing is hidden without a way back (owner, 2026-12-15): how many Current era alone keeps off this list.
    () => LAST([rows, d.storage, d.worn, rule, ctx, mode, slots, era.hidden, era.releasesOnly, era.eraOnly], () => petWishView({ index: rows, owned, rule, ctx, mode, slots, hidden: era.hidden }, era.eraOnly ? era.releasesOnly : undefined)),
    [rows, owned, d.storage, d.worn, rule, ctx, mode, slots, era]
  )
}

/** The card draws first and the list follows: the search is worked out over the deferred data, so a click on the tab answers at once. */
export function PetsWish({ d, filter }: { d: PetsData; filter: PetsFilter }): JSX.Element {
  // The Pet Den's one Era choice (its chip on Best in slot and on this card, `usePetEra`).
  const era = usePetEra()
  const later = useDeferredValue<PetsData | null>(d, null)
  const laterEra = useDeferredValue(era)
  return (
    <Paper variant="outlined" sx={{ p: 2 }} data-testid="pets-wish">
      <Stack direction="row" sx={{ gap: 1.5, alignItems: 'baseline', flexWrap: 'wrap', mb: 1 }}>
        <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>Pet wishlist</Typography>
        {/* The Pet Den's one Era choice, the same chip as on Best in slot (owner, 2026-12-14), its "not out yet" row too. */}
        <EraFilterChip tab="pets" later={!era.eraOnly} onLater={(on) => era.setEraOnly(!on)} place="wish" />
      </Stack>
      {later?.ready !== true ? <CircularProgress size={14} data-testid="pets-wish-loading" /> : <WishTable d={later} filter={filter} era={laterEra} />}
    </Paper>
  )
}

const WishTable = memo(function WishTable({ d, filter, era }: { d: PetsData; filter: PetsFilter; era: ReturnType<typeof usePetEra> }): JSX.Element {
  const index = useGearIndex()
  const wishes = useWishlist()
  const wished = useMemo(() => new Set(wishes.list.entries.map((e) => e.itemKey)), [wishes.list])
  const { rows: all, hidden: notOut } = useWishView(d, index.rows, era)
  const sort = useColumnSort(TABLE_SORT_KEYS.petsWish, SORT)
  const rows = useMemo(() => {
    const valueOf = (r: PetWishRow, k: Col): SortValue =>
      k === 'item' ? r.row.name : k === 'wears' ? r.slot : k === 'score' ? r.score : k === 'gain' ? r.gain : k === 'mob' ? (r.row.dropMobs?.[0] ?? null) : k === 'zone' ? (r.row.dropZones?.[0] ?? null) : wished.has(r.row.key) ? 1 : 0
    return sortByColumn(filterPetWish(all, filter.slot, filter.query), sort.sort, valueOf, (r) => r.row.name)
  }, [all, filter, sort.sort, wished])
  const head = (c: Col, label: string, right = false): JSX.Element => (
    <SortHeadCell col={c} state={sort} align={right ? 'right' : 'left'} testid={`pets-wish-sort-${c}`}>{label}</SortHeadCell>
  )
  const widths = useColumnWidths(TABLE_WIDTH_KEYS.petsWish)
  const fit = useColumnFit(WISH_FIT, all, MUI_TABLE_METRICS, widths.user)
  return (
    <>
      <Stack direction="row" sx={{ gap: 1.5, alignItems: 'baseline', flexWrap: 'wrap', mb: 1 }}>
        <Typography variant="caption" color="text.secondary" data-testid="pets-wish-note">{`Go get these: each makes your pet's whole set better than what you own can (${MODE_WORD[d.mode]}), ${String(rows.length)} shown`}</Typography>
        <HiddenByFiltersNote count={notOut} reason="not out yet" onShow={() => era.setEraOnly(false)} testId="pets-wish-not-out-hidden" />
      </Stack>
      {rows.length === 0 && <Typography variant="body2" color="text.secondary" data-testid="pets-wish-none">{noneText({ refused: index.refused, listed: all.length, notOut })}</Typography>}
      <Box sx={{ overflow: 'auto', maxHeight: 480 }}>
        <ColumnResizeScope widths={widths} cols={WISH_FIT} ids={WISH_IDS} flex="item" fit={fit} testId="pets-wish">
          <Table size="small" stickyHeader data-testid="pets-wish-table" sx={fitTableSx(fit)}>
            <FitColGroup ids={WISH_IDS} fit={fit} flex="item" />
            <TableHead>
              <TableRow>{head('item', 'Item')}{head('wears', 'Wears')}{head('score', 'Score', true)}{head('gain', 'Gain', true)}{head('mob', 'Drops from')}{head('zone', 'Zone')}{head('wish', 'Wish list')}</TableRow>
            </TableHead>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.row.key} data-testid="pets-wish-row">
                  <TableCell><ItemName label={r.row.name} /></TableCell>
                  <TableCell sx={{ color: 'text.secondary' }}>{r.slot}</TableCell>
                  <TableCell align="right">{points(r.score)}</TableCell>
                  <TableCell align="right" sx={{ color: 'success.main' }}>{gainText(r.gain)}</TableCell>
                  <DropCells r={r} />
                  <TableCell>
                    <WishToggle
                      name={r.row.name}
                      wished={wished.has(r.row.key)}
                      compact
                      testId="pets-wish-toggle"
                      onToggle={() => (wished.has(r.row.key) ? wishes.remove(r.row.key) : wishes.add(wishFromGear(r.row, Date.now())))}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </ColumnResizeScope>
      </Box>
    </>
  )
})
