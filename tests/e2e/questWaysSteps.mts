// One way to an item, the other on its box (owner 2026-12-16, the Monk Epic Quest: "we need to have optional questlines to
// get an item be not shown unless someone wants to do optional questlines"; "we could have just killed some dude for it").
// Steps of tests/e2e/quest-earlier.e2e.mts, on quests that have such a step (questEarlierPick.mts): the controls are drawn,
// a press shows the other way, and a pick is kept. Which way shows, the words and the counts are tests/questsOtherWays.test.mts.

import type { Page } from 'playwright-core'
import { check, settle } from './appHarness.mjs'
import { openQuest } from './questsSteps.mjs'
import { capture, resize, type App } from './questEarlierShots.mjs'
import { MANY_WAYS, OPTIONAL, WAY } from './questEarlierPick.mjs'

const { shown: SHOWN, other: ALT } = WAY.found
const boxSel = (key: string): string => `[data-testid="quest-node-box"][data-key="${key}"]`
const OTHER = '[data-testid="quest-way-other"]'
const OPTIONAL_STEPS = '[data-testid="quest-optional-steps"]'
/** The control on a step (owner 2026-12-18: "just put something on that step that says, show alternative option"). */
const SHOW_ONE = 'Show alternative option'

const has = (page: Page, sel: string): Promise<boolean> => page.evaluate((s) => document.querySelector(s) !== null, sel)
const text = (page: Page, sel: string): Promise<string> => page.evaluate((s) => document.querySelector(s)?.textContent ?? '', sel)
const tip = async (page: Page, sel: string): Promise<string> => (await page.getAttribute(sel, 'title')) ?? ''
const comes = (page: Page, sel: string, there: boolean): Promise<boolean> => settle(() => has(page, sel), (h) => h === there, { timeoutMs: 15_000 }).then((h) => h === there)
const stepsOf = async (page: Page): Promise<number> => Number(/of (\d+) steps/.exec(await text(page, '[data-testid="quest-steps-count"]'))?.[1] ?? '0')

/** The boxes that cover another. */
const overlaps = (page: Page): Promise<string[]> =>
  page.evaluate(() => {
    const all = [...document.querySelectorAll<HTMLElement>('[data-testid="quest-node-box"]')].map((b) => ({ key: b.dataset.key ?? '', r: b.getBoundingClientRect() }))
    return all.flatMap((a, i) => all.slice(i + 1).flatMap((b) => (a.r.right > b.r.left + 1 && b.r.right > a.r.left + 1 && a.r.bottom > b.r.top + 1 && b.r.bottom > a.r.top + 1 ? [`${a.key} / ${b.key}`] : [])))
  })

/** The step shown: one box, its other way a chip under it, the long way not drawn. Returns the step count. */
async function stepDefault(app: App, page: Page): Promise<number> {
  check('one way is drawn, and says how many steps it replaces', (await comes(page, boxSel(SHOWN), true)) && /Replaces \d+ quest steps/.test(await text(page, boxSel(SHOWN))), await text(page, boxSel(SHOWN)))
  check('the other way is not drawn, but a chip under the box', !(await has(page, boxSel(ALT))) && (await text(page, `${boxSel(SHOWN)} ${OTHER}`)) === SHOW_ONE)
  check('its hover names the route', (await tip(page, `${boxSel(SHOWN)} ${OTHER}`)).startsWith('Alternative: '), await tip(page, `${boxSel(SHOWN)} ${OTHER}`))
  await capture(app, page, 'ways-shown-1300')
  await page.click('[data-testid="quest-zones"]')
  await settle(() => overlaps(page), (o) => o.length === 0, { timeoutMs: 5_000 })
  check('a taller box covers no other with Group by zone', (await overlaps(page)).length === 0, (await overlaps(page)).join(', '))
  await page.click('[data-testid="quest-zones"]')
  return stepsOf(page)
}

/** "Optional steps (N)" brings the way not shown beside the other; both are "optional" to the player (owner 2026-12-18). */
async function stepOptional(page: Page, steps: number): Promise<void> {
  const count = Number(/^Optional steps \((\d+)\)$/.exec(await text(page, OPTIONAL_STEPS))?.[1] ?? '0')
  check('"Optional steps (N)" in the steps bar, off', count > 0 && (await page.getAttribute(OPTIONAL_STEPS, 'aria-pressed')) === 'false', await text(page, OPTIONAL_STEPS))
  await page.click(OPTIONAL_STEPS)
  const on = await settle(() => stepsOf(page), (n) => n > steps, { timeoutMs: 10_000 })
  check('on: as many steps more as it says', on === steps + count, `${String(steps)} + ${String(count)} -> ${String(on)}`)
  check('on: both ways are drawn, and no chip offers one', (await has(page, boxSel(SHOWN))) && (await has(page, boxSel(ALT))) && !(await has(page, `${boxSel(SHOWN)} ${OTHER}`)))
  const ors = await page.$$eval('[data-testid="quest-node-box"]:has([data-testid="quest-node-or"]) [data-testid="quest-node"]', (els) => els.map((e) => e.getAttribute('data-tip') ?? ''))
  check('on: the boxes of the way not picked wear "or", the way picked on their hover (owner Q31)', ors.length > 0 && ors.every((t) => t.includes('One way of two: you can ')), `${String(ors.length)} box(es)`)
  await page.click(OPTIONAL_STEPS)
  check('off again', (await settle(() => stepsOf(page), (n) => n === steps, { timeoutMs: 10_000 })) === steps)
}

/** The press in the panel, on the box and in the List. Leaves the other way picked, for the relaunch. */
async function stepSwap(app: App, page: Page, steps: number): Promise<void> {
  await page.click(`${boxSel(SHOWN)} [data-testid="quest-node"] .qn-k`)
  await page.waitForSelector('[data-testid="quest-way-panel"]', { timeout: 10_000 })
  await page.click(`[data-testid="quest-way-panel"] ${OTHER}`)
  check('a press in the panel shows the other way instead', (await comes(page, boxSel(ALT), true)) && !(await has(page, boxSel(SHOWN))))
  check('the panel moves to the step that stands in its place', (await settle(() => page.getAttribute('[data-testid="quest-node-panel"]', 'data-key'), (k) => k === ALT, { timeoutMs: 10_000 })) === ALT)
  await page.keyboard.press('Escape')
  check('its box offers the first way back, the same chip', (await text(page, `${boxSel(ALT)} ${OTHER}`)) === SHOW_ONE)
  check('a taller box covers no other', (await overlaps(page)).length === 0, (await overlaps(page)).join(', '))
  await capture(app, page, 'ways-other-1300')
  await page.click(`${boxSel(ALT)} ${OTHER}`)
  check('its chip goes back', (await comes(page, boxSel(SHOWN), true)) && (await stepsOf(page)) === steps)
  await page.click('[data-testid="quest-mode-list"]')
  const row = (key: string): string => `[data-testid="quest-list-row"][data-key="${key}"]`
  check('the List has the same control beside the row', (await comes(page, row(SHOWN), true)) && (await text(page, OTHER)) === SHOW_ONE && !(await has(page, row(ALT))))
  await page.click(OTHER)
  check('and it works there', await comes(page, row(ALT), true))
  await page.click('[data-testid="quest-mode-graph"]')
}

export async function stepWays(app: App, page: Page): Promise<void> {
  if (!check(`${WAY.page} opens`, await openQuest(page, WAY.page))) return
  await resize(app, 1300, 1100)
  const steps = await stepDefault(app, page)
  await stepOptional(page, steps)
  await stepSwap(app, page, steps)
  await resize(app, 2300, 1500)
}

/** After a relaunch: the way picked is the one drawn. */
export async function stepWayKept(page: Page): Promise<void> {
  check('after a relaunch the way picked is kept', (await openQuest(page, WAY.page)) && (await comes(page, boxSel(ALT), true)) && !(await has(page, boxSel(SHOWN))))
}

/** Two quests planned, one of them only the other way to an item of the first: it stays, and says what it is optional for. */
export async function stepPlanOptional(app: App, page: Page): Promise<void> {
  for (const quest of [OPTIONAL.page, OPTIONAL.found.other]) {
    if (!check(`${quest} opens`, await openQuest(page, quest))) return
    await page.click('[data-testid="quests-plan-toggle"]')
    await settle(() => text(page, '[data-testid="quests-plan-toggle"]'), (t) => t.includes('In plan'), { timeoutMs: 10_000 })
  }
  await page.click('[data-testid="quests-nav-plan"]')
  const chip = '[data-testid="quest-plan-optional"]'
  const said = await settle(() => text(page, chip), (t) => t !== '', { timeoutMs: 15_000 })
  check('the plan says the quest is optional, for which quest, and what to do instead', said === `optional for ${OPTIONAL.page}` && / instead$/.test(await tip(page, chip)), `${said}; ${said === '' ? '' : await tip(page, chip)}`)
  const box = boxSel(`r:${OPTIONAL.found.other}`)
  check('so does its last box', (await text(page, `${box} [data-testid="quest-way-optional"]`)) === `Optional for ${OPTIONAL.page}`)
  await capture(app, page, 'ways-plan')
}

/** One way of three or more: one control for all the others, each press the next. */
export async function stepManyWays(app: App, page: Page): Promise<void> {
  const { key, others } = MANY_WAYS.found
  if (!check(`${MANY_WAYS.page} opens`, await openQuest(page, MANY_WAYS.page))) return
  await resize(app, 1300, 1100)
  const label = `Show alternative options (${String(others)})`
  const chip = `${boxSel(key)} ${OTHER}`
  check('a step with several other ways has one control, with how many', (await comes(page, chip, true)) && (await text(page, chip)) === label, await text(page, boxSel(key)))
  const said = await tip(page, chip)
  check('its hover lists them all, the next first', said.startsWith('Alternatives, in the order clicks show them:\n1. ') && said.includes(`\n${String(others)}. `), said)
  await page.click(`${boxSel(key)} [data-testid="quest-node"] .qn-k`)
  const panel = `[data-testid="quest-way-panel"] ${OTHER}`
  check('its panel has the same one control', (await settle(() => text(page, panel), (t) => t !== '', { timeoutMs: 10_000 })) === label, await text(page, panel))
  await page.keyboard.press('Escape')
  const next = (await page.getAttribute(chip, 'data-way')) ?? ''
  await page.click(chip)
  check('a press shows the next way', next !== '' && (await comes(page, boxSel(next), true)) && !(await has(page, boxSel(key))), next)
  await resize(app, 2300, 1500)
}
