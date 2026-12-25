// A step of tests/e2e/quests.e2e.mts (owner, 2026-12-06, on the Magician Epic's "Kill A Magician" node titled with all
// four Torn Pages of Mastery: "show it split, and have a toggle where someone can combine items from single
// npc/source"): on the committed data The Fiery Avenger's Miragul kill draws a node per item (Robe, Head); the
// "One step per source" chip beside Hide complete draws them as one node and back; the choice outlives a relaunch
// (`stepYieldSplitKept`). The panel of an item many mobs drop lists at most five of them, the page's own first, then
// "N more sources" (owner: "we don't want to see 500 ways to get an item"). WIRING ONLY: which steps
// split, the ticks across the switch and the source order are tests/questsYieldSplit.test.mts.
// Also the Claw of the Spiritual Elder's Water Flask (Malkil and the owner, 2026-12-24): a box beside each step that uses
// one up, one box under the same chip, and no talk the quest can do without (tests/questsBoxesTalks.test.mts).

import type { Page } from 'playwright-core'
import { QUEST_SOURCES_MAX } from '../../src/shared/quests/questKillSources'
import { check, settle } from './appHarness.mjs'
import { nodeSel, openQuest, shoot } from './questsSteps.mjs'

const FIERY = 'The Fiery Avenger'
const ROBE = "i:miragul's robe"
const HEAD = "i:miragul's head"
const CHIP = '[data-testid="quest-combine-yields"]'
const CLAW = 'Claw of the Spiritual Elder Quest'
const FLASK = 'i:water flask'

const has = (page: Page, sel: string): Promise<boolean> => page.evaluate((s) => document.querySelector(s) !== null, sel)
const pressed = (page: Page): Promise<string | null> => page.getAttribute(CHIP, 'aria-pressed').catch(() => null)
const textOf = (page: Page, sel: string): Promise<string> => page.evaluate((s) => document.querySelector(s)?.textContent ?? '', sel)

/** Click the chip and wait for `sel` to come (true) or go (false); true when it did. */
async function flip(page: Page, sel: string, present: boolean): Promise<boolean> {
  await page.click(CHIP)
  return (await settle(() => has(page, sel), (h) => h === present, { timeoutMs: 15_000 })) === present
}

/** The side panel of an item more mobs drop than it lists. */
async function manySources(page: Page): Promise<void> {
  // here only, so the specs without this step do not read the pack
  const { drawnGraph, pickQuest } = await import('./questPick.mjs')
  const { page: quest, found } = pickQuest('a kill for an item many mobs drop', (p) => drawnGraph(p).nodes.find((n) => n.kind === 'kill' && (n.sources?.total ?? 0) > QUEST_SOURCES_MAX && n.sources?.shown[0]?.named === true))
  if (!check(`${quest} opens`, await openQuest(page, quest))) return
  await page.waitForSelector(nodeSel(found.key), { timeout: 15_000 })
  await page.click(nodeSel(found.key))
  await page.waitForSelector('[data-testid="quest-node-sources"]', { timeout: 10_000 }).catch(() => undefined)
  const rows = await page.evaluate(() => document.querySelectorAll('[data-testid="quest-node-source"]').length)
  const more = await textOf(page, '[data-testid="quest-node-sources-more"]')
  const first = await textOf(page, '[data-testid="quest-node-source"]')
  check('the panel lists at most five droppers, the page\'s NPC first, then "N more sources"', rows > 0 && rows <= QUEST_SOURCES_MAX && first.startsWith(found.sources?.shown[0]?.name ?? '?') && /^\d+ more sources?$/.test(more), `${String(rows)} rows, "${first}", "${more}"`)
  await shoot(page, 'yield-split-sources-panel', '[data-testid="quests-view"]')
  await page.keyboard.press('Escape')
}

const flasks = (page: Page): Promise<number> => page.evaluate((k) => document.querySelectorAll(`[data-testid="quest-node"][data-key^="${k}"]`).length, FLASK)

/** The Claw's chart: two Water Flask boxes, one when combined; the talks not needed are behind Optional steps. */
async function clawBoxes(page: Page): Promise<void> {
  if (!check('Claw of the Spiritual Elder opens', await openQuest(page, CLAW))) return
  check('Claw: a Water Flask box beside each step that uses one', (await settle(() => flasks(page), (n) => n === 2, { timeoutMs: 15_000 })) === 2)
  const words = await textOf(page, '[data-testid="quest-steps"]')
  check('Claw: a talk not needed is not drawn, one that hands something over is', !words.includes('I will help aid in our cause') && words.includes('I wish to aid the cause.'))
  await page.mouse.move(0, 0)
  await shoot(page, 'claw-split', '[data-testid="quest-steps"]')
  await page.click(CHIP)
  check('Claw: one Water Flask box under "One step per source"', (await settle(() => flasks(page), (n) => n === 1, { timeoutMs: 15_000 })) === 1)
  await page.click(CHIP)
  await settle(() => flasks(page), (n) => n === 2, { timeoutMs: 15_000 })
}

export async function stepYieldSplit(page: Page): Promise<void> {
  if (!check('The Fiery Avenger opens', await openQuest(page, FIERY))) return
  const split = await settle(() => has(page, nodeSel(HEAD)), (h) => h, { timeoutMs: 15_000 })
  check('split by default: the Miragul kill draws the Robe and the Head as nodes of their own', split && (await has(page, nodeSel(ROBE))))
  check('the "One step per source" chip sits in the steps bar, off', (await has(page, `[data-testid="quest-steps-bar"] ${CHIP}`)) && (await pressed(page)) === 'false')
  const gone = await flip(page, nodeSel(HEAD), false)
  const robe = await textOf(page, nodeSel(ROBE))
  check('on: one node for the kill, titled with both items', gone && robe.includes("Miragul's Robe") && robe.includes("Miragul's Head") && (await pressed(page)) === 'true', robe)
  const back = await flip(page, nodeSel(HEAD), true)
  check('off again: the Head is its own node', back && (await pressed(page)) === 'false')
  await manySources(page)
  await clawBoxes(page)
  // left on for the relaunch (stepYieldSplitKept)
  const left = (await openQuest(page, FIERY)) && (await settle(() => has(page, nodeSel(HEAD)), (h) => h, { timeoutMs: 15_000 })) && (await flip(page, nodeSel(HEAD), false))
  check('the switch is left on for the relaunch', left)
}

/** After a relaunch: the switch is as it was left (on), and turning it off brings the split back. */
export async function stepYieldSplitKept(page: Page): Promise<void> {
  if (!(await openQuest(page, FIERY))) return
  await page.waitForSelector(nodeSel(ROBE), { timeout: 15_000 }).catch(() => undefined)
  check('"One step per source" outlives a relaunch', (await pressed(page)) === 'true' && !(await has(page, nodeSel(HEAD))), String(await pressed(page)))
  await flip(page, nodeSel(HEAD), true)
}
