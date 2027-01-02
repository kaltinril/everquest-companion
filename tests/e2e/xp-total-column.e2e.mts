/**
 * THE XP OVERLAY'S TOTAL COLUMN and its Both | Hourly | Total switch (LeBigNasty, fork issue #63), over 40 minutes of made-up farming played into the live log.
 * What a row states is unit-tested (tests/xpOverlay.test.mts, tests/xpFigures.test.mts); here is what needs a real window: one heading over the
 * totals and lined up with them, what is next clear of that column, no word of an hour anywhere on Total, and at every size and text size the rate and the total whole, with
 * the unit drawn whole or not at all. The same for the switch's other two choices, each picked with a real click, saved,
 * and kept while locked; and in a small window the switch gives way before the footer's buttons, and they before A- / A+.
 *
 * Run: `npm run test:e2e -- xp-total-column`. `EQ_E2E_SHOTS=<folder>` keeps a picture of each size.
 */
import type { ElectronApplication, Page } from 'playwright-core'
import { buildIfStale, check, dumpArtifacts, failures, reportRun, settle } from './appHarness.mjs'
import { mainWindow, overlayWindow, resizeMainWindow } from './appWindow.mjs'
import { launchOnFixture, type FixtureLog } from './logFixture.mjs'
import { shootWindow } from './windowShot.mjs'

const MIN = 60_000
const SIZES = [{ width: 380, height: 320 }, { width: 220, height: 260 }, { width: 140, height: 260 }, { width: 140, height: 90 }] as const
const TEXT = [0.8, 1, 2] as const
type Figures = 'both' | 'hourly' | 'total'

const setConfig = (o: Page, patch: Record<string, unknown>): Promise<unknown> =>
  o.evaluate((p) => (window as unknown as { eqOverlay: { setConfig: (x: unknown) => Promise<unknown> } }).eqOverlay.setConfig(p), patch)

/** A login and 40 minutes of play up to now: experience and coin every two minutes, two AAs, and five kinds of mote and fragment. */
function play(log: FixtureLog): void {
  const start = Date.now() - 41 * MIN
  const drops: Record<number, string[]> = { 4: ['Mote of Lesser Potential'], 22: ['Mote of Superior Potential'], 28: ['Fragment of Major Potential'], 38: ['Fragment of Major Potential', 'Mote of Infinitesimal Potential'] }
  log.appendAt(new Date(start), 'Welcome to EverQuest Legends!', "You have entered Nagafen's Lair.")
  log.appendAt(new Date(start + MIN), 'You have gained a level! Welcome to level 42!') // so what is next has an answer
  for (let m = 2; m <= 40; m += 2) {
    const lines = ['You gain experience! (1.880%)', 'You receive 2 platinum, 4 gold and 3 silver from the corpse.', ...(m === 20 || m === 34 ? ['You have gained 2 ability point(s)!  You now have 6 ability point(s).'] : []), ...(drops[m] ?? []), ...(m % 6 === 0 ? ['Mote of Lesser Potential', 'Mote of Major Potential'] : []), ...(m % 4 === 0 ? ['Mote of Lesser Potential'] : [])]
    log.appendAt(new Date(start + m * MIN), ...lines.map((l) => (/^(Mote|Fragment) of/.test(l) ? `--You have looted a ${l} from a zol ghoul knight's corpse.--` : l)))
  }
}

interface Look {
  /** every row's id, in order, and those above the heading */
  ids: string[]
  above: string[]
  headings: number
  /** the ids of the rows that draw a rate, and those that draw a total */
  rates: string[]
  totals: string[]
  /** the totals' own font sizes, before the window's text size */
  totalPx: string[]
  /** what is wrong: a figure cut or off the pane, a unit drawn in part, a total out of line with the heading */
  bad: string[]
  /** how many units are drawn */
  units: number
  text: string[]
}

type Box = Pick<DOMRect, 'left' | 'right' | 'top' | 'bottom'>
interface RateBoxes {
  value: Box
  unit: Box
  /** the box that hides a unit with no room */
  clip: Box
}
/** Row by row, the words' own boxes. `rate` and `total` only when drawn; what is next has neither, and `beside` is where its words end. */
interface RowBoxes {
  id: string
  top: number
  words: string[]
  rate: RateBoxes | null
  total: (Box & { px: string }) | null
  beside: number | null
}

const measure = (o: Page): Promise<{ edge: number; heads: Box[]; rows: RowBoxes[] }> =>
  o.evaluate(() => {
    const pane = document.querySelector('[data-testid="xp-rows"]') as HTMLElement
    const range = document.createRange()
    // Methods of an object, not named functions: tsx's keepNames would add __name(), which the page does not have.
    const box = {
      plain(r: DOMRect): Box {
        return { left: r.left, right: r.right, top: r.top, bottom: r.bottom }
      },
      words(el: Element): Box {
        range.selectNodeContents(el)
        return this.plain(range.getBoundingClientRect())
      }
    }
    return {
      edge: pane.getBoundingClientRect().left + pane.clientWidth,
      heads: [...document.querySelectorAll('[data-testid="xp-total-heading"]')].map((el) => box.words(el)),
      rows: [...document.querySelectorAll('[data-testid^="xp-row-"]')].map((r) => {
        const id = (r.getAttribute('data-testid') ?? '').replace('xp-row-', '')
        const total = r.querySelector('[data-testid="xp-total"]')
        const value = /^(xp$|aa$|mote-|fragment-|coin$)/.test(id) ? r.querySelector('[data-testid="xp-value"]') : null
        return {
          id,
          top: r.getBoundingClientRect().top,
          words: [...r.querySelectorAll('span')].map((s) => [...s.childNodes].filter((n) => n.nodeType === Node.TEXT_NODE).map((n) => n.textContent).join('')).filter((t) => t !== ''),
          rate: value && { value: box.words(value), unit: box.words(value.nextElementSibling as Element), clip: box.plain((value.parentElement as Element).getBoundingClientRect()) },
          total: total && { ...box.words(total), px: getComputedStyle(total).fontSize },
          beside: id === 'eta' && r.lastElementChild !== null ? box.words(r.lastElementChild).left - box.words(r.querySelector('[data-testid="xp-value"]') as Element).right : null
        }
      })
    }
  })

const unitDrawn = (r: RateBoxes): boolean => r.unit.top < r.clip.bottom - 1

const offPane = (b: Box, edge: number): boolean => b.right - b.left < 2 || b.left < 0 || b.right > edge + 0.5

function rateFaults(rate: RateBoxes, edge: number): string[] {
  return [
    ...(offPane(rate.value, edge) ? ['the rate is past the edge'] : []),
    ...(unitDrawn(rate) && rate.unit.right > rate.clip.right + 0.5 ? ['the unit is cut'] : [])
  ]
}

function totalFaults(total: Box, edge: number, headRight: number): string[] {
  return [
    ...(offPane(total, edge) ? ['the total is past the edge'] : []),
    ...(Math.abs(total.right - headRight) > 2 ? ['the total is not in line with the heading'] : [])
  ]
}

/** What is wrong with the figures one row draws. */
function faultsOf({ rate, total, beside }: RowBoxes, edge: number, headRight: number): string[] {
  const meet = rate !== null && total !== null && rate.value.right > total.left && total.top < rate.value.bottom - 6
  return [...(rate ? rateFaults(rate, edge) : []), ...(total ? totalFaults(total, edge, headRight) : []), ...(meet ? ['the rate runs into the total'] : []), ...(headRight > 0 && beside !== null && beside > 20 ? ['what is next reads as a total'] : [])]
}

async function look(o: Page): Promise<Look> {
  const { edge, heads, rows } = await measure(o)
  // With no heading (the smallest window) the totals still line up, with the first of them.
  const head = heads.at(0) ?? { top: 0, right: rows.find((r) => r.total)?.total?.right ?? 0 }
  return {
    ids: rows.map((r) => r.id),
    above: rows.filter((r) => r.top < head.top).map((r) => r.id),
    headings: heads.length,
    rates: rows.filter((r) => r.rate).map((r) => r.id),
    totals: rows.filter((r) => r.total).map((r) => r.id),
    totalPx: [...new Set(rows.flatMap((r) => (r.total ? [r.total.px] : [])))],
    bad: rows.flatMap((r) => faultsOf(r, edge, head.right).map((f) => `${r.id}: ${f}`)),
    units: rows.filter((r) => r.rate && unitDrawn(r.rate)).length,
    text: rows.map((r) => r.words.join(' '))
  }
}

/** Are the first row's figures whole inside the pane, with nothing scrolled? */
const firstInView = (o: Page): Promise<boolean> =>
  o.evaluate(() => {
    const pane = (document.querySelector('[data-testid="xp-rows"]') as HTMLElement).getBoundingClientRect()
    const range = document.createRange()
    return [...document.querySelectorAll('[data-testid="xp-row-xp"] :is([data-testid="xp-value"], [data-testid="xp-total"])')].every((el) => {
      range.selectNodeContents(el)
      const r = range.getBoundingClientRect()
      return r.top >= pane.top && r.bottom <= pane.bottom + 2
    })
  })

async function stepSizes(app: ElectronApplication, o: Page, figures: Figures): Promise<void> {
  for (const size of SIZES) {
    // The smallest window holds one line, and that is a figure, not the heading.
    const heads = figures === 'hourly' || size.height === 90 ? 0 : 1
    await resizeMainWindow(app, o, size)
    for (const textScale of TEXT) {
      await setConfig(o, { textScale })
      await o.waitForTimeout(250)
      const what = `${figures}, ${String(size.width)}x${String(size.height)} at ${String(textScale * 100)}%`
      const seen = await settle(() => look(o), (l) => l.bad.length === 0, { timeoutMs: 3_000 })
      check(`${what}: every figure is whole and in line, and no unit is cut`, seen.bad.length === 0 && seen.headings === heads, seen.bad.join('; '))
      if (size.width === 380 && textScale === 1 && figures !== 'total') check(`${figures}: at the usual size every unit is drawn with its rate`, seen.units === seen.rates.length, `${String(seen.units)} of ${String(seen.rates.length)}`)
      if (size.height === 90 && textScale === 1) check(`${what}: the XP row's figures are in view`, await firstInView(o))
      await shootWindow(app, o, `${figures}-${String(size.width)}x${String(size.height)}-${String(textScale * 100)}`)
    }
  }
  await setConfig(o, { textScale: 1 })
  if (process.env.EQ_E2E_SHOTS) {
    await resizeMainWindow(app, o, { width: 380, height: 420 }) // every row and the span line in one picture
    await shootWindow(app, o, `${figures}-all-rows`)
  }
  await resizeMainWindow(app, o, SIZES[0])
}

const pressed = (o: Page): Promise<string> =>
  o.evaluate(() => [...document.querySelectorAll('[data-testid^="xp-figures-"][aria-pressed="true"]')].map((b) => b.textContent ?? '').join())
const savedFigures = (o: Page): Promise<unknown> =>
  o.evaluate(async () => (await (window as unknown as { eqOverlay: { getConfig: () => Promise<{ xpFigures?: string }> } }).eqOverlay.getConfig()).xpFigures)

/** Every word the window shows or says aloud that speaks of an hour; the switch itself names its choices, so it is left out. */
const hourWords = (o: Page): Promise<string[]> =>
  o.evaluate(() => [...document.querySelectorAll('[data-testid="xp-overlay"] *')].filter((el) => el.closest('[data-testid="xp-figures"]') === null)
    .flatMap((el) => [...[...el.childNodes].filter((n) => n.nodeType === Node.TEXT_NODE).map((n) => n.textContent ?? ''), el.getAttribute('aria-label') ?? '', el.getAttribute('title') ?? ''])
    .filter((t) => /\/hr|per hour|hourly|\brates?\b/i.test(t)))

/** One choice picked with a click: what the rows draw, that it is saved, and that it holds while locked, with no switch. */
async function stepFigures(app: ElectronApplication, o: Page, figures: Figures, both: Look): Promise<void> {
  await o.click(`[data-testid="xp-figures-${figures}"]`, { timeout: 5_000 })
  const want = { rates: figures === 'total' ? [] : both.totals, totals: figures === 'hourly' ? [] : both.totals, ids: figures === 'total' ? both.ids.filter((id) => id !== 'eta') : both.ids }
  const right = (l: Look): boolean => l.rates.join() === want.rates.join() && l.totals.join() === want.totals.join() && l.ids.join() === want.ids.join() && l.headings === (figures === 'hourly' ? 0 : 1)
  const seen = await settle(() => look(o), right, { timeoutMs: 5_000 })
  check(`${figures}: every row draws the figures picked, what is next only beside rates, and the heading only over totals`, right(seen), JSON.stringify(seen))
  const hours = await hourWords(o)
  check(`${figures}: an hour is spoken of ${figures === 'total' ? 'nowhere, seen or read aloud' : 'on the rows'}`, (hours.length === 0) === (figures === 'total'), hours.join(' | '))
  check(`${figures}: the switch shows it and it is saved`, (await pressed(o)).toLowerCase() === figures && ((await savedFigures(o)) ?? 'both') === figures)
  if (figures === 'total') check('a total on its own is as large as a rate', seen.totalPx.join() === '15px', seen.totalPx.join())
  await shootWindow(app, o, `switch-${figures}`)
  await setConfig(o, { locked: true })
  const gone = await settle(() => o.locator('[data-testid="xp-figures"]').count(), (n) => n === 0, { timeoutMs: 5_000 })
  const locked = await look(o)
  check(`${figures}: locked, the switch is gone and the choice holds`, gone === 0 && right(locked), JSON.stringify(locked))
  await shootWindow(app, o, `switch-${figures}-locked`)
  await setConfig(o, { locked: false })
  await o.waitForSelector('[data-testid="xp-figures"]', { timeout: 5_000 })
}

interface Fit {
  height: number
  tools: boolean
  footer: boolean
  /** a control drawn past the window's edge */
  cut: string[]
}

/** From the smallest window up: what is drawn at each height, on a slice with a zone, whose footer has the most buttons. */
async function stepRoom(app: ElectronApplication, o: Page): Promise<void> {
  await setConfig(o, { xpSlice: 'zone' })
  await o.waitForSelector('[data-testid="xp-tier"]', { timeout: 10_000 })
  for (const width of [140, 380]) await stepRoomAt(app, o, width)
  await resizeMainWindow(app, o, SIZES[0])
  await stepOffer(app, o)
}

/** The switch stands while any row is on, so Total with only what is next on says what happened and can be left. */
async function stepOffer(app: ElectronApplication, o: Page): Promise<void> {
  const switches = (): Promise<number> => o.locator('[data-testid="xp-figures"]').count()
  await setConfig(o, { xpRows: ['eta'], xpFigures: 'total' })
  const empty = o.locator('[data-testid="xp-empty"]')
  const said = await settle(async () => ((await empty.count()) > 0 ? await empty.innerText() : ''), (t) => t !== '', { timeoutMs: 5_000 })
  check('Total with only next on says it has no total, and the switch still stands', said.startsWith('Only next is on, and it has no total.') && (await switches()) === 1, said)
  await shootWindow(app, o, 'total-only-next')
  await o.click('[data-testid="xp-figures-hourly"]', { timeout: 5_000 })
  const back = await settle(() => look(o), (l) => l.ids.join() === 'eta', { timeoutMs: 5_000 })
  check('…and Hourly brings the row back', back.ids.join() === 'eta', back.ids.join())
  await setConfig(o, { xpRows: [] })
  check('with every row off there is no switch', (await settle(switches, (n) => n === 0, { timeoutMs: 5_000 })) === 0)
}

async function stepRoomAt(app: ElectronApplication, o: Page, width: number): Promise<void> {
  const fits: Fit[] = []
  for (let height = 210; height >= 90; height -= 5) {
    await resizeMainWindow(app, o, { width, height })
    await o.waitForTimeout(150)
    fits.push(await o.evaluate((h) => {
      const controls = [...document.querySelectorAll('button, input')]
      return {
        height: h,
        tools: document.querySelector('[data-testid="xp-figures"]') !== null,
        footer: document.querySelector('[data-testid="xp-basis"]') !== null,
        cut: controls.filter((c) => { const r = c.getBoundingClientRect(); return r.left < 0 || r.right > window.innerWidth || r.bottom > window.innerHeight }).map((c) => c.getAttribute('aria-label') ?? '')
      }
    }, height))
  }
  const said = `${String(width)} wide: ` + fits.map((f) => `${String(f.height)}:${f.tools ? 'switch ' : ''}${f.footer ? 'buttons' : ''}`).join(', ')
  console.log(said)
  check(`${String(width)} wide: no control is cut at any height down to the smallest`, fits.every((f) => f.cut.length === 0), JSON.stringify(fits.filter((f) => f.cut.length > 0)))
  check(`${String(width)} wide: a tall window draws the switch and the footer buttons`, fits[0].tools && fits[0].footer, said)
  check(`${String(width)} wide: the switch gives way before the footer buttons`, fits.every((f) => f.footer || !f.tools) && fits.some((f) => f.footer && !f.tools), said)
  await resizeMainWindow(app, o, { width, height: 210 })
  const back = await settle(() => o.locator('[data-testid="xp-figures"]').count(), (n) => n === 1, { timeoutMs: 5_000 })
  check(`${String(width)} wide: the switch is back when the window is taller`, back === 1)
}

/** The choice is the window's own: closed and opened again, it still stands. */
async function stepReopen(app: ElectronApplication, page: Page, o: Page): Promise<void> {
  const toggle = (): Promise<unknown> => page.evaluate(() => (window as unknown as { eq: { toggleOverlay: (k: string) => Promise<boolean> } }).eq.toggleOverlay('xp'))
  await setConfig(o, { xpRows: ['xp', 'eta', 'motes', 'coin'], xpSlice: 'all', xpFigures: 'total' })
  const closed = o.waitForEvent('close', { timeout: 10_000 })
  await toggle()
  await closed
  await toggle()
  const again = await overlayWindow(app, 'xp')
  if (!check('the XP overlay opens again', again !== null) || again === null) return
  await again.waitForSelector('[data-testid="xp-rows"]', { state: 'attached', timeout: 20_000 })
  const seen = await settle(() => look(again), (l) => l.totals.length >= 9, { timeoutMs: 20_000 })
  check('closed and opened again, and on another slice, it still shows totals only', seen.totals.length >= 9 && seen.rates.length === 0 && (await pressed(again)) === 'Total', JSON.stringify(seen))
}

/** Nothing picked yet: both figures on every row that has them. */
function checkBoth(seen: Look): void {
  check('XP, AA, the motes, fragments, Potency and coin each have a rate and a total', seen.totals.length === 9 && seen.rates.join() === seen.totals.join() && seen.totals.slice(0, 2).join() === 'xp,aa' && seen.totals.at(-1) === 'coin', JSON.stringify(seen))
  check('…under one Total heading, with what is next still third', seen.headings === 1 && seen.above.length === 0 && seen.ids[2] === 'eta', seen.ids.join())
}

async function main(): Promise<void> {
  buildIfStale()
  const { app, close, log } = await launchOnFixture('e2e-leveling.log')
  const page = await mainWindow(app)
  try {
    await page.evaluate(() => (window as unknown as { eq: { toggleOverlay: (k: string) => Promise<boolean> } }).eq.toggleOverlay('xp'))
    const o = await overlayWindow(app, 'xp')
    if (!check('the XP overlay opens', o !== null) || o === null) return
    await o.waitForSelector('[data-testid="xp-rows"]', { state: 'attached', timeout: 20_000 })
    play(log)
    await setConfig(o, { xpSlice: 'session' })
    await resizeMainWindow(app, o, SIZES[0])
    const seen = await settle(() => look(o), (l) => l.totals.length >= 9, { timeoutMs: 30_000 })
    console.log(seen.text.join('\n'))
    checkBoth(seen)
    const next = await settle(() => o.innerText('[data-testid="xp-row-eta"]'), (t) => t.includes('to 43'), { timeoutMs: 10_000 })
    check('what is next has an answer to place', next.includes('to 43'), next)
    check('the switch stands on Both with nothing saved', (await pressed(o)) === 'Both' && (await savedFigures(o)) === undefined)
    await stepSizes(app, o, 'both')
    await setConfig(o, { locked: true })
    const locked = await settle(() => look(o), (l) => l.bad.length === 0, { timeoutMs: 5_000 })
    check('a locked overlay shows the same', locked.headings === 1 && locked.text.join() === seen.text.join() && locked.bad.length === 0, locked.bad.join('; '))
    await shootWindow(app, o, 'both-locked')
    await setConfig(o, { locked: false })
    await o.waitForSelector('[data-testid="xp-figures"]', { timeout: 5_000 })
    for (const figures of ['hourly', 'total'] as const) {
      await stepFigures(app, o, figures, seen)
      await stepSizes(app, o, figures)
    }
    await stepFigures(app, o, 'both', seen)
    await stepRoom(app, o)
    await stepReopen(app, page, o)
  } catch (err) {
    check('the spec ran to completion', false, String(err))
  } finally {
    if (failures.length > 0) await dumpArtifacts(page, 'xp-total-column')
    await close()
  }
  reportRun()
}

void main()
