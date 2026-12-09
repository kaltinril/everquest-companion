// The Bazaar tab's Auction House line (Kunark plan item 20): Rulers of Kunark replaced the Bazaar with an
// Auction House, and the tab says it reads trade chat only. Always shown since the date flag came out
// (owner, 2026-12-08: "no more feature flag around today's date").

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { AUCTION_HOUSE_NOTE, auctionHouseNote } from '../src/shared/bazaarAuctionHouse'

test('the tab carries the Auction House line', () => {
  assert.equal(auctionHouseNote(), AUCTION_HOUSE_NOTE)
  assert.match(AUCTION_HOUSE_NOTE, /Auction House replaces the Bazaar/)
  assert.match(AUCTION_HOUSE_NOTE, /not read yet/)
})
