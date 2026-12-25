/**
 * THE PET DEN'S NEXT BEST OF ANY WEAR SLOT (feedback the owner passed on, 2026-12-25: "All pet slots are considered 'Any'
 * slots"): the step pets-tab.e2e.mts runs on Best in slot in Damage. What is proven is the wiring; which items the list
 * holds is unit-tested (tests/petSheet.test.mts).
 */
import type { Page } from 'playwright-core'
import { check, settle } from './appHarness.mjs'
import { expectNoBrokenWords } from './layoutGuards.mjs'

const BIS = '[data-testid="pets-bis"]'
const BIS_CARD = `${BIS} [data-testid="bis-cell"]`

const cellText = (p: Page, sel: string): Promise<string> => p.$eval(sel, (el) => (el as HTMLElement).innerText).catch(() => '')

/** An armor card's next best come from every wear slot, each other one named, in the row and in its hover (2026-12-25); which items, petSheet.test. */
export async function stepBisAnySlot(p: Page, shoot: () => Promise<void>): Promise<void> {
  const cells = await p.$$eval(BIS_CARD, (all) => all.map((c) => c.getAttribute('data-cell') ?? ''))
  const n = cells.findIndex((c) => !['PRIMARY', 'SECONDARY', 'HANDS'].includes(c))
  if (!check('Damage has an armor card', n >= 0, cells.join(' '))) return
  await p.click(`${BIS_CARD} >> nth=${String(n)}`, { position: { x: 12, y: 8 } })
  const list = await settle(() => cellText(p, `${BIS} [data-testid="bis-cell-next"]`), (t) => /any slot/i.test(t), { timeoutMs: 8_000 })
  check("an armor card's next best are of any slot", /any slot/i.test(list), list)
  const rows = await p.$$eval(`${BIS} [data-testid="bis-next-row"]`, (all) => all.map((r) => r.querySelector('[data-testid="bis-next-notes"]')?.textContent ?? ''))
  const at = rows.findIndex((t) => /^[A-Z]{3,}/.test(t))
  if (check('…one in another wear slot names it', at >= 0, rows.join(' | '))) {
    const slot = /^[A-Z]+/.exec(rows[at])?.[0] ?? ''
    await p.hover(`${BIS} [data-testid="bis-next-row"] >> nth=${String(at)} >> [data-testid="bis-next-name-text"]`)
    const tip = await settle(() => cellText(p, '[data-testid="bis-compare"]'), (t) => t.includes('Next best:'), { timeoutMs: 8_000 })
    check('…and its hover names it too', tip.includes(` · ${slot}`), tip)
  }
  await shoot()
  await p.mouse.move(0, 0)
  await expectNoBrokenWords(p, BIS, 'Pet Den, Best in slot with an armor card open')
  await p.click(`${BIS_CARD} >> nth=${String(n)}`, { position: { x: 12, y: 8 } })
}
