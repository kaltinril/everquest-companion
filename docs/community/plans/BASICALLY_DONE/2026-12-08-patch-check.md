# The 2026-12-08 patch (Rulers of Kunark): what is left

Every line of the notes was checked against the code, and the client files, the exports and the `/alt list` were read after
the patch. What the app needed is built. The notes word for word: [2026-12-08-patch-notes.md](../2026-11-28-kunark/2026-12-08-patch-notes.md).
What waits on several pets, Artes and the token's crawls is in [the Kunark plan](../2026-11-28-kunark-readiness.md).

Nothing is behind a release-day flag any more (owner, 2026-12-08: "no more feature flag around today's date"). `KUNARK_LAUNCH` and the engine's
switches only date old log lines.

Where the results live now: aliases in [areas/engine-and-log.md](../../agent/areas/engine-and-log.md) ("A character is a server, not a name") and
[areas/log-archive.md](../../agent/areas/log-archive.md); stats at every tier and the Amplification in [MEASURED.md](../../agent/MEASURED.md), "Items and
upgrades"; the Auction House lines there too; client file layouts in [CLIENT_FILES.md](../../agent/CLIENT_FILES.md).

## Seen in the log or the exports since the patch

- `You have completed the collection page <page title>.` prints the page's title. Epic pages have an achievement under another name (`Collections: Bard
  Epic`), and their log line has not been seen. The chapter and book lines come from the client's text only.
- `Added 77 items to your collections.`: a count with no names, so it is not read (owner).
- Auto-collect: `You looted a <item> from <mob>'s corpse and stored it in your collections`, also `from Reward Chest`, with no full stop. The piece never
  passes through the bags.
- Taking a piece out of the collection window prints nothing (owner), and the inventory export has no Collections location: a collected piece
  vanishes from it.
- The rows of the exports kept their format. A `Rulers of Kunark` family of 96 achievements is new.
- `/alt list` on a maxed row prints its top rank and the new one; two blocks further apart than one rank take the block whose text was read.
- `Void Fragment of the Beyond` is what crosses to +11 (the owner's own item window; the client's text says so since 2026-12-10).

From the 2026-12-10 patch, nothing of which the app reads: City of Mist needs no keys and Karnor's door is unlocked (the wiki's quest pages may
still say otherwise), and the Cabilis factions react less to Kerrans (`Resources/Faction/FactionAssociations.txt`, -1000 to -50).

## Still to look for

| What | Why |
| --- | --- |
| A blocked-spell line with ranks | A roman numeral folds; another shape, such as `(Rank 5)`, needs `parseSpellRank` taught it. |
| A hand-in to a charmed NPC | Does the give line name the NPC as usual, and does the pet gear reader leave it alone? |
| Killing an NPC's pet whose master has a faction | The notes say such pets give no faction "in certain cases". If no line prints, pairs learned before the patch describe the old game. |
| A task line that names an item | No link markup may reach the log text. |
| An item window with a mote in the merge slot | It previews the next tier's name and numbers, so a capture could save the wrong ones. Find how the preview is marked. |
| A reusable ornament in a loot line and in the export | "(Reusable Ornamentation)" may be part of the name. |
| `/outputfile achievements` after a race completion | It may give the races done, for the reincarnation panel. |
| Expedition and task lines on an alias switch | A switch drops the character from both, so a crawl shown as "inside" should end. |
| Regrowth and Cantata of Replenishment | Each now shares the endurance slot of its base spell in `spells_us.txt`; the Spell sets tab should not pair them with it. |

## Owner questions

- **Q1, aliases:** one character, linked by server with no prompt (owner: "all characters on the same server should share the same items etc, and we
  just need to stitch the logs togther").
- **Q2, the launch hour:** the start of the downtime, 2026-12-08T14:00:00Z (owner: "so at the start time of the outage forward we assume kunark
  settings").
- **Q3, item stats one point low.** The notes said the window had shown upgraded stats one point low. The fix was not rounding: a whole tier still floors, and
  between tiers a stat over ten and weapon DMG follow the merge curve, `floor(base + base x log2(P) / 10)`. The windows that prove it are quoted in
  `itemUpgrade.ts` and MEASURED.md.
  - **Still open: Backstab between tiers.** A window settles it where the straight line and the curve differ: Backstab 15 at +5 and 9/32 (18 or 19), or
    Thornstinger (12) at +6 and 40/64 (15 or 16). `otherReading` names the doubt until then.
  - The window also prints a second, bracketed ratio with bane damage, `Ratio: 0.48 (0.52)`. The app reads the first and has no place for the second.
- **Q4, crawl counts:** only the Plane of Hate is learned again since launch; the others keep their counts until a run shows another. A zone whose count moves
  joins `CRAWLS_RECOUNTED_AT_KUNARK`.
- **Q5, the page compare:** a one-point gap is forgiven only where the other reading would give the page's own number.
- **Q6, spells an upgrade makes usable now:** a list of their own. There is no honest score to rank them against ordinary upgrades.
- **C1, a page done:** "count the achievements when they don't have the items". A page is complete when its achievement is. A done mark for a whole book is
  not built.

## Known limits of the alias work

- A second read that keeps failing on a several-name log is tried again at each launch; nothing remembers that it failed.
- The saved "All characters" file of the Gaps tab keeps only the live log's head, so after a Put back into another name's log an archive could show twice there.
