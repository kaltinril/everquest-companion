/**
 * Headless Electron test of how many of an item the Quests tab asks for (2026-12-16: never too few, the player sells the
 * rest): Totemic Armor's eight Dufrenite with one held, a box beside each step that uses some and one box of eight under
 * "One step per source", the one piece that can be handed in now, and every step of the longest pages on screen. WIRING
 * ONLY; the rules are tests/questsShortCounts.test.mts and tests/questsBoxesTalks.test.mts.
 *
 * Run: `npm run test:e2e -- quest-counts`. Set `EQ_E2E_SHOTS=<folder>` for pictures.
 */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Page } from 'playwright-core'
import { buildIfStale, check, dumpArtifacts, failures, reportRun, settle } from './appHarness.mjs'
import { makeUserData, mainWindow, removeUserData } from './appWindow.mjs'
import { launchOnFixture, stageFixture, type FixtureLog } from './logFixture.mjs'
import { capture, resize, type App } from './questEarlierShots.mjs'
import { drawnGraph, QUESTS } from './questPick.mjs'
import { nodeSel, openQuest } from './questsSteps.mjs'

const TOTEMIC = 'Totemic Armor Quests'
const CHIP = '[data-testid="quest-combine-yields"]'
const GEM = 'i:dufrenite'

const text = (page: Page, sel: string): Promise<string> => page.evaluate((s) => document.querySelector(s)?.textContent ?? '', sel)
const attr = (page: Page, sel: string, name: string): Promise<string> => page.evaluate(([s, n]) => document.querySelector(s)?.getAttribute(n) ?? '', [sel, name] as const)

/** One of each thing the Totemic Boots take, and no more. */
function stageInventory(log: FixtureLog): void {
  const rows = ['Banded Boots', 'Dufrenite', 'Terror Spines', "Chief's Tongue"].map((name, i) => [`General ${String(i + 1)}`, name, String(2000 + i), '1', '0'].join('\t'))
  writeFileSync(join(log.installDir, 'Primitive_freeport-Inventory.txt'), [['Location', 'Name', 'ID', 'Count', 'Slots'].join('\t'), ...rows].join('\n'))
}

async function open(page: Page, name: string): Promise<boolean> {
  if ((await page.$('[data-testid="quests-to-list"]')) !== null) await page.click('[data-testid="quests-to-list"]')
  if (!check(`${name} opens`, await openQuest(page, name))) return false
  await page.click('[data-testid="quest-mode-graph"]').catch(() => undefined)
  return page.waitForSelector('[data-testid="quest-node"]', { timeout: 15_000 }).then(() => true, () => false)
}

/** Every Dufrenite box drawn: its key, its state and its words. */
const gems = (page: Page): Promise<{ key: string; state: string; words: string }[]> =>
  page.evaluate((k) => [...document.querySelectorAll(`[data-testid="quest-node"][data-key^="${k}"]`)].map((e) => ({ key: e.getAttribute('data-key') ?? '', state: e.getAttribute('data-state') ?? '', words: e.textContent ?? '' })).filter((b) => b.key === k || b.key.startsWith(`${k}~for~`)), GEM)

/** The one Dufrenite held is the ready boots' own; joined, it is one of the eight the set takes. */
async function stepGems(page: Page): Promise<void> {
  const five = await settle(() => gems(page), (g) => g.length === 5 && g.some((b) => b.state === 'held'), { timeoutMs: 15_000 })
  const held = five.filter((b) => b.state === 'held').map((b) => b.key)
  check('Dufrenite: a box beside each of the five steps that use some, the one held beside the boots', five.length === 5 && held.join() === `${GEM}~for~r:${TOTEMIC}#totemic boots`, JSON.stringify(five))
  check('...and three of the others still want two each', five.filter((b) => b.state === 'todo' && b.words.includes('0 / 2')).length === 3, JSON.stringify(five))
  await page.click(CHIP)
  const gem = await settle(() => text(page, nodeSel(GEM)), (t) => t.includes('1 / 8'), { timeoutMs: 15_000 })
  check('Dufrenite under "One step per source": one held of the eight the set takes', gem.includes('1 / 8') && (await gems(page)).length === 1, gem)
  await page.click(CHIP)
  await settle(() => gems(page), (g) => g.length === 5, { timeoutMs: 15_000 })
}

async function stepTotemic(app: App, page: Page): Promise<void> {
  if (!(await open(page, TOTEMIC))) return
  await stepGems(page)
  const boots = nodeSel(`r:${TOTEMIC}#totemic boots`)
  check('the boots, which take one, can be handed in now', (await attr(page, boots, 'data-state')) === 'ready', `${await attr(page, boots, 'data-state')}: ${await text(page, boots)}`)
  const bracer = nodeSel(`r:${TOTEMIC}#totemic bracers`)
  check('the bracer is still to do', (await attr(page, bracer, 'data-state')) === 'todo', await attr(page, bracer, 'data-state'))
  await capture(app, page, 'counts-totemic')
}

/** The two quests with the most steps under one box, more than the old limit of 16: every one is drawn, none is only counted. */
const WIDEST = QUESTS.map((page) => ({ page, wide: Math.max(0, ...drawnGraph(page).nodes.map((n) => n.kids.length)) }))
  .sort((a, b) => b.wide - a.wide)
  .slice(0, 2)

async function stepLongPages(app: App, page: Page): Promise<void> {
  for (const { page: name, wide } of WIDEST) {
    if (!check(`${name} has more than 16 steps under one box`, wide > 16, String(wide)) || !(await open(page, name))) continue
    const want = drawnGraph(name).nodes.map((n) => n.key)
    // an item drawn beside each step that uses it is on screen by those boxes (questGraphBoxes.ts)
    const missing = (): Promise<string[]> => page.evaluate((all) => {
      const drawn = new Set([...document.querySelectorAll('[data-testid="quest-node"]')].map((n) => (n.getAttribute('data-key') ?? '').replace(/~for~.*$/, '')))
      return all.filter((k) => !drawn.has(k))
    }, want)
    const left = await settle(missing, (m) => m.length === 0, { timeoutMs: 15_000 })
    const more = await page.evaluate(() => [...document.querySelectorAll('[data-testid="quest-node"]')].map((n) => n.textContent ?? '').filter((t) => /\+\d+ more$/.test(t)))
    check(`${name}: every step has its box`, left.length === 0 && more.length === 0, `${String(want.length)} steps; not drawn: ${left.slice(0, 3).join(' | ')}; ${more.slice(0, 2).join(' | ')}`)
    await capture(app, page, `counts-${name.replace(/\W+/g, '-')}`)
  }
}

async function main(): Promise<void> {
  buildIfStale()
  const log = stageFixture('e2e-copy.log')
  stageInventory(log)
  const userData = makeUserData()
  try {
    const app = await launchOnFixture(log, { userData })
    try {
      const page = await mainWindow(app.app)
      await resize(app.app, 1900, 1500)
      await page.waitForSelector('[data-testid="nav-overview"]', { timeout: 60_000 })
      await page.click('[data-testid="nav-quests"]', { timeout: 30_000 })
      await settle(() => page.evaluate(() => document.querySelector('[data-testid="quests-row"], [data-testid="quests-to-list"]') !== null), (h) => h, { timeoutMs: 60_000 })
      await stepTotemic(app.app, page)
      await stepLongPages(app.app, page)
      if (failures.length) await dumpArtifacts(page, 'quest-counts-FAIL')
    } finally {
      await app.close()
    }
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
