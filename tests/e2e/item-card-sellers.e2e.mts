/**
 * Headless Electron spec for "Sold by" on the shared item card (owner, 2026-12-16: "if we know who an item is sold by yes
 * give say 2-3 options"). The order and the words are pinned in tests/itemCardDropSources.test.mts; this one proves the
 * card draws them from the item lookup: a Ruby names three merchants of three zones and counts the rest, and an item
 * that only drops has no such block.
 *
 * Run: `npm run test:e2e -- item-card-sellers`. `EQ_E2E_SHOTS=<folder>` keeps a picture of each card.
 */
import { buildIfStale, check, dumpArtifacts, failures, reportRun } from './appHarness.mjs'
import { makeUserData, mainWindow, removeUserData } from './appWindow.mjs'
import { CARD, cardOf, shootCard, textOf } from './itemCardSteps.mjs'
import { launchOnFixture, stageFixture } from './logFixture.mjs'
import { drawnGraph, pack, pickQuest } from './questPick.mjs'

const SELLERS = `${CARD} [data-testid="item-card-sellers"]`
/** An item mobs drop and no page names a merchant for. */
const DROP = pickQuest('an item that only drops', (page) =>
  drawnGraph(page).nodes.find((n) => {
    const sources = pack.items[n.item ?? '']?.sources ?? []
    return n.kind === 'kill' && sources.length > 0 && sources.every((s) => s.kind === 'dropped')
  })?.item
)

async function main(): Promise<void> {
  buildIfStale()
  const log = stageFixture('e2e-copy.log')
  const userData = makeUserData()
  try {
    const run = await launchOnFixture(log, { userData })
    try {
      const page = await mainWindow(run.app)
      await page.waitForSelector('[data-testid="nav-quests"]', { timeout: 60_000 })
      await page.click('[data-testid="nav-quests"]', { timeout: 30_000 })
      await page.waitForSelector('[data-testid="quests-row"]', { timeout: 60_000 })
      const ruby = await cardOf(page, "Niblek's Gems", 'Ruby')
      const lines = (await textOf(page, SELLERS)).split('\n').filter((l) => l !== '')
      check('a Ruby\'s card names three merchants and counts the rest', lines.length === 5 && lines[0] === 'Sold by:' && /^\+\d+ more$/.test(lines[4] ?? ''), lines.join(' / '))
      const zones = new Set(lines.slice(1, 4).map((l) => /\(([^)]+)\)$/.exec(l)?.[1] ?? ''))
      check('…each in a zone of its own', zones.size === 3 && !zones.has(''), [...zones].join(', '))
      check('…after who drops it', ruby.indexOf('Dropped by') >= 0 && ruby.indexOf('Dropped by') < ruby.indexOf('Sold by'), ruby.replace(/\n/g, ' / '))
      await shootCard(run.app, page, 'ruby')
      const drop = await cardOf(page, DROP.page, DROP.found)
      check(`${DROP.found}, sold by nobody the wiki names, has no Sold by`, drop.includes('Dropped by') && !drop.includes('Sold by'), drop.replace(/\n/g, ' / '))
      await shootCard(run.app, page, 'drop')
      const sword = await cardOf(page, 'Bladed Weapons', 'Rusty Short Sword')
      check('a weapon says who sells it under its own window', sword.includes('Sold by:'), sword.replace(/\n/g, ' / '))
      await shootCard(run.app, page, 'weapon')
      if (failures.length) await dumpArtifacts(page, 'item-card-sellers-FAIL')
    } finally {
      await run.close()
    }
  } finally {
    await log.dispose()
    await removeUserData(userData)
  }
  reportRun()
}

main().catch((err: unknown) => {
  console.error('e2e: harness error -', err)
  process.exitCode = 1
})
