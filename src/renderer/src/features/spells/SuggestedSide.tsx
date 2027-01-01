// spells/SuggestedSide.tsx - A SUGGESTED SET, OPEN IN THE MIDDLE, WITH THE SPELLS TO PICK FROM (fork #13, fork #64).
//
// The owner (2026-11-29): "he wants to be able to say 'givve me the best Reincarnate buff set' or something and it
// give me the best for his level", "and also he wants it to recommend so he can manually pick it". The best spells
// for the gems a set holds are listed, best first, and every gem can be changed where it is: pick it, then a spell on
// the right; empty it; drag it. What the player changes is this set's alone until "Always suggest it" (owner,
// 2027-01-01; spellSetDraft.ts), and stays in the app until it is saved as a set.
//
// Top to bottom: the set's name, its saves and three folds (SuggestedHead.tsx); what is excluded or cannot stand;
// the gems (GemRow.tsx); the totals, the stacking line, the group's share and the left-out list (SuggestedBuffSide.tsx).
//
// THE RULES IT SHOWS: the newest spell of a line always takes the gem, and one whose older spell the log saw at a rank
// that beats it says so (owner, 2026-11-30). Undead and "Mote up higher spells" (owner, 2026-12-08) widen what
// competes; Simulate upgrade moves figures and totals only.
//
// THE OVERLAY SHOWS THE SET AS SUGGESTED (useSpellSetOverlayFeed.ts), from the same inputs, never these changes.
//
// NOTHING HERE RANKS OR FILTERS (ruling 4): `suggestSpellSet` in src/shared/spellSetSuggest.ts, node-tested in
// tests/spellSetSuggest.test.mts, and spellSetDraft.ts for the changes.

import { type JSX, type ReactNode, useMemo, useState } from 'react'
import { Alert, Box, Typography } from '@mui/material'
import { moteDownFor } from '@shared/spellMoteDown'
import { asSuggested, type DraftSlot, emptySlot, handOf, isChanged, madeStanding, moveItem, NO_DRAFT, putSpell, revertSlot, slotsNow, swapItems, undoDraft, withSlots } from '@shared/spellSetDraft'
import { setRows, type SetRow } from '@shared/spellSetRows'
import { noGemReason } from '@shared/procBuffs'
import { nextGemSlot } from '@shared/spellSetStage'
import { outOfSolve } from '@shared/spellSetOverrides'
import type { SuggestedSet } from '@shared/spellSetSuggest'
import { GemRow, GemRows, type GemEdits, type RowEdit } from './GemRow'
import { paintOf } from './partyPaint'
import SpellPanel from './SpellPanel'
import { useSpellSetsView } from './spellSetsViewPicks'
import { draftKey, editDraft, pickDraftGem, useSuggestedDrafts } from './suggestedDraftStore'
import type { AdviceAt } from './SuggestedAdvice'
import { BuffSideDetails, LeftOut, OnWeapon, Totals } from './SuggestedBuffSide'
import SuggestedHead from './SuggestedHead'
import { ExcludedLine, IgnoredPicks, OwnButtons, OwnNotes, type OwnGem } from './SuggestedSwap'
import type { LoadoutGroup } from './useLoadoutGroup'
import { useSpellMotes } from './useSpellMotes'
import type { SuggestedSets } from './useSuggestedSets'

/** One gem as it is drawn: the player's slot, and the spell in it as the set builder reads it. */
interface ShownGem {
  slot: DraftSlot
  row: SetRow | null
}

interface OpenSuggestion {
  /** the set on screen: the player's changes in it, in the player's order */
  set: SuggestedSet
  /** the set as suggested */
  standing: SuggestedSet
  gems: ShownGem[]
  changed: boolean
  undo: (() => void) | null
  /** the picked gem, or the first empty one */
  gem: number | null
  change: (to: (slots: DraftSlot[]) => DraftSlot[]) => void
  pick: (gem: number | null) => void
  reset: () => void
  /** the spell in this gem became the standing pick */
  always: (gem: number) => void
}

/** The suggestion with the player's changes laid over it. */
function useOpenSuggestion(sets: SuggestedSets, standing: SuggestedSet): OpenSuggestion {
  const { tier, moteDown } = useSpellSetsView()
  const { data, classes, level, query, withHand } = sets
  const key = draftKey(sets.who, classes, standing.kind)
  const store = useSuggestedDrafts()
  const draft = store.drafts[key] ?? NO_DRAFT
  const base = standing.gems
  const read = useMemo(() => {
    const slots = slotsNow(draft, base)
    const changed = isChanged(slots, base)
    const set = changed ? withHand(standing.kind, handOf(slots, base)) : standing
    const byName = new Map<string, SetRow>(set.gems.map((g) => [g.name, g] as const))
    // A spell the builder would not place for these classes still has its row.
    const odd = slots.map((s) => (s.name === null || byName.has(s.name) ? null : s.name))
    const spells = odd.every((n) => n === null) ? [] : moteDownFor(data, classes, level, { moteDown, ranks: query.ranks }).data.spells
    const rest = setRows(odd, spells, { classes, level, ranks: query.ranks ?? null, known: query.known ?? null, simulate: tier })
    const gems = slots.map((slot, i): ShownGem => ({ slot, row: slot.name === null ? null : (byName.get(slot.name) ?? rest[i]) }))
    return { slots, changed, gems, set: { ...set, gems: gems.flatMap((g) => (g.row === null ? [] : [g.row])) } }
  }, [draft, base, standing, withHand, data, classes, level, query, tier, moteDown])
  const picked = store.gems[key] ?? null
  const empty = read.slots.findIndex((s) => s.name === null)
  return {
    ...read,
    standing,
    undo: draft.past.length === 0 ? null : () => editDraft(key, undoDraft),
    gem: picked ?? (empty === -1 ? null : empty),
    change: (to) => editDraft(key, (d) => withSlots(d, to(slotsNow(d, base)), base)),
    pick: (gem) => pickDraftGem(key, gem),
    reset: () => editDraft(key, asSuggested),
    always: (gem) => editDraft(key, (d) => madeStanding(d, gem, base))
  }
}

/** What a gem's spell is: the set's own, the player's for this set, or a standing pick of theirs. */
function ownOf(open: OpenSuggestion, { slot, row }: ShownGem): (OwnGem & { mine: boolean }) | null {
  if (row === null) return null
  const { kind } = open.standing
  if (slot.over !== undefined) return { kind, name: row.name, over: slot.over, always: false, mine: true }
  if (row.pickedOver !== undefined) return { kind, name: row.name, over: row.pickedOver, always: true, mine: true }
  return { kind, name: row.name, always: false, mine: row.added === true || row.unknown === true || row.cannot !== undefined }
}

function rowEdit(open: OpenSuggestion, edits: GemEdits, i: number): RowEdit {
  const own = ownOf(open, open.gems[i])
  const undo = (): void => open.change((s) => revertSlot(s, i, open.standing.gems))
  return {
    i,
    selected: open.gem === i,
    edits,
    ...(own?.mine === true ? { notes: <OwnNotes gem={own} onAlways={() => open.always(i)} /> } : {}),
    // A spell put in an empty gem was suggested by nobody: the x takes it out.
    ...(own === null || (own.mine && own.over === undefined) ? {} : { actions: <OwnButtons gem={own} onUndo={undo} /> })
  }
}

interface GemsProps {
  open: OpenSuggestion
  edits: GemEdits
  at: AdviceAt
  showRanks: boolean
  paint: (caster: string) => string
}

/** Why there is no gem to show. */
function emptyWords({ label, excluded, onWeapon }: SuggestedSet): string {
  const kind = label.toLowerCase()
  if (onWeapon !== undefined) return `No ${kind} spell for a gem for these classes at this level, only the poisons below.`
  if (excluded === undefined) return `No ${kind} spell for these classes at this level that the app can rank.`
  return `No other ${kind} spell for these classes at this level. Put one back to see it here.`
}

/** The gems, and what stands under them. */
function Gems({ open, edits, at, showRanks, paint }: GemsProps): JSX.Element {
  const { set, gems, changed, standing } = open
  const { tier } = useSpellSetsView()
  const details = set.buffs !== undefined && (
    <BuffSideDetails
      side={set.buffs}
      paint={paint}
      rows={(g) => (
        <GemRows>
          {g.gems.map((x, i) => (
            <GemRow key={x.name} gem={x} n={i + 1} at={at} showRanks={showRanks} paint={paint} />
          ))}
        </GemRows>
      )}
    />
  )
  const poisons = standing.onWeapon
  const nothing = standing.gems.length === 0 && !changed
  return (
    <Box>
      {nothing && (
        <Alert severity="info" data-testid="spell-suggest-empty" sx={{ mt: 1 }}>
          {emptyWords(standing)}
        </Alert>
      )}
      <Box data-testid="spell-suggest-list" data-kind={set.kind} data-changed={changed ? '1' : '0'}>
        <GemRows>
          {gems.map((g, i) => (
            <GemRow key={g.row?.name ?? `empty ${String(i)}`} gem={g.row} n={i + 1} at={at} showRanks={showRanks} paint={paint} edit={rowEdit(open, edits, i)} />
          ))}
        </GemRows>
      </Box>
      {standing.more > 0 && (
        <Typography variant="caption" component="p" sx={{ color: 'text.secondary', mt: 0.5 }} data-testid="spell-suggest-more">
          {`${String(standing.more)} more did not fit.`}
        </Typography>
      )}
      {poisons !== undefined && (
        <OnWeapon>
          <GemRows>
            {poisons.map((g) => (
              <GemRow key={g.name} testId="spell-suggest-poison" gem={g} at={at} showRanks={showRanks} paint={paint} actions={<OwnButtons gem={{ kind: set.kind, name: g.name, always: false }} />} />
            ))}
          </GemRows>
        </OnWeapon>
      )}
      <Totals set={set} tier={tier} />
      {/* With a group, what they keep up on you still shows when you cast nothing yourself; so do the other poisons. */}
      {(!nothing || poisons !== undefined || (set.buffs?.group.length ?? 0) > 0) && details}
      {set.left !== undefined && <LeftOut left={set.left} paint={paint} />}
    </Box>
  )
}

export interface SuggestedSideProps {
  sets: SuggestedSets
  standing: SuggestedSet
  group: LoadoutGroup
  showRanks: boolean
  /** the unsent bar, over the set */
  bar: ReactNode
}

/** The middle and the right of the screen for one suggested set. Keyed by its kind and classes. */
export default function SuggestedSide({ sets, standing, group, showRanks, bar }: SuggestedSideProps): JSX.Element {
  const open = useOpenSuggestion(sets, standing)
  const motes = useSpellMotes()
  const paint = (caster: string): string => paintOf(group.colorOf(caster))
  // The spell of the gem the player clicked: the panel lists its job first. The pick moving on by itself moves no list.
  const [lead, setLead] = useState<string | null>(null)
  const { data, classes, level, cap, exported } = sets
  const query = sets.queryOf(standing.kind)
  const { set } = open
  const names = useMemo(() => open.gems.map((g) => g.row?.name ?? null), [open.gems])
  const at = useMemo((): AdviceAt => ({ data, classes, level, ranks: query.ranks ?? null, exported, motes, gems: set.gems, views: query.views }), [data, classes, level, query, exported, motes, set])
  const excluded = useMemo(() => outOfSolve(query, standing.kind), [query, standing.kind])
  const edits: GemEdits = {
    pick: (gem) => {
      open.pick(gem)
      setLead(gem === null ? null : names[gem])
    },
    swap: (a, b) => {
      open.change((s) => swapItems(s, a, b))
      open.pick(b)
    },
    move: (from, to) => {
      open.change((s) => moveItem(s, from, to))
      open.pick(to)
    },
    empty: (gem) => open.change((s) => emptySlot(s, gem, standing.gems)),
    put: (gem, spell) => {
      if (noGemReason(spell.name) !== undefined) return
      open.change((s) => putSpell(s, gem, spell.name, standing.gems))
      open.pick(nextGemSlot(names.map((n, i) => (i === gem ? 1 : n === null || n === spell.name ? null : 1)), gem))
    }
  }
  const draft = { changed: open.changed, undo: open.undo, reset: open.reset }
  return (
    <>
      <Box sx={{ minWidth: 0 }} data-testid="spell-suggest">
        {bar}
        <SuggestedHead set={set} gems={names} at={at} cap={cap} showRanks={showRanks} excluded={excluded} draft={draft} onSaved={open.reset} />
        <ExcludedLine set={standing} />
        <IgnoredPicks kind={standing.kind} ignored={standing.ignored ?? []} />
        <Gems open={open} edits={edits} at={at} showRanks={showRanks} paint={paint} />
      </Box>
      <SpellPanel mine={sets} target={{ names, gem: open.gem, lead, needsId: false, place: edits.put }} />
    </>
  )
}
