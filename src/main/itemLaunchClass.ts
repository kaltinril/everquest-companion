// itemLaunchClass.ts — is this item NEW SINCE THE RULERS OF KUNARK LAUNCH, for the penalty rule (shared/itemUpgrade.ts
// PENALTIES)? Owner, 2026-12-10: "the old stuff did shrink to 0, the new kunark stuff appears to do the opposite, but
// there is no way from the item to tell this". The item window carries no flag and the era banner does not split
// them (the Fungus Covered Scale Tunic is Kunark-bannered, was in EQL long before, and shrinks), so the split is
// the committed data itself: the items.json of the last commit before the launch (522e695ed, 2026-12-07).
//
// THE BAKED FACT. `data/penalty-items-before-kunark.json` lists every name (as `itemKey` keys items) of a pre-launch
// item whose page stated a penalty, written by scripts/community/gen-penalty-items-before-kunark.mts. An item that
// states a penalty under none of those names is new since the launch. The baseline is pinned, so a delta needs no
// re-run: an item added after the launch, or met only by a live wiki lookup, is absent by construction. An item
// the app knows no page for is UNKNOWN and keeps the shrink rule, as every older item does.

import baseline from './data/penalty-items-before-kunark.json'
import { itemKey } from './itemsDb'
import { statesPenalty } from '../shared/itemUpgrade'
import type { ItemStatBlock } from '../shared/itemStats'

const BEFORE_LAUNCH: ReadonlySet<string> = new Set(baseline.keys)

/**
 * Whether this item's penalties GROW with the tier: the app knows its page (`page`, undefined for an unknown item),
 * its block states a penalty, and no pre-launch item stating a penalty went by its name or its page's title.
 * `name` as written, ` +N` or not.
 */
export function penaltiesGrowFor(name: string, page: string | undefined, stats: ItemStatBlock | undefined): boolean {
  if (page === undefined || stats === undefined || !statesPenalty(stats)) return false
  return !BEFORE_LAUNCH.has(itemKey(name)) && !BEFORE_LAUNCH.has(itemKey(page))
}
