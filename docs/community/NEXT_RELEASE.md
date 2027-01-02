# Lines for the next release

What players should read about work merged after 0.1.93. The release skill (step 1.4) uses these lines, then empties the list.
Rewrite them for players then. Keep the thanks.

- Spells > **Spell sets** is one screen now, in place of Suggested, Saved Set Workbench and Spell Lines. Start from a suggested or a saved set on the left, change it in the middle, and pick spells from the list on the right. Drag a spell to another gem, or between two gems to move it there; Alt and the arrow keys do the same. Your saved choices carry over (thanks to LeBigNasty, #64).
- Spell sets: a spell you put in a suggested set counts for that set only. "Always suggest it" makes it a standing pick, as Swap did. A saved set can be compared with the suggested ones too, one change at a time (thanks to LeBigNasty, #64).
- Spell sets: choose whose spells the list shows: your classes, up to three classes kept with that saved set, or every class with its levels (thanks to typical-usual-chaos, #44).
- Spell sets: classes you pick yourself now last only while your loadout stays the same. When you swap classes, the page goes back to the classes the app detects. A pick also no longer shows up on your other characters (thanks to LeBigNasty, #64).
- Spells: all 20 rogue poisons are in the Spellbook and the spell lines on Spell sets (11 were missing). They go on your weapon, so no suggested set gives one a spell gem any more. Permanent lists the ones to have on under its gems: one utility poison, and one of each venom (thanks to LeBigNasty, #64).
- Spell sets: a buff with a weapon proc says what the proc does, like "Weapon proc (lifetap)" for Scream of Death. Combat's "left out" list says such a buff is in the Permanent set (thanks to LeBigNasty, #64).
- Spell sets, with "Mote up higher spells" on: a higher spell is suggested only when it beats the one you can cast now at the same rank. Talisman of the Raptor no longer asks for motes when Mortal Deftness gives the same DEX. What is skipped is under "left out" with why, in Heals and Combat too.
- Achievements: "Where to go" lists two mobs it was missing: Jetsam in Dagnor's Cauldron for the rat achievements, and the spectral knight in Karnor's Castle for the ghost ones.
- Spells > Spell sets, in the list on the left: **Clear all sets…** (beta) removes every saved spell set of the characters you tick, or of all of them. It asks twice, and the second time you type the character's name, or a short phrase for more than one. EverQuest must be closed. The app keeps a copy of each file first: Copies, then Restore this copy, puts it back. Thanks to LeBigNasty (#64).
- Wiki Gaps: a faction the mob's page already lists under another name (Residents of Karanas for Karana Residents, Temple Of Sol Ro for Temple of Solusek Ro) is no longer shown as missing.
- Tradeskills, Faction goal: a faction the quest pages spell two ways is one entry with your standing on it, not two with one missing.
- Cleanup: "Rare, only ..." is no longer said of a common mob written with capitals (a Sarnak legionnaire, a rabid wolf).
- Inventory: a scroll whose quote mark the wiki leaves out (Spell: Nature Walker`s Behest) is known as a spell scroll.
- Quests: a hand-in in your log now ticks its step when the page writes the NPC with another quote mark or a place in brackets (Draxiz N'Ryt, Astral Projection (Overthere)).
- Best in slot: a raise of a skill it does not read (Fishing, Baking) no longer works the whole sheet out again in the background, a pause of about a third of a second each time.
- Alerts: patterns such as `{C}`, `[^]` or `[\w-.]` looked fine in the editor and never fired. They work now. An alert saved with a pattern that can never fire says so on its row.
- A resist file damaged by a crash or a full disk no longer costs your other characters' learned resists at the next start.
- Respawn timers: a wiki time written for one zone is no longer used for the same-named mob elsewhere (a skeleton in Befallen ran on Najena's 10 minutes).
- Bazaar prices from chat: "500p per stack of 20" counts as 25 each, "500p a stack" is listed but no longer counted as the price of one, and "1,5k" is no longer read as 5k. Archived logs are read again once for this.
- Coin: totals and platinum per hour no longer read low on a long log. After 20,000 coin lines the app forgot the oldest ones, so the XP overlay on All and the Leveling Guide's Gold showed too little. The log and your archived logs are read again once for this.
- Preferences > Log archive: choose the log size that is archived automatically, from 10 to 500 MB. It stays at 100 MB unless you change it. Smaller can help if EverQuest freezes with a large log. Changing it archives nothing right away: a log already past the new size goes at the app's next start or daily check (thanks to nbsmith, #68).
- Dungeon Crawl overlay: motes and fragments show while the run goes, not only at the end, and say which kinds they are, like "3 motes: 2 Lesser, 1 Major" (thanks to eekwon, #67).
- Mob resists now learn while you play. The /con card, the mob page and the mob card on Maps count a resist or a landed spell within a few seconds, also when the card is already open. Until now they only knew what the app had read when it started.
- Items you keep on the Activated key ring (masks, illusions, mounts, Petamorph Wands) count as owned now: Gear, Best in slot, Quests and held counts read them as not owned before.
- Achievements: more named mobs open their mob page and count for "Zone I'm in": Venril's Left Hand, the Hand of Veeshan, a kobold noble, the ghoul arch magus and about fifteen others the wiki writes another way.
- Runnyeye: the app knows the zone by the name the game gives it now, The Liberated Citadel of Runnyeye. Its map and "this zone" lists work there. The Qeynos Aqueduct System achievements find their map too.
- Spells: Wind of Tashanian has the game's name, so a copy in your spellbook no longer reads as missing. Everlasting Breath and Levitation are listed for Shaman and Enchanter at 51.
- The Tenderizer, a mace from Najena, is known as an item.
- Switching character: a change you make in the moment the app is switching (a wish, a held count, a turn-in, a quest tick, a gear set, a class or group correction, a loadout) is no longer saved to the other character. The app says it was not saved, so you can make it again.
- Alerts > My sounds: when the list of your sounds cannot be read for a moment, it says so instead of looking empty, and adding a sound no longer loses the earlier ones.
- Your own sounds and the loot report settings are no longer lost when their file is busy or damaged at the wrong moment. A damaged file is kept aside.
- Wiki Gaps: Copy and Publish on a mob's page fill an empty field that shares a line with another. They also no longer take the level, class or hit points of a pet's box on the page for the mob's own.
- Wiki Gaps: Copy on a spell no longer makes the app pause while it reads the game's spell files, and copying the same spell again is instant.
- Maps > Cartographer: Other mobs, Unnamed mobs and Item ports stand with the other switches, no longer behind "More choices". Other mobs starts on, so a map could be full of mob names while the mobs looked turned off.
- XP overlay: Both | Hourly | Total now changes every row, not only motes and coin. Total shows the levels and ability points you gained with no per-hour number left, Hourly shows only rates, and Both shows the two side by side (thanks to LeBigNasty, #63).
- Raid Targets: Drolvarg Looters (Veeshan's Peak) counts every time Drolvarg Scoundrel dies there, the only one of the five you have to kill. Kills it missed before appear: the log and your archived logs are read again once. The Looters now show the Scoundrel's level and drops.
