// shared/levelingGuideCoin.ts — the Leveling guide's coin by the second it landed, what an item
// sells for on loot from the player's own instant sales, and what a kept loot is worth (its merchant
// sale, else that price) (moved out of levelingGuideLog.ts, which is at the factoring ceiling). Pure.

import type { ProgressionSnap } from './progressionTypes'
import type { LootEvent } from './types'

/** The coin columns, all these readers need (a log read in pieces joins them). */
export type CoinColumns = Pick<ProgressionSnap, 'coinTs' | 'coinCopper' | 'coinSold' | 'mergedSaleItem' | 'mergedSaleEach' | 'mergedSaleLines'>
import { lootSales } from './coinAttribution'
import { pricesFromSale } from './gaps'

/** Corpse and auto-sold coin (not a merchant sale), in copper, by the second it landed. */
export function coinBySecond(snap: CoinColumns): Map<number, number[]> {
  const out = new Map<number, number[]>()
  const ts = snap.coinTs ?? []
  const sold = snap.coinSold ?? []
  const copper = snap.coinCopper ?? []
  for (let i = 0; i < ts.length; i++) {
    if (sold[i]) continue
    out.set(ts[i], [...(out.get(ts[i]) ?? []), copper[i] ?? 0])
  }
  return out
}

function soldBySecond(loot: readonly LootEvent[]): Map<number, LootEvent[]> {
  const out = new Map<number, LootEvent[]>()
  for (const ev of loot) if (ev.disposition === 'sold') out.set(ev.ts, [...(out.get(ev.ts) ?? []), ev])
  return out
}

/** One price an item sold for, and how many lines said it. */
type Said = readonly [each: number, lines: number]

/** The middle price, each counted once per line. */
function median(said: readonly Said[]): number {
  let left = said.reduce((a, [, n]) => a + n, 0) >> 1
  for (const [each, n] of [...said].sort((a, b) => a[0] - b[0])) {
    if (left < n) return each
    left -= n
  }
  return 0
}

/** The prices of the sales the engine merged (`mergedSaleItem`), per item in lower case. */
function mergedSales(snap: CoinColumns): Map<string, Said[]> {
  const out = new Map<string, Said[]>()
  for (const [i, item] of (snap.mergedSaleItem ?? []).entries()) {
    const k = item.toLowerCase()
    out.set(k, [...(out.get(k) ?? []), [snap.mergedSaleEach?.[i] ?? 0, snap.mergedSaleLines?.[i] ?? 0]])
  }
  return out
}

/** What an item sold for on loot (copper, one item), from an auto-sold loot and its coin in one
 *  second. Only an unambiguous second counts: one auto-sold item and one coin line. The engine
 *  counted the merged ones by the same rule, and a merged row never stands on a whole second. */
export function instantSales(snap: CoinColumns, loot: readonly LootEvent[]): Map<string, number> {
  const coins = coinBySecond(snap)
  const seen = mergedSales(snap)
  for (const [ts, evs] of soldBySecond(loot)) {
    const c = coins.get(ts)
    const ev = evs[0]
    if (evs.length !== 1 || c?.length !== 1 || ev === undefined) continue
    const k = ev.item.toLowerCase()
    seen.set(k, [...(seen.get(k) ?? []), [(c[0] ?? 0) / (ev.count ?? 1), 1]])
  }
  return new Map([...seen].map(([k, xs]) => [k, median(xs)]))
}

/**
 * What the Guide values a player's kept loot at (owner, 2026-12-06): a loot a merchant bought, at what
 * that sale paid (`lootSales`, the oldest-first pairing the Leveling tab moves sales with); any other,
 * at the best-vendor price of the item's instant sale (`pricesFromSale`). Before, only the instant
 * price counted, so a player who sells by hand was valued at nothing for every item that never
 * auto-sold (Malkil: 58,865 pp of merchant-sold loot counted as 625 pp).
 */
export interface KeptPrices {
  /** per item (lower case), the median copper of one instant sale (`instantSales`) */
  instant: ReadonlyMap<string, number>
  /** per kept loot a merchant bought, the copper that sale paid for it (the whole stack) */
  sold: ReadonlyMap<LootEvent, number>
}

export function keptPrices(snap: CoinColumns, loot: readonly LootEvent[]): KeptPrices {
  return { instant: instantSales(snap, loot), sold: lootSales(snap, loot) }
}

/** A kept loot's value in copper (its sale, else count x the best-vendor price); null when neither is known. */
export function keptValue(prices: KeptPrices, ev: LootEvent): number | null {
  const sold = prices.sold.get(ev)
  if (sold !== undefined) return sold
  const vendor = pricesFromSale(prices.instant.get(ev.item.toLowerCase()) ?? 0)?.vendorValue
  return vendor === undefined ? null : vendor * (ev.count ?? 1)
}
