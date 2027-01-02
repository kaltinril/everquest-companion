/**
 * THE SIZE THE LOG IS ARCHIVED AT, CHOSEN ON THE CARD (fork #68): Preferences, Log archive.
 *
 * `tests/logArchiveLimit.test.mts` pins the bounds and the words. This pins the wiring: a half-typed number is
 * stored nowhere, Enter stores it, the sentence on the card follows it, a size below the log's own archives nothing
 * there and then, and the next launch keeps the size and archives by it. The log is 12 MB, past the smallest size
 * and far under the default, so only the chosen size can be what archived it.
 *
 * Run: `npm run test:e2e -- log-archive-limit`. The second launch waits out the app's own start of the check
 * (autoArchive.ts) and the capture's settle, about a minute and a half.
 */
import type { Page } from 'playwright-core'
import { buildIfStale, check, dumpArtifacts, failures, reportRun, settle } from './appHarness.mjs'
import { mainWindow, makeUserData, removeUserData, resizeMainWindow } from './appWindow.mjs'
import { stageBigLog } from './bigLogFixture.mjs'
import { expectNoBrokenWords } from './layoutGuards.mjs'
import { launchOnFixture } from './logFixture.mjs'
import { expectNoSidewaysScroll } from './pageGuards.mjs'
import { shootWindow } from './windowShot.mjs'

const CARD = '[data-testid="pref-log-archive"]'
const FIELD = 'input[data-testid="log-archive-limit"]'
const SWITCH = '[data-testid="log-archive-switch"]'

interface Status {
  enabled: boolean
  archiveAtMb: number
  archived: unknown[]
  rotateBlockers: string[]
  busy: string | null
  live: { bytes: number } | null
}

const status = (page: Page): Promise<Status> =>
  page.evaluate(() => (window as unknown as { eq: { logArchiveStatus: () => Promise<Status> } }).eq.logArchiveStatus())

const cardText = (page: Page): Promise<string> => page.evaluate((sel) => document.querySelector(sel)?.textContent ?? '', CARD)

async function openCard(page: Page): Promise<void> {
  await page.waitForSelector('[data-testid="nav-overview"]', { timeout: 60_000 })
  await page.click('[data-testid="nav-preferences"]', { timeout: 60_000 })
  await page.click('[data-testid="prefs-rail-log-archive"]', { timeout: 20_000 })
  await page.waitForSelector(FIELD, { timeout: 20_000 })
}

/** No archive was started: one would hold `busy` from its first moment, through a settle of up to a minute. */
async function expectNothingArchived(page: Page, label: string): Promise<void> {
  await page.waitForTimeout(2_000)
  const st = await status(page)
  check(label, st.busy === null && st.archived.length === 0 && (st.live?.bytes ?? 0) > 10 * 1024 ** 2, JSON.stringify({ busy: st.busy, live: st.live?.bytes }))
}

async function main(): Promise<void> {
  buildIfStale()
  const log = stageBigLog('e2e-overview.log', 12)
  const userData = makeUserData()
  try {
    const first = await launchOnFixture(log, { userData })
    try {
      const page = await mainWindow(first.app)
      await openCard(page)
      check('the size is on the card while the switch is off, at 100', (await page.inputValue(FIELD)) === '100' && (await cardText(page)).includes('past 100 MB,'), await cardText(page))
      await settle(() => status(page), (s) => s.live !== null, { timeoutMs: 30_000 })

      await page.click(SWITCH)
      await settle(() => status(page), (s) => s.enabled && s.rotateBlockers.length === 0, { timeoutMs: 60_000 })
      await expectNothingArchived(page, 'turned on at 100 MB, a 12 MB log stays whole')

      await page.fill(FIELD, '1')
      await page.waitForTimeout(1_500)
      check('a number still being typed is not stored', (await status(page)).archiveAtMb === 100)
      await page.fill(FIELD, '10')
      await page.press(FIELD, 'Enter')
      const kept = await settle(() => status(page), (s) => s.archiveAtMb === 10, { timeoutMs: 10_000 })
      check('Enter stores it', kept?.archiveAtMb === 10)
      const text = (await settle(() => cardText(page), (t) => t.includes('already past 10 MB'), { timeoutMs: 10_000 })) ?? ''
      check('the card follows the size and says when the log goes', text.includes('On. Past 10 MB,') && text.includes('already past 10 MB') && !text.includes('100 MB'), text)
      await expectNothingArchived(page, 'a size below the log archives nothing there and then')
      await shootWindow(first.app, page, 'log-archive-limit-past')

      await page.fill(FIELD, '')
      await page.locator(FIELD).blur()
      check('an emptied box goes back to the size in force', (await page.inputValue(FIELD)) === '10')
      await resizeMainWindow(first.app, page, { width: 900, height: 600 })
      await expectNoBrokenWords(page, CARD, 'the log archive card at 900 px')
      await expectNoSidewaysScroll(page, [CARD], 'the log archive card at 900 px')
      await shootWindow(first.app, page, 'log-archive-limit-900')
      if (failures.length) await dumpArtifacts(page, 'log-archive-limit-FAIL')
    } finally {
      await first.close()
    }

    const second = await launchOnFixture(log, { userData })
    try {
      const page = await mainWindow(second.app)
      await openCard(page)
      check('the size is kept over a restart', (await page.inputValue(FIELD)) === '10')
      const done = await settle(() => status(page), (s) => s.archived.length === 1, { timeoutMs: 150_000 })
      check('…and the launch check archives the log by it', done?.archived.length === 1, JSON.stringify(done?.rotateBlockers))
      if (failures.length) await dumpArtifacts(page, 'log-archive-limit-restart-FAIL')
    } finally {
      await second.close()
    }
  } finally {
    await removeUserData(userData)
    await log.dispose()
  }
  reportRun()
}

main().catch((err: unknown) => {
  console.error('e2e: harness error', err)
  process.exitCode = 1
})
