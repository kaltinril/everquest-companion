# Review queue: what the December reviews left open

Four reviews of 2026-12-12 and 13 (DPS accuracy, resist labels, EQLogParser, the Best in slot layout) and the owner questions of the releases up to 0.1.78.
What was answered or built is gone from this page. Each item says what was found and what answer is needed.

**Owner ruling, 2026-12-13:** EQLogParser is written for live EverQuest: "we can't rely on it 1000000%". Only a fault proven from the owner's own logs or game windows gets
fixed. Everything else here waits until the owner picks it.

## 1. The DPS meter against EQLogParser's time rules

Damage is counted right: an independent parser matched the meter on 47,021 of the owner's damage lines (248 fights). What differs is the time it is divided by.

- **A, decided.** "You + pet" added two rates on two clocks (Gorenaire: 457 shown, 303 at most). The owner chose a switch on every meter, Fight, Active or Both. Fight is the
  default and a true sum; Active keeps the own-clock numbers. Rules: [areas/combat.md](../agent/areas/combat.md).
- **B, open.** Gaps over 6 seconds with no action of yours still count as fight time (Ireblind Imp 6.6% low, some fights 24 to 45%). It is a definition, not an error.
- **C, open.** EQLogParser adds a second to each fight (+17% on a 6 second fight, about 3% usually). Last minus first is as good a convention.
- **D, not confirmed fixed.** A miss on the next mob of the same name counted in the last fight's clock (one fight 12.5% low). A stranger's pet was missing from Everyone (1.3% short, once).

To check a change: `scripts/community/dps-check.mts`.

## 2. Resist labels

There is no threshold of failed casts: a Bayesian fit runs from the first cast. It felt slow because casts were dropped, and the word flickered around one 60% line (Cleric of
Innoruuk: 8 changes in 14 casts).

| | Change | Owner |
|---|---|---|
| A | Count resists before a spell has landed anywhere; say "level unknown" instead of nothing | yes, built |
| B | Show the count, "5 of 6 resisted", and "likely" under 8 casts | yes, built |
| C | "Confirmed" once the whole 95% interval is in the band (no false one up to 8 casts) | no |
| D | Become resistant under 50% landing, stop only over 70% | yes, built |
| E | Call a mob that only takes less damage "reduced damage", with its own count | no |

The rules are in [areas/spells.md](../agent/areas/spells.md), "Resist words". Measured by replaying the owner's log, for the next change to compare with:

| | Before | After |
|---|---|---|
| Lord of Loathing, levels from `/con` only: first label | cast 25 | cast 6 |
| Cleric of Innoruuk, magic: changes in the first 14 casts | 5 | 0 |
| Changes over the first 30 casts, 93 mobs | 46 | 25 |
| Found at cast 1, 2, 5, 8, 20 (of 11 resistant) | 6, 6, 7, 7, 9 | 6, 6, 7, 7, 8 |
| False at cast 1, 2, 5, 8, 20 (of 53 not resistant) | 3, 5, 6, 4, 2 | 3, 5, 7, 6, 3 |
| Median first label, 63 mobs | 12 casts | 5 casts |

Two ideas measured and not built. A tighter prior (sigma 40) cuts false labels to about 2% but labels later. No memory while a label is "likely" gives fewer false ones (4, 3, 2 at casts 2, 8, 12)
and more changes (32), and the Cleric settles as `normal`.

## 3. Features of EQLogParser the app has not got

In order of value to a Legends player:

1. A healing meter for the group: every healer on anyone, by healer or by healed.
2. Tanking and a death log for every member.
3. Setting a wrong pet owner, or player or NPC, right by hand, with a "why" column.
4. Picking several fights to add up or compare.
5. Timers started by alerts, with a bar overlay.
6. Searching the raw log with filters, a time range, archives and the lines around a hit.
7. Cast counts and a cast timeline per player.
8. More meter columns: rate over the last 6 seconds, busy seconds.
9. A list of hits per player and a histogram of their size.
10. Mob statistics: estimated HP, average and largest melee hit (already worked out for the wiki).
11. Options for the text a fight is copied as.
12. Importing GINA triggers.

## 4. The width of Best in slot cards

Answered 2026-12-28: one fixed least width, 360 px, so the columns follow the window only (bis-sheet.md, the row of that day).

## 5. Questions for the owner

Not asked again since the middle of December. Look in [requirements](../requirements/) for a later answer first.

- The gear hover: show Best in slot's warning about a weapon skill not trained? Keep the two-hander's damage bonus in the "Both hands" row, and give the Plan, Exaltations and Void
  motes hovers that row?
- The Gear table at 1280 px: its stat columns sit behind a sideways scroll. Hide Own and Level by default, or use tighter columns? And Zone, Level and Mob in the Columns picker too?
- Hide junk also hides items with the bare "Quest" tag (Fine Steel, Rusty). Is that right? Should "Named only" drop names like "Ancient Guardian"?
- Resists sit at S on the owner's Best in slot board. Keep, or one grade down?
- Old Classic "replaced" notes (Dragoon Dirk, Ornate Dagger): hide those too?
- Mob pictures: the wiki has about 8,200, the app ships the raid bosses only. Bundle them?
- Items that share a name (Illegible Scroll) in wiki reports: skip them, or send them without a page title?
- An item window with no "Dmg Bon" on the wiki page: show the number the app works out?
- The wiki turned `ALL except X` into written lists without Beastlord and Berserker on 677 items. If those classes can wear them in game, the wiki is wrong; the app follows the wiki.
- Rogue Epic Quest, Eldreth: does the hand-in need Dubious or Indifferent standing?
- The door to Chardok's royal raid: its /loc is still wanted. (The wall into Veeshan's Peak is on the game's own map at /loc 2729, 2977.)

## 6. Open work

- Unbound abilities, rank 4: Cascade and Wrath (40%) come from the wiki and Alacrity (12%, granted for 0 points) from
  `shared/aaOfficial.ts` since 2026-12-25. Still `?`, because no list has printed them: rank 4 of Boon, Strikethrough, Lethality,
  Versatility and Destruction, and rank 3 of Companion. The lists of 2026-12-27 and 12-28 (WAR/MNK/SHM, and WAR/WIZ at level 49) print none of them; Destruction needs a Wizard loadout
  of level 50 or more. The General and Archetype AAs of
  the same words (Strikethrough, Healing Boon) are other AAs; what the owner's logs prove of them was filled on 2026-12-28.
- **Quest data:** a kept override's prerequisites never follow a quest page's redirect (`questPack.ts settleOverridden`). `questSpawn.ts` reads "not required to spawn Stanos" as a spawn. No shipped
  data was wrong.
- **`release-tag.sh` watches the wrong run when a tag is moved:** it takes the newest run by the tag's name. It should pick by the tagged commit (`headSha`).
- 1,388 Kunark raid reports went to the wiki marked `normal` (2026-12-10 to 15, one server): Veeshan's Peak 404, Karnor's Castle 304,
  Sebilis 239, Chardok 238, Skyfire 150, Lake of Ill Omen 53. Only the wiki can put them right.
- One pet for each summon spell on the damage meter needs its own tracking of summons. Put off.
- Asked by the owner for every release: "we want to be scripting as much as possible in these processes to make them faster and use less tokens in the future".
- Wiki pages for the owner: Deadeye Shortbow states no slot (`Slot: RANGE`; the app works it out); Golem Plating's worn effect needs a spell page before its AC counts.
