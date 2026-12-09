// The Dungeon Crawler's Reincarnation Token zone list is the Kunark FAQ's eight (Kunark plan item 8), and
// the card's rules line with it. The classic eight went with the date flag (owner, 2026-12-08: "no more
// feature flag around today's date").

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { KUNARK_TOKEN_CRAWL_ZONES, tokenCrawlZones, tokenRulesText, tokenZones } from '../src/shared/levelingGuideToken'

test('token: the zone list is the FAQ eight, and the fastest five are summed', () => {
  assert.equal(KUNARK_TOKEN_CRAWL_ZONES.length, 8)
  assert.equal(tokenCrawlZones(), KUNARK_TOKEN_CRAWL_ZONES)
  const dc = [
    ['Kedge Keep', 2, 20],
    ['Chardok', 1, 30],
    ["Karnor's Castle 4 (Refined)", 1, 40],
    ['Old Sebilis', 1, 25],
    ['Howling Stones - Group', 1, 50],
    ['Kaesora', 1, 35]
  ] as const
  const after = tokenZones(dc)
  assert.equal(after.zonesRun, 5) // Kedge Keep does not count
  assert.equal(after.zones.find((z) => z.zone === 'Kedge Keep'), undefined)
  assert.deepEqual(
    after.zones.filter((z) => z.pick).map((z) => z.zone),
    ['Old Sebilis', 'Chardok', 'Kaesora', "Karnor's Castle", 'Howling Stones']
  )
  assert.equal(after.hoursPerToken, (25 + 30 + 35 + 40 + 50) / 60)
  // a caller may pass its own list
  assert.equal(tokenZones(dc, () => false, KUNARK_TOKEN_CRAWL_ZONES).zonesRun, 5)
})

test('token: the rules line names the Kunark zones and the 5 different zones rule', () => {
  assert.match(tokenRulesText(), /^Since Rulers of Kunark \(Dec 8\).* these Kunark zones/)
  assert.doesNotMatch(tokenRulesText(), /New Sebilis/)
  assert.match(tokenRulesText(), /5 different zones/)
})
