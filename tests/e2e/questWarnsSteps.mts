// The warnings a wiki page gives about its whole quest stand over the steps of the Quest page (owner, 2026-12-24, "Fix missed
// warnings but fix the code that misses it"). WIRING ONLY: what is read and where it goes is tests/questCautions.test.mts and
// tests/questCautionsPack.test.mts. Used by quest-earlier.e2e.mts, with the Shaman Epic Quest's page open.

import type { Page } from 'playwright-core'
import { check, settle } from './appHarness.mjs'

export async function stepQuestWarns(page: Page): Promise<void> {
  const seen = await settle(
    () =>
      page.evaluate(() => {
        const box = document.querySelector('[data-testid="quests-page-warns"]')
        const steps = document.querySelector('[data-testid="quests-start"]')
        const above = box !== null && steps !== null && (box.compareDocumentPosition(steps) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0
        return { text: box?.textContent ?? '', above }
      }),
    (s) => s.text !== '',
    { timeoutMs: 10_000 }
  )
  check('the Shaman Epic warns over its steps not to turn in while in a bear form', seen.above && seen.text.includes('DO NOT perform any of the quest turn-ins while using Form of the Bear'), JSON.stringify(seen))
}
