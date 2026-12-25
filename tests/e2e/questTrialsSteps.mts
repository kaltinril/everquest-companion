// A step of tests/e2e/quests-ui.e2e.mts: the "Trials of Cabilis" tag (Malkil 2026-12-18; shared/quests/questTrials.ts).
// The list's chip keeps the six trials and the quest the Monk one goes on in, each row wears its label, a trial's page carries the chip and, where the wiki
// gives no steps for the last rewards (Warrior Pike Quests), a "Currently Unknown" step as the quest's last box (owner
// 2026-12-18: a real step, so the trial stays open; its box reads "Step missing from wiki"); a trial whose steps reach its
// reward (Crusader's Tests) has none, nor has one whose reward another quest gives (Monk Shackle Quests): its last box
// leads to that quest, in the graph and in the List.
// WIRING ONLY: the list, the step's words and its place are unit-tested (questsTrials.test.mts).
//
// No named inner functions in a page.evaluate: the test bundler wraps them in __name (BRANCH_NOTES, Quests tab traps).

import type { Page } from 'playwright-core'
import { check, settle } from './appHarness.mjs'
import { NODE, SEARCH, openQuest, shoot } from './questsSteps.mjs'

const CHIP = '[data-testid="quests-chip-trials"]'
/** Warrior Pike Quests' last box: the quest's root node, the derived Currently Unknown step */
const WAR_END = '[data-testid="quest-node"][data-key="r:Warrior Pike Quests"]'
/** Monk Shackle Quests' last box, and the next-quest box beside it */
const MNK_END = '[data-testid="quest-node"][data-key="r:Monk Shackle Quests"]'
const MNK_NEXT = '[data-testid="quest-used-by"][data-page="Whistling Fists Quest"]'
const unknownBoxes = (page: Page): Promise<number> => page.evaluate(() => [...document.querySelectorAll('[data-testid="quest-node"]')].filter((n) => (n.textContent ?? '').includes('Step missing from wiki')).length)

const toList = async (page: Page): Promise<void> => {
  if (await page.$('[data-testid="quests-to-list"]')) await page.click('[data-testid="quests-to-list"]')
  await page.waitForSelector('[data-testid="quests-browse"]', { timeout: 15_000 })
}

const rows = (page: Page): Promise<{ page: string; tagged: boolean }[]> =>
  page.evaluate(() => [...document.querySelectorAll('[data-testid="quests-row"]')].map((r) => ({ page: r.getAttribute('data-page') ?? '', tagged: (r.textContent ?? '').includes('Trial of Cabilis') })))

const header = (page: Page): Promise<string> => page.evaluate(() => document.querySelector('[data-testid="quests-page"]')?.textContent ?? '')

/** Monk Shackle Quests: Whistling Fists has a quest of its own, so the trial's last box leads there. */
async function stepTrialGoesOn(page: Page): Promise<void> {
  if (await openQuest(page, 'Whistling Fists Quest')) {
    await page.waitForSelector(NODE, { timeout: 15_000 })
    const start = (await page.textContent('[data-testid="quests-start"]')) ?? ''
    check('Whistling Fists Quest names its reward on its page', start.includes('Whistling Fists') && !start.includes('lists no reward item') && (await header(page)).includes('MNK'), start.slice(0, 300))
    await shoot(page, 'fists-page')
  } else check('Whistling Fists Quest opens from the trials list', false)
  if (!(await openQuest(page, 'Monk Shackle Quests'))) return check('Monk Shackle Quests opens from the trials list', false)
  const end = await settle(() => page.evaluate((s) => document.querySelector(s)?.textContent ?? '', MNK_END), (t) => t !== '', { timeoutMs: 15_000 })
  const box = await settle(() => page.evaluate((s) => document.querySelector(s)?.textContent ?? '', MNK_NEXT), (t) => t !== '', { timeoutMs: 5_000 })
  check(
    'the Monk trial ends in the Shackle of Tynnonium, with a box to Whistling Fists Quest and no "Step missing from wiki"',
    end.includes('Shackle of Tynnonium') && box.includes('Whistling Fists Quest') && (await unknownBoxes(page)) === 0,
    `end "${end}"; next "${box}"`
  )
  await shoot(page, 'trials-goes-on', MNK_NEXT)
  await page.click('[data-testid="quest-mode-list"]')
  const list = await settle(() => page.evaluate(() => document.querySelector('[data-testid="quest-next-list"]')?.textContent ?? ''), (t) => t !== '', { timeoutMs: 5_000 })
  check('its List says so too, under Next in chain', list.includes('Shackle of Tynnonium is used by:') && list.includes('Whistling Fists Quest'), list)
  await shoot(page, 'trials-goes-on-list', '[data-testid="quest-next-list"]')
  await page.click('[data-testid="quest-mode-graph"]')
}

export async function stepTrials(page: Page): Promise<void> {
  await toList(page)
  await page.fill(SEARCH, '')
  await page.click(CHIP)
  const listed = await settle(() => rows(page), (r) => r.length === 7, { timeoutMs: 10_000 })
  check(
    'the Trials of Cabilis chip lists the six trials and Whistling Fists Quest, each row labelled Trial of Cabilis',
    listed.length === 7 && listed.every((r) => r.tagged) && listed.some((r) => r.page === 'Whistling Fists Quest') && listed.some((r) => r.page === 'Claw of the Spiritual Elder Quest'),
    JSON.stringify(listed)
  )
  await page.mouse.move(0, 0)
  await shoot(page, 'trials-list', '[data-testid="quests-list"]')
  if (await openQuest(page, 'Warrior Pike Quests')) {
    const end = await settle(() => page.evaluate((s) => document.querySelector(s)?.textContent ?? '', WAR_END), (t) => t !== '', { timeoutMs: 15_000 })
    const count = (await page.textContent('[data-testid="quest-steps-count"]')) ?? ''
    check(
      'a trial whose last rewards have no steps ends in a "Step missing from wiki" box over its reward, not all done, and its page wears the chip',
      end.includes('Step missing from wiki') && end.includes('Pride of the Legion') && /steps/.test(count) && !/^(\d+) of \1 steps done/.test(count) && (await header(page)).includes('Trial of Cabilis'),
      `end "${end}"; count "${count}"`
    )
    await shoot(page, 'trials-unknown', WAR_END)
  } else check('Warrior Pike Quests opens from the trials list', false)
  if (await openQuest(page, "Crusader's Tests")) {
    // its steps drawn first, so the note's absence is not just a page still loading
    await page.waitForSelector(NODE, { timeout: 15_000 })
    check("a trial whose steps reach its reward (Crusader's Tests, Greenmist) has no Currently Unknown box", (await unknownBoxes(page)) === 0)
  } else check("Crusader's Tests opens from the trials list", false)
  await stepTrialGoesOn(page)
  await toList(page)
  await page.fill(SEARCH, '')
  await page.click(CHIP)
  const off = await settle(() => page.getAttribute(CHIP, 'aria-pressed'), (v) => v === 'false', { timeoutMs: 5_000 })
  check('the chip turns off again', off === 'false', String(off))
}
