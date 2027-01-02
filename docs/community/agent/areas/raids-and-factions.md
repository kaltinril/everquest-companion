# Raids, factions, achievements, Sky and Collections

Read this before changing Raid Targets, the Factions tab, Achievements, race and class unlocks, or Collections. Sky's item
counts are in [held-counts.md](held-counts.md).

Asks: [raid-targets.md](../../requirements/raid-targets.md), [faction-tab.md](../../requirements/faction-tab.md),
[slayer-tab.md](../../requirements/slayer-tab.md), [unlocks-tab.md](../../requirements/unlocks-tab.md),
[collections.md](../../requirements/collections.md).

## Raid Targets: what is on the board

- A target's `category` in `scripts/scrape-bosses.ts` is its section, and sections are zones, as the wiki groups its raids.
- `RaidTarget.mini`, written by that script, is the only thing that says a boss is a mini. Never a name list in the renderer.
- A mini needs a source that calls it one: a zone page's raid section, the wiki's raid page or the game's achievements list.
  For Kunark the source is the owner's word ("basically any named could be the minis"): every named mob his log slays inside
  the raid instance. Named means a proper name, or a rare on its `/con`; not a player, a pet or trash.
- A name the game's own raid list counts is never a mini, whatever the wiki says: Dread, Terror, Fright and a dracoliche are
  bosses. `tests/raidMinis.test.mts` pins the list.
- The board is for raids. Mobs of a dungeon instance with no raid boss (`Chardok 1 (Awakened)`) are not on it.
- Minis are hidden by default (owner: "mini's should be off and toggle should be "show mini bosses""). Every count then leaves
  them out. A search still finds one, but a target the player hid stays gone: the switch is a default view, the hide is the
  player's word. A mini that drops something the player needs is always named, marked "(mini boss)".
- The game moves bosses between zones in its achievements (Faydedar went to Lake of Ill Omen on 2026-12-14). Match by name,
  never by the achievement's zone.

## Raid Targets: how a kill is known

- All three ways go through `file_kill` in the engine: a slain line; a parting shout (`kills_leaving.rs`, Venril Sathir); a
  death that also counts for a target the log never names (`kills_alias.rs`, Drolvarg Looters). A new odd target is a row in one
  of those tables, never a new mechanism, and its roster entry carries `onlyInZone`.
- Drolvarg Scoundrel dying in Veeshan's Peak is one Drolvarg Looters kill, with its own tier and credit (owner, 2027-01-01). The
  Mender, Brute and Shocktrooper prove nothing: they are also Commander Grimsnarl's adds on every run (MEASURED.md, "Veeshan's
  Peak Drolvarg Looters"). The roster's `slainAs` names the Scoundrel, so the board shows that page's level and drops.
- A change to these tables reaches old kills in the live log by itself (a changed engine reads it whole); archives need a raise of
  `ARCHIVE_REREAD_EPOCH`. Do not raise `KILLS_SHAPE_VERSION` for it: an archive of another shape gives no kills until it is read again.
- "You have completed achievement: Conqueror of ..." cannot file a weekly kill. It prints once per character ever and does not
  say which target fell.
- The achievements export is a second witness on Overall only (owner: "sure, but it won't show what level so maybe not worth it
  without a D?"). Such a kill reads "D?", with no date and no count. Only `C` lines are evidence. This Week, celebrations and
  the kill detector never read it.
- To check on a real log: run `parity <copy> --part kills` (MEASURED.md, "Analysis methods"), and fold `mobs` through `bossStatus.allStatuses`.
- Raid zones are a named set, `RAID_ZONES` (Fear, Hate, Sky). Add one only on the owner's word. "The category equals the zone" once made
  whole Kunark dungeons raid zones. Chardok and Karnor's Castle stay out: owner, raid lockouts cover "usually a main boss, and puts a
  few other mobs in with it", so zone trash is not locked.
- `onlyInZone` counts a kill only in the target's own zone (Venril Sathir also walks Karnor's Castle as an epic mob). A kill with no zone
  counts for nothing there. The count by difficulty is not split by zone.
- A kill whose difficulty the log never stated reads `D?`.

## Raid Targets: the board on screen

- Tile and List share one size setting of four, compact to large. Comfortable tile is the default.
- Resting on a boss shows it in the fixed panel on the right after 120 ms; a move restarts the wait, so crossing rows on the way
  to the panel does not change it. The pin keeps a boss.
- The board takes the frame's width, never the roster's, so a long name cannot push the panel out of the window.
- List columns with the widths in `LIST_COLUMN`: at 1280 px with the rail open 2 / 1 / 1 / 1 (compact to large), rail
  collapsed 3 / 2 / 1 / 1, at 1920 px 4 / 3 / 2 / 2. Compact and Medium widen for a long name, which can cost a column.
- A row or tile has no `title`: the native tooltip covered the panel. The boss name is in `data-boss`.
- No two marks share a shape or a colour (owner: "these icons are too similar"): the quest is a clipboard, the note a pencil.
- The board reads classes, wish list, voidlings and drops once and hands them down (`useBossFacts.ts`, `bossReadings.ts`), and
  each entry is a `memo`. Put a new fact in the reading, never a hook in a row, and pass only primitives or stable functions.
  Before this, any kill or key press redrew all entries. `tests/raidBoardRows.test.mts` holds it.
- No quest is named for an item the board does not show.
- A target without its own voidling takes the one of a target in the same zone (`raidVoidlingFor`).
- Notes are one per boss for the whole install and are never in a share bundle: they are the player's writing, not a setting.

## Factions

- A standing is the `/outputfile faction` dump plus the log's receipts since the dump was written. A line saying a faction
  "could not possibly get any better" or worse fixes the value at the cap.
- Never call `window.eq.factionsEvidence` from a component: one store asks for the whole window. Read `useFactionData`, or
  `factionRowsNow` to read without asking. A reader that opens after the last one left always asks again.
- **Read a faction's quests with `factionWorkFor`**, never by a key of your own: the wiki spells 15 of the export's factions another way
  (King Ak'Anon, Opal Dark Briar), and the index folds past spelling. `factionNameKey` stays the key of the saved Ignore marks: do not
  widen it. To ask whether a name is the open row's faction, use `sameFaction`; to key a map by faction, use `factionSquash`
  (`quests/questFactionNames.ts`: spelling and the alias table). Wiki Gaps and the Tradeskills Faction goal each had a weaker key of their own.
- Main reads no log for this; it asks the engine's `factionLog` module.
- Wiki quest pages quote receipts unevenly, so quests of a faction's home zone with no stated receipt are listed apart. The
  class filter keeps a quest when the page's class words are unclear.
- Ignore marks are per character and server (owner). Every reader uses `useDontCareFactions`. The old machine-wide key
  `eq.factionsDontCare` is frozen: read once by a migration, never written, never deleted, never a fallback.
- A cost means a loss on a faction the player cares about: in the dump, not ignored, above -2000. There is one test for it,
  `careReader` (`shared/factionKills.ts`).
- A new way to raise a faction (shop items, say) is one entry in `RAISE_WAYS` and one section in the panel, never a second
  switch (owner: "if we end up with a 3rd way to raise factions in the future").
- There is one reading of kills that raise a faction (`shared/quests/questFactionRaise.ts`) and one ranking of raises
  (`factionRepeatRank.ts`); the Quests tab reads both. Never make another. A mob's family is its page's race; without one it is
  a family of its own, never a guess from its name.
- Raises rank by effort, not by payout (owner: "it's easier than camping minos"). The estimate's parts are in
  `factionRepeatEffort.ts`. The say-line cost rests on a player's report of maxing Gnome in about 45 minutes with 400 clockwork
  turn-ins; the drop cost on the player's own log, such as 22 Minotaur Horns in 281 minotaur slaver kills. An item we cannot
  price gets no estimate.
- A quest page marks a repeatable turn-in only when the page's hand-in step gives item, count, NPC and the receipt right
  below. A mark over mixed receipts stays mixed. Trap: a number in a hand-in line can be a position ("+780, -5440").
  The signals are read in `scripts/sources/questRepeat.ts`. No quest is marked by a hand-written list.
- Not marked, because the page's words are too loose: Coldain Ring Quests, Shaman Epic Quest, Langseax Quest, The Velium Focus, Note for
  Janam, Pickled Frogloks. The four Bone Chips quests (Field of Bone, Felwithe, Grobb, Qeynos) state the repeat only on their hub page, which a
  delta that reads one page at a time cannot carry.
- A raise's row has no seller and no price: the owner wants no more text on that screen.
- The planner page shows the real quest and mob pages. A context a quest page needs goes in `quests/questContexts.tsx`, not in
  `QuestsView`. The kill plan has no time estimate, because the renderer has no respawn per mob.
- Every faction change is drawn by `FactionReceipt.tsx`: red and green only, no "+N more" (owner: "stick to red/green").
- Trap: in a list of `nowrap` spans, keep the ", " outside the spans. Inside, the line has no place to break, and it widened the
  table to 1,780 px in a 1,092 px pane.
- Trap: the kill tables fit a 900 px window only just. After a column change measure `scrollWidth` of `factions-scroll` with
  every family open.
- "Moved recently" reads the live log and the archives' ledgers. A ledger keeps a run of one capped line as one entry, so a capped run
  is one hit there.
- A faction line in the dump's own second counts only after the game's `Outputfile Complete` line of that second. Without that line the
  second is left out: too few, never twice. Do not loosen the comparison. Not measured: whether `/outputfile faction` prints the line.

## Achievements and unlocks

- The Achievements tab's view id is still `slayer`. Its book is read when asked for and never stored. Mob races and factions
  come from the wiki's fields (`gen-mob-races.mts`, `gen-mob-factions.mts`).
- A mob's kind is its page's race. The game reuses models and counts the model (clockworks on spider pages), so a name must not
  beat a race in general.
- The one exception for dragons is a rule, not a list of bosses (owner: "I would hate to hard code it to the 2 raid bosses"):
  `yieldsTo` lets drakes, wurms and wyverns be read by name when the page says Dragon. A race of such a term must belong to that
  term alone, and each term it yields to must have `names` (`tests/slayerYield.test.mts`). `drakeling` and `wyrm` are left out
  on purpose. Refused: the raid roster as the list (every expansion dragon by hand), a level floor (no basis in the game), and learning
  from exports (the game counts at most 10 dragon kills a day, so real ones would read as not counting).
- A bracket in a race is never stripped by rule; `slayerKinds.ts` claims each such value or leaves it. Xygoz (`Dragon (Dead)`) is left
  on purpose: he is dead in EQL, and Where to go must not list him.
- Pages whose race looks like a slip and nobody checked in game: A werebat (Kobold), A minor scarab (Giant Spider), A glyphed ghoul (Dark
  Elf), Skeleton private (Zombie), Monstrous zombie and Ghoul boss (Skeleton).
- The unlocks provider wraps the app at its root, so it is there on every tab.
- Open: tracked achievements are per machine, not per character.
- Level text on a page (`slayerPlan.ts LEVEL_RE`): a hyphen, dash, tilde, slash or "to" joins two levels. A comma or a bracket does not,
  and `~53` or `28~` is one level.
- The "est." chip shows exactly when `estimateNote` has something to say.
- "N shown" counts rows (Keys sit in two groups) beside a count of distinct ones, on purpose. An unlock's "done" is the server's flag,
  even when today's standing is lower.

## Collections

- The catalogue is read from the install's `Resources/Collection*.txt` at run time. Open: whether to ship a copy instead (owner:
  "we'll find out when it goes live"); only `ipc/collections.ts` would change.
- Slots come from the data, never from a list of every EQ slot (owner, after a mockup drew Charm and Ammo, which no collection
  item uses).
- Join by the game's item id: the export's ID column is the collection file's id, and a `+N` item keeps its base id. Use the
  name only when the row has no id. A socketed row is not a copy.
- Only the character in play is shown: one character per server, and no item moves between servers.
- "... and stored it in your collections" is a real drop but never bag loot. The piece counts as in the collection at once.
  Owned pieces are read through `useCollectedItems`, never from loot rows.
- The reward of a chapter is not in the game's files; the reward box names the achievement and says so.
