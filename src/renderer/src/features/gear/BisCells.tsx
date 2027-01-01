// gear/BisCells.tsx — THE SHEET: one card per cell of the character sheet with the item the board
// picks, its icon and why; a hover compares it with what is worn there and says where it drops
// (BisCompare.tsx); a click shows the next five. The cards' pieces are BisParts.tsx, shared with the
// Pet Den's sheet. Below it, the loadout's totals against what is worn.
//
// The owner's R1 pass (2026-11-24): the worn line and the source line left the card (the hover and
// the item window carry them); the card gained the item icon, a "+" that adds to the wish list, and
// an amber border when the slot's best is not what is worn; a worn runner-up is highlighted.
//
// THE LOCK (owner, 2026-12-14: *"a Lock icon on each suggestion (primary and the 5 next bests) so someone can say no, i
// want this item always in this slot"* and *"if their item isn't in the top 5 comparison to lock, a "lock worn"
// button"*): beside "+" and Exclude on the pick and on each Next best row; "Lock worn" under the Next best list when the
// item worn in the slot is neither the pick nor one of the five. Never on Ammo (its pick follows the bow).
//
// THE "$" (owner, 2026-12-14: *"can we add a dollar sign to indicate the item is purchaseable from bazaar or other
// players and dropable?"*): a chip among the pick's tags and the same mark after a Next best name, for an item players
// can trade (Attunable counts) that a mob drops (`BisTags.tradeTag`, the rule in shared/itemTrade.ts).
//
// THE "?" (owner, 2026-12-15: *"if we do not know where to get an item, put a ? ..."*): its own tag beside the "$" when
// nothing the data knows gives the item (`BisTags.unknownSourceTag`). A held item a newer one replaced (the sheet leaves
// an unheld one out) is tagged "replaced by X" (`BisTags.replacedTag`).

import { useMemo, useState, type JSX, type MouseEvent } from 'react'
import { Button, Stack, Typography } from '@mui/material'
import LockIcon from '@mui/icons-material/Lock'
import type { ClassAbbr } from '@shared/classCombo'
import type { BisCell, BisPick, BisSheet } from '@shared/planner/bisSheet'
import type { ObtainNote } from '@shared/planner/bisObtainable'
import type { Amplifier } from '@shared/planner/bisAmplify'
import { fitsCell, isLoreRow } from '@shared/planner/bisSheet'
import { lockable, type BisLocks } from '@shared/planner/bisLocks'
import type { GearRow } from '@shared/planner/gear'
import { gearRatio } from '@shared/planner/gearScale'
import type { TierSetup } from '@shared/planner/tierChips'
import { REVAMP_ERA_TAGS, weaponKindOf, type TierModel } from '@shared/planner/tierWeights'
import type { PlanSlotId } from '@shared/planner/types'
import { ownedNote } from '@shared/owned'
import BisCompare, { LeftOutLine, WornBetterLine, type WornCell } from './BisCompare'
import { handsSwingWorn } from './gearCompare'
import { ItemLine, NextBestList, NextBestRow, SheetCard, SheetGrid, SwapMenu, type CardMove, type ItemDoors, type LockDoor } from './BisParts'
import { CardTags, marksOf, nameBadges, ownedTag, replacedTag, type CardTag } from './BisTags'
import { rankTags } from './WornRank'
import { upgradeTo } from '@shared/planner/ownRank'
import { useLootedItem } from '../../lib/lootedByYou'
import { swapTargets } from '@shared/planner/bisArrange'
import { amplifyText } from './bisAmplifyText'
import { bowText } from './bisBowText'
import { handSwingText, handsWeaponText, shownPick, wornBetterText } from './bisHandsText'
import { SKILL_MOD_UNITS, placeText } from './bisModText'
import { arrowText, cellLabel, hasteNote, skillModBlockText, skillModLabel, skillModNote, termText, weaponSkillText } from './bisText'
import { skillModBlocks, skillModParts, withoutSkillMods } from '@shared/planner/bisSkillMods'
import type { SkillMod } from '@shared/planner/skillMod'
import { weaponSkillGap } from '@shared/planner/meleeModel'
import { isAnyCell } from '@shared/planner/types'
import { statsWithWorn, wornLine } from '@shared/planner/wornEffect'

export type { WornCell } from './BisCompare'

export interface BisCellsProps extends ItemDoors {
  sheet: BisSheet
  worn: ReadonlyMap<PlanSlotId, WornCell>
  model: TierModel
  setup: TierSetup
  classes: readonly ClassAbbr[]
  owned: ReadonlyMap<string, number>
  /** keys held only in the collection book (gearOwnership `collectionOnlyKeys`): tagged "in collection" */
  collected?: ReadonlySet<string>
  /** the slider's tier: every item on the sheet, worn ones too, is scaled to it */
  plus: number
  /** the slider's Amplified box is on (+11 only): the hover says so beside the tier */
  amplified?: boolean
  /** item haste that can still count (`itemHasteRoom`), for the hover's worn score */
  hasteRoom?: number
  /** the board's Level box, for the compare's STA note */
  level?: number
  /** with Obtainable on: why a kept item was not judged by level, a recipe makes it or nothing states one (`planner/bisObtainable`) */
  obtainNote?: (row: GearRow) => ObtainNote | null
  /** the player swaps the picks in two cells (`planner/bisArrange.ts`); absent, the cards do not move */
  onSwap?: (a: PlanSlotId, b: PlanSlotId) => void
  /** the best Amplification exaltation for an item in a cell (`planner/bisAmplify.ts`) */
  amplify: Amplifier
  /** the locks (`planner/bisLocks.ts`); absent, no card has a lock */
  locks?: SheetLocks
}

/** What the cards need to draw and change the locks. */
export interface SheetLocks {
  locks: BisLocks
  /** lock `row` in `cell`, or unlock the cell when `row` is what is locked there */
  onToggle: (cell: PlanSlotId, row: GearRow) => void
  onUnlock: (cell: PlanSlotId) => void
  /** why the locks cannot change now (no character yet); null when they can */
  blocked: string | null
  /** a locked key's item name, for a lock the sheet could not keep */
  nameOf: (key: string) => string
}

/** The lock button for `row` in `cell`; none on a sheet without locks, or on Ammo. */
function lockOf(cell: PlanSlotId, row: GearRow, locks: SheetLocks | undefined): LockDoor | undefined {
  if (locks === undefined || !lockable(cell)) return undefined
  return { locked: locks.locks[cell] === row.key, onToggle: () => locks.onToggle(cell, row), blocked: locks.blocked }
}

/** Aiming for targets, the rest of the loadout already reaches them: the item is here by the tier board. */
const NO_TARGET_NEEDS_IT = 'Your targets do not need this slot; this is the best by your tiers.'

/** Why the item is here, in stats. The skill mods have a line of their own (`SkillModLine`), so they are not said twice. */
function reasonsText(cell: BisCell, pick: NonNullable<BisCell['pick']>): string {
  if (cell.aim !== undefined && pick.reasons.length === 0 && pick.damageFirst === undefined) return NO_TARGET_NEEDS_IT
  return withoutSkillMods(pick.reasons).map((t) => termText(pick.row, t)).join('  ·  ')
}

/**
 * What a pick's or a runner-up's skill mods count as (owner, 2026-12-14: *"i don't see what the skill mod is doing"*):
 * `Block 3% ≈ +1 AC, +0.4 score (est.)`, the Plan hover's full sentence as its hover.
 */
function modLabel(mods: readonly SkillMod[] | undefined, props: Pick<BisCellsProps, 'setup' | 'model'>): string | undefined {
  return skillModLabel(skillModParts(mods, { setup: props.setup, units: props.model.units, conv: props.model.conv }))
}

/** The item's combat mods that count nothing here, and why (Malkil, 2026-12-27); targets count none, whatever the board. */
function modBlocked(row: GearRow, cell: BisCell, props: Pick<BisCellsProps, 'setup' | 'model'>): string | undefined {
  if (cell.cell === 'AMMO' || cell.aim !== undefined) return undefined
  return skillModBlockText(skillModBlocks(row.skillMods, { setup: props.setup, units: props.model.units, conv: props.model.conv }))
}

function ModBlockedLine({ text }: { text: string | undefined }): JSX.Element | null {
  if (text === undefined) return null
  return <Typography variant="caption" sx={{ color: 'text.disabled' }} data-testid="bis-skill-mod-blocked">{text}</Typography>
}

function SkillModLine({ mods, label }: { mods: readonly SkillMod[] | undefined; label: string | undefined }): JSX.Element | null {
  if (label === undefined) return null
  return <Typography variant="caption" title={`${skillModNote(mods) ?? ''}. ${SKILL_MOD_UNITS}`} sx={{ color: 'text.secondary' }} data-testid="bis-skill-mod-estimate">{label}</Typography>
}

/** A bow in RANGE, its own stats and the ratio with the sheet's arrow (`bowText`); null for anything else, or in another cell. */
const bowIn = (row: GearRow, cell: PlanSlotId, model: TierModel): ReturnType<typeof bowText> => (cell === 'RANGE' ? bowText(row, model.arrow) : undefined)

const KIND_LABEL = { '1h': 'one-hander', '2h': 'two-hander', ranged: 'ranged' } as const

/** The untrained-weapon warning for a row in a cell where it swings (never an Any cell); undefined when none. */
function skillWarning(row: GearRow, cell: PlanSlotId, model: TierModel): string | undefined {
  if (isAnyCell(cell)) return undefined
  const gap = weaponSkillGap(row.skill, model.melee.skills)
  return gap === undefined ? undefined : weaponSkillText(gap)
}

/** Is this row what the dump says is worn in the cell? By key when the data knows the worn item, else by name. */
function isWorn(row: GearRow, worn: WornCell | undefined): boolean {
  if (worn === undefined) return false
  return worn.row !== undefined ? worn.row.key === row.key : worn.name.toLowerCase() === row.name.toLowerCase()
}

const OBTAIN_TAGS: Record<ObtainNote, CardTag> = {
  unknown: { label: 'level unknown', color: 'default', title: 'Obtainable: no mob, zone or quest that gives this states a level (sold, unwitnessed, or a quest whose items state none), so it is kept.' },
  crafted: { label: 'crafted', color: 'default', title: 'Obtainable: a tradeskill recipe makes this, so it is kept whatever its drops say (the item or its materials can be bought).' }
}

/** "owned", or "in collection" for a piece only the book holds. */
const heldTag = (collected: ReadonlySet<string> | undefined, key: string): CardTag => ownedTag(collected?.has(key) === true ? ownedNote('collection') : null)

/** With Obtainable on, an item kept without a level verdict says why; one held or worn needs no excuse. */
function levelTags(row: GearRow, kept: { worn: boolean; held: boolean }, obtainNote: ((row: GearRow) => ObtainNote | null) | undefined): CardTag[] {
  const note = kept.worn || kept.held ? null : (obtainNote?.(row) ?? null)
  return note === null ? [] : [OBTAIN_TAGS[note]]
}

function Tags({ cell, owned, collected, worn, rank, obtainNote }: { cell: BisCell; rank: CardTag[]; owned: ReadonlyMap<string, number>; collected?: ReadonlySet<string>; worn: boolean; obtainNote?: (row: GearRow) => ObtainNote | null }): JSX.Element | null {
  const looted = useLootedItem()
  const row = cell.pick?.row
  if (row === undefined) return null
  const kind = weaponKindOf(row.skill)
  const tags: CardTag[] = []
  if (worn) tags.push({ label: 'worn', color: 'success' })
  tags.push(...rank)
  if (isLoreRow(row)) tags.push({ label: 'Lore', color: 'warning' })
  const held = (owned.get(row.key) ?? 0) > 0
  if (!worn && held) tags.push(heldTag(collected, row.key))
  tags.push(...marksOf(row, looted))
  // the place chip (Raid / Dungeon Crawl loot) next to owned, Lore, "$" and "?" (owner, 2026-12-15)
  const placeAt = tags.length
  if (row.eraTag !== undefined && REVAMP_ERA_TAGS.has(row.eraTag)) tags.push({ label: 'Legends revamp', color: 'info' })
  if (row.classes.length === 0) tags.push({ label: 'classes not stated', color: 'warning' })
  if (kind !== null) tags.push({ label: KIND_LABEL[kind], color: 'default' })
  tags.push(...levelTags(row, { worn, held }, obtainNote))
  return <CardTags tags={tags} item={row} placeAt={placeAt} />
}

/** The rows under a card: the next five, then the best item with a skill mod when it is further down (`BisCell.modItem`). */
const shownNext = (cell: BisCell): BisPick[] => [...cell.runnersUp, ...(cell.modItem === undefined || cell.modItem.listed ? [] : [cell.modItem.pick])]

/**
 * "Lock worn" (owner, 2026-12-14: *"if their item isn't in the top 5 comparison to lock, a "lock worn" button"*): the item
 * worn here, known to the item data, is neither the pick nor one of the next five, so no lock of theirs reaches it.
 */
function LockWorn({ cell, worn, locks }: { cell: BisCell; worn: WornCell | undefined; locks: SheetLocks | undefined }): JSX.Element | null {
  const row = worn?.row
  if (locks === undefined || row === undefined || !lockable(cell.cell) || !fitsCell(row, cell.cell)) return null
  if (cell.pick?.row.key === row.key || shownNext(cell).some((r) => r.row.key === row.key)) return null
  return (
    <Button
      size="small"
      variant="outlined"
      startIcon={<LockIcon sx={{ fontSize: 16 }} />}
      disabled={locks.blocked !== null}
      title={locks.blocked ?? `Lock ${row.name}, the item you wear here: always in this slot`}
      data-testid="bis-lock-worn"
      onClick={(e: MouseEvent) => {
        e.stopPropagation()
        locks.onToggle(cell.cell, row)
      }}
      sx={{ alignSelf: 'flex-start', mt: 0.5 }}
    >
      Lock worn
    </Button>
  )
}

/** A lock the sheet could not keep (the item is gone from the data, it no longer fits, or another lock holds its copy): said, with its way out. */
function UnmetLock({ cell, locks }: { cell: BisCell; locks: SheetLocks | undefined }): JSX.Element | null {
  const key = locks?.locks[cell.cell]
  if (locks === undefined || key === undefined || cell.locked === true) return null
  return (
    <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }} data-testid="bis-lock-unmet">
      <Typography variant="caption" sx={{ color: 'warning.main' }}>{`Locked ${locks.nameOf(key)} could not be placed here.`}</Typography>
      <Button
        size="small"
        onClick={(e: MouseEvent) => {
          e.stopPropagation()
          locks.onUnlock(cell.cell)
        }}
        sx={{ minWidth: 0, p: 0, fontSize: 12 }}
      >
        Unlock
      </Button>
    </Stack>
  )
}

/** The best exaltation for the item's +11 Amplification slot (Malkil, 2027-01-01): blue when it is another item's. */
function AmplifyLine({ pick, cell, props }: { pick: BisPick; cell: BisCell; props: Pick<BisCellsProps, 'amplify' | 'worn'> }): JSX.Element | null {
  const best = props.amplify(cell, pick)
  if (best === undefined) return null
  const worn = props.worn.get(cell.cell)
  return (
    <Typography variant="caption" sx={{ color: best.donor === undefined ? 'text.disabled' : 'info.main' }} data-testid="bis-amplify">
      {amplifyText(best, isWorn(pick.row, worn) ? worn : undefined)}
    </Typography>
  )
}

/** A weapon worn in Hands, on its HANDS card and Next best row: its own DMG, delay and ratio, which an empty hand swings. */
function HandsWeaponLine({ row, cell }: { row: GearRow; cell: PlanSlotId }): JSX.Element | null {
  const text = cell === 'HANDS' ? handsWeaponText(row) : undefined
  return text === undefined ? null : <Typography variant="caption" sx={{ color: 'text.secondary' }} data-testid="bis-hands-weapon">{text}</Typography>
}

/** The ratio a Next best row is ranked by first, a bow's own beside it when an arrow is counted. */
function RatioNote({ pick, cell, model }: { pick: BisPick; cell: PlanSlotId; model: TierModel }): JSX.Element | null {
  if (pick.damageFirst === undefined) return null
  const alone = model.arrow === undefined ? undefined : bowIn(pick.row, cell, model)
  const [own, counts] = [gearRatio(pick.row.stats)?.toFixed(2), pick.damageFirst.toFixed(2)]
  const said = alone !== undefined ? `ratio ${counts} (bow alone ${alone.ownRatio})` : own === undefined || own === counts ? `ratio ${counts}` : `ratio ${own}, counts ${counts}`
  return (
    <Typography variant="caption" sx={{ color: 'info.main', fontVariantNumeric: 'tabular-nums' }} data-testid="bis-next-ratio">
      {said}
    </Typography>
  )
}

/** A Next best row's notes: replaced, untrained, its ratio (a bow's own beside it), its skill mod, and its place when it is shown for the mod. */
function nextNotes(r: BisPick, cell: BisCell, props: BisCellsProps): JSX.Element | null {
  const warn = skillWarning(r.row, cell.cell, props.model)
  const estimate = modLabel(r.skillMods, props)
  const blocked = modBlocked(r.row, cell, props)
  const replaced = replacedTag(r.row)
  const fists = cell.cell === 'HANDS' ? handsWeaponText(r.row) : undefined
  if (replaced === null && [warn, r.damageFirst, estimate, blocked, fists, props.amplify(cell, r)].every((x) => x === undefined)) return null
  return (
    <>
      {replaced !== null && (
        <Typography variant="caption" title={replaced.title} sx={{ color: 'warning.main' }} data-testid={replaced.testId}>{replaced.label}</Typography>
      )}
      {warn !== undefined && (
        <Typography variant="caption" title={warn} sx={{ color: 'warning.main' }} data-testid="bis-skill-warning">untrained</Typography>
      )}
      <RatioNote pick={r} cell={cell.cell} model={props.model} />
      <HandsWeaponLine row={r.row} cell={cell.cell} />
      <SkillModLine mods={r.skillMods} label={estimate} />
      <ModBlockedLine text={blocked} />
      <AmplifyLine pick={r} cell={cell} props={props} />
      {cell.modItem?.pick === r && <Typography variant="caption" sx={{ color: 'text.disabled' }} data-testid="bis-mod-place">{placeText(cell.modItem.place, cell.modItem.of)}</Typography>}
    </>
  )
}

/** The next five, the worn one marked, each with its own hover against what is worn. */
function NextBest({ cell, worn, props, onInner }: { cell: BisCell; worn: WornCell | undefined; props: BisCellsProps; onInner: (on: boolean) => void }): JSX.Element {
  const looted = useLootedItem()
  return (
    <NextBestList empty={cell.runnersUp.length === 0} onInner={onInner}>
      {shownNext(cell).map((r) => (
          <NextBestRow
            key={r.row.key}
            row={r.row}
            mark={isWorn(r.row, worn) ? 'worn' : undefined}
            badges={nameBadges(r.row, looted)}
            score={r.score}
            doors={props}
            lock={lockOf(cell.cell, r.row, props.locks)}
            compare={<BisCompare cell={{ ...cell, pick: { ...r, reasons: [] } }} worn={worn} fromHands={handsSwingWorn(cell.cell, (at) => props.worn.get(at))} model={props.model} setup={props.setup} classes={props.classes} plus={props.plus} amplified={props.amplified} hasteRoom={props.hasteRoom} level={props.level} label="Next best:" best={props.amplify(cell, r)} />}
            notes={nextNotes(r, cell, props)}
          />
      ))}
      <LockWorn cell={cell} worn={worn} locks={props.locks} />
    </NextBestList>
  )
}

/** Why a cell is empty: closed by a two-hander, a hand swinging the weapon worn in Hands (Celestial Fists), or nothing helps. */
function emptyCellText(cell: BisCell): string {
  if (cell.closedByTwoHander === true) return 'Closed: the two-hander in Primary scores more than a one-hander and an offhand.'
  if (cell.swingsFromHands !== undefined) return handSwingText(cell.swingsFromHands.row)
  return 'Nothing you could wear here adds to your board.'
}

/** Why the hand is empty though the weapon worn there is better today; nothing about one the player excluded. */
function wornBetter(cell: BisCell, props: BisCellsProps): string | undefined {
  const worn = props.worn.get(cell.cell)
  if (cell.pick !== undefined || props.excluded.keys.has(worn?.row?.key ?? '')) return undefined
  return wornBetterText({ swing: cell.swingsFromHands?.row, worn, hands: props.worn.get('HANDS'), plus: props.plus })
}

/** An empty hand's swing of the weapon in Hands, said as a weapon in the hand is: why it is here, and that damage comes first. */
function SwingLines({ swing }: { swing: NonNullable<BisCell['swingsFromHands']> }): JSX.Element {
  return (
    <>
      <Typography variant="caption" sx={{ color: 'text.secondary' }} data-testid="bis-hand-swing">{swing.reasons.map((t) => termText(swing.row, t)).join('  ·  ')}</Typography>
      <DamageFirstLine ratio={swing.damageFirst} />
    </>
  )
}

/** The ratio a weapon is ranked by first, as it counts in its slot (the reason line above says it from the item's own). */
function DamageFirstLine({ ratio }: { ratio: number | undefined }): JSX.Element | null {
  if (ratio === undefined) return null
  return (
    <Typography variant="caption" sx={{ color: 'info.main' }} data-testid="bis-damage-first">
      {`Damage first: ratio counts ${ratio.toFixed(2)} (weapon ratio is your top-tier stat, so stats only break a tie)`}
    </Typography>
  )
}

/** The card of a cell left empty: why, and for a hand the weapon in Hands swings in, that swing. */
function EmptyBody({ cell, props }: { cell: BisCell; props: BisCellsProps }): JSX.Element {
  return (
    <>
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        {emptyCellText(cell)}
      </Typography>
      <WornBetterLine text={wornBetter(cell, props)} />
      {cell.swingsFromHands !== undefined && <SwingLines swing={cell.swingsFromHands} />}
      <UnmetLock cell={cell} locks={props.locks} />
    </>
  )
}

/** The card's item half: the pick with its icon, tags and why, or why the cell is empty. */
function CardBody({ cell, props, pickWorn }: { cell: BisCell; props: BisCellsProps; pickWorn: boolean }): JSX.Element {
  const pick = cell.pick
  const wornHere = props.worn.get(cell.cell)
  if (pick === undefined) return <EmptyBody cell={cell} props={props} />
  const note = hasteNote(statsWithWorn(pick.row).HASTE, pick.hasteCounted, cell.otherHaste)
  const untrained = skillWarning(pick.row, cell.cell, props.model)
  const bow = bowIn(pick.row, cell.cell, props.model)
  const worn = wornLine(pick.row.worn)
  return (
    <>
      <ItemLine row={pick.row} doors={props} lock={lockOf(cell.cell, pick.row, props.locks)} />
      <UnmetLock cell={cell} locks={props.locks} />
      {untrained !== undefined && (
        <Typography variant="caption" sx={{ color: 'warning.main' }} data-testid="bis-skill-warning">
          {untrained}
        </Typography>
      )}
      <Tags cell={cell} owned={props.owned} collected={props.collected} worn={pickWorn} rank={rankTags(pick.row, { to: pickWorn ? upgradeTo(pick.row, wornHere, props.plus) : undefined, from: wornHere?.tier })} obtainNote={props.obtainNote} />
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>{reasonsText(cell, pick)}</Typography>
      {bow !== undefined && (
        <Typography variant="caption" sx={{ color: 'text.secondary' }} data-testid="bis-bow-alone">
          {bow.own}
          <br />
          {bow.joined}
        </Typography>
      )}
      <HandsWeaponLine row={pick.row} cell={cell.cell} />
      {note !== undefined && <Typography variant="caption" sx={{ color: 'text.disabled' }}>{note}</Typography>}
      <SkillModLine mods={pick.skillMods} label={modLabel(pick.skillMods, props)} />
      <ModBlockedLine text={modBlocked(pick.row, cell, props)} />
      {worn !== undefined && (
        <Typography variant="caption" sx={{ color: 'text.disabled' }} data-testid="bis-worn-effect">
          {pick.wornElsewhere === true ? `${worn} (another pick gives it: counted once)` : worn}
        </Typography>
      )}
      {pickWorn && <LeftOutLine worn={wornHere} />}
      {cell.keptForHaste !== undefined && (
        <Typography variant="caption" sx={{ color: 'info.main' }} data-testid="bis-kept-for-haste" title="While Haste is in a tier the sheet always keeps one good haste item: at least three quarters of the best haste that can count.">
          {`Kept for its haste: ${String(Math.round(cell.keptForHaste))}%`}
        </Typography>
      )}
      {cell.arrowForBow === true && (
        <Typography variant="caption" sx={{ color: 'info.main' }} data-testid="bis-arrow-for-bow">
          {arrowText(pick.row)}
        </Typography>
      )}
      <DamageFirstLine ratio={pick.damageFirst} />
      <AmplifyLine pick={pick} cell={cell} props={props} />
    </>
  )
}

function Card({ cell, props, open, onToggle, move }: { cell: BisCell; props: BisCellsProps; open: boolean; onToggle: () => void; move?: CardMove }): JSX.Element {
  const pick = cell.pick
  const worn = props.worn.get(cell.cell)
  const fromHands = handsSwingWorn(cell.cell, (at) => props.worn.get(at))
  const pickWorn = pick !== undefined && isWorn(pick.row, worn)
  return (
    <SheetCard
      cell={cell.cell}
      label={cellLabel(cell.cell)}
      score={shownPick(cell)?.score}
      differs={pick !== undefined && !pickWorn}
      upgrade={pickWorn && upgradeTo(pick.row, worn, props.plus) !== undefined}
      worn={worn !== undefined}
      open={open}
      onToggle={onToggle}
      compare={<BisCompare cell={cell} worn={worn} fromHands={fromHands} model={props.model} setup={props.setup} classes={props.classes} plus={props.plus} amplified={props.amplified} hasteRoom={props.hasteRoom} level={props.level} wornBetter={wornBetter(cell, props)} best={pick === undefined ? undefined : props.amplify(cell, pick)} />}
      next={(onInner) => <NextBest cell={cell} worn={worn} props={props} onInner={onInner} />}
      move={move}
    >
      <CardBody cell={cell} props={props} pickWorn={pickWorn} />
    </SheetCard>
  )
}

/**
 * THE CARDS' MOVES (owner, 2026-12-13): which cells each card's pick can trade with (`bisArrange.swapTargets`), the one
 * being dragged, and each card's `CardMove`: dragged onto a card it can trade with, or picked from its swap button.
 */
function useMoves(sheet: BisSheet, onSwap: BisCellsProps['onSwap']): (cell: BisCell) => CardMove | undefined {
  const [dragging, setDragging] = useState<PlanSlotId | null>(null)
  const targets = useMemo(() => new Map(sheet.cells.map((c) => [c.cell, swapTargets(sheet, c.cell)])), [sheet])
  if (onSwap === undefined) return () => undefined
  return (cell) => {
    const mine = targets.get(cell.cell) ?? []
    const menu = mine.map((t) => ({ cell: t, label: cellLabel(t), item: sheet.cells.find((c) => c.cell === t)?.pick?.row.name ?? '' }))
    return {
      draggable: mine.length > 0,
      onDragStart: () => setDragging(cell.cell),
      onDragEnd: () => setDragging(null),
      droppable: dragging !== null && (targets.get(dragging) ?? []).includes(cell.cell),
      onDrop: () => {
        if (dragging !== null) onSwap(dragging, cell.cell)
        setDragging(null)
      },
      menu: <SwapMenu targets={menu} onPick={(t) => onSwap(cell.cell, t as PlanSlotId)} />
    }
  }
}

export default function BisCells(props: BisCellsProps): JSX.Element {
  const moveOf = useMoves(props.sheet, props.onSwap)
  return <SheetGrid cards={props.sheet.cells} keyOf={(c) => c.cell} card={(cell, open, onToggle) => <Card key={cell.cell} cell={cell} props={props} open={open} onToggle={onToggle} move={moveOf(cell)} />} />
}
