// lootFilter.ts — the flat Loot ledger's filters: the Plane of Sky switch, the epic switch, the era
// filter and the search box.
//
// Out of lootGrouping.ts for the reason ownedItems.ts and lootSort.ts are: that module cannot be
// loaded by node (`lootItemData` → `data/index` → a `@shared/profiles` value import the bundler
// alone resolves), and the search is a rule worth a unit test (fork PR #24's words and Any / All,
// `tests/lootSearchClauses.test.mts`). The Sky item set is injected; lootGrouping's
// `filterLootEvents` binds it.

import type { NameMatch } from '@shared/searchTerms'
import type { KeyedLoot } from './lootGrouping'
import { newestFirst } from './lootSort'

/** The active filters, most recent first. `match` is the search's test (shared/searchTerms.ts),
 *  run on the already-lowercased `itemKey`; null, no search, skips the pass. */
export function filterKeyedLoot({
  keyed,
  questOnly,
  match,
  isQuestItem,
  epicOnly = false,
  isEpicItem,
  inEra
}: {
  keyed: KeyedLoot[]
  questOnly: boolean
  match: NameMatch | null
  /** Is this COUNTING KEY required by a Sky quest? */
  isQuestItem: (countKey: string) => boolean
  /** Only items an epic takes (the "Only epic items" switch). */
  epicOnly?: boolean
  /** Does an epic take this item (by its NAME: the epic list keys its own way)? */
  isEpicItem?: (item: string) => boolean
  /** The era filter as a predicate on the item NAME (shared/itemEra.ts); absent keeps every era. */
  inEra?: (item: string) => boolean
}): KeyedLoot[] {
  let list: KeyedLoot[] = keyed
  const epic = epicOnly ? isEpicItem : undefined
  // eslint-disable-next-line eqc/no-domain-munging -- JOS-459 cutover ledger item 3: no served view source answers this yet, so the renderer still derives KeyedLoot. Becomes a view descriptor when the source lands.
  if (questOnly || epic || inEra) list = list.filter((e) => (!questOnly || isQuestItem(e.countKey)) && (!epic || epic(e.item)) && (!inEra || inEra(e.item)))
  // eslint-disable-next-line eqc/no-domain-munging -- JOS-459 cutover ledger item 3: no served view source answers this yet, so the renderer still derives KeyedLoot. Becomes a view descriptor when the source lands.
  if (match !== null) list = list.filter((e) => match(e.itemKey))
  return newestFirst(list)
}
