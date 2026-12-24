/**
 * overlayTextSteps.mts - EVERY LINE TO READ ON AN OVERLAY FOLLOWS THE PLAYER'S TEXT SIZE (owner,
 * 2026-12-24: "As long as it's all relative to the font size the user choses it's fine").
 *
 * `tests/overlayTextInScale.test.mts` reads the source and fails on text drawn beside the scaled
 * pane. What only a real window shows is the drawn size: a line's own zoom, and on the Map pins
 * overlay that a name grows while its mark stays on its map spot. Steps for the specs that already
 * have each line on screen (zone-loot-overlay, quest-overlay, overlay-sync, maps).
 */
import type { ElectronApplication, Page } from 'playwright-core'
import { check, countOf, settle } from './appHarness.mjs'
import { overlayWindow } from './appWindow.mjs'

/** The text size these steps set, and the one every spec here starts from and gets back. */
const BIG = 1.5
const NORMAL = 1

interface OverlayBridge {
  setConfig: (p: { textScale: number }) => Promise<unknown>
}

/** Set the size the way the window's own A− / A+ does. */
const setSize = (overlay: Page, textScale: number): Promise<unknown> =>
  overlay.evaluate((v) => (window as unknown as { eqOverlay: OverlayBridge }).eqOverlay.setConfig({ textScale: v }), textScale)

/** The zoom a line is drawn at, 0 when it is not on screen. */
const zoomOf = (overlay: Page, testId: string): Promise<number> =>
  overlay.evaluate((id) => (document.querySelector(`[data-testid="${id}"]`) as (HTMLElement & { currentCSSZoom?: number }) | null)?.currentCSSZoom ?? 0, testId)

/** Each named line, on screen now, is drawn at the text size the player picked, up and back down. */
export async function stepLinesFollowTextSize(overlay: Page, what: string, testIds: readonly string[]): Promise<void> {
  const before = await Promise.all(testIds.map((id) => zoomOf(overlay, id)))
  await setSize(overlay, BIG)
  const read = (): Promise<number[]> => Promise.all(testIds.map((id) => zoomOf(overlay, id)))
  const big = await settle(read, (z) => z.every((v) => v === BIG), { timeoutMs: 10_000 })
  await setSize(overlay, NORMAL)
  const back = await settle(read, (z) => z.every((v) => v === NORMAL), { timeoutMs: 10_000 })
  check(
    `${what} follows the text size: 100%, 150%, 100%`,
    before.every((v) => v === NORMAL) && big.every((v) => v === BIG) && back.every((v) => v === NORMAL),
    testIds.map((id, i) => `${id} ${String(before[i])} ${String(big[i])} ${String(back[i])}`).join(', ')
  )
}

const PIN = '[data-testid="map-pins-pin"]'

interface PinBox {
  /** the mark's centre: its map spot */
  x: number
  y: number
  /** the name's box, and the room between it and the mark */
  textW: number
  gap: number
}

const pinBox = (overlay: Page): Promise<PinBox | null> =>
  overlay.evaluate((sel) => {
    const pin = document.querySelector(sel)
    const dot = pin?.firstElementChild?.getBoundingClientRect()
    const text = pin?.querySelector('[data-testid="map-pins-text"]')?.getBoundingClientRect()
    if (dot === undefined || text === undefined) return null
    return { x: dot.x + dot.width / 2, y: dot.y + dot.height / 2, textW: text.width, gap: text.x > dot.x ? text.x - dot.right : dot.x - text.right }
  }, PIN)

const near = (a: number, b: number, by: number): boolean => Math.abs(a - b) <= by

/** The Map pins overlay: A+ is there and fits, a tracked name grows, and its mark does not move. The log stands in South Ro. */
export async function stepMapPinsTextSize(app: ElectronApplication, page: Page): Promise<void> {
  await page.evaluate(() => (window as unknown as { eq: { toggleOverlay: (k: string) => Promise<boolean> } }).eq.toggleOverlay('mapPins'))
  const overlay = await overlayWindow(app, 'mapPins')
  if (!check('the Overlay menu opens a ?kind=mapPins window', overlay !== null) || overlay === null) return
  // A tracked point, written the way the Maps tab writes one; the extent is for a machine with no map pack.
  await page.evaluate(() => {
    localStorage.setItem(
      'eq.maps.track',
      JSON.stringify({ points: [{ zone: 'sro', id: 'e2e', kind: 'label', name: 'A place to go', pins: [{ x: -300, y: 700 }] }], extents: { sro: { minX: -1000, maxX: 1000, minY: -1000, maxY: 1500 } } })
    )
  })
  const at100 = await settle(() => pinBox(overlay), (b) => b !== null, { timeoutMs: 20_000 })
  if (!check('a tracked point is drawn with its name', at100 !== null) || at100 === null) return
  const buttons = await overlay.evaluate(() => {
    const f = document.querySelector('[data-testid="map-pins-footer"]')
    const all = [...(f?.querySelectorAll('button') ?? [])].map((b) => b.getBoundingClientRect())
    return { n: all.length, inside: all.every((r) => r.left >= 0 && r.right <= window.innerWidth && r.bottom <= window.innerHeight), bar: f?.getBoundingClientRect().height ?? 0 }
  })
  check('the footer has A− and A+, on one line in the default window', (await countOf(overlay, '[data-testid="map-pins-footer"] button[aria-label^="Larger text"]')) === 1 && buttons.inside && buttons.bar <= 24, JSON.stringify(buttons))
  await setSize(overlay, BIG)
  const big = await settle(() => pinBox(overlay), (b) => b !== null && b.textW > at100.textW * 1.4, { timeoutMs: 10_000 })
  check('a bigger text size makes the name bigger by as much', big !== null && near(big.textW, at100.textW * BIG, 1.5), JSON.stringify([at100, big]))
  check('…and the mark stays on its map spot, with the name beside it, not on it', big !== null && near(big.x, at100.x, 0.5) && near(big.y, at100.y, 0.5) && big.gap >= at100.gap - 0.5, JSON.stringify([at100, big]))
  await setSize(overlay, NORMAL)
}
