/**
 * Headless Electron spec for THE MOTE AND FRAGMENT CALCULATOR (Malkil, relayed by the owner, 2026-12-16;
 * requirements/mote-calculator.md): the Loot tab's Motes section, its overlay and Read screen.
 *
 * WIRING ONLY. The sums are tests/moteCalc.test.mts and tests/moteMix.test.mts, and what a capture becomes tests/moteScreen.test.mts. This proves
 * what only the real app can: the points reach the window from the item data, a read of the currency window fills what
 * the player holds, a typed count goes back with one press, the overlay and the section are one calculator, Read screen
 * answers the window that asked and leaves nothing for Wiki Gaps, and an item's page fills the calculator. And the one
 * page (owner, 2026-12-16): Best use is the Void motes tab's list, its "Cost" fills the steps, and the void motes held are
 * the inventory export's. And Both (dshep82, issue #56, 2026-12-26): the third choice beside Motes and Fragments spends the two
 * together, both families' counts are typed there, and the overlay follows.
 *
 * The game window is a picture put in place of `desktopCapturer.getSources`, so nothing on the desktop is read.
 *
 * Run: `npm run test:e2e -- mote-calculator`. Pictures: EQ_E2E_SHOTS=<folder>.
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { ElectronApplication, Page } from 'playwright-core'
import { buildIfStale, check, countOf, dumpArtifacts, failures, reportRun, settle } from './appHarness.mjs'
import { checkDigits } from './shotDigits.mjs'
import { mainWindow, overlayWindow, resizeMainWindow } from './appWindow.mjs'
import { expectNoBrokenWords, expectShownWhole } from './layoutGuards.mjs'
import { launchOnFixture } from './logFixture.mjs'
import { shootWindow } from './windowShot.mjs'

const id = (s: string): string => `[data-testid="${s}"]`
const SHOTS = join(import.meta.dirname, '..', 'fixtures', 'shots')
const textOf = (p: Page, s: string): Promise<string> => p.$eval(id(s), (el) => el.textContent ?? '').catch(() => '')
const allText = (p: Page, sel: string): Promise<string[]> => p.$$eval(sel, (els) => els.map((e) => (e.textContent ?? '').trim()))

interface Bridge {
  toggleOverlay: (k: string) => Promise<boolean>
  shotCaptures: () => Promise<unknown[]>
}

/** The next captures see this picture as the game's window; null: no game window at all. */
async function gameShows(app: ElectronApplication, file: string | null): Promise<void> {
  const b64 = file === null ? null : readFileSync(join(SHOTS, file)).toString('base64')
  await app.evaluate(({ desktopCapturer, nativeImage }, data) => {
    const sources = data === null ? [] : [{ name: 'EverQuest Legends', thumbnail: nativeImage.createFromBuffer(Buffer.from(data, 'base64')) }]
    ;(desktopCapturer as unknown as { getSources: () => Promise<unknown[]> }).getSources = () => Promise.resolve(sources)
  }, b64)
}

async function openMotes(page: Page): Promise<void> {
  await page.click(id('nav-loot'), { timeout: 60_000 })
  await page.click(id('loot-tab-motes'), { timeout: 30_000 })
  await page.waitForSelector(id('motes-view'), { timeout: 30_000 })
}

/** The How many column (owner, 2026-12-27: "things do not line up (the orange numbers)"): numbers under numbers, words under words, on the Use text's line. */
async function linedUp(page: Page, label: string): Promise<void> {
  // No named function inside: the page has no `__name`, which the test's compiler would call for one.
  const rows = await page.$$eval('[data-testid="mote-step"]', (steps) =>
    steps.map((row) => ({
      numbers: [...row.querySelectorAll('[data-testid="mote-number"]')].map((e) => e.getBoundingClientRect().right),
      words: [...row.querySelectorAll('[data-testid="mote-word"]')].filter((e) => e.textContent !== '').map((e) => e.getBoundingClientRect().left),
      // the Use text's first line and the first number, each by a zero-size mark on its baseline
      lines: [row.querySelector('td:nth-child(2) p'), row.querySelector('[data-testid="mote-number"]')].flatMap((el) => {
        if (el === null) return []
        const mark = document.createElement('span')
        mark.style.cssText = 'display:inline-block;width:0;height:0'
        el.prepend(mark)
        const y = mark.getBoundingClientRect().bottom
        mark.remove()
        return [y]
      })
    }))
  )
  const spread = (xs: number[]): number => Math.max(...xs) - Math.min(...xs)
  const numbers = rows.flatMap((r) => r.numbers)
  const got = { n: numbers.length, numbers: spread(numbers), words: spread(rows.flatMap((r) => r.words)), line: Math.max(...rows.filter((r) => r.lines.length === 2).map((r) => spread(r.lines))) }
  check(`[${label}] the counts line up, numbers and words, on the line of the Use text`, got.n > 1 && got.numbers <= 1 && got.words <= 1 && got.line <= 1, JSON.stringify(got))
}

/** Both with no count known: each step both ways, both families' boxes, and nothing called enough or short. */
async function bothUnread(page: Page, app: ElectronApplication): Promise<void> {
  await page.click(id('mote-family-both'))
  const use = await settle(() => textOf(page, 'mote-mix-use-4'), (t) => t !== '', { timeoutMs: 10_000 })
  check('Both with no counts shows a step both ways', use === '4 Major motes or 2 Major fragments', use)
  check('…and calls nothing enough or short', (await textOf(page, 'mote-have-4')) === 'not read' && (await countOf(page, id('mote-short'))) === 0)
  const boxes = [await countOf(page, '[data-testid^="mote-held-m-"]'), await countOf(page, '[data-testid^="mote-held-f-"]')]
  check('…with a box for every grade of motes and of fragments', boxes.join(' ') === '10 10', boxes.join(' '))
  await linedUp(page, 'Both, unread')
  await shootWindow(app, page, 'b1-both-unread')
}

async function stepTable(page: Page, app: ElectronApplication): Promise<void> {
  const counts = await settle(() => allText(page, '[data-testid^="mote-count-"]'), (t) => t.length === 10, { timeoutMs: 30_000 })
  check("the step table reads the owner's counts", counts.join(' ') === '1 2 2 2 4 5 9 16 29 51', counts.join(' '))
  check('with no read of the currency window, nothing is called enough or short', (await textOf(page, 'mote-have-4')) === 'not read' && (await countOf(page, id('mote-short'))) === 0)
  await shootWindow(app, page, '1-upgrade-unread')
  await page.click(id('mote-family-f'))
  const frags = await allText(page, '[data-testid^="mote-count-"]')
  check('Fragments are their own counts', frags.join(' ') === '1 1 1 1 2 3 4 6 8 12', frags.join(' '))
  await bothUnread(page, app)
  await page.click(id('mote-family-m'))
  await page.click(id('mote-kind-spell'))
  const spell = await allText(page, '[data-testid^="mote-count-"]')
  check('a spell takes one of its own grade a step', spell.join(' ') === '1 1 1 1 1 1 1 1 1 2', spell.join(' '))
  await shootWindow(app, page, '2-spell')
  await page.click(id('mote-kind-item'))
}

/** Read screen with the Currencies window open, from the Motes section itself. */
async function readCounts(page: Page, app: ElectronApplication): Promise<void> {
  await gameShows(app, 'currency-window-1.png')
  await page.click(id('mote-read-screen'))
  const said = await settle(() => textOf(page, 'mote-screen-found'), (t) => t !== '', { timeoutMs: 90_000 })
  check('Read screen with the Currencies window open says the part on screen is filled in', said.includes('Counts filled in for the part of your Currencies list on screen'), said)
  const lesser = await settle(() => page.inputValue(id('mote-held-2')), (v) => v === '3', { timeoutMs: 15_000 })
  check('…and they are: 3 Lesser, as the Currencies section reads them', lesser === '3', lesser)
  check('…with where they came from', (await textOf(page, 'mote-held-from')).startsWith('From your Currencies window'))
  await page.click(id('mote-screen-close'))
  await page.fill(id('mote-held-2'), '40')
  const typed = await settle(() => textOf(page, 'mote-have-2'), (t) => t.startsWith('39'), { timeoutMs: 10_000 })
  // 39, not 40: with no Minor held, the step before takes one Lesser
  check('a typed count is used, less what the step before took', typed.startsWith('39') && typed.includes('enough'), typed)
  await shootWindow(app, page, '3-typed')
  await page.click(id('mote-held-put-back'))
  const back = await settle(() => page.inputValue(id('mote-held-2')), (v) => v === '3', { timeoutMs: 10_000 })
  check('one press puts the read count back', back === '3' && (await countOf(page, id('mote-held-put-back'))) === 0, back)
}

/** A narrow window with the side menu open: every count stays on screen (the owner's one number), nothing scrolls sideways. */
async function narrow(page: Page, app: ElectronApplication): Promise<void> {
  for (const width of [900, 1000, 1280]) {
    check(`the window is ${String(width)} px wide`, await resizeMainWindow(app, page, { width, height: 1000 }))
    await expectShownWhole(page, '[data-testid^="mote-count-"], [data-testid^="mote-have-"], [data-testid^="mote-held-"]', `Motes at ${String(width)} px`)
    await expectNoBrokenWords(page, id('motes-view'), `Motes at ${String(width)} px`)
    await shootWindow(app, page, `n-motes-${String(width)}`)
  }
}

async function convert(page: Page, app: ElectronApplication): Promise<void> {
  await page.click(id('mote-pane-convert'))
  await page.waitForSelector(id('mote-convert'), { timeout: 10_000 })
  check('Convert: a Greater is two Majors', (await textOf(page, 'mote-how-answer')) === '2 Major motes', await textOf(page, 'mote-how-answer'))
  await page.click(id('mote-stop-4'))
  check('…and a pressed number says what it makes', (await textOf(page, 'mote-condensed')).includes('up to Major'))
  await shootWindow(app, page, '4-convert')
  await page.click(id('mote-pane-upgrade'))
}

async function overlaySteps(page: Page, app: ElectronApplication): Promise<Page | null> {
  await page.evaluate(() => (window as unknown as { eq: Bridge }).eq.toggleOverlay('motes'))
  const overlay = await overlayWindow(app, 'motes')
  check('the Overlay menu opens a ?kind=motes window', overlay !== null)
  if (overlay === null) return null
  const next = await settle(() => textOf(overlay, 'mote-overlay-next'), (t) => t !== '', { timeoutMs: 30_000 })
  check('it shows the next step big', next === '1 Infinitesimal mote', next)
  check('…and three after it', (await countOf(overlay, id('mote-overlay-after'))) === 3)
  await shootWindow(app, overlay, '5-overlay')
  for (let i = 0; i < 4; i++) await overlay.click(id('mote-overlay-now-up'))
  const now = await settle(() => textOf(page, 'mote-now'), (t) => t.includes('+4'), { timeoutMs: 10_000 })
  check('a press on the overlay moves the Motes section', now.includes('+4') && (await textOf(overlay, 'mote-overlay-next')) === '4 Major motes', now)
  await page.click(id('mote-kind-disc'))
  const disc = await settle(() => textOf(overlay, 'mote-overlay-next'), (t) => t === '1 Major mote', { timeoutMs: 10_000 })
  check('…and a press in the section moves the overlay', disc === '1 Major mote', disc)
  return overlay
}

const HELD: Readonly<Record<string, string>> = { 'm-4': '4', 'f-4': '2', 'm-5': '3' }

const want = async (page: Page, level: string): Promise<void> => {
  await page.click(id('mote-want'))
  await page.click(`[role="listbox"] >> text="${level}"`)
}

/** The two goals of Both (owner, 2026-12-26): +4 to +5 with 5 Major motes and 5 Major fragments, Minimum and Max spillover. */
async function goals(page: Page, overlay: Page, app: ElectronApplication): Promise<void> {
  await want(page, '+5')
  await page.fill(id('mote-held-m-4'), '5')
  await page.fill(id('mote-held-f-4'), '5')
  const min = await settle(() => textOf(page, 'mote-short'), (t) => t.includes('ends at'), { timeoutMs: 15_000 })
  check('Minimum is the goal a player starts with, and says where the item ends', min === 'You hold enough. It ends at +5, 0 / 32.' && (await page.getAttribute(id('mote-goal-min'), 'aria-pressed')) === 'true', min)
  check('…with the two fragments that are exact', (await page.locator(id('mote-mix-use-4')).innerText()).startsWith('2 Major fragments'), await page.locator(id('mote-mix-use-4')).innerText())
  await shootWindow(app, page, 'g1-minimum-1280')
  await page.click(id('mote-goal-spill'))
  const spill = await settle(() => textOf(page, 'mote-short'), (t) => t.includes('7 / 32'), { timeoutMs: 10_000 })
  check('Max spillover ends 7 points into the next level', spill === 'You hold enough. It ends at +5, 7 / 32.', spill)
  const use = await page.locator(id('mote-mix-use-4')).innerText()
  check('…motes to the top of the bar, then a fragment', use.includes('3 Major motes first') && use.includes('then 1 Major fragment') && use.includes('spills 7 points over into +5'), use)
  check('…and the line under the steps is that goal`s', (await textOf(page, 'mote-totals')).includes('Max spillover:'))
  const next = await settle(() => textOf(overlay, 'mote-overlay-next'), (t) => t.includes('then'), { timeoutMs: 10_000 })
  check('the overlay follows the goal', next === '3 Major motes first, then 1 Major fragment' && (await textOf(overlay, 'mote-overlay-end')) === 'It ends at +5, 7 / 32.', `${next} | ${await textOf(overlay, 'mote-overlay-end')}`)
  await shootWindow(app, overlay, 'g3-overlay-spill')
  for (const width of [1280, 900]) {
    await resizeMainWindow(app, page, { width, height: 1000 })
    await expectShownWhole(page, '[data-testid^="mote-goal-"], [data-testid^="mote-family-"], [data-testid^="mote-count-"], [data-testid^="mote-have-"]', `Max spillover at ${String(width)} px`)
    await expectNoBrokenWords(page, id('motes-view'), `Max spillover at ${String(width)} px`)
    await shootWindow(app, page, `g2-spill-${String(width)}`)
  }
  await page.click(id('mote-goal-min'))
  await shootWindow(app, page, 'g1-minimum-900')
  await resizeMainWindow(app, page, { width: 1280, height: 1000 })
  await page.click(id('mote-goal-spill'))
  await page.click(id('mote-kind-spell'))
  const gone = await settle(() => countOf(page, id('mote-goal-spill')), (n) => n === 0, { timeoutMs: 10_000 })
  check('a spell takes any grade, so it has no goal to pick', gone === 0 && (await countOf(page, id('mote-family-both'))) === 1 && (await textOf(page, 'mote-totals')).includes('Both:'), await textOf(page, 'mote-totals'))
  const wide = await page.$eval(id('mote-holdings'), (el) => el.scrollWidth - el.clientWidth)
  check('…and its bigger points fit beside the boxes', wide <= 0, `${String(wide)} px over`)
  await shootWindow(app, page, 'g4-both-spell')
  await page.click(id('mote-kind-item'))
  check('…and the item has its goal back', (await page.getAttribute(id('mote-goal-spill'), 'aria-pressed')) === 'true')
  await page.click(id('mote-goal-min'))
  await want(page, '+6')
}

/** The grades too small for a +4 item, folded and then shown. */
async function foldedGrades(page: Page): Promise<void> {
  const idle = await textOf(page, 'mote-grades-idle')
  check('grades that do nothing for a +4 item are folded away, and the line says how many', idle === 'Show 4 grades that do nothing past +4' && (await countOf(page, id('mote-grade-row'))) === 6, idle)
  await page.click(id('mote-grades-idle'))
  check('…and one press shows them', (await settle(() => countOf(page, id('mote-grade-row')), (n) => n === 10, { timeoutMs: 10_000 })) === 10)
}

/** What a row of the counts says, and how much a box takes; the fold is shut again. */
async function gradeRows(page: Page, app: ElectronApplication): Promise<void> {
  const major = await page.locator(id('mote-grade-row')).nth(4).innerText()
  check('a grade says how far it goes, and each box what one gives', major.includes('up to +5') && major.includes('5 pts') && major.includes('8 pts'), major)
  await page.click(id('mote-grades-idle'))
  await page.fill(id('mote-held-m-9'), '99999')
  await page.locator(id('mote-held-m-9')).blur()
  const most = await settle(() => page.inputValue(id('mote-held-m-9')), (v) => v === '9999', { timeoutMs: 10_000 })
  check('a box takes four digits', most === '9999', most)
  await page.hover(id('mote-held-m-9'))
  await shootWindow(app, page, 'b5-held-four-digits')
  await page.fill(id('mote-held-m-9'), '0')
  await page.locator(id('mote-held-m-9')).blur()
  await settle(() => textOf(page, 'mote-short'), (t) => t.startsWith('Still short 7 '), { timeoutMs: 15_000 })
}

/** Both: +4 to +6 with 4 Major motes, 2 Major fragments and 3 Greater motes typed, in the section and on the overlay. */
async function bothTogether(page: Page, overlay: Page, app: ElectronApplication): Promise<void> {
  await page.click(id('mote-kind-item'))
  await want(page, '+6')
  await page.click(id('mote-family-both'))
  await foldedGrades(page)
  for (const fam of ['m', 'f']) for (let g = 0; g < 10; g++) await page.fill(id(`mote-held-${fam}-${String(g)}`), HELD[`${fam}-${String(g)}`] ?? '0')
  const short = await settle(() => textOf(page, 'mote-short'), (t) => t.startsWith('Still short 7 '), { timeoutMs: 15_000 })
  check('Both spends the two together: 7 points short where motes alone are 10 and fragments 32', short === 'Still short 7 points: get 2 Greater motes or 1 Greater fragment.', short)
  const use = await page.locator(id('mote-mix-use-4')).innerText()
  check('…the first step takes motes and a fragment, each named, in the order they go in', use.includes('3 Major motes first') && use.includes('then 1 Major fragment') && use.includes('The last one spills 7 points over into +5.'), use)
  const count = await textOf(page, 'mote-count-4')
  check('…and its counts say which is which', count === '3motes1fragment', count)
  check('…the step after is short in points', (await textOf(page, 'mote-have-4')) === 'enough' && (await textOf(page, 'mote-have-5')) === 'short 7 points', await textOf(page, 'mote-have-5'))
  check('…and what is still to get comes after what is held', (await page.locator(id('mote-mix-use-5')).innerText()).includes('Then get 2 Greater motes or 1 Greater fragment.'), await page.locator(id('mote-mix-use-5')).innerText())
  check('…condensing is one family\'s, so its button is off here', await page.locator(id('mote-condense')).isDisabled())
  await gradeRows(page, app)
  await page.mouse.move(2, 2)
  check('…and what was typed is kept as typed', (await textOf(page, 'mote-held-from')) === 'Your own numbers, typed over')
  for (const width of [1280, 900]) {
    await resizeMainWindow(app, page, { width, height: 1000 })
    await expectShownWhole(page, '[data-testid^="mote-count-"], [data-testid^="mote-have-"], [data-testid^="mote-held-"]', `Both at ${String(width)} px`)
    await expectNoBrokenWords(page, id('motes-view'), `Both at ${String(width)} px`)
    await linedUp(page, `Both at ${String(width)} px`)
    await shootWindow(app, page, `b2-both-${String(width)}`)
  }
  await resizeMainWindow(app, page, { width: 1280, height: 1000 })
  const next = await settle(() => textOf(overlay, 'mote-overlay-next'), (t) => t.includes('fragment'), { timeoutMs: 10_000 })
  check('the overlay follows: the next step with both', next === '3 Major motes first, then 1 Major fragment', next)
  const after = await allText(overlay, id('mote-overlay-after'))
  check('…and the step after it', (await textOf(overlay, 'mote-overlay-held')) === 'You hold enough' && after.join('|') === '+5 → +63 Greater motes, short 7 points', after.join('|'))
  await shootWindow(app, overlay, 'b3-overlay-both')
  const was = await (await app.browserWindow(overlay)).evaluate((w) => w.getBounds())
  await resizeMainWindow(app, overlay, { width: 140, height: 90 })
  const fits = await settle(() => overlay.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1 && window.innerWidth <= 150), (ok) => ok, { timeoutMs: 10_000 })
  check('…and at 140 x 90 nothing runs off its side', fits && (await textOf(overlay, 'mote-overlay-next')) === next)
  await shootWindow(app, overlay, 'b4-overlay-both-140x90')
  await resizeMainWindow(app, overlay, { width: was.width, height: was.height })
  await goals(page, overlay, app)
  await page.click(id('mote-pane-convert'))
  check('Convert keeps its two families with Both on', (await countOf(page, id('mote-family-both'))) === 0 && (await textOf(page, 'mote-how-answer')) === '2 Major motes', await textOf(page, 'mote-how-answer'))
  await page.click(id('mote-pane-upgrade'))
  await page.click(id('mote-held-put-back'))
  await page.click(id('mote-family-m'))
  const back = await settle(() => textOf(overlay, 'mote-overlay-next'), (t) => t === '4 Major motes', { timeoutMs: 10_000 })
  check('Motes is the one-family plan again, in both windows', back === '4 Major motes' && (await allText(page, '[data-testid^="mote-count-"]')).join(' ') === '4 5', back)
}

/** Read screen from the overlay: items to pick from, none for Wiki Gaps, and words when there is no game. */
async function readItems(page: Page, overlay: Page, app: ElectronApplication): Promise<void> {
  await gameShows(app, 'mud-stained-tunic-and-rusty-axe.png')
  await overlay.click(id('mote-overlay-read'))
  const two = await settle(() => allText(overlay, id('mote-overlay-found-item')), (t) => t.length === 2, { timeoutMs: 90_000 })
  check('two item windows open are two rows', two.length === 2 && two.some((t) => t.startsWith('Rusty Battle Axe')), two.join(' | '))
  await shootWindow(app, overlay, '6-overlay-found')
  await gameShows(app, 'bloodstar-pendant-8.png')
  await overlay.click(id('mote-overlay-read'))
  const one = await settle(() => allText(overlay, id('mote-overlay-found-item')), (t) => t.length === 1, { timeoutMs: 90_000 })
  checkDigits('one window reads its name, +N and progress', one[0]?.startsWith('Bloodstar Pendant+8, 43 / 256'), one.join(' | '))
  await overlay.click(id('mote-overlay-found-item'))
  const next = await settle(() => textOf(overlay, 'mote-overlay-next'), (t) => t.includes('Ascendant'), { timeoutMs: 10_000 })
  checkDigits('picking it fills the calculator: 213 points is 24 Ascendant motes', next === '24 Ascendant motes', next)
  checkDigits('…in both windows', (await settle(() => textOf(page, 'mote-item'), (t) => t !== '', { timeoutMs: 10_000 })) === 'Bloodstar Pendant' && (await page.inputValue(id('mote-progress'))) === '43')
  await shootWindow(app, overlay, '7-overlay-item')
  await shootWindow(app, page, '8-upgrade-item')
  const waiting = await page.evaluate(() => (window as unknown as { eq: Bridge }).eq.shotCaptures())
  check('nothing was left for Wiki Gaps to file', waiting.length === 0, String(waiting.length))
  await gameShows(app, null)
  await overlay.click(id('mote-overlay-read'))
  const none = await settle(() => textOf(overlay, 'mote-overlay-found'), (t) => t !== '', { timeoutMs: 30_000 })
  check('with no game window it says so', none.includes('No EverQuest window was found'), none)
  await overlay.click(id('mote-overlay-found-close'))
}

async function pinned(overlay: Page, app: ElectronApplication): Promise<void> {
  await overlay.click('button[aria-label^="Lock"]')
  const gone = await settle(() => countOf(overlay, id('mote-overlay-read')), (n) => n === 0, { timeoutMs: 10_000 })
  check('pinned, the overlay is the answer alone', gone === 0)
  checkDigits('…and still the same answer', (await textOf(overlay, 'mote-overlay-next')) === '24 Ascendant motes')
  await shootWindow(app, overlay, '9-overlay-pinned')
}

/** An item's page: "Mote cost" opens Motes on that item. */
async function fromItemPage(page: Page, app: ElectronApplication): Promise<void> {
  await page.click(id('loot-tab-ledger'))
  const row = page.locator(`${id('loot-list')} >> text="Rusty Battle Axe +3"`).first()
  await row.click({ timeout: 30_000 })
  await page.waitForSelector(id('item-detail-mote-cost'), { timeout: 30_000 })
  await shootWindow(app, page, '10-item-page')
  await page.click(id('item-detail-mote-cost'))
  const name = await settle(() => textOf(page, 'mote-item'), (t) => t !== '', { timeoutMs: 15_000 })
  check("an item page's Mote cost opens Motes on that item", name === 'Rusty Battle Axe' && (await textOf(page, 'mote-now')).includes('+3'), name)
  check('…one step up', (await allText(page, '[data-testid^="mote-count-"]')).join(' ') === '2')
}

const WORN = [
  ['Ear', 'Earring of Bashing +8'],
  ['Wrist', 'Back Straps of Mastery +7'],
  ['Chest', 'Indicolite Breastplate +10'],
  ['Waist', 'Belt of the Four Winds +10'],
  ['Feet', 'Indicolite Boots +5'],
  ['General 1', 'Void-Touched Potential'],
  ['General 2', 'Void-Touched Potential'],
  ['General 3', 'Void-Touched Potential'],
  ['General 4', 'Void Fragment of the Beyond'],
  ['General 5', 'Void Fragment of the Beyond']
] as const
const EXPORT = [['Location', 'Name', 'ID', 'Count', 'Slots'], ...WORN.map(([at, name], i) => [at, name, String(1000 + i), '1', '11'])].map((r) => r.join('\t')).join('\n')

const stepKinds = (p: Page): Promise<string> => p.$$eval(id('mote-step'), (els) => els.map((e) => e.getAttribute('data-step')).join(' '))

/** Best use: the Void motes list on the calculator's own page, with both void motes off the export. */
async function bestUse(page: Page, app: ElectronApplication): Promise<void> {
  await resizeMainWindow(app, page, { width: 1300, height: 900 })
  await page.click(id('mote-pane-best'))
  const rows = await settle(() => allText(page, id('gear-motes-tier')), (t) => t.length === 5, { timeoutMs: 60_000 })
  check('Best use lists what the export says is worn, a +10 piece with the rest', rows.length === 5 && rows.includes('+10→+11'), rows.join(' | '))
  const fragments = await settle(() => textOf(page, 'gear-motes-beyond'), (t) => t.includes('2'), { timeoutMs: 15_000 })
  check('…with the Void Fragments the export holds', fragments.includes('2'), fragments)
  const plan = await textOf(page, 'gear-motes-plan')
  check('…and the plan sends a Fragment to a +10 piece', plan.includes('+10→+11 (2 motes, 1 a Fragment)'), plan)
  await shootWindow(app, page, 'v1-best-1300')
  await page.click(id('gear-motes-onhand'))
  await page.click('[role="listbox"] >> text="1"')
  await page.click(id('gear-motes-own'), { timeout: 10_000 })
  const back = await settle(() => textOf(page, 'gear-motes-onhand'), (t) => t.includes('3'), { timeoutMs: 10_000 })
  check('one press takes the export counts back', back.includes('3') && (await countOf(page, id('gear-motes-own'))) === 0, back)
  await resizeMainWindow(app, page, { width: 900, height: 900 })
  await expectNoBrokenWords(page, id('motes-view'), 'Best use at 900 px')
  await shootWindow(app, page, 'v2-best-900')
  await resizeMainWindow(app, page, { width: 1300, height: 900 })
}

/** A row's "Cost", and the void motes on the steps. */
async function costAndVoids(page: Page, app: ElectronApplication): Promise<void> {
  const row = page.locator(id('gear-motes-row')).filter({ hasText: 'Indicolite Breastplate' })
  await row.locator(id('gear-motes-cost')).click()
  const name = await settle(() => textOf(page, 'mote-item'), (t) => t !== '', { timeoutMs: 15_000 })
  check("a row's Cost opens Upgrade on that item and its tier", name === 'Indicolite Breastplate' && (await textOf(page, 'mote-now')).includes('+10'), name)
  check('…+10 to +11 is half the bar, then the Fragment', (await stepKinds(page)) === '10-half 10', await stepKinds(page))
  await shootWindow(app, page, 'v3-cost-11')
  await page.click(id('mote-pane-best'))
  await page.locator(id('gear-motes-row')).filter({ hasText: 'Back Straps' }).locator(id('gear-motes-cost')).click()
  await page.click(id('mote-want'))
  await page.click('[role="listbox"] >> text="+10"')
  const held = await settle(() => textOf(page, 'mote-void-held'), (t) => t !== '', { timeoutMs: 15_000 })
  check('the void motes held are the export`s', held === 'You have 3 and 2', held)
  const first = await settle(() => page.locator(id('mote-step')).first().innerText(), (t) => t.includes('+7'), { timeoutMs: 10_000 })
  check('a step says either void mote does it', first.includes('or 1 Void-Touched Potential or Void Fragment'), first)
  await page.click(id('mote-voids-2'))
  const saves = await settle(() => textOf(page, 'mote-void-saves'), (t) => t !== '', { timeoutMs: 10_000 })
  check('two on the last steps say what they save', saves === 'The 2 void motes save 768 points: 29 Ascendant, 51 Infinite.', saves)
  for (const width of [1300, 900]) {
    await resizeMainWindow(app, page, { width, height: 900 })
    await expectShownWhole(page, '[data-testid^="mote-count-"], [data-testid^="mote-have-"], [data-testid^="mote-voids-"], [data-testid^="mote-beyonds-"]', `Void motes at ${String(width)} px`)
    await expectNoBrokenWords(page, id('motes-view'), `Void motes at ${String(width)} px`)
    await shootWindow(app, page, `v4-voids-${String(width)}`)
  }
  await page.click(id('mote-void-own'))
  const none = await settle(() => countOf(page, '[data-testid^="mote-count-"]'), (n) => n === 0, { timeoutMs: 10_000 })
  check('one press spends the ones held, as many as fit', none === 0, String(none))
}

/** The gear area's tab is the same list. */
async function gearTab(page: Page): Promise<void> {
  await page.click(id('nav-gear'))
  await page.click(id('tab-voidMotes'), { timeout: 30_000 })
  const n = await settle(() => countOf(page, id('gear-motes-row')), (k) => k === 5, { timeoutMs: 30_000 })
  check('Gear > Void motes still lists the same', n === 5, String(n))
  await page.locator(id('gear-motes-cost')).first().click()
  check('…and its Cost opens the calculator', await page.waitForSelector(id('mote-steps'), { timeout: 30_000 }).then(() => true, () => false))
}

async function main(): Promise<void> {
  buildIfStale()
  const launched = await launchOnFixture('e2e-copy.log')
  const { app } = launched
  let page: Page | null = null
  const errors: string[] = []
  try {
    page = await mainWindow(app)
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
    await resizeMainWindow(app, page, { width: 1280, height: 1000 })
    launched.log.appendAt(new Date(), "--You have looted a Rusty Battle Axe +3 from a gnoll's corpse.--")
    writeFileSync(join(launched.log.installDir, 'Primitive_freeport-Inventory.txt'), EXPORT)
    await openMotes(page)
    await stepTable(page, app)
    await readCounts(page, app)
    await narrow(page, app)
    await convert(page, app)
    const overlay = await overlaySteps(page, app)
    if (overlay !== null) {
      overlay.on('console', (m) => m.type() === 'error' && errors.push(`overlay: ${m.text()}`))
      await bothTogether(page, overlay, app)
      await readItems(page, overlay, app)
      await pinned(overlay, app)
    }
    await fromItemPage(page, app)
    await bestUse(page, app)
    await costAndVoids(page, app)
    await gearTab(page)
    check('no renderer console errors in either window', errors.length === 0, errors.slice(0, 3).join(' | '))
  } catch (err) {
    check('the spec ran to completion', false, String(err))
  } finally {
    if (page !== null && failures.length > 0) await dumpArtifacts(page, 'mote-calculator')
    await launched.close()
  }
  reportRun()
}

void main()
