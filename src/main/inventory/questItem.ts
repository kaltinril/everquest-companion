// inventory/questItem.ts — the items the probably-moved rule may keep (AO1; shared/outputs/storageSnapshots.ts): quest
// items. A combine eats ordinary materials and prints no line naming them.

import { itemDb } from '../itemLookup'
import { itemKey } from '../itemsDb'

/** Does a quest use this item (a raw lowercased held-count name)? */
export function isQuestItem(name: string): boolean {
  const e = itemDb().get(itemKey(name))
  return e !== undefined && (e.quest === true || (e.questUses?.length ?? 0) > 0)
}
