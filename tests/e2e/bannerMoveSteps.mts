/**
 * THE ALERT BANNER IS MOVED FROM WHERE IT IS, AND STAYS THERE (owner, 2026-12-24: "One thay that annoys me, not being
 * able to move the alert popup position and lock it in place ... when it appears there is no way to adjust it's
 * position permanently").
 *
 * Shared steps of alert-banner.e2e.mts. What only the real app can say: the move button is inside the one column that
 * takes the mouse, one press opens the frame and nothing fades while it is open, the three doors to that frame (a
 * line, the Alerts tab, Preferences) show one state, the next alert lands exactly on the sample line, and the spot
 * survives Done, a new alert, a new text size, closing the banner and restarting the app.
 *
 * A hidden window has no drag (`EQ_E2E=1`), so main sets the bounds and says 'moved', which is what the end of a real
 * drag sends (main/overlayBounds.ts). The drag itself is checked nowhere.
 */
import type { ElectronApplication, Page } from 'playwright-core'
import { check, countOf, settle, settleStable } from './appHarness.mjs'
import { mainWindow, overlayWindow } from './appWindow.mjs'
import { launchOnFixture, type FixtureLog } from './logFixture.mjs'
import { overlayBounds, setOverlayTextScale, type Bounds } from './stripScaleSteps.mjs'

const LINE = '[data-testid="banner-line"]'
const SAMPLE = '[data-testid="banner-sample"]'
const FRAME = '[data-testid="banner-drag-frame"]'
const MOVE = '[data-testid="banner-move"]'
const TAB_BUTTON = '[data-testid="alerts-move-banner"]'
const PREF_SWITCH = '[data-testid="pref-banner-move"] input'
const HOLD_MS = 4000
/** Longer than a line holds here, plus its fade. */
const PAST_HOLD_MS = 5000

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))

/** One alert through the main window's own door, the one a firing uses. */
function say(page: Page, text: string): Promise<void> {
  return page.evaluate(
    ({ t, holdMs }) => {
      const eq = (window as unknown as { eq: { showAlertBanner: (p: unknown) => void } }).eq
      eq.showAlertBanner({ id: `move:${t}`, alertId: 'move', ts: Date.now(), text: t, holdMs })
    },
    { t: text, holdMs: HOLD_MS }
  )
}

/** A box in window px, whole tenths, so two of them compare as text. */
function boxOf(page: Page, sel: string): Promise<string | null> {
  return page.evaluate((s) => {
    const r = document.querySelector(s)?.getBoundingClientRect()
    return r ? [r.x, r.y, r.width, r.height].map((n) => n.toFixed(1)).join(' ') : null
  }, sel)
}

/** The box once it is in place: a line slides in over a quarter of a second. */
const restBox = (page: Page, sel: string): Promise<string | null> => settleStable(() => boxOf(page, sel), { timeoutMs: 8_000, stable: 4, pollMs: 120 })

const count = (page: Page, sel: string, want: number): Promise<number> => settle(() => countOf(page, sel), (n) => n === want, { timeoutMs: 12_000 })

/** Main's hot-zone sensor says the pointer is over the button column, or has left it. */
function pointer(app: ElectronApplication, inside: boolean): Promise<void> {
  return app.evaluate((_e, v) => {
    const probe = (globalThis as unknown as Record<string, unknown>).__eqOverlayHover as { transition: (k: string, i: boolean) => void }
    probe.transition('alertBanner', v)
  }, inside)
}

/** Does the banner's window take the mouse now, as main last told Windows? */
function takesMouse(app: ElectronApplication): Promise<boolean | undefined> {
  return app.evaluate(() => {
    const probe = (globalThis as unknown as Record<string, unknown>).__eqOverlayPointerWatch as { applied: () => Record<string, boolean> }
    // `applied` answers "is it click-through".
    const through = probe.applied().alertBanner as boolean | undefined
    return through === undefined ? undefined : !through
  })
}

/** Both buttons lie in the column main gives the mouse to, at this text size, and the text is still centred. */
async function buttonsInColumn(app: ElectronApplication, banner: Page, scale: number): Promise<void> {
  const column = await app.evaluate((_e, s) => {
    const probe = (globalThis as unknown as Record<string, unknown>).__eqOverlayHover as { bannerColumnPx: (n: number) => number }
    return probe.bannerColumnPx(s)
  }, scale)
  const at = await banner.evaluate((sel: string[]) => {
    // No named function in here: the loader wraps one in a helper the page does not have.
    const [move, close, text, line] = sel.map((s) => document.querySelector(s)?.getBoundingClientRect())
    if (!move || !close || !text || !line) return null
    return {
      move: innerWidth - move.left,
      close: innerWidth - close.left,
      offCentre: Math.abs(text.left + text.right - line.left - line.right) / 2,
      level: Math.abs(move.top - close.top)
    }
  }, [MOVE, '[data-testid="banner-close"]', '[data-testid="banner-text"]', LINE])
  const size = `${String(scale * 100)}%`
  // Within the 4 px of slack: a wider column takes clicks from the game.
  check(
    `at ${size} text the mouse column holds both buttons, and nothing more of the line`,
    at !== null && at.move <= column && column - at.move <= 6 && at.close < at.move,
    `column ${String(column)}, buttons from ${JSON.stringify(at)}`
  )
  check(`…level with each other, and the text still in the middle (${size})`, at !== null && at.level <= 1 && at.offCentre <= 1, JSON.stringify(at))
}

/** One click on a line's own button opens the frame, and nothing leaves while the pointer is on it or the frame is open. */
async function stepMoveFromALine(app: ElectronApplication, page: Page, banner: Page): Promise<void> {
  await say(page, 'Mez ends')
  await count(banner, LINE, 1)
  check('an alert on screen leaves the mouse to the game', (await takesMouse(app)) === false)
  for (const scale of [2, 1]) {
    await setOverlayTextScale(banner, scale)
    // The line holds still under the pointer, so both sizes are measured on the same one.
    await pointer(app, true)
    await banner.hover(MOVE)
    await sleep(400)
    await buttonsInColumn(app, banner, scale)
  }
  check('…and only the button column gives it to the banner', (await takesMouse(app)) === true)
  await sleep(PAST_HOLD_MS)
  check('a line stays up while the pointer is on its move button', (await countOf(banner, LINE)) === 1)
  await banner.click(MOVE)
  check('one click on it opens the drag frame', (await count(banner, FRAME, 1)) === 1)
  await sleep(PAST_HOLD_MS)
  const shown = await banner.evaluate((sel) => {
    const el = document.querySelector(sel)
    return el ? getComputedStyle(el).opacity : null
  }, LINE)
  check('…and no line fades while it is open', shown === '1', String(shown))
  const order = [await restBox(banner, LINE), await restBox(banner, FRAME)].map((b) => Number(b?.split(' ')[1]))
  check('…with the frame under the line, which keeps its place', order[0] < order[1] && order[0] <= 8, order.join(' then '))
  await banner.click(`${FRAME} button:text-is("Done")`)
  check('Done puts the frame away', (await count(banner, FRAME, 0)) === 0)
  check('…and the line leaves in its own time again', (await count(banner, LINE, 0)) === 0)
  check('…and the mouse is the game\'s again', (await settle(() => takesMouse(app), (v) => v === false, { timeoutMs: 5_000 })) === false)
}

const prefMoving = (page: Page): Promise<boolean | undefined> =>
  page.evaluate((s) => (document.querySelector(s) as HTMLInputElement | null)?.checked, PREF_SWITCH)
/** `textContent`: the theme draws a button in capitals, and `innerText` answers with those. */
const tabSays = (page: Page): Promise<string | undefined> => page.evaluate((s) => document.querySelector(s)?.textContent.trim(), TAB_BUTTON)

async function openPrefs(page: Page): Promise<void> {
  await page.click('[data-testid="nav-preferences"]')
  await page.click('[data-testid="prefs-rail-overlays"]')
  await page.waitForSelector(PREF_SWITCH, { timeout: 15_000 })
}

/** The Alerts tab's button, Preferences' switch and the frame's Done are one state, whichever moves. */
async function stepThreeDoors(page: Page, banner: Page): Promise<void> {
  await page.click('[data-testid="nav-alerts"]')
  await page.waitForSelector(TAB_BUTTON, { timeout: 15_000 })
  check('the Alerts tab offers to move the banner while it is on', (await tabSays(page)) === 'Move alert banner', await tabSays(page))
  await page.click(TAB_BUTTON)
  check('…and opens the same frame', (await count(banner, FRAME, 1)) === 1)
  check('…with a sample line where alerts land', (await count(banner, SAMPLE, 1)) === 1)
  check('…and says it is moving', (await settle(() => tabSays(page), (t) => t === 'Done moving', { timeoutMs: 5_000 })) === 'Done moving')
  await openPrefs(page)
  check('Preferences opened meanwhile shows it moving', (await prefMoving(page)) === true)
  await banner.click(`${FRAME} button:text-is("Done")`)
  check('the frame\'s Done turns the Preferences switch off as you look', (await settle(() => prefMoving(page), (v) => v === false, { timeoutMs: 5_000 })) === false)
  await page.click(PREF_SWITCH)
  await count(banner, FRAME, 1)
  await page.click('[data-testid="nav-alerts"]')
  check('moving it from Preferences shows on the Alerts tab', (await settle(() => tabSays(page), (t) => t === 'Done moving', { timeoutMs: 5_000 })) === 'Done moving')
  await page.click(TAB_BUTTON)
  check('…whose button ends it as well', (await count(banner, FRAME, 0)) === 0)
}

/** What the end of a drag does: the window is there, and Windows says 'moved'. */
function dropAt(app: ElectronApplication, spot: { left: number; top: number }): Promise<Bounds | null> {
  return app.evaluate(({ BrowserWindow, screen }, at) => {
    const w = BrowserWindow.getAllWindows().find((x) => x.webContents.getURL().includes('kind=alertBanner'))
    if (!w) return null
    const s = screen.getPrimaryDisplay().bounds
    w.setBounds({ ...w.getBounds(), x: s.x + at.left, y: s.y + at.top })
    w.emit('moved')
    return w.getBounds()
  }, spot)
}

const same = (a: Bounds | null, b: Bounds | null): boolean =>
  a !== null && b !== null && [a.x - b.x, a.y - b.y, a.width - b.width, a.height - b.height].every((d) => Math.abs(d) <= 1)

/** Closing and opening it, as its switch and the Overlay menu do. */
async function reopen(app: ElectronApplication, page: Page): Promise<Page | null> {
  const toggle = (): Promise<unknown> =>
    page.evaluate(() => (window as unknown as { eq: { toggleOverlay: (k: string) => Promise<boolean> } }).eq.toggleOverlay('alertBanner'))
  await toggle()
  await settle(() => overlayBounds(app, 'alertBanner'), (b) => b === null, { timeoutMs: 10_000 })
  await toggle()
  return overlayWindow(app, 'alertBanner')
}

/** Moved to the top of the screen and a little past its left edge: the next alert lands on the sample, and it stays. */
async function stepStaysPut(app: ElectronApplication, page: Page, banner: Page): Promise<Bounds | null> {
  await page.click(TAB_BUTTON)
  await count(banner, SAMPLE, 1)
  const spot = await dropAt(app, { left: -20, top: 0 })
  check('the banner goes all the way to the top of the screen', spot !== null && spot.y === (await screenTop(app)), JSON.stringify(spot))
  const sample = await restBox(banner, SAMPLE)
  await banner.click(`${FRAME} button:text-is("Done")`)
  await count(banner, FRAME, 0)
  check('it stays where Done left it', same(await overlayBounds(app, 'alertBanner'), spot))
  await say(page, 'Alerts appear here')
  await count(banner, LINE, 1)
  const line = await restBox(banner, LINE)
  check('…and the next alert lands exactly where the sample line was', line !== null && line === sample, `sample ${String(sample)}, alert ${String(line)}`)
  check('…without moving the banner', same(await overlayBounds(app, 'alertBanner'), spot))
  await setOverlayTextScale(banner, 2)
  const big = await settle(() => overlayBounds(app, 'alertBanner'), (b) => b !== null && spot !== null && b.width > spot.width, { timeoutMs: 10_000 })
  check('a bigger text size leaves it at the top', big?.y === spot?.y, JSON.stringify(big))
  await setOverlayTextScale(banner, 1)
  const back = await settle(() => overlayBounds(app, 'alertBanner'), (b) => same(b, spot), { timeoutMs: 10_000 })
  check('…and the old size puts it back', same(back, spot), JSON.stringify(back))
  const again = await reopen(app, page)
  check('closed and opened again, it is where it was left', again !== null && same(await overlayBounds(app, 'alertBanner'), spot), JSON.stringify(await overlayBounds(app, 'alertBanner')))
  return spot
}

function screenTop(app: ElectronApplication): Promise<number> {
  return app.evaluate(({ screen }) => screen.getPrimaryDisplay().bounds.y)
}

/** The steps that need the first launch. Returns where the banner was left, for the restart. */
export async function stepMoveBanner(app: ElectronApplication, page: Page, banner: Page): Promise<Bounds | null> {
  await count(banner, LINE, 0)
  await stepMoveFromALine(app, page, banner)
  await stepThreeDoors(page, banner)
  return stepStaysPut(app, page, banner)
}

/** The app started again on the same settings: the banner is where it was left, and locked. */
export async function stepStaysAfterRestart(log: FixtureLog, userData: string, spot: Bounds | null): Promise<void> {
  const { app, close } = await launchOnFixture(log, { userData })
  try {
    await mainWindow(app)
    const banner = await overlayWindow(app, 'alertBanner')
    if (!check('the banner opens again with the app', banner !== null)) return
    const now = await overlayBounds(app, 'alertBanner')
    check('…where it was left before the restart', same(now, spot), `${JSON.stringify(spot)} -> ${JSON.stringify(now)}`)
    check('…and locked in place', (await countOf(banner as Page, FRAME)) === 0)
  } finally {
    await close()
  }
}
