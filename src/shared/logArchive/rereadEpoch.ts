// shared/logArchive/rereadEpoch.ts — WHEN A KEPT ARCHIVE IS READ AGAIN (owner, 2026-12-06): not on every version
// change, but when a change needs it. "We need a way to flag version changes that require re-reading the log. If they
// go from 60 to 61 maybe it doesn't require it, but 62 does, and 63 doesn't, so if they go from 60 to 63, we need to
// know they passed through a version that requires a reread."
//
// ONE NUMBER, ONLY EVER RAISED. A change whose new engine output an archive must carry (a new column, a line read
// differently) raises `ARCHIVE_REREAD_EPOCH` by one in its own commit and says why in the list below. Every sealed
// archive records the epoch it was folded at (`producedBy.rereadEpoch`); at launch an archive below the current
// epoch is folded again, once. Going from 60 to 63 passes 62's raise because the number only goes up, so no version
// list is needed. A dev build that raises it re-reads too, with no version change. WORKFLOW.md "Archive re-read
// epoch" says when to raise it.
//
// THE RAISES:
//   1  2026-12-06  progression `voidTs` (void motes given), `got*` (given, placed in your inventory, parcel, bought
//                  with a currency) and `spend*` (a currency buy's cost). Before this file every version change
//                  re-read every archive; an archive written then carries no epoch and reads as 0.
//   2  2026-12-08  an NPC emote run into its say (`Froham the Forgotten sighs heavily and says, '...'`) names the NPC
//                  (gaps_speaker.rs `emote_say_name`): an archive folded before carries a Mobs row named by the
//                  emote's head and misses the NPC's reply in npcTalk.
//   3  2026-12-08  an Auto-collect merge into the book (`... and merged it in your collections to create a <item> +N`)
//                  is a `collection` loot from the corpse with `created` (parse/world.rs `loot_merged`): an archive
//                  folded before carries a `combined` loot from "<corpse> and merged it in your collections" and no
//                  collectionLog row for the piece.
//   4  2026-12-15  each loot row's `place` (open, instance, raid) and `stay` (loot_place.rs): an archive folded before
//                  carries loot rows with neither, and the item hovers' "You looted it" line shows no Open world /
//                  Dungeon Crawl / Raid chip for that history.
//   5  2026-12-16  progression `raid*` (the weekly raid tasks' lines): a log archived in the middle of a week carries
//                  that week's Kunark raid tasks nowhere else, so "Raid tasks this week" would read low.
//   6  2026-12-17  auctionHouse `vendor` (auction_house_vendor.rs: the highest a merchant paid or offered for one, per
//                  item): an archive folded before carries none, and the Inventory tab's Vendor price would know only
//                  the live log's merchants.
//   7  2026-12-17  respawn clocks keyed by the mob key (respawn.rs: `*Deep` is `deep`): an archive folded before keys a
//                  starred mob's history and learned gaps `*deep`, so a watch on `Deep` would not find them.
//   8  2026-12-22  respawn learned gaps carry the death that ended each (`endsMs`), and a Dungeon Crawl's gaps and
//                  clocks are taken back at its completion (respawn_crawl.rs): an archive folded before carries crawl
//                  gaps in its zones' learned evidence, and a "Start over" would drop all its gaps of that mob.
//   9  2026-12-28  progression `selfWho*` (the level each of your own `/who` rows states): an archive folded before
//                  carries none, and My log would leave out play whose level only a /who tells.
//  10  2026-12-29  each finished Dungeon Crawl's `gains` (crawl_gains.rs: motes, loot, coin, experience, deaths): an archive
//                  folded before carries runs with none, and "Best for motes" would leave all of that history out.
//      2026-12-29  and in the same epoch: a pet sentence with no owner (`Sorry, Master... calming down.`) keeps the pet's damage, and a group
//                  mate's pet no longer takes the fights an older pet of its name had (combat/ingest.rs
//                  `pet_sentence`, rekey.rs): an archive folded before lacks that damage or credits it to the mate.
//  11  2026-12-30  your damage over time ticks while you are charmed or feared, which the log prints with no caster
//                  (combat/feardots.rs): an archive folded before lacks that damage.
//  12  2026-12-31  a trade-chat price for a stack is divided by the stack's stated size, or not counted (bazaar_stacks.rs), and
//                  `1,5k` is no 5k: an archive folded before counts a stack's price as the price of one.
//  13  2027-01-01  progression's coin is merged past 20,000 lines, not cut (progression_coin.rs): an archive folded
//                  before with more lines than that lacks its oldest coin, and its totals read low.
//  14  2027-01-01  each Drolvarg Scoundrel death in Veeshan's Peak is a Drolvarg Looters kill (kills_alias.rs): an archive
//                  folded before filed one only when all five drolvargs died, so its count reads low.

import type { Segment } from './segment'

export const ARCHIVE_REREAD_EPOCH = 14

/** The epoch an archive was folded at: 0 for one written before the epoch existed. */
export function segmentEpoch(s: Pick<Segment, 'producedBy'>): number {
  const e = s.producedBy.rereadEpoch
  return typeof e === 'number' && Number.isFinite(e) ? e : 0
}

/** Folded at an older epoch than `current`: read it again. */
export function needsReread(s: Pick<Segment, 'producedBy'>, current: number = ARCHIVE_REREAD_EPOCH): boolean {
  return segmentEpoch(s) < current
}

/** A once-per-epoch try (the extras, the learned respawn evidence) has run at `current` already. */
export function triedAt(epoch: number | undefined, current: number = ARCHIVE_REREAD_EPOCH): boolean {
  return typeof epoch === 'number' && epoch >= current
}
