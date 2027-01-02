/**
 * An edit the page sends while main is switching character is refused, not saved for the new one, and the page says so
 * (main/ipc/shownCharacter.ts, components/EditRefusedNotice.tsx). The window between main's switch and the page hearing of
 * it is made by keeping the page busy: it asks for the switch, then pins quest pages without a break, so main handles the
 * later pins as the new character while the page cannot have heard. `characterSwitchWrites.test.mts` pins the rule per
 * write; this is the real preload, main and toast.
 */
import type { ElectronApplication, Page } from 'playwright-core'
import { check, settle } from './appHarness.mjs'
import { shootWindow } from './windowShot.mjs'

/** Longer than main may save the character it leaves (gapsCharacters.ts LEAVING_SAVE_MS, 2 s). */
const BUSY_MS = 3_500
const SAID = '[data-testid="edit-refused"]'

export async function editRefusedSteps(app: ElectronApplication, page: Page, otherLog: string): Promise<void> {
  const sent = await page.evaluate(
    ({ logPath, busyMs }) => {
      void window.eq.setCharacter(logPath)
      const until = Date.now() + busyMs
      let n = 0
      let next = 0
      while (Date.now() < until) {
        if (Date.now() < next) continue
        next = Date.now() + 50
        void window.eq.toggleQuestPin(`E2E page ${String(n++)}`)
      }
      return n
    },
    { logPath: otherLog, busyMs: BUSY_MS }
  )
  const said = await settle(() => page.evaluate((sel) => document.querySelector(sel)?.textContent ?? '', SAID), (t) => t !== '', { timeoutMs: 10_000 })
  check('an edit sent during a character switch is refused, and the page says it was not saved', said.includes('was not saved'), said)
  await shootWindow(app, page, 'edit-refused')
  const pins = await page.evaluate(async () => (await window.eq.getQuestProgress()).pins)
  check('…and none of them is saved for the new character', pins.length === 0, `${String(pins.length)} of ${String(sent)} pins`)
}
