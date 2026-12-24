// The warnings a wiki page gives about its whole quest stand over the steps of the Quest page (owner, 2026-12-24, "Fix missed
// warnings but fix the code that misses it"). WIRING ONLY: what is read and where it goes is tests/questCautions.test.mts and
// tests/questCautionsPack.test.mts. Used by quest-earlier.e2e.mts, with the Shaman Epic Quest's page open. The same warnings
// are one "!" per quest on the Plan page and in the quest overlay's Next list, their words on hover (owner, 2026-12-24).

import type { Page } from 'playwright-core'
import { overlayWindow } from './appWindow.mjs'
import { check, settle } from './appHarness.mjs'
import type { App } from './questEarlierShots.mjs'

/** A quest whose page has two warnings about the whole quest, and one whose page has none. */
const WARNED = 'Coldain Prayer Shawl Quests'
const PLAIN = 'Monk Sash Quests'
const BOTH = ['Some quest items are edible', 'store all food items in lower bags']
const PLAN_MARK = '[data-testid="quest-plan-warn"]'
const OVERLAY_MARK = '[data-testid="quest-overlay-quest-warn"]'
const OVERLAY_CARD = '[data-testid="quest-overlay-quest-warn-card"]'

interface QuestBridge {
  eq: { toggleOverlay: (k: string) => Promise<boolean>; addQuestToPlan: (p: string) => Promise<unknown>; toggleQuestPlan: (p: string) => Promise<unknown> }
}

const text = (page: Page, sel: string): Promise<string> => page.evaluate((s) => document.querySelector(s)?.textContent ?? '', sel)
const saysBoth = (words: string): boolean => BOTH.every((w) => words.includes(w))

export async function stepQuestWarns(page: Page): Promise<void> {
  const seen = await settle(
    () =>
      page.evaluate(() => {
        const box = document.querySelector('[data-testid="quests-page-warns"]')
        const steps = document.querySelector('[data-testid="quests-start"]')
        const above = box !== null && steps !== null && (box.compareDocumentPosition(steps) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0
        return { text: box?.textContent ?? '', above }
      }),
    (s) => s.text !== '',
    { timeoutMs: 10_000 }
  )
  check('the Shaman Epic warns over its steps not to turn in while in a bear form', seen.above && seen.text.includes('DO NOT perform any of the quest turn-ins while using Form of the Bear'), JSON.stringify(seen))
}

/** Every "!" as the quest it stands on and the name a screen reader gets. */
const marks = (page: Page, mark: string, quest: string): Promise<{ quest: string; name: string }[]> =>
  page.evaluate(
    ([m, q]) => [...document.querySelectorAll(m)].map((el) => ({ quest: el.closest(q)?.textContent ?? '', name: el.getAttribute('aria-label') ?? '' })),
    [mark, quest]
  )

async function planMark(page: Page): Promise<void> {
  await page.click('[data-testid="quests-nav-plan"]')
  const seen = await settle(() => marks(page, PLAN_MARK, '[data-testid="quest-plan-chip"]'), (m) => m.length > 0, { timeoutMs: 15_000 })
  const chips = await page.evaluate(() => document.querySelectorAll('[data-testid="quest-plan-chip"]').length)
  check('the Plan page: one "!" for the quest that has warnings, none for the other', chips === 2 && seen.length === 1 && seen[0].quest.startsWith(WARNED), JSON.stringify({ chips, seen }))
  check('…its name says every warning', saysBoth(seen[0]?.name ?? ''), seen[0]?.name)
  await page.hover(PLAN_MARK)
  const tip = '[role="tooltip"]'
  const hovered = await settle(() => text(page, tip), saysBoth, { timeoutMs: 5_000 })
  check('…and so does its hover', saysBoth(hovered), hovered)
  await page.mouse.move(2, 2)
  await settle(() => text(page, tip), (t) => t === '', { timeoutMs: 5_000 })
  // the header's last button stands right before the first chip
  await page.focus('[data-testid="quest-plan-add"]')
  for (let i = 0; i < 3 && !(await page.evaluate((m) => document.activeElement?.matches(m) ?? false, PLAN_MARK)); i++) await page.keyboard.press('Tab')
  const tabbed = await settle(() => text(page, tip), saysBoth, { timeoutMs: 5_000 })
  check('…and the keyboard opens it', saysBoth(tabbed), tabbed)
}

async function overlayMark(app: App, page: Page): Promise<void> {
  await page.evaluate(() => (window as unknown as QuestBridge).eq.toggleOverlay('quests'))
  const overlay = await overlayWindow(app, 'quests')
  if (!check('the Quest overlay opens for the warning', overlay !== null) || overlay === null) return
  const seen = await settle(() => marks(overlay, OVERLAY_MARK, 'div'), (m) => m.length > 0, { timeoutMs: 60_000 })
  check('the overlay: one "!" on the header of the quest that has warnings, its name saying them all', seen.length === 1 && seen[0].quest.includes(WARNED) && saysBoth(seen[0].name), JSON.stringify(seen))
  await overlay.hover(OVERLAY_MARK)
  const hovered = await settle(() => text(overlay, OVERLAY_CARD), saysBoth, { timeoutMs: 5_000 })
  check('…its hover card says them all', saysBoth(hovered), hovered)
  await overlay.mouse.move(2, 2)
  await settle(() => text(overlay, OVERLAY_CARD), (t) => t === '', { timeoutMs: 5_000 })
  await overlay.focus(`[data-testid="quest-overlay-quest"][data-quest="${WARNED}"]`)
  await overlay.keyboard.press('Tab')
  const tabbed = await settle(() => text(overlay, OVERLAY_CARD), saysBoth, { timeoutMs: 5_000 })
  check('…and the keyboard opens it', saysBoth(tabbed), tabbed)
  await overlay.click('[aria-label^="Lock"]')
  const still = await settle(() => overlay.evaluate((m) => document.querySelector(m)?.hasAttribute('tabindex') ?? true, OVERLAY_MARK), (t) => !t, { timeoutMs: 5_000 })
  check('pinned, the "!" stays, with no hover of its own, like a step\'s marks', !still && (await marks(overlay, OVERLAY_MARK, 'div')).length === 1)
}

/** The "!" of a planned quest on both surfaces; leaves the plan empty and the overlay shut. */
export async function stepQuestWarnMarks(app: App, page: Page): Promise<void> {
  await page.evaluate(async (qs) => {
    for (const q of qs) await (window as unknown as QuestBridge).eq.addQuestToPlan(q)
  }, [WARNED, PLAIN])
  await planMark(page)
  await overlayMark(app, page)
  await page.evaluate(async (qs) => {
    await (window as unknown as QuestBridge).eq.toggleOverlay('quests')
    for (const q of qs) await (window as unknown as QuestBridge).eq.toggleQuestPlan(q)
  }, [WARNED, PLAIN])
}
