/**
 * Headless Electron spec: A- AND A+ STAY WHOLE AND CLICKABLE AT THE SMALLEST WINDOW (0.1.90's known issue: "The smallest XP
 * and Quests overlays cut off the text size buttons").
 *
 * Every overlay whose footer holds the text size buttons, dragged to the smallest size the app allows, at the smallest, the
 * normal and the largest text: both buttons are measured against the window, and the point in the middle of each must reach
 * the button itself, not something drawn over it. Then what makes the XP and Quests windows' chrome tallest is staged (a
 * slice with a zone; every line the Quests window draws beside its list), and a real press on A+ has to land.
 *
 * AND THE TITLE BAR'S BUTTONS STAY CLEAR (2026-12-28): there too, no text and no other control's box may meet the box of
 * Lock, Close or the button between them, and each takes the pointer (XP's level text and the Map pins chips lay over them).
 *
 * AND A LOCKED WINDOW'S LOCK IS WHERE THE MOUSE IS TAKEN FOR IT (issue #62): on Linux under X11 a locked overlay takes the
 * mouse over that spot alone (main/overlayInputShape.ts), so the real lock is measured against it, at the opening size. The page is
 * loaded as it is there; the X server's half has no window here.
 *
 * Run: `npm run test:e2e -- overlay-footer-fit`. `EQ_E2E_SHOTS=<folder>` keeps pictures of the XP, Quests and Map pins windows.
 */
import type { ElectronApplication, Page } from 'playwright-core'
import { buildIfStale, check, countOf, dumpArtifacts, failures, reportRun, settle } from './appHarness.mjs'
import { mainWindow, overlayWindow } from './appWindow.mjs'
import { launchOnFixture } from './logFixture.mjs'
import { MIN_H, MIN_W } from './overlayMinSizeSteps.mjs'
import { shootWindow } from './windowShot.mjs'

/** Every kind with A- / A+ in a footer that is dragged to a size (the strips and the stat line fit their own content). */
const KINDS = ['xp', 'quests', 'fight', 'overall', 'heal-fight', 'heal-overall', 'events', 'buffs', 'debuffs', 'respawn', 'skyQuests', 'gaps', 'swing', 'zoneLoot', 'spellSet', 'crawl', 'motes', 'mapPins'] as const
const SIZES = [1, 2, 0.8] as const

const setConfig = (o: Page, patch: Record<string, unknown>): Promise<unknown> =>
  o.evaluate((p) => (window as unknown as { eqOverlay: { setConfig: (x: unknown) => Promise<unknown> } }).eqOverlay.setConfig(p), patch)

/** The size the window's own buttons name ("Larger text (200%)"). */
const sizeSaid = (o: Page): Promise<string> => o.evaluate(() => /\((\d+)%\)/.exec(document.querySelector('button[aria-label^="Larger text"]')?.getAttribute('aria-label') ?? '')?.[1] ?? '')

async function resize(app: ElectronApplication, o: Page, width: number, height: number): Promise<string> {
  const win = await app.browserWindow(o)
  await win.evaluate((w, s) => w.setBounds({ ...w.getBounds(), ...s }), { width, height })
  return settle(() => o.evaluate(() => `${String(window.innerWidth)}x${String(window.innerHeight)}`), (s) => s === `${String(width)}x${String(height)}`, { timeoutMs: 8_000 })
}

/** What is wrong with the two buttons now: missing, past an edge, or covered; empty when both are whole and take the pointer. */
const faults = (o: Page): Promise<string[]> =>
  o.evaluate(() => {
    const out: string[] = []
    for (const name of ['Smaller text', 'Larger text']) {
      const el = document.querySelector(`button[aria-label^="${name}"]`)
      if (el === null) {
        out.push(`${name}: not drawn`)
        continue
      }
      const r = el.getBoundingClientRect()
      const at = `${String(Math.round(r.left))},${String(Math.round(r.top))} to ${String(Math.round(r.right))},${String(Math.round(r.bottom))}`
      if (r.width < 8 || r.height < 8 || r.left < 0 || r.top < 0 || r.right > window.innerWidth || r.bottom > window.innerHeight) out.push(`${name}: cut off (${at})`)
      else if (document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2) !== el) out.push(`${name}: covered (${at})`)
    }
    return out
  })

/** The buttons above and below the list that are drawn but cut: their bottom edge is past the window or under another part. */
const cutButtons = (o: Page): Promise<string[]> =>
  o.evaluate(() =>
    [...document.querySelectorAll('button')]
      .filter((el) => el.closest('[style*="overflow-y"], [style*="overflow: hidden auto"]') === null)
      .filter((el) => {
        const r = el.getBoundingClientRect()
        const hit = document.elementFromPoint((r.left + r.right) / 2, r.bottom - 2)
        return hit === null || !el.contains(hit)
      })
      .map((el) => el.getAttribute('aria-label') ?? el.textContent ?? '?')
  )

interface Box {
  what: string
  l: number
  t: number
  r: number
  b: number
}

/** The title bar's own buttons: Lock, Close and what stands between them; `hit` when the pointer reaches the button's middle. */
const headerButtons = (o: Page): Promise<(Box & { hit: boolean })[]> =>
  o.evaluate(() =>
    [...document.querySelectorAll('button[aria-label="Lock (click-through)"] ~ button, button[aria-label="Lock (click-through)"]')].map((el) => {
      const c = el.getBoundingClientRect()
      const at = document.elementFromPoint((c.left + c.right) / 2, (c.top + c.bottom) / 2)
      return { what: el.getAttribute('aria-label') ?? '?', l: c.left, t: c.top, r: c.right, b: c.bottom, hit: at !== null && el.contains(at) }
    })
  )

/** Every other text and control in the window, as much of each as is seen (cut by every box around it that clips). */
const otherBoxes = (o: Page): Promise<Box[]> =>
  o.evaluate(() => {
    const own = document.querySelector('button[aria-label="Lock (click-through)"]')?.parentElement
    return [...document.querySelectorAll('body *')]
      .filter((el) => own?.contains(el) !== true)
      .flatMap((el) => {
        const range = document.createRange()
        const texts = [...el.childNodes].filter((n) => n.nodeType === Node.TEXT_NODE && (n.textContent ?? '').trim() !== '')
        const rects = texts.map((n) => {
          range.selectNodeContents(n)
          return { what: `text "${(n.textContent ?? '').slice(0, 24)}"`, rect: range.getBoundingClientRect() }
        })
        if (el.matches('button, input, [role="button"]')) rects.push({ what: el.getAttribute('data-testid') ?? el.getAttribute('aria-label') ?? el.tagName, rect: el.getBoundingClientRect() })
        const clips: DOMRect[] = []
        for (let p: Element | null = el; p !== null; p = p.parentElement) if (getComputedStyle(p).overflowX !== 'visible') clips.push(p.getBoundingClientRect())
        return rects.map(({ what, rect }) => ({
          what,
          l: Math.max(rect.left, ...clips.map((c) => c.left)),
          t: Math.max(rect.top, ...clips.map((c) => c.top)),
          r: Math.min(rect.right, ...clips.map((c) => c.right)),
          b: Math.min(rect.bottom, ...clips.map((c) => c.bottom))
        }))
      })
  })

/** Do two boxes share more than half a pixel each way? */
const meet = (a: Box, b: Box): boolean => Math.min(a.r, b.r) - Math.max(a.l, b.l) > 0.5 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 0.5

/** What is wrong with the title bar's buttons now: off the window, covered, or with a text or another control on them. */
async function headerFaults(o: Page): Promise<string[]> {
  const own = await headerButtons(o)
  if (own.length < 2) return [`${String(own.length)} title bar buttons drawn`]
  const others = await otherBoxes(o)
  const { w, h } = await o.evaluate(() => ({ w: window.innerWidth, h: window.innerHeight }))
  return own.flatMap((b) => [
    ...(b.l < 0 || b.t < 0 || b.r > w || b.b > h ? [`${b.what}: past the window's edge`] : []),
    ...(b.hit ? [] : [`${b.what}: covered`]),
    ...others.filter((x) => meet(x, b)).map((x) => `${b.what}: under ${x.what}`)
  ])
}

/** Both buttons at the smallest window, at each text size. The window is left there, at normal text. */
async function stepWhole(app: ElectronApplication, o: Page, what: string, shot?: string): Promise<void> {
  const got = await resize(app, o, MIN_W, MIN_H)
  check(`${what}: the smallest window is ${String(MIN_W)}x${String(MIN_H)}`, got === `${String(MIN_W)}x${String(MIN_H)}`, got)
  for (const textScale of SIZES) {
    const pct = String(Math.round(textScale * 100))
    await setConfig(o, { textScale })
    await settle(() => sizeSaid(o), (s) => s === pct, { timeoutMs: 8_000 })
    const bad = await settle(() => faults(o), (f) => f.length === 0, { timeoutMs: 1_500 })
    if (shot !== undefined) await shootWindow(app, o, `${shot}-${pct}`)
    check(`${what}: A- and A+ are whole and take the pointer at ${pct}% text`, bad.length === 0, bad.join('; '))
    const over = await headerFaults(o)
    check(`${what}: nothing lies on the title bar's buttons at ${pct}% text`, over.length === 0, over.join('; '))
    const cut = await cutButtons(o)
    check(`${what}: no other button is drawn cut at ${pct}% text`, cut.length === 0, cut.join('; '))
  }
  await setConfig(o, { textScale: 1 })
  await settle(() => sizeSaid(o), (s) => s === '100', { timeoutMs: 8_000 })
}

const UNLOCK = 'button[aria-label="Unlock (interactive)"]'

interface Zone {
  x: number
  y: number
  width: number
  height: number
}

/** The window's size and the lock drawn in it, read at one moment. */
interface Seen {
  w: number
  h: number
  lock: Zone | null
}

const seenNow = (o: Page): Promise<Seen> =>
  o.evaluate((sel) => {
    const r = document.querySelector(sel)?.getBoundingClientRect()
    return { w: window.innerWidth, h: window.innerHeight, lock: r === undefined ? null : { x: r.x, y: r.y, width: r.width, height: r.height } }
  }, UNLOCK)

const lockZone = (app: ElectronApplication, kind: string, at: { w: number; h: number }): Promise<Zone | null> =>
  app.evaluate((_e, a) => (globalThis as unknown as { __eqOverlayHover?: { lockZone: (k: string, w: number, h: number) => Zone | null } }).__eqOverlayHover?.lockZone(a.kind, a.w, a.h) ?? null, { kind, w: at.w, h: at.h })

/**
 * The kind's lock, locked: the page's own sensor shows it, and it lies whole in the part of the window that takes the mouse.
 *
 * Three races this step once lost (2027-01-01: it failed more runs than it passed under load):
 *   - Playwright can hear of a load main started after main has finished it, and a read in between lands in the old page:
 *     so Playwright loads the page itself.
 *   - The stat line fits its height to its content, which is less once the page hears that it is locked: so the spot is asked
 *     for the size the window has now, on every try.
 *   - A lock drawn for the pointer is free to go again at any leave the page hears of: so its box is read in the same moment
 *     it is seen, never after. (Two runs saw the lock and then found no box for 2 s; what took it away was not caught.)
 */
async function stepLockSpot(app: ElectronApplication, o: Page, kind: string): Promise<void> {
  await setConfig(o, { locked: true })
  await o.goto(`${o.url()}&lockTakesMouse=1`)
  await settle(() => o.evaluate(() => (window as unknown as { eqOverlay?: { lockTakesMouse: boolean } }).eqOverlay?.lockTakesMouse === true && document.querySelector('#overlay-root')?.firstElementChild != null), (ready) => ready, { timeoutMs: 20_000 })
  const named = await lockZone(app, kind, await seenNow(o))
  if (!check(`${kind}: main names where its lock takes the mouse`, named !== null)) return
  const { size, zone } = await settle(
    async () => {
      const before = await seenNow(o)
      const spot = await lockZone(app, kind, before)
      if (spot === null) return { size: before, zone: spot }
      // The page may not know yet that it is locked, and hears of the pointer only when it moves.
      const mid = { x: spot.x + spot.width / 2, y: spot.y + spot.height / 2 }
      await o.mouse.move(mid.x + 1, mid.y)
      await o.mouse.move(mid.x, mid.y)
      const after = await seenNow(o)
      return { size: after, zone: after.w === before.w && after.h === before.h ? spot : null }
    },
    (s) => s.zone !== null && s.size.lock !== null,
    { timeoutMs: 20_000 }
  )
  const at = size.lock
  check(`${kind}: locked, the pointer over that spot shows the lock`, at !== null)
  const fits = at !== null && zone !== null && at.x >= zone.x && at.y >= zone.y && at.x + at.width <= zone.x + zone.width && at.y + at.height <= zone.y + zone.height
  check(`${kind}: the lock lies whole in that spot`, fits, `lock ${JSON.stringify(at)}, spot ${JSON.stringify(zone)}`)
  await stepLeavesLock(o, kind, size)
  if (kind === 'fight' || kind === 'events' || kind === 'mapPins' || kind === 'statLine') await stepRestsOnLock(o, kind, at)
  await setConfig(o, { locked: false })
}

/** From the lock into the rest of the window, which is the game's. */
async function stepLeavesLock(o: Page, kind: string, size: { w: number; h: number }): Promise<void> {
  await o.mouse.move(size.w / 3, kind === 'statLine' ? size.h / 2 : size.h - 20)
  const left = await settle(() => countOf(o, UNLOCK), (n) => n === 0, { timeoutMs: 5_000 })
  check(`${kind}: it goes when the pointer leaves for the rest of the window`, left === 0)
}

/** A leave may never be told, so the lock goes when the pointer rests; one that does rest there still unlocks with its first press. */
async function stepRestsOnLock(o: Page, kind: string, at: Zone | null): Promise<void> {
  if (at === null) return
  await o.mouse.move(at.x + at.width / 2, at.y + at.height / 2)
  const back = await settle(() => countOf(o, UNLOCK), (n) => n === 1, { timeoutMs: 5_000 })
  const gone = await settle(() => countOf(o, UNLOCK), (n) => n === 0, { timeoutMs: 8_000 })
  check(`${kind}: it goes too when nothing is heard of the mouse for a while`, back === 1 && gone === 0)
  await o.mouse.down()
  await o.mouse.up()
  const open = await settle(() => o.evaluate(() => (window as unknown as { eqOverlay: { getConfig: () => Promise<{ locked: boolean }> } }).eqOverlay.getConfig()), (c) => !c.locked, { timeoutMs: 5_000 })
  check(`${kind}: the first press on the lock's place unlocks`, !open.locked)
}

/** A real press on A+ where it stands in the smallest window (a locator's click would first scroll a cut-off button into view). */
async function stepPress(o: Page, what: string): Promise<void> {
  const box = await o.locator('button[aria-label^="Larger text"]').boundingBox()
  if (box !== null) await o.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  const said = await settle(() => sizeSaid(o), (s) => s === '110', { timeoutMs: 5_000 })
  check(`${what}: a press on A+ makes the text larger`, said === '110', said)
  await setConfig(o, { textScale: 1 })
}

const TOGGLES = '[data-testid^="xp-toggle-"]'
const TOOLS = '[data-testid="quest-overlay-ready"]'

/** The XP window on a slice with a zone, where its footer has the most buttons; they are back once there is room. */
async function stepXp(app: ElectronApplication, o: Page): Promise<void> {
  await setConfig(o, { xpSlice: 'zone' })
  const zoned = await settle(() => countOf(o, '[data-testid="xp-tier"]'), (n) => n === 1, { timeoutMs: 20_000 })
  check('XP: a zone slice adds the tier button', zoned === 1)
  await shootWindow(app, o, 'xp-roomy')
  await stepWhole(app, o, 'XP on a zone', 'xp-min')
  await stepPress(o, 'XP on a zone')
  await resize(app, o, 380, 320)
  const back = await settle(() => countOf(o, TOGGLES), (n) => n > 0, { timeoutMs: 5_000 })
  check('XP: in a larger window its row buttons are drawn', back > 0 && (await countOf(o, '[data-testid="xp-basis"]')) === 1, String(back))
}

/** The Quests window with every line it can draw beside its list: the log note and the two status lines. */
async function stepQuests(app: ElectronApplication, page: Page, o: Page): Promise<void> {
  await page.evaluate(() => {
    const entries = ['1', '2'].map((id) => ({ id, ts: Date.now(), signal: 'questItemKeep', line: `Looted a quest item, number ${id}` }))
    localStorage.setItem('eq.questItemLog', JSON.stringify({ entries }))
    const at = 'eq.questOverlay.rows'
    localStorage.setItem(at, JSON.stringify({ ...(JSON.parse(localStorage.getItem(at) ?? '{}') as object), logNote: 'Still reading your log for quest steps.' }))
  })
  const lines = await settle(() => countOf(o, '[data-testid="quest-overlay-status-line"], [data-testid="quest-overlay-log-note"]'), (n) => n === 3, { timeoutMs: 10_000 })
  check('Quests: the log note and two status lines are drawn beside the list', lines === 3, String(lines))
  await shootWindow(app, o, 'quests-roomy')
  await stepWhole(app, o, 'Quests', 'quests-min')
  await stepPress(o, 'Quests')
  await resize(app, o, 380, 320)
  check('Quests: in a larger window its switches are drawn', (await settle(() => countOf(o, TOOLS), (n) => n === 1, { timeoutMs: 5_000 })) === 1)
}

const CHIPS = '[data-testid^="map-pins-chip-"]'

/** The Map pins window, whose chips give way to its title bar; they are back once there is room. */
async function stepMapPins(app: ElectronApplication, o: Page): Promise<void> {
  await shootWindow(app, o, 'mappins-roomy')
  await stepWhole(app, o, 'Map pins', 'mappins-min')
  await stepPress(o, 'Map pins')
  await resize(app, o, 380, 320)
  const back = await settle(() => countOf(o, CHIPS), (n) => n >= 4, { timeoutMs: 5_000 })
  check('Map pins: in a larger window its chips are drawn', back >= 4 && (await countOf(o, '[data-testid="map-pins-follow"]')) === 1, String(back))
}

/** The stat line fits its own height, so only its row's buttons are measured, at the smallest width. */
async function stepStatLine(app: ElectronApplication, o: Page): Promise<void> {
  const win = await app.browserWindow(o)
  await win.evaluate((w, width) => w.setBounds({ ...w.getBounds(), width }), MIN_W)
  const width = await settle(() => o.evaluate(() => window.innerWidth), (w) => w === MIN_W, { timeoutMs: 8_000 })
  const over = await settle(() => headerFaults(o), (f) => f.length === 0, { timeoutMs: 1_500 })
  check(`statLine: nothing lies on its buttons at ${String(width)} px wide`, width === MIN_W && over.length === 0, over.join('; '))
}

async function main(): Promise<void> {
  buildIfStale()
  const { app, close } = await launchOnFixture('e2e-leveling.log')
  const page = await mainWindow(app)
  const toggle = (kind: string): Promise<boolean> => page.evaluate((k) => (window as unknown as { eq: { toggleOverlay: (k: string) => Promise<boolean> } }).eq.toggleOverlay(k), kind)
  try {
    for (const kind of KINDS) {
      await toggle(kind)
      const o = await overlayWindow(app, kind)
      if (!check(`${kind}: the overlay opens`, o !== null) || o === null) continue
      const drawn = await settle(() => countOf(o, 'button[aria-label^="Larger text"]'), (n) => n === 1, { timeoutMs: 20_000 })
      if (!check(`${kind}: it draws A- and A+`, drawn === 1)) continue
      if (kind === 'xp') await stepXp(app, o)
      else if (kind === 'quests') await stepQuests(app, page, o)
      else if (kind === 'mapPins') await stepMapPins(app, o)
      else await stepWhole(app, o, kind)
      await resize(app, o, 380, 320)
      await stepLockSpot(app, o, kind)
      await toggle(kind)
    }
    await toggle('statLine')
    const line = await overlayWindow(app, 'statLine')
    if (check('statLine: the overlay opens', line !== null) && line !== null) {
      await stepStatLine(app, line)
      await stepLockSpot(app, line, 'statLine')
    }
  } catch (err) {
    check('the spec ran to completion', false, String(err))
  } finally {
    if (failures.length > 0) await dumpArtifacts(page, 'overlay-footer-fit')
    await close()
  }
  reportRun()
}

void main()
