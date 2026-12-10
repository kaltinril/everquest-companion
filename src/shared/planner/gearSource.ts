// planner/gearSource.ts — HOW YOU GET IT, in one word, for the Gear tab's Source column (owner,
// 2026-12-09: "(EPIC) if it's an epic weapon, DROP or QUEST otherwise, if unknown leave blank").
//
// Answered once at build (`main/planner/gearIndex.ts`, beside the drop trio) from the two roads the
// row already folds: the quests that reward it (`supplyContext.rewardIndex`, which marks an epic's
// roads by the Quests tab's own rule, `questBrowse.isEpicQuest`) and the mobs that drop it.
//
// PRECEDENCE: EPIC, then DROP, then QUEST. An epic's reward is EPIC whatever else names it. An item a
// mob drops AND a quest rewards reads DROP: a drop is the road you can farm again. Nothing stated
// reads as nothing (absent, a blank cell), never a guess. A crafted item with no other road is blank
// too: the owner named three words, not four.

import type { RewardRoad } from './itemSupply'

export type GearSource = 'EPIC' | 'DROP' | 'QUEST'

/** The one word for a row: its reward roads and how many mobs drop it. Undefined when neither says. */
export function gearSourceOf(rewards: readonly Pick<RewardRoad, 'epic'>[], dropCount: number): GearSource | undefined {
  if (rewards.some((r) => r.epic === true)) return 'EPIC'
  if (dropCount > 0) return 'DROP'
  if (rewards.length > 0) return 'QUEST'
  return undefined
}
