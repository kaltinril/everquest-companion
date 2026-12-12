// shared/quest./questRootStep.ts — where a quest's graph ends. PURE.

import { questWordedOtherWay } from './questSameItem'
import type { QuestStep } from './types'

/**
 * The quest's last step among the `drawn` ones: the last REAL step after the last step yielding a reward, in that
 * step's part (owner 2026-12-11: "if a reward is in the middle then we need the steps after"; `late` then), else that
 * paying step, else the last drawn. Not real: an optional step, one worded as another way ("Or give ..."), one of the
 * paying step's own any-order group.
 */
export function questRootStep(drawn: readonly QuestStep[], rewards: ReadonlySet<string>): { step: QuestStep | undefined; late: boolean } {
  const paying = drawn.filter((s) => s.receives?.some((r) => rewards.has(r.toLowerCase())))
  const last = paying[paying.length - 1]
  if (last === undefined) return { step: drawn[drawn.length - 1], late: false }
  const after = drawn.filter((s) => s.order > last.order && s.part === last.part && s.optional !== true && !questWordedOtherWay(s.text) && !(s.group !== undefined && s.group === last.group))
  return after.length ? { step: after[after.length - 1], late: true } : { step: last, late: false }
}
