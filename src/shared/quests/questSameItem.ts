// shared/quests/questSameItem.ts — two or more steps getting the SAME item: side by side, never one before the other
// (owner, 2026-12-08, Monk Epic Quest: "why do i need to kill [an iksar betrayer, Chardok, loot A Metal Pipe] before i can
// kill [a drolvarg pawbuster, Karnor's Castle, loot A Metal Pipe]?"; the page: "Turn in the two pipes and Robe of the
// Lost Circle to Brother Balatin"). The step tree (questStepTree.ts) asks these rules which steps a consumer takes an
// item from and how many each gives; the graph (questGraph.ts `shareSameItem`) shares one held count between them. Pure.

import type { QuestStep } from './types'

const lower = (s: string): string => s.toLowerCase()

const itemsOf = (s: QuestStep): string[] =>
  [...(s.receives ?? []), ...(s.gives ?? []).map((g) => g.item), ...(s.needs ?? []).map((g) => g.item)].map(lower)

/** "in the X", "into your X": the words naming X as what a step combines in. */
const INTO = ['in ', 'into '].flatMap((w) => ['', 'the ', 'a ', 'an ', 'your '].map((a) => ' ' + w + a))

/** What a step takes in: what it hands over or needs, and the container it combines in when it gets that container back
 *  filled ("Put these coins in the Tin Box, combine it": the Tin Box from Buford goes in, the full Tin Box comes out). */
export function questStepTakesIn(s: QuestStep): string[] {
  const text = ' ' + lower(s.text)
  return [
    ...[...(s.gives ?? []), ...(s.needs ?? [])].map((g) => lower(g.item)),
    ...(s.container === undefined ? [] : [lower(s.container)]),
    ...(s.receives ?? []).map(lower).filter((r) => INTO.some((w) => text.includes(w + r)))
  ]
}

/**
 * Two steps belong in one chain: the same NPC, or an item one names that the other names too. An item both only GET
 * links nothing: they are two sources of it, side by side (the two Metal Pipes).
 */
export function questStepsLinked(a: QuestStep, b: QuestStep): boolean {
  if (a.npc && b.npc && lower(a.npc) === lower(b.npc)) return true
  const mine = new Set(itemsOf(a))
  const taken = new Set([...questStepTakesIn(a), ...questStepTakesIn(b)])
  const both = new Set((a.receives ?? []).map(lower).filter((r) => (b.receives ?? []).some((x) => lower(x) === r)))
  return itemsOf(b).some((i) => mine.has(i) && (taken.has(i) || !both.has(i)))
}

/** A step the page words as another way to the same item ("Or kill Vin Moltor", "Alternate: kill Tektite", "(alternative
 *  to the Kane talk)", "Hard way: ...", "If not done already, buy the Pick"), or marks optional: one more source of one
 *  copy, never a copy. */
const OTHER_WAY = /^\s*(?:\(?optional\)?\s*)?(?:or\b|alternat|instead\b|(?:easy|hard) way\b|if not (?:done )?already\b)|\balternative to\b|\bOR option\b|\binstead of\b/i
const otherWay = (s: QuestStep): boolean => s.optional === true || OTHER_WAY.test(s.text)

/** A hand-in's words asking for several of a thing ("Turn in the two pipes", "Return both Human Scalps", "Give 4x
 *  Dull Pearl Necklace", "Combine the 10 coins"); a coin amount is no count of an item. */
const COPIES = /\b(?:both|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\b|\b(?:[2-9]|1\d|20)\s*x\b|\bx\s*(?:[2-9]|1\d|20)\b|\b(?:[2-9]|1\d|20)\s+(?!(?:gold|platinum|silver|copper|pp|gp|sp|cp)\b)[a-z]/i

/** A step worded as giving ONE of several copies ("for the fourth Raw Short Sword 4", "the eighth Vial of Shadow",
 *  "another Iksar Left Hand", "a second A Froglok Head"): never the one that gets the rest of a stated count. */
const ONE_COPY = /\b(?:another|a second|the (?:second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|last))\b/i

/** The steps (drawn ones only: `drawn`) that get X before the consumer, after any earlier step last took X in, in page
 *  order. */
export function questMadeSince(steps: readonly QuestStep[], item: string, consumer: QuestStep, drawn: (s: QuestStep) => boolean): QuestStep[] {
  const x = lower(item)
  const before = steps.filter((s) => s !== consumer && s.order < consumer.order)
  const tookAt = before.filter((s) => questStepTakesIn(s).includes(x)).at(-1)?.order ?? -Infinity
  return before.filter((s) => s.order > tookAt && !!s.receives?.some((r) => lower(r) === x) && drawn(s))
}

/**
 * How many of X a consumer takes from each of two or more steps getting it (`made`, from `questMadeSince`), in their
 * order. When the consumer asks for several (`COPIES`, or a stated count of 2 or more) each is one copy, and the copies
 * the count has beyond them go to the last step not worded as one copy (`ONE_COPY`; Weapons Delivery: "Loot Raw Short
 * Sword 4" x3, "Kill the orc weaponsmith ... for the fourth" x1), else to the last (Brother Balatin: "the two pipes",
 * one from each kill); otherwise they are other ways
 * to the one copy, as is a step worded as one (`otherWay`): 0 (Frostbite's Fish: three ways to one Koalindl Fish).
 */
export function questSameItemCounts(made: readonly QuestStep[], consumer: QuestStep, n: number): number[] {
  const ways = made.filter((p) => !otherWay(p))
  const main = ways.length > 0 ? ways : made.slice(-1)
  const copies = n > 1 || COPIES.test(consumer.text)
  const last = main[main.length - 1]
  const rest = main.filter((p) => !ONE_COPY.test(p.text)).at(-1) ?? last
  return made.map((p) => {
    if (!main.includes(p)) return 0
    if (!copies) return p === last ? n : 0
    return p === rest ? Math.max(1, n - (main.length - 1)) : 1
  })
}
