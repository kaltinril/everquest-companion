// spells/LoadoutClasses.tsx — WHICH CLASSES THE LOADOUT IS READ FOR.
//
// Owner, 2026-09-26, pointing at the Spellbook's class filter: *"why does the buff set on loadout
// not let me pick my classes or have the detected like on the spellbook tab?"* The tab read the
// log's detected loadout and nothing else, so a player planning a swap, or one the detection had
// wrong, could not ask the question they had.
//
// THE SPELLBOOK'S ARRANGEMENT, under this tab's own key: the picker FOLLOWS detection until it is
// touched, a pick pins it, and a chip offers today's detected trio whenever the two disagree.
// Two differences, both because this is a loadout rather than a filter: at most three classes,
// and clearing the picker hands it back to detection instead of meaning "every class".
// The cleared picker STAYS empty while it is open (fork issue #44): showing the detected trio
// again at once meant another build could only be entered one swap at a time.
//
// Its own key rather than the Spellbook's: browsing five classes' spells to compare them must not
// re-plan the buff set, and the reverse.
//
// THE PIN IS PER CHARACTER, as the Spellbook's is (`useFollowingClasses`). It was one value for
// every character, so a twink druid's buff set was planned for the main's trio at the druid's
// level, and correcting it by hand broke the main's on the way back.
//
// A PIN LASTS AS LONG AS THE LOADOUT IT WAS MADE ON (owner, 2027-01-01, fork #64), and only its own
// character reads it. The rule is shared/loadoutPins.ts. It is asked only once the log is read to its
// end: mid-read the combo module walks through every loadout the log ever held.

import { type JSX, useCallback, useEffect, useMemo, useState } from 'react'
import { Chip, Stack } from '@mui/material'
import type { CharacterSnap } from '@shared/characterTypes'
import { CLASS_ABBRS, MAX_COMBO_SLOTS, type ClassAbbr } from '@shared/classCombo'
import type { ComboClasses } from '@shared/levelUnlocks'
import { classDisplayName } from '@shared/spellLevels'
import { ownClassPin, readOwnClassPins, sameClassSet, stepOwnClassPins, withOwnClassPin, type DetectedLoadout, type OwnClassPins } from '@shared/loadoutPins'
import ChipMultiSelect from '../../components/ChipMultiSelect'
import { activeGroupKnown, primaryName, savedName } from '@shared/characterAliases'
import { useModule } from '../../lib/useModule'
import { useActiveCharacter, useAliasAware } from '../../lib/activeAliases'
import { useLogReadReport } from '../../lib/logReadReportHud'
import { useCurrentComboClasses } from '../leveling/useLevelUnlocks'

/** The pins by character name. `eq.spells.loadout.classes`, the one pin for everybody before it, is no longer read. */
const PINS_KEY = 'eq.spells.loadout.classes.byCharacter'

export interface LoadoutClassesState {
  /** The loadout every pane is computed for, in the shape the folds take. */
  combo: ComboClasses
  /** What the picker shows: the loadout, or nothing just after this character cleared it. */
  shown: ClassAbbr[]
  /** What the app currently infers, whether or not the tab follows it. */
  detected: ClassAbbr[]
  /** The detected trio, when the tab is pinned to something else. */
  offer: ClassAbbr[] | null
  set: (next: ClassAbbr[]) => void
  adopt: () => void
}

const readPins = (): OwnClassPins => readOwnClassPins(localStorage.getItem(PINS_KEY))
/** What a log that is read, and answering, is waiting on: nothing, or a panel's own reply. */
const READ_WAITS: ReadonlySet<string | undefined> = new Set(['ok', 'panelSlow', 'replyTooLarge'])

/** The detected loadout once the log is read to its end, else null. */
function useSettledLoadout(detected: ComboClasses): DetectedLoadout | null {
  const read = READ_WAITS.has(useLogReadReport()?.wait)
  return useMemo(() => (read ? { classes: detected.resolved, full: !detected.ambiguous } : null), [read, detected])
}

export function useLoadoutClasses(): LoadoutClassesState {
  const detectedCombo = useCurrentComboClasses()
  const detected = detectedCombo.resolved
  const settled = useSettledLoadout(detectedCombo)
  // The same name the Spellbook's pins are filed under (the alias group's primary), `'*'` while no
  // character is attached. A pin an alias saved under its own name still reads (`savedName`).
  const active = useActiveCharacter()
  const who = useAliasAware(useModule<CharacterSnap>('character')?.character ?? null)
  const me = who === null ? '*' : primaryName(who)
  const [stored, setPins] = useState(readPins)
  const step = useCallback(
    (from: OwnClassPins) => (who === null || settled === null ? from : stepOwnClassPins(from, me, savedName(from, who), settled)),
    [who, me, settled]
  )
  const pins = useMemo(() => step(stored), [step, stored])
  const pinned = useMemo(() => ownClassPin(pins, who === null ? me : savedName(pins, who))?.classes ?? null, [pins, who, me])
  // An ended pin is stored as ended, so it does not come back with the old loadout. Written over what
  // is stored NOW: the Spell set overlay's feed holds this hook too. An automatic write waits for main
  // to name the alias group.
  const known = who !== null && activeGroupKnown(who, active)
  useEffect(() => {
    if (pins === stored || !known) return
    const now = readPins()
    const after = step(now)
    if (after !== now) localStorage.setItem(PINS_KEY, JSON.stringify(after))
    setPins(after)
  }, [pins, stored, known, step])
  // Who just cleared the picker. Clearing still stores "follow detection"; only the picker's
  // display waits, empty, for the next pick, and another character never inherits that.
  const [clearedBy, setClearedBy] = useState<string | null>(null)
  const pick = useCallback(
    (next: ClassAbbr[]) => {
      const after = withOwnClassPin(readPins(), me, next, settled)
      localStorage.setItem(PINS_KEY, JSON.stringify(after))
      setPins(after)
    },
    [me, settled]
  )
  const set = useCallback(
    (next: ClassAbbr[]) => {
      pick(next)
      setClearedBy(next.length === 0 ? me : null)
    },
    [pick, me]
  )
  // Taking the offer is following detection again, with the picker showing it.
  const adopt = useCallback(() => {
    pick([])
    setClearedBy(null)
  }, [pick])
  // A PINNED loadout is a statement, so nothing about it is ambiguous; a followed one carries
  // whatever the detection carries, the half-known slots included.
  const combo = useMemo<ComboClasses>(
    () => (pinned === null ? detectedCombo : { resolved: pinned, candidates: [], ambiguous: false }),
    [pinned, detectedCombo]
  )
  const shown = clearedBy === me ? [] : combo.resolved
  // While the picker sits empty the panes still read the detected trio, so the chip says so.
  const differs = pinned !== null && !sameClassSet(pinned, detected)
  const offer = detected.length > 0 && (differs || shown.length === 0) ? detected : null
  return { combo, shown, detected, offer, set, adopt }
}

/** Today's detected trio, one press away, while the tab is pinned to another; nothing when they agree. */
export function ClassOffer({ state }: { state: LoadoutClassesState }): JSX.Element | null {
  if (state.offer === null) return null
  return (
    <Chip
      size="small"
      color="warning"
      variant="outlined"
      label={`detected: ${state.offer.map(classDisplayName).join(', ')}`}
      data-testid="loadout-class-offer"
      title="What the app currently infers you are running. Click to read the loadout for it."
      onClick={state.adopt}
      sx={{ flexShrink: 0 }}
    />
  )
}

/** The picker and its offer chip - the Spellbook's pair, in this tab's words. */
export default function LoadoutClasses({ state }: { state: LoadoutClassesState }): JSX.Element {
  return (
    <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap', mb: 1.5 }}>
      <ChipMultiSelect
        options={CLASS_ABBRS}
        value={state.shown}
        onChange={state.set}
        label="Your classes"
        placeholder="up to three"
        max={MAX_COMBO_SLOTS}
        optionLabel={classDisplayName}
        minWidth={320}
        testId="loadout-classes"
      />
      <ClassOffer state={state} />
    </Stack>
  )
}
