/**
 * Headless Electron test of a quest whose page leads through other quests (owner, 2026-12-16, on the Monk Epic Quest): each
 * step once; "Expand earlier quests" in the Graph and the List, kept over a relaunch; a hovered box's lines lit; one way to
 * an item, the other on its box, kept over a relaunch (questWaysSteps.mts); Grab from bank, in the tab and the overlay; the
 * warnings of a page. The quests are picked for what they have when the spec runs (questEarlierPick.mts), never by name:
 * the wiki rewrites its pages. WIRING ONLY; the rules are tests/questsPrereqPlace.test.mts, tests/questsEarlier.test.mts,
 * tests/questsLinks.test.mts and tests/questsRows.test.mts.
 *
 * Run: `npm run test:e2e -- quest-earlier`. Set `EQ_E2E_SHOTS=<folder>` for pictures at 2300 and 1280 px.
 */
import type { Page } from 'playwright-core'
import { buildIfStale, check, dumpArtifacts, failures, reportRun, settle } from './appHarness.mjs'
import { makeUserData, mainWindow, removeUserData } from './appWindow.mjs'
import { launchOnFixture, stageFixture, type FixtureLog } from './logFixture.mjs'
import { drawnGraph } from './questPick.mjs'
import { BIG, FOLDS, stageInventory } from './questEarlierPick.mjs'
import { nodeSel, openQuest } from './questsSteps.mjs'
import { stepLargest } from './questEarlierLargeSteps.mjs'
import { capture, resize, type App } from './questEarlierShots.mjs'
import { stepManyWays, stepPlanOptional, stepWayKept, stepWays } from './questWaysSteps.mjs'
import { stepQuestWarnMarks, stepQuestWarns } from './questWarnsSteps.mjs'
import { stepGrab, stepGrabOverlay } from './questGrabSteps.mjs'

const { shut: SHUT, half: HALF, halfBox: BOX, busy: BUSY } = BIG.found
/** One earlier quest folded by hand: the button counts it alone. */
const expandWords = (n: number): string => `Expand earlier quests (${String(n)})`
const BUTTON = '[data-testid="quest-earlier"]'

const has = (page: Page, sel: string): Promise<boolean> => page.evaluate((s) => document.querySelector(s) !== null, sel)
const text = (page: Page, sel: string): Promise<string> => page.evaluate((s) => document.querySelector(s)?.textContent ?? '', sel)
const keys = (page: Page, sel = '[data-testid="quest-node"]'): Promise<string[]> => page.evaluate((s) => [...document.querySelectorAll(s)].map((n) => n.getAttribute('data-key') ?? ''), sel)
const comes = (page: Page, sel: string, there: boolean): Promise<boolean> => settle(() => has(page, sel), (h) => h === there, { timeoutMs: 15_000 }).then((h) => h === there)

async function openTab(page: Page): Promise<void> {
  await page.click('[data-testid="nav-quests"]', { timeout: 30_000 })
  // the list, or the page the last session left open
  await settle(() => has(page, '[data-testid="quests-row"], [data-testid="quests-to-list"]'), (h) => h, { timeoutMs: 60_000 })
}

const openBig = async (page: Page): Promise<boolean> => (await openQuest(page, BIG.page)) && comes(page, '[data-testid="quest-node"]', true)

/** A step that is the whole of another quest names it, and that quest has no box beside it. */
async function stepFolds(page: Page): Promise<void> {
  const { key, quest } = FOLDS.found
  if (!check(`${FOLDS.page} opens`, await openQuest(page, FOLDS.page))) return
  check('a step that is another quest names it, with no second box for it', (await comes(page, nodeSel(key), true)) && (await text(page, nodeSel(key))).includes(quest) && !(await has(page, nodeSel(`q:${quest}`))), await text(page, nodeSel(key)))
}

/** The final box's left edge on screen: it stays while columns come in on the left. */
const finalLeft = (page: Page): Promise<number> => page.evaluate((s) => Math.round(document.querySelector(s)?.getBoundingClientRect().left ?? -1), nodeSel(`r:${BIG.page}`))

async function stepExpand(page: Page): Promise<void> {
  check('"Expand earlier quests (N)" in the steps bar', (await text(page, `[data-testid="quest-steps-bar"] ${BUTTON}`)) === expandWords(SHUT.length), await text(page, BUTTON))
  const before = await keys(page)
  // the last steps in view, so the growth on the left would push them out
  await page.evaluate(() => document.querySelector('[data-testid="quest-graph"]')?.scrollTo({ left: 99_999 }))
  const at = await finalLeft(page)
  await page.click(BUTTON)
  const open = await comes(page, nodeSel(HALF.key), true)
  const now = await keys(page)
  check('a press opens them in place', open && now.length > before.length, `${String(before.length)} -> ${String(now.length)}`)
  check('every step that was there still is, and none twice', before.every((k) => now.includes(k)) && new Set(now).size === now.length)
  const moved = Math.abs((await finalLeft(page)) - at)
  check("the player's place holds as the graph grows on the left", moved <= 2, `${String(moved)} px`)
  check('an item of an earlier quest counts what is held', (await text(page, nodeSel(HALF.key))).includes(`${String(HALF.need - 1)} / ${String(HALF.need)}`), await text(page, nodeSel(HALF.key)))
  check('the button now folds them', (await text(page, BUTTON)) === 'Fold earlier quests')
}

/** A box shut by hand stays shut and is counted; the List follows the same choice. */
async function stepHandAndList(page: Page): Promise<void> {
  const left = await keys(page)
  await page.click(nodeSel(BOX))
  const shut = await comes(page, nodeSel(HALF.key), false)
  check('a box folded by hand folds alone and is counted again', shut && (await text(page, BUTTON)) === expandWords(1) && (await keys(page)).length < left.length, await text(page, BUTTON))
  await page.keyboard.press('Escape')
  await page.click('[data-testid="quest-mode-list"]')
  const row = (key: string): string => `[data-testid="quest-list-row"][data-key="${key}"]`
  check('the List shows the same quest shut', (await comes(page, row(`r:${BIG.page}`), true)) && !(await has(page, row(HALF.key))))
  await page.click(BUTTON)
  check('the press works in the List', await comes(page, row(HALF.key), true))
}

interface Lit {
  in: string[]
  out: string[]
  boxesIn: string[]
  boxesOut: string[]
  dim: number
}
/** What is lit now: the lines by way, the boxes at their other ends, and how strong an unlinked box is. */
async function litNow(page: Page): Promise<Lit> {
  const raw = await page.evaluate(() => ({
    lines: [...document.querySelectorAll<SVGPathElement>('[data-testid="quest-lit"] path[data-way]')].map((p) => [p.dataset.way ?? '', (p.dataset.way === 'in' ? p.dataset.from : p.dataset.to) ?? '']),
    boxes: [...document.querySelectorAll<HTMLElement>('[data-link]')].map((b) => [b.dataset.link ?? '', b.dataset.linkKey ?? '']),
    other: [...document.querySelectorAll('[data-lit] [data-link-key]:not([data-link])')].slice(0, 1).map((b) => Number(getComputedStyle(b).opacity))
  }))
  const of = (rows: string[][], way: string): string[] => rows.filter(([w]) => w === way).map(([, k]) => k ?? '').sort()
  return { in: of(raw.lines, 'in'), out: of(raw.lines, 'out'), boxesIn: of(raw.boxes, 'in'), boxesOut: of(raw.boxes, 'out'), dim: raw.other[0] ?? 1 }
}

/** An item each step taking it has a box of its own for is that item (questGraphBoxes.ts). */
const itemOf = (key: string): string => key.replace(/~for~.*$/, '')
const same = (a: readonly string[], b: readonly string[]): boolean => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort())

/** The hover's words: the box's own, clear of it. */
async function tipClear(page: Page, at: string): Promise<void> {
  const tip = await page.waitForSelector('[data-testid="quest-graph-tip"]', { timeout: 5_000 }).then((t) => t.boundingBox(), () => null)
  const box = await page.evaluate((s) => document.querySelector(s)?.getBoundingClientRect().toJSON() as { top: number; bottom: number }, at)
  check('the hover words stand above or below the box, not on it', tip !== null && (tip.y >= box.bottom || tip.y + tip.height <= box.top), JSON.stringify([tip, box]))
  const words = ((await page.getAttribute(at, 'data-tip')) ?? '').split('\n')[0]
  check('they are the words the box always had', words !== '' && (await text(page, '[data-testid="quest-graph-tip"]')).includes(words), words)
}

/** A box hovered, then focused from the keyboard, lights its own lines; the words keep clear of it. */
async function stepHover(app: App, page: Page): Promise<void> {
  const at = nodeSel(BUSY.key)
  await page.evaluate((s) => document.querySelector(s)?.scrollIntoView({ block: 'center', inline: 'center' }), at)
  // the kind line: the item's name has its own card
  await page.hover(`${at} .qn-k`)
  const lit = await settle(() => litNow(page), (l) => l.in.length > 0 && l.dim < 0.7, { timeoutMs: 5_000 })
  const n = drawnGraph(BIG.page, { earlier: true }).byKey.get(BUSY.key)
  check('hover: the lines in come from what the step needs, the line out goes to what it is for', same(lit.in.map(itemOf), n?.kids ?? []) && same(lit.out.map(itemOf), n?.parents ?? []), JSON.stringify(lit))
  check('the boxes at their other ends are marked the same way, the rest step back', same(lit.boxesIn, lit.in) && same(lit.boxesOut, lit.out) && lit.dim < 0.7, String(lit.dim))
  await tipClear(page, at)
  await capture(app, page, 'hover-2300', { still: true })
  await page.mouse.move(2, 2)
  const off = await settle(() => litNow(page), (l) => l.in.length === 0, { timeoutMs: 5_000 })
  check('away: everything is back', off.in.length + off.out.length + off.boxesIn.length + off.boxesOut.length === 0 && off.dim === 1 && !(await has(page, '[data-testid="quest-graph-tip"]')))
  await page.evaluate((s) => document.querySelector<HTMLElement>(s)?.focus(), at)
  await page.keyboard.press('Shift+Tab')
  await page.keyboard.press('Tab')
  const key = await settle(() => litNow(page), (l) => l.in.length + l.out.length > 0, { timeoutMs: 5_000 })
  check('the keyboard\'s focus lights a box too', key.in.length + key.out.length > 0, JSON.stringify(key))
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur())
  const ms = await page.evaluate(() => {
    const boxes = [...document.querySelectorAll<HTMLElement>('[data-testid="quest-node"]')]
    const all = boxes.map((b) => {
      const t = performance.now()
      b.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }))
      // the style and layout a frame would then do
      document.body.getBoundingClientRect()
      return performance.now() - t
    })
    document.querySelector('[data-link-key]')?.parentElement?.dispatchEvent(new PointerEvent('pointerleave'))
    all.sort((a, b) => a - b)
    return { boxes: all.length, median: all[Math.floor(all.length / 2)] ?? 0, worst: all[all.length - 1] ?? 0 }
  })
  console.log(`note: a hover over ${String(ms.boxes)} boxes takes ${ms.median.toFixed(2)} ms (median), ${ms.worst.toFixed(2)} ms at worst, style and layout included`)
}

async function shots(app: App, page: Page): Promise<void> {
  for (const [w, h] of [[2300, 1500], [1280, 1300]] as const) {
    await resize(app, w, h)
    for (const mode of ['graph', 'list'] as const) {
      await page.click(`[data-testid="quest-mode-${mode}"]`).catch(() => undefined)
      await capture(app, page, `expanded-${mode}-${String(w)}`)
    }
    await page.click('[data-testid="quest-mode-graph"]').catch(() => undefined)
  }
}

async function firstRun(log: FixtureLog, userData: string): Promise<void> {
  const app = await launchOnFixture(log, { userData })
  try {
    const page = await mainWindow(app.app)
    await resize(app.app, 2300, 1500)
    await page.waitForSelector('[data-testid="nav-overview"]', { timeout: 60_000 })
    await openTab(page)
    if (!check(`${BIG.page} opens`, await openBig(page))) throw new Error('nothing below can be asserted')
    await capture(app.app, page, 'graph-2300')
    await stepGrab(app.app, page)
    await stepExpand(page)
    await stepHover(app.app, page)
    await stepHandAndList(page)
    await page.click('[data-testid="quest-mode-graph"]')
    await shots(app.app, page)
    await resize(app.app, 2300, 1500)
    await stepLargest(app.app, page, log)
    await openBig(page)
    await stepGrabOverlay(app.app, page)
    await stepQuestWarns(page)
    await stepQuestWarnMarks(app.app, page)
    await stepFolds(page)
    await stepManyWays(app.app, page)
    await stepWays(app.app, page)
    if (failures.length) await dumpArtifacts(page, 'quest-earlier-FAIL')
  } finally {
    await app.close()
  }
}

/** A relaunch: the choice is kept, and the button folds what it opened. */
async function secondRun(log: FixtureLog, userData: string): Promise<void> {
  const app = await launchOnFixture(log, { userData })
  try {
    const page = await mainWindow(app.app)
    await page.waitForSelector('[data-testid="nav-overview"]', { timeout: 60_000 })
    await openTab(page)
    check('after a relaunch the earlier quests are open again', (await openBig(page)) && (await comes(page, nodeSel(HALF.key), true)))
    await page.click(BUTTON)
    check('"Fold earlier quests" shuts them all', (await comes(page, nodeSel(HALF.key), false)) && (await text(page, BUTTON)) === expandWords(SHUT.length), await text(page, BUTTON))
    await stepWayKept(page)
    await stepPlanOptional(app.app, page)
    if (failures.length) await dumpArtifacts(page, 'quest-earlier-FAIL-relaunch')
  } finally {
    await app.close()
  }
}

async function main(): Promise<void> {
  buildIfStale()
  const log = stageFixture('e2e-copy.log')
  stageInventory(log)
  const userData = makeUserData()
  try {
    await firstRun(log, userData)
    await secondRun(log, userData)
  } finally {
    await log.dispose()
    await removeUserData(userData)
  }
  reportRun()
}

main().catch((err: unknown) => {
  console.error('e2e: harness error -', err)
  process.exitCode = 1
})
