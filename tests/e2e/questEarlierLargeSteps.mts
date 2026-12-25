// The largest quest graphs with their earlier quests open, under Group by zone, Hide complete and This zone (the review of
// 2026-12-16): every box is drawn once, every lit line ends at a lit box on screen, and each line into a box is another
// box's line out. Steps of tests/e2e/quest-earlier.e2e.mts.

import type { Page } from 'playwright-core'
import { check, settle } from './appHarness.mjs'
import type { FixtureLog } from './logFixture.mjs'
import { BIG, LARGEST } from './questEarlierPick.mjs'
import { openQuest } from './questsSteps.mjs'
import { capture, type App } from './questEarlierShots.mjs'

const BUTTON = '[data-testid="quest-earlier"]'
interface Seen {
  boxes: number
  twice: number
  into: number
  out: number
  loose: string[]
}

/** Hovers every box in turn and reads what is lit. */
const hoverAll = (page: Page): Promise<Seen> =>
  page.evaluate(() => {
    const boxes = [...document.querySelectorAll<HTMLElement>('[data-link-key]')]
    const keys = boxes.map((b) => b.dataset.linkKey ?? '')
    const seen = { boxes: boxes.length, twice: keys.length - new Set(keys).size, into: 0, out: 0, loose: [] as string[] }
    for (const b of boxes) {
      b.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }))
      for (const p of document.querySelectorAll<SVGPathElement>('[data-testid="quest-lit"] path[data-way]')) {
        const way = p.dataset.way ?? ''
        const end = (way === 'in' ? p.dataset.from : p.dataset.to) ?? ''
        if (way === 'in') seen.into++
        else seen.out++
        const box = boxes.find((x) => x.dataset.linkKey === end)
        if (box?.dataset.link !== way || box.getBoundingClientRect().width === 0) seen.loose.push(`${b.dataset.linkKey ?? ''} ${way} ${end}`)
      }
    }
    boxes[0]?.parentElement?.dispatchEvent(new PointerEvent('pointerleave'))
    return seen
  })

const press = async (page: Page, testId: string, on: boolean): Promise<void> => {
  const sel = `[data-testid="${testId}"]`
  if ((await page.getAttribute(sel, 'aria-pressed')) !== String(on)) await page.click(sel)
}

async function stepView(page: Page, name: string, view: string): Promise<number> {
  const s = await hoverAll(page)
  check(`${name}, ${view}: ${String(s.boxes)} boxes, each once; every lit line ends at a lit box; lines in and out agree`, s.twice === 0 && s.loose.length === 0 && s.into === s.out, JSON.stringify({ ...s, loose: s.loose.slice(0, 4) }))
  return s.boxes
}

export async function stepLargest(app: App, page: Page, log: FixtureLog): Promise<void> {
  for (const { page: name, zone } of LARGEST) {
    if (!check(`${name} opens`, await openQuest(page, name))) continue
    await page.click('[data-testid="quest-mode-graph"]').catch(() => undefined)
    await page.waitForSelector(BUTTON, { timeout: 15_000 })
    const text = (): Promise<string> => page.evaluate((s) => document.querySelector(s)?.textContent ?? '', BUTTON)
    if ((await text()).startsWith('Expand')) await page.click(BUTTON)
    check(`${name}: its earlier quests open`, (await settle(text, (t) => t.startsWith('Fold'), { timeoutMs: 10_000 })).startsWith('Fold'))
    const all = await stepView(page, name, 'all')
    await press(page, 'quest-zones', true)
    check(`${name}: Group by zone leaves no box out`, (await stepView(page, name, 'grouped')) === all)
    await capture(app, page, `large-${name.replace(/\W+/g, '-')}-grouped`)
    await press(page, 'quest-hide-done', true)
    const left = await stepView(page, name, 'grouped, hiding')
    check(`${name}: Hide complete ${name === BIG.page ? 'takes the finished steps off' : 'adds no box'}`, name === BIG.page ? left < all : left <= all, `${String(all)} -> ${String(left)}`)
    log.append(`You have entered ${zone}.`)
    await press(page, 'quest-this-zone', true)
    await settle(() => page.evaluate(() => document.querySelectorAll('[data-link-key]').length), (n) => n > 0 && n < left, { timeoutMs: 10_000 })
    const here = await stepView(page, name, `this zone (${zone}), hiding`)
    check(`${name}: This zone narrows the graph`, here > 0 && here < left, `${String(left)} -> ${String(here)}`)
    await capture(app, page, `large-${name.replace(/\W+/g, '-')}-here`)
    await press(page, 'quest-this-zone', false)
    await press(page, 'quest-hide-done', false)
  }
}
