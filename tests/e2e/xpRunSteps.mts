/**
 * THE XP OVERLAY'S `Run` FILTER (rookie6256, fork issue #58): the run the Leveling tab's Guide tracks. The fixture's
 * PAL/MNK/ENC dings 48, 49, then 50 on 2026-08-04, that day's cap, so the detected run opens FINISHED. A
 * Start run pressed in the Guide, in the other window, then moves this one while it is open; then a
 * reincarnation as other classes starts the next run by itself, in both windows, before any ding.
 * Next door to xp-overlay.e2e.mts, which is at the repo's line budget.
 */
import type { ElectronApplication, Page } from 'playwright-core'
import { check, countOf, settle } from './appHarness.mjs'
import { resizeMainWindow } from './appWindow.mjs'
import type { FixtureLog } from './logFixture.mjs'
import { shootWindow } from './windowShot.mjs'

interface RunStep {
  app: ElectronApplication
  page: Page
  overlay: Page
  log: FixtureLog
  /** the spec's own readers of the overlay */
  span: (overlay: Page) => Promise<string>
  rows: (overlay: Page) => Promise<{ id: string; label: string; value: string }[]>
  setConfig: (overlay: Page, patch: Record<string, unknown>) => Promise<unknown>
}

export async function stepRun({ app, page, overlay, log, span, rows, setConfig }: RunStep): Promise<void> {
  const body = (): Promise<string> => overlay.evaluate(() => document.body.innerText)
  await setConfig(overlay, { xpSlice: 'run' })
  const ended = await settle(body, (t) => t.includes('Run · done'), { timeoutMs: 20_000 })
  check('the Run filter opens on the Guide\'s run, finished at that day\'s cap', ended.includes('Run · done'), ended.slice(0, 200))
  const caption = await span(overlay)
  check('…named by its classes and levels', caption.startsWith('ENC/MNK/PAL run, level 48 to 50 · over '), caption)
  const first = await rows(overlay)
  check('…with the time to the cap first, and no next level', first[0]?.label === 'To 50' && !first.some((r) => r.id === 'eta'), JSON.stringify(first))
  await shootWindow(app, overlay, 'xp-run-reached')
  await stepRunFigures({ app, overlay, rows, setConfig })
  const size = await overlay.evaluate(() => ({ width: window.innerWidth, height: window.innerHeight }))
  await resizeMainWindow(app, overlay, { width: 200, height: 140 })
  await shootWindow(app, overlay, 'xp-run-reached-200')
  await resizeMainWindow(app, overlay, { width: 140, height: 90 })
  await shootWindow(app, overlay, 'xp-run-reached-140')
  await setConfig(overlay, { locked: true })
  await settle(() => countOf(overlay, '[data-testid="xp-basis"]'), (n) => n === 0, { timeoutMs: 5_000 })
  await shootWindow(app, overlay, 'xp-run-reached-140-locked')
  await setConfig(overlay, { locked: false })
  await settle(() => countOf(overlay, '[data-testid="xp-basis"]'), (n) => n > 0, { timeoutMs: 5_000 })
  await resizeMainWindow(app, overlay, size)
  await overlay.click('[data-testid="xp-overlay"] [aria-haspopup="listbox"]', { timeout: 5_000 })
  const picker = await settle(body, (t) => t.includes('Instance'), { timeoutMs: 5_000 })
  check('the picker offers Run beside the other slices', /Instance\n[^\n]*\nRun\nENC\/MNK\/PAL run, level 48 to 50/.test(picker), picker.slice(0, 400))
  await shootWindow(app, overlay, 'xp-run-picker')
  await overlay.keyboard.press('Escape')

  await page.click('[data-testid="nav-leveling"]', { timeout: 15_000 })
  await page.click('[data-testid="leveling-tab-guide"]', { timeout: 15_000 })
  await page.click('[data-testid="guide-source-log"]', { timeout: 15_000 })
  await page.click('[data-testid="guide-start-run"]', { timeout: 15_000 })
  await page.click('[data-testid="guide-confirm-restart"]', { timeout: 15_000 })
  const restarted = await settle(body, (t) => !t.includes('Run · done') && t.includes('PAL run, level 50'), { timeoutMs: 20_000 })
  check('Start run in the Guide moves the open overlay to the new run', /PAL run, level 50 · over/.test(restarted) && !restarted.includes('Run · done'), restarted.slice(0, 300))
  // Log lines carry whole seconds and the press carries milliseconds: a ding in the press's own second is before it.
  await overlay.waitForTimeout(1_100)
  log.append('You have gained a level! Welcome to level 51!')
  const climbed = await settle(() => span(overlay), (t) => t.includes('level 50 to 51'), { timeoutMs: 30_000 })
  check('…which then climbs with the log', climbed.includes('ENC/MNK/PAL run, level 50 to 51'), climbed)
  const time = (await rows(overlay)).find((r) => r.id === 'run-time')
  check('…its time still running, not yet "To 55"', time?.label === 'Time', JSON.stringify(time))
  await shootWindow(app, overlay, 'xp-run-climbing')
  await stepReincarnated({ app, page, overlay, log, span })
  await setConfig(overlay, { xpSlice: 'all' })
  await settle(() => span(overlay), (t) => t.includes('the whole log'), { timeoutMs: 15_000 })
}

/** Hourly and Total on a run: its time is a total, so Hourly has none; Total has no rate. */
async function stepRunFigures({ app, overlay, rows, setConfig }: Pick<RunStep, 'app' | 'overlay' | 'rows' | 'setConfig'>): Promise<void> {
  const pane = (): Promise<string> => overlay.innerText('[data-testid="xp-rows"]')
  await setConfig(overlay, { xpFigures: 'total' })
  const total = await settle(pane, (t) => !t.includes('/hr'), { timeoutMs: 5_000 })
  check('on a run, Total has the time and the levels gained and no rate', /\bTO 50\b/i.test(total) && /[\d.]+ lvl/.test(total) && !total.includes('/hr'), total)
  await shootWindow(app, overlay, 'xp-run-total')
  await setConfig(overlay, { xpFigures: 'hourly' })
  const hourly = await settle(() => rows(overlay), (r) => r[0]?.id === 'xp', { timeoutMs: 5_000 })
  check('…and Hourly leaves the time out', hourly[0]?.id === 'xp' && !hourly.some((r) => r.id === 'run-time'), JSON.stringify(hourly))
  await shootWindow(app, overlay, 'xp-run-hourly')
  await setConfig(overlay, { xpFigures: 'both' })
  await settle(() => rows(overlay), (r) => r[0]?.id === 'run-time', { timeoutMs: 5_000 })
}

async function stepReincarnated({ app, page, overlay, log, span }: Pick<RunStep, 'app' | 'page' | 'overlay' | 'log' | 'span'>): Promise<void> {
  const line = (name: string): string => `You have gained the ability "${name}" at a cost of 0 ability points.`
  await overlay.waitForTimeout(1_100)
  log.append(...['Race Reincarnation: Iksar', 'Class Reincarnation: Warrior', 'Class Reincarnation: Shaman', 'Class Reincarnation: Monk'].map(line))
  const fresh = await settle(() => span(overlay), (t) => t.startsWith('MNK/SHM/WAR run'), { timeoutMs: 30_000 })
  check('a reincarnation starts the new run at once, at level 1 and on its own classes', fresh.startsWith('MNK/SHM/WAR run, level 1 · over '), fresh)
  await shootWindow(app, overlay, 'xp-run-reincarnated')
  const guide = await settle(() => page.innerText('[data-testid="guide-run-start"]'), (t) => t.includes('at level 1.'), { timeoutMs: 15_000 })
  check('…and the Guide shows the same run', /^MNK \/ SHM \/ WAR: Recorded from .+ at level 1\.$/.test(guide.trim()), guide)
  await overlay.waitForTimeout(1_100)
  log.append('You have gained a level! Welcome to level 2!')
  const climbed = await settle(() => span(overlay), (t) => t.includes('level 1 to 2'), { timeoutMs: 30_000 })
  check('…and the first ding climbs it, still from level 1', climbed.startsWith('MNK/SHM/WAR run, level 1 to 2 · over '), climbed)
}
