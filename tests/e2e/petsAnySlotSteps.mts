/**
 * THE PET DEN'S NEXT BEST OF ANY WEAR SLOT (feedback the owner passed on, 2026-12-25: "All pet slots are considered 'Any'
 * slots", and one rule for all pet gear): the steps pets-tab.e2e.mts runs on Best in slot in Damage, on an armor card and on
 * each card that holds a weapon, and on the Pet wishlist. What is proven is the wiring; which items the lists hold is
 * unit-tested (tests/petNextBest.test.mts, tests/petSheet.test.mts, tests/petWish.test.mts).
 */
import type { Page } from 'playwright-core'
import { check, settle } from './appHarness.mjs'
import { expectNoBrokenWords } from './layoutGuards.mjs'

const BIS = '[data-testid="pets-bis"]'
const BIS_CARD = `${BIS} [data-testid="bis-cell"]`

const HANDS = ['PRIMARY', 'SECONDARY', 'HANDS']

const cellText = (p: Page, sel: string): Promise<string> => p.$eval(sel, (el) => (el as HTMLElement).innerText).catch(() => '')

/** The hover stays while the pointer is on it and covers the next card: off it, and gone, before the next click. */
async function hoverGone(p: Page): Promise<void> {
  await p.mouse.move(0, 0)
  await settle(() => p.locator('[data-testid="bis-compare"]').count(), (n) => n === 0, { timeoutMs: 8_000 })
}

/** Open one card: its list says "any slot"; one of another wear slot is named, in the row and in its hover. How many such rows. */
async function openCard(p: Page, n: number, cell: string, shoot: (name: string) => Promise<void>): Promise<number> {
  await p.click(`${BIS_CARD} >> nth=${String(n)}`, { position: { x: 12, y: 8 } })
  const list = await settle(() => cellText(p, `${BIS} [data-testid="bis-cell-next"]`), (t) => /any slot/i.test(t), { timeoutMs: 8_000 })
  check(`the ${cell} card's next best are of any slot`, /any slot/i.test(list), list)
  const rows = await p.$$eval(`${BIS} [data-testid="bis-next-row"]`, (all) => all.map((r) => r.querySelector('[data-testid="bis-next-notes"]')?.textContent ?? ''))
  const at = rows.findIndex((t) => /^[A-Z]{3,}/.test(t))
  if (at >= 0) {
    const slot = /^[A-Z]+/.exec(rows[at])?.[0] ?? ''
    await p.hover(`${BIS} [data-testid="bis-next-row"] >> nth=${String(at)} >> [data-testid="bis-next-name-text"]`)
    const tip = await settle(() => cellText(p, '[data-testid="bis-compare"]'), (t) => t.includes('Next best:'), { timeoutMs: 8_000 })
    check(`...one in another wear slot (${slot}) is named in its hover too`, tip.includes(` · ${slot}`), tip)
  }
  await shoot(`pets-bis-any-slot-${cell.toLowerCase()}`)
  await hoverGone(p)
  await expectNoBrokenWords(p, BIS, `Pet Den, Best in slot with the ${cell} card open`)
  await p.click(`${BIS_CARD} >> nth=${String(n)}`, { position: { x: 12, y: 8 } })
  await hoverGone(p)
  return at >= 0 ? 1 : 0
}

/** Every kind of card's next best come from every wear slot (2026-12-25): the first armor card, the hands and a Hands item. */
export async function stepBisAnySlot(p: Page, shoot: (name: string) => Promise<void>): Promise<void> {
  const cells = await p.$$eval(BIS_CARD, (all) => all.map((c) => c.getAttribute('data-cell') ?? ''))
  const armor = cells.findIndex((c) => !HANDS.includes(c))
  if (!check('Damage has an armor card and a weapon card', armor >= 0 && cells.includes('PRIMARY'), cells.join(' '))) return
  check('the armor card lists an item of another wear slot', (await openCard(p, armor, cells[armor], shoot)) > 0)
  for (const hand of HANDS) if (cells.includes(hand)) await openCard(p, cells.indexOf(hand), hand, shoot)
}

/** The Pet wishlist's gains are the whole set's (2026-12-25): it says so, and no row is without one. */
export async function stepWishGains(p: Page, shoot: (name: string) => Promise<void>): Promise<void> {
  const note = await cellText(p, '[data-testid="pets-wish-note"]')
  check("the wishlist says its gains are the whole set's", note.includes("your pet's whole set"), note)
  const gains = await p.$$eval('[data-testid="pets-wish-row"]', (all) => all.map((r) => Number(r.querySelectorAll('td')[3]?.textContent ?? '')))
  check('every row gains, the biggest first', gains.every((g, i) => g >= 0 && (i === 0 || g <= gains[i - 1])), gains.join(' '))
  await p.$eval('[data-testid="pets-wish"]', (el) => { el.scrollIntoView({ block: 'start' }) })
  await shoot('pets-wish')
}
