# The 2026-12-24 rewrite of the epic quest pages (done)

Status: done 2026-12-25, but for one open point (Monk, below). 0.1.85 shipped the 16 epic pages as they read on 2026-12-23,
because about 70 tests pinned the old graphs. The new pages, their reviews and their talk verdicts are in the data now.

- The pages, by id: 15164 15165 15166 15167 15168 15171 15194 15195 15200 15202 15208 15214 15741 56658 56876 73708.
- Every LOST line of `quest-review.sh loss` was judged against the new page text. What still prints is renamed, or no longer on
  the page (Druid: Venril Sathir's remains and Dolgin Codslayer; Wizard: Cazic's Skin, Mistletoe Powder and Kandin's Bag).
- The overrides say `by: "owner"` only because the format has no other hand-written value; the owner has not read them.
- Put right on 2026-12-25: Wizard (the reading of 2026-12-24 again, it held more), Druid (how a corrupted creature is made to
  appear, the Frayed Braided Grass Amulet), Magician (a step that gave the shovel and the broom for nothing is gone), Enchanter
  (the four creatures that must be charmed or friendly), Cleric (which seeker works, what Natasha refuses until when),
  Berserker, Beastlord and Necromancer (notes), Ranger (no Bat Wing hand-in), Shaman (one text made shorter).
- Most of the overrides say which step spawns an NPC ("to spawn X"), so the graph puts the hand-in before the fight. The page
  writes "X appears" in a sentence of its own, "turns into" or "takes its place".
- The new pages write "X appears" where the old ones wrote "to spawn X"; `src/shared/quests/questSpawn.ts` reads both.

## Open: the Monk's long way to the robe

The page no longer writes out the long way to the Robe of the Lost Circle. It only names the Monks of The Whistling Fist quest.
So with only the epic planned, The Idol, Purple Headband, Red Sash of Order and Code of Zan Fi are not protected from selling.
The Monk override names that quest as the other way and as a quest to do first, and that does not bring the protection back
(measured 2026-12-25 with `questPlanSellNeeds`, with every way drawn and without). The robe itself is protected. The owner should
say whether that is fine.
