// sellWarningsLib.mts - which sell warnings one build has that another does not (sell-warnings.mts, the release's check).
// Pure: tests/sellWarnings.test.mts.
//
// WHY (owner, 2026-12-25): a wiki editor shortened the Monk epic's page, our data followed it, and seven items a player
// may hold for the epic could be sold with no word. The app was right about the new page, so no test failed; only a look at
// what the release before warned about shows it. A warning that goes is not always wrong (a page drops an item it no longer
// needs), so a person says which are fine, with the reason, for that release alone (sell-warnings-accepted.json).

/** What one build warns about: by list (a quest planned alone, an epic's keep list), each item name's key and how many. */
export type SellWarnings = Record<string, Record<string, number>>

/** One reviewed loss: `since` is the release it was compared with, and it speaks for no other. */
export interface AcceptedLoss {
  since: string
  list: string
  items: string[]
  why: string
}

export interface SellLoss {
  list: string
  item: string
}

export interface SellDiff {
  /** real items no longer warned about, nobody having said that is right */
  lost: SellLoss[]
  accepted: (SellLoss & { why: string })[]
  /** names no item page carries: most are a page's wording */
  notItems: SellLoss[]
  /** still warned about, for fewer */
  fewer: (SellLoss & { from: number; to: number })[]
  gained: SellLoss[]
}

/** What `now` no longer warns about that `before` did. `isItem`: an item page carries the name. */
export function sellWarningsDiff(before: SellWarnings, now: SellWarnings, x: { isItem: (key: string) => boolean; accepted: readonly AcceptedLoss[]; base: string }): SellDiff {
  const out: SellDiff = { lost: [], accepted: [], notItems: [], fewer: [], gained: [] }
  const why = (list: string, item: string): string | undefined => x.accepted.find((a) => a.since === x.base && a.list === list && a.items.includes(item))?.why
  const had = Object.entries(before).flatMap(([list, items]) => Object.entries(items).map(([item, from]) => ({ list, item, from })))
  for (const { list, item, from } of had) {
    const to = now[list]?.[item]
    const fine = why(list, item)
    if (to !== undefined) {
      if (to < from) out.fewer.push({ list, item, from, to })
    } else if (!x.isItem(item)) out.notItems.push({ list, item })
    else if (fine === undefined) out.lost.push({ list, item })
    else out.accepted.push({ list, item, why: fine })
  }
  for (const [list, items] of Object.entries(now)) for (const item of Object.keys(items)) if (before[list]?.[item] === undefined) out.gained.push({ list, item })
  return out
}
