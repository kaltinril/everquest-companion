# The 2026-12-15 patch: what is still open

From the official notes of [2026-12-15](https://www.everquestlegends.com/patch-notes/eql-update-notes-12-15-2026) and
[2026-12-16](https://www.everquestlegends.com/patch-notes/eql-update-notes-12-16-2026), the client files, and the first exports after the patch. The four
export readers and the `/alt list` reader needed no change. What the app had to change is built.

## Still open

- **Q4, Sacrifice, for the owner.** The necromancer's Sacrifice now costs one unspent ability point. The client's text is
  `You sacrificed one ability point. You now have N unspent ability points.` (15186); no log has shown it. The app ignores the line, so the unspent
  count and the 45 / 50 warning read one too high until the next point is earned. Read the line, or leave it?
- **Epic quest NPCs and Dungeon Crawls.** The hotfix of 2026-12-11 says "Epic Quest NPCs" no longer count toward a crawl in Mistmoore, The Hole and
  other zones, and names none. When one is named, add it to `NO_CRAWL_CREDIT` (`crawl_kills_rules.rs`) from 2026-12-11T18:00:00Z. The sign: a
  finished crawl's count is one above the learned need, with such a kill in its list.
- **An `/alt list` from an Enchanter** (Trickster's Misdirection) **and from a Wizard** (Unbound Destruction rank 4: its level and value).
- **When the wiki moves `Tricksters Misdirection`** to the spelling with an apostrophe, the key in `aaEffectTable.ts` (`AA_EFFECT_DEFS`) must move too.
- **Windows to capture:** a spell window with a range ("Decreases Intelligence by 0 to 40"), for the pasted page text; a weapon window, because the notes
  changed how damage is laid out (check DMG, Bane, Backstab and Ratio).
- **A rogue's log:** a landed backstab can now set off a venom. It should book as its own proc row, not into Backstab.

## Decided

- **Q1, Conjure Corpse** no longer drops and cannot be made. It is a removal with `ownersKeep`: never offered and never counted as missing, but a
  necromancer who has it still sees it, with the source "No longer obtainable".
- **Q2, the source of a spell** (bought, dropped, quest, granted) shows in the game's Actions window only. The spellbook export has no such column, so
  there is nothing to read. The reader takes the second column as the name and ignores any later one.
- **Q3, crawl credit:** Lhranc (City of Mist) and Black Dire (Mistmoore) do not count from 2026-12-10T21:00:00Z. A kill before that keeps the old rule.

## Facts

- `spells_us.txt` has 192 fields a row and a shift of 19 ([CLIENT_FILES.md](../../agent/CLIENT_FILES.md), "Known layouts").
- Four teleports have new names (`SPELL_RENAMES`, read both ways, because an export carries the new name while the wiki may carry the old one): Wind of
  the North is Circle of Skyfire Mountains, Wind of the South is Circle of the Emerald Jungle, Tishan's Relocation is Skyfire Mountains Portal, Markar's
  Relocation is Emerald Jungle Portal. The Combines teleports of the Dreadlands kept theirs.
- Nature's Recovery and Tunare's Renewal are "not currently available to players": both are removals. A patch that makes them available retires the entries.
- `Foreign Quarter Inhabitants` is now `Foreign Explorers`. The exports still print the old name; the alias stands in TypeScript and in the engine.
- The voidling of The Field of Bone is gone (`VOIDLINGS_REMOVED`): a sighting from before the patch is not shown, a later one is.
- Eradicate Disease and Eradicate Poison target you when cast on an enemy. Regrowth of the Grove, Spiritual Radiance and Spiritual Purity also restore endurance
  over time (SPA 189).
- Spell names join without apostrophes, but messages do not: `spellCorrectionsHealing.ts` pinned `You being to feel healed by the snail.`, the game's own
  misspelling. This patch fixed it for the snail, tortoise and sloth; the corrections follow since 2027-01-01 (fork issue #66).

## Wiki edits for the owner

Already right on the wiki: the Skyfire teleports, Sloth's Healing. Still old in the data of 2026-12-26, and again in that of 2027-01-01:

- Conjure Corpse, and the scroll on the mobs that list it: no longer drops, cannot be made.
- `Foreign Quarter Inhabitants` to `Foreign Explorers`: the faction page and the mob pages.
- Bone Granite Powder: no longer Temporary.
- Exile Undead: sold by the Cabilis necromancer vendors, who no longer sell Track Corpse.
- Trickster's Misdirection: the spelling, on the spell and the AA.
- Squire Fuzzmin: a member of the Emerald Warriors.

Not compared again: Nature's Recovery and Tunare's Renewal are not available; Sloth's Healing is sold by Shaman spell merchants (names once seen); the achievement
Conqueror of Timorous Deep is now Conqueror of Lake of Ill Omen, and West Cabilis Traveler is gone.
