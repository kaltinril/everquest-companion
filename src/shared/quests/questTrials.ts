// shared/quests/questTrials.ts — the "Trials of Cabilis" tag (Malkil, relayed by the owner, 2026-12-18: "tagged as
// 'Trials of Cabilis', similar to how certain quests are tagged as 'Epic quests'"): the Iksar class trials of Cabilis,
// one per class, each ending in the class's trial weapon or cap. The wiki has no category for them, so the list is
// curated here, keyed by the quest's wiki page, with the trial's last reward as the tester named it (the wiki item's
// spelling where the two differ: "Demi-Lich Skullcap" is the wiki's Demi Lich Skullcap).
//
// CURRENTLY UNKNOWN ("include the steps that are known and mark any further steps as 'Currently Unknown'"; owner
// 2026-12-18: "sure, for now, ultimately we need wiki updates from users"): a trial whose steps yield no copy of its last
// reward ends in a real "Currently Unknown" STEP, the quest's last box (`end`, questStepTree.ts `pickRoots`), so the trial
// stays open (never "all done") on the quest page, the Plan page and the overlay alike. It closes by a tick, or when the
// log shows the reward RECEIVED (looted, given by an NPC, or any other arrival) after the quest's last Start over, never
// by holding it (owner 2026-12-18: "Someone could do a quest twice to get a 2nd item for a pet, so possession doesn't
// mean their current quest adventure is complete always"; the earlier-reward wait of round 3 dropped as confusing,
// questState.ts `endVerdict`). Its words ask players for the wiki
// edit; its graph box reads "Step missing from wiki" over the reward. Derived by the loader
// (questData.ts `withCabilisTrialSteps`), never stored: it names the rewards the page lists after the last one a step
// yields, up to the trial's reward; or the trial's reward alone when the page never names it. A page that links the reward
// outside its reward list while no step yields it gets none: its steps may be there and unread (the Beastlord page before
// its review read 4 of its 45 steps), and "the wiki doesn't list" would be false. The first quest pack whose page gives
// the steps (a step yields the reward) drops it. Pure; relative imports only.
//
// THE REWARD MAY HAVE A QUEST OF ITS OWN (2026-12-25: the wiki put the steps to Whistling Fists on their own page, and the
// Monk trial still said it lists none). A reward another quest's steps give is not unknown. With none left unknown the
// trial gets no such step: it ends in its own last reward, and the graph's next-quest box and the List's "Next in chain"
// (questNextChain.ts) lead to the quest that takes it. That quest wears the tag too (`goesOnIn`).

import type { ClassAbbr } from '../classCombo'
import type { QuestEntry } from '../types'
import type { QuestDetail, QuestDetailIndex, QuestStep } from './types'
import { stepId } from './questStepId'

/** The tag's words: the list's chip, a row's label and the quest page's chip. */
export const CABILIS_TRIALS_LABEL = 'Trials of Cabilis'
/** One trial's label on a row or a quest page. */
export const CABILIS_TRIAL_LABEL = 'Trial of Cabilis'
/** The first words of a trial's derived last step. */
export const CURRENTLY_UNKNOWN = 'Currently Unknown'

/** The graph box's first line on a trial's derived last step, over the reward (owner 2026-12-18: "Step missing from wiki
 *  seems good no?"); the hover, the side panel and the list view keep the whole sentence (questText.ts). */
export const STEP_MISSING_FROM_WIKI = 'Step missing from wiki'

export interface CabilisTrial {
  /** the quest's wiki page (`QuestEntry.page`) */
  page: string
  cls: ClassAbbr
  /** the trial's last reward, the wiki item's name */
  reward: string
  /** the wiki page of the quest the trial's last steps are on, when it is not `page`: tagged as part of the trial */
  goesOnIn?: string
}

/** The six trials, by class (Malkil's list, 2026-12-18), each on the wiki page that holds its steps. */
export const CABILIS_TRIALS: readonly CabilisTrial[] = [
  { page: 'Warrior Pike Quests', cls: 'WAR', reward: 'Pride of the Legion' },
  { page: "Crusader's Tests", cls: 'SHD', reward: 'Greenmist' },
  { page: 'Monk Shackle Quests', cls: 'MNK', reward: 'Whistling Fists', goesOnIn: 'Whistling Fists Quest' },
  { page: 'Shaman Skull Quests', cls: 'SHM', reward: 'Skyiron Cudgel of the Ancients' },
  { page: 'Necromancer Skullcap Quests', cls: 'NEC', reward: 'Demi Lich Skullcap' },
  { page: 'Claw of the Spiritual Elder Quest', cls: 'BST', reward: 'Claw of the Spiritual Elder' }
]

const BY_PAGE: ReadonlyMap<string, CabilisTrial> = new Map(CABILIS_TRIALS.map((t) => [t.page, t]))

const TRIAL_PAGES: ReadonlySet<string> = new Set(CABILIS_TRIALS.flatMap((t) => (t.goesOnIn === undefined ? [t.page] : [t.page, t.goesOnIn])))

/** The trial a quest page is, or undefined (also for the quest a trial goes on in). */
export function cabilisTrialOf(page: string): CabilisTrial | undefined {
  return BY_PAGE.get(page)
}

/** Is the quest one of the Trials of Cabilis, or the quest one goes on in? */
export function isCabilisTrial(q: Pick<QuestEntry, 'page'>): boolean {
  return TRIAL_PAGES.has(q.page)
}

const nameKey = (s: string): string => s.trim().toLowerCase()

export interface CabilisTrialUnknown {
  /** the last reward the wiki gives no steps for: the trial's own, unless another quest gives that one */
  reward: string
  /** what the wiki gives no steps for, in the page's order, `reward` last */
  rewards: string[]
  /** the step's words */
  text: string
}

/** "A", "A and B", "A, B and C". */
function andList(names: readonly string[]): string {
  return names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}

/**
 * The "Currently Unknown" end of a trial: what the wiki gives no steps for yet, or undefined when a step yields the
 * trial's reward (or the quest is no trial). Steps are the detail's; rewards the catalog's, in the page's order;
 * `elsewhere` says whether another quest's steps give a reward (`givenByAnother`).
 */
export function cabilisTrialUnknown(q: Pick<QuestEntry, 'page' | 'rewards' | 'requiredItems'>, detail: Pick<QuestDetail, 'steps'> | undefined, elsewhere: (reward: string) => boolean = () => false): CabilisTrialUnknown | undefined {
  const trial = cabilisTrialOf(q.page)
  if (trial === undefined) return undefined
  const yielded = new Set((detail?.steps ?? []).flatMap((s) => s.receives ?? []).map(nameKey))
  const goal = nameKey(trial.reward)
  if (yielded.has(goal)) return undefined
  const rewards = (q.rewards ?? []).map((r) => r.name)
  const at = rewards.findIndex((n) => nameKey(n) === goal)
  if (at < 0 && (q.requiredItems ?? []).some((n) => nameKey(n) === goal)) return undefined
  let rewardsLeft = [trial.reward]
  if (at >= 0) {
    let last = -1
    rewards.forEach((n, i) => {
      if (i < at && yielded.has(nameKey(n))) last = i
    })
    rewardsLeft = rewards.slice(last + 1, at + 1)
  }
  rewardsLeft = rewardsLeft.filter((r) => !elsewhere(r))
  const reward = rewardsLeft.at(-1)
  if (reward === undefined) return undefined
  const text = `${CURRENTLY_UNKNOWN}: the wiki doesn't list the steps to ${andList(rewardsLeft)} yet. If you know them, add them to the wiki.`
  return { reward, rewards: rewardsLeft, text }
}

/** The "Currently Unknown" step a trial ends in: after the page's last step, marked `end` with the reward. It names no
 *  item it yields: holding the reward closes nothing (owner 2026-12-18, "possession doesn't mean their current quest
 *  adventure is complete always"); a tick, or the log's receipt of the reward after the quest's last Start over, does
 *  (questState.ts `endVerdict`), on the quest page, the Plan page and the overlay alike. */
export function cabilisTrialUnknownStep(u: CabilisTrialUnknown, steps: readonly QuestStep[]): QuestStep {
  const order = steps.reduce((m, st) => Math.max(m, st.order), -1) + 1
  return { id: stepId(undefined, u.text), order, kind: 'other', text: u.text, role: 'action', end: { reward: u.reward } }
}

/** Does a listed quest other than `page` have a step that gives the reward? A page the wiki marks as gone does not count. */
function givenByAnother(quests: readonly Pick<QuestEntry, 'page'>[], details: QuestDetailIndex, page: string): (reward: string) => boolean {
  return (reward) => {
    const want = nameKey(reward)
    return quests.some((o) => {
      const d = o.page === page ? undefined : details[o.page]
      return d !== undefined && !d.wikiDeleted && d.steps?.some((s) => s.receives?.some((r) => nameKey(r) === want)) === true
    })
  }
}

/**
 * The details with each trial's "Currently Unknown" step added (the loader, questData.ts): derived on every load, never
 * written to the pack, so the step goes away on the first pack whose page gives the steps. Details not touched are the
 * same objects; a trial with no detail gets one holding only the step.
 */
export function withCabilisTrialSteps(quests: readonly Pick<QuestEntry, 'page' | 'rewards' | 'requiredItems'>[], details: QuestDetailIndex): QuestDetailIndex {
  let out: QuestDetailIndex | undefined
  for (const q of quests) {
    const d = details[q.page]
    const u = d?.steps?.some((st) => st.end !== undefined) === true ? undefined : cabilisTrialUnknown(q, d, givenByAnother(quests, details, q.page))
    if (u === undefined) continue
    const steps = d?.steps ?? []
    out ??= { ...details }
    out[q.page] = { ...d, steps: [...steps, cabilisTrialUnknownStep(u, steps)] }
  }
  return out ?? details
}
