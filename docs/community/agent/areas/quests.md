# Quests

Read this before changing the Quests tab, its graph and plan, the Quests overlay, or the warnings about selling and
keeping quest items.

- What was asked: [requirements/quests.md](../../requirements/quests.md). The plan and its decisions (D1 to D32):
  [plans/2026-12-01-quests.md](../../plans/2026-12-01-quests.md).
- The data files and the rules that build them: [quest-data.md](quest-data.md). The AI review:
  [QUEST_REVIEW.md](../QUEST_REVIEW.md). How many of an item the player holds: [held-counts.md](held-counts.md).
- Pure logic is in `src/shared/quests/` (each file's header states its rule), the screens in
  `src/renderer/src/features/quests/`. Filter and sort logic stays in `shared/quests/` (lint rule
  `eqc/no-domain-munging`).
- Plane of Sky is a separate tab. `tests/questSearch.test.mts` and `tests/questFacets.test.mts` belong to it; the Quests
  tab's tests are `tests/quests*.test.mts`.

## What counts as done

- Never tell a player a quest or step is done when it is not. Holding a reward proves a quest only when the reward is
  No Drop and that quest is its only source (`rewardProvesQuest`). A held intermediate item covers the steps under it; it
  does not prove them.
- Coin and travel cannot be seen in the log. They are hand ticks, and the panel says so.
- A hand tick belongs to a quest: `<page>|<node key>`. A node is ticked when any quest it serves ticked it. A stored
  `false` is a log-made mark the player took back: it wins over every automatic verdict.
- Stored progress is keyed by the wiki page id (`questProgressKeys.ts`), so a renamed page keeps a player's plan, ticks
  and start-over time. Above `questProgressSeam.ts` everything works in page titles.
- "Start over" stores a time per quest. Older hand-ins, kills, reads and talks stop counting for it and its ticks clear.
  Repeatable quests depend on it. Adding a finished quest to the plan again does not start it over (owner: "they can click
  that button to restart it manually").
- After a Start over, holding an item proves nothing until the log shows a copy received since (owner: "just only complete
  it when it sees the next message or the user clicks it"; `heldSinceStart`). Before any Start over, any receipt in the
  whole log history counts.
- A Trial of Cabilis ends on a receipt of its last reward, never on holding it (owner: "Someone could do a quest twice to
  get a 2nd item for a pet").

### Kills

- One kill does a kill step; its `need` is a sum over parents and is no kill count. Evidence, in order: a kill the
  progression module credits to the player or their pet, then loot from that NPC's corpse. A Reward Chest is no corpse.
- A kill for an item needs the item (owner: "you can't use an item you auto sold or auto destroyed"). The log's kill line
  alone leaves the step open and says what is missing (`questKillWants`).
- A kill whose only purpose is loot is done when the loot is held (owner: "if the point of a kill is for a loot, and they
  already have the loot, mark it complete ... Exception would be if it required a kill to trigger something").
- A kill that spawns something counts from loot only when every drop after it comes from an NPC it spawns. A kill with no
  drop after it needs the log or a tick.

### Reads and talks

- Right-clicking an item prints its text as a plain line with no prefix and no speaker, so only a text we already know can
  say a line is a read. The whole line must equal it: three Burning Souls share their first 54 characters.
- A talk ticks from the NPC's `says` line within 3 s of the player's own say (`questTalk.ts`). Where the page quotes the
  reply, the quote decides: a keyword answered by anything else was a refusal in every measured case. The quote must match
  90% of its words; at 80% the broom quote matched the shovel line.
- A talk ticked this way never settles the steps under it: an NPC answers its keywords whatever came before.
- A step that only says to hail or talk to someone ticks from the player's hails, for each NPC it names. A line that says
  ask, tell, about or answer wants words the page does not give, so it stays a hand tick.
- Known limits: any answered hail of that NPC ticks a hail step, on the quest or not. Another player's talk with the same
  NPC inside your 3 s is taken for yours (none seen).
- Measured facts: MEASURED.md, "An item's right-click text in the log" and "NPC replies to the player's say".

### Hand-ins

- One logged hand-in belongs to one step (`questHandShare.ts`): steps of one quest giving one item to the same NPC share
  the logged copies in page order.
- Names match past a leading a / an / the for hand-ins only: the page's `A Broom` is the game's `Broom +4`. Held counts keep
  the full name, because `A Ruby` and `Ruby` are different items.
- The NPC matches by `questTalkNpcKey`, as a talk does: any quote mark, and a page's `(God)` or `(Overthere)` left off. A kill step keeps the
  bracket and so needs a tick: the log prints one name for both shadowknights, and a kill of the other must not tick it.
- A quest reward prints no loot line. A sub-quest is therefore done by its last hand-in, its own tick, or by holding its
  item.
- The game prints a hand-in's faction lines before "You complete the trade with X.", in the same second. The engine ties
  them (`turnins.rs`), and a change the page places at no step is pinned to the step that made it, for that player only
  (`questLogHits.ts`). Trap: a node's `factions` is the quest data's own array. Replace it, never push to it.

### Faction gates

- The game's `/con` decides, not the export (`questFactionCon.ts`). `/outputfile faction` points are raw; the game adds
  race, class and deity, and an illusion changes the race: 760 points read Warmly by our table and Dubious as an Iksar.
  Points alone make a gate likely, never confirmed.
- Read a gate through `questGateReading` everywhere; never look its standing up a second way.
- A con counts only for its NPC's own faction, and only until a trade moves that faction. Kills move faction too and are
  not read here, so after a con a faction raised by kills keeps the old con until the player cons again.
- The consider ring holds 50 NPCs, so an old con can fall out. The illusion worn is not tracked.
- Never compare a faction name by exact key or lower case: standings go through `standingFor`, two names through
  `factionSquash`. Pages run names together.
- A standing already met is no mark and is not listed (owner: "don't show things we need that we already meet"); it is
  counted in one "and N met" line. An unmet need is still drawn when the Factions panel is folded (owner: needs must be "VERY
  obvious"). "Needs" never shares a line with the faction changes (owner, asked over and over).
- The "To max" box counts turn-ins only with proof that the turn-in repeats: two logged ones to that NPC, each with a faction
  hit, or the page saying so. A newest whole turn-in with no faction line takes the count away (`questFactionToMax.ts`).
- Ignored factions are the Factions tab's list. An ignored loss keeps a dimmed mark and counts nowhere; a need is never
  ignored.

## How many are needed

A player sells what the app does not ask for, so a count that is too low costs them the item.

- `questGraphNeeds.ts` is the one place a need is worked out: `need` in all, `needLeft` for the steps still open.
  `questPlanItemNeeds` is the one sum over a plan, read by the Keep line, the Sell warnings, the tables, Grab from bank and
  the maps' loot list. Never total needs anywhere else.
- A label for a count or a lack reads the node's own have and need, never one edge's.
- Never ask for fewer than the page does. Each hand-in takes a copy of its own. An item counts as coming back only for a
  reason in `questCameBack.ts`.
- An obtain step asks only for what later steps do not already account for (owner: "if a single step says 'give 2 ABC to
  NPC' then a single step [count 2]; if it says 'Give ABC to NPC 1' and later 'Give ABC to NPC 2' that's 2 steps").
  Known limit: a count that later combines multiply (Gnoll Fur, "Loot 64") is not seen by this rule.
- One run of a step yields all its items: it is needed as often as its most-asked item, never the sum over different items.
- A combine's container is not used up. A later combine in it takes no new copy; a later step that hands it over does.
- Two steps that only get the same item stand side by side, never one before the other (Monk Epic's two Metal Pipes).
  Neither reads had until the hand-in's whole count is held. A combine of parts sharing one name (Ancient Coin) is the same.
- An order edge has count 0. Needs multiply down parent edges, so an order edge of 1 doubled what was asked.
- A list of recipes is a list of options, not steps (owner, Bard Lambent Gems). An owner override marks the page
  `"options": true`: each option is its own root, the quest is done when any is, and a shared input is asked at the most
  any one option needs. Lambent Armor Quests and Collier's Weapon Treatment carry it too.
- A coin is one requirement for the whole graph, so a price paid twice is still written once.
- Name an item as the game's log does. A page's "identified" or lore name matches no log line: no count, no Keep line, no
  warning.
- Open: when a second step of one quest gives an item of the same name, it reads held on the first one's copy (Steel
  Warrior Initiation's two "A Sealed Letter").

## The shape of the graph

- One graph serves a single quest or a whole plan (`buildQuestGraph`). A quest's root is `r:<page>`, never its reward: 48
  reward names are shared between quests.
- A tick key must still find its node after the graph changes shape. A node that replaces another carries its keys
  (`alsoKeys`, `alsoTicks`, `tickWith`); `questOldSteps` honours them, or Clear deletes a valid tick. Never drop one, and
  never give one key to two nodes.
- Never parse a node key out of a row key: item names hold `#` ("Bunker Cell #1"). Rows carry `node`.
- `DEFAULT_FAN_OUT` (250) only stops a runaway. At 16 the Beastlord Epic lost 19 boxes.
- Before blaming the graph for steps that look like siblings, print the node's `kids`.
- One piece of work has one place (owner, Monk Epic: "short and long and checklist are all being duplicated"). A quest to do
  first is the box for the item it gives, or the step the page writes it out as (`questPrereqPlace.ts`).
- What a quest ends in is `questFinalReward.ts`, never `rewards[0]`: a page lists every item handed out on the way.
- If a reward comes in the middle, the steps that use it still belong to the quest (owner: "if a reward is in the middle then
  we need the steps after"; `questRootStep.ts`).
- Two combines that undo each other are a note, not a step (owner, Warrior Epic: "an optional swap you can make any time").
- In a plan, two quests' steps giving one item from two different people are two nodes (`questGraphApart.ts`). Merged by
  name, the second quest lost its whole chain. When two quests share a step, keep what each page hangs under it.
- A step that spawns an NPC comes before the steps on that NPC (`questSpawn.ts` is the one parser).
- A step yielding several items is drawn as one box per item by default, with a switch to combine them (Malkil wanted it
  split, the owner combined). Ticks work in both.
- A page's loops are real (a handed-back item). An edge that would close one is refused and the step keeps its old place;
  a blanket guard dropped steps.
- An item handed in, and then again by the talk that follows, counts once (`questAfterGivePlace.ts`).
- A hand-in worded "Or ..." is an alternative. It hands nothing back, adds no second count and is not the next step. An override step
  worded "Or ..." keeps its words.
- Set pieces stay in page order, with the page's own reward last. The overlay's numbering follows it.

### Other ways to an item, and optional steps

- One way to an item is drawn; the others are offered on its box as "Show alternative option" (owner: "just put something on
  that step that says, show alternative option"). Never bring back a line about hidden steps in the steps bar: the owner
  found it confusing.
- Which way shows: the player's pick, then one already had, then no loss of 100 faction or more (`QUEST_HUGE_LOSS`), then a
  kill or loot, then the fewest steps left. A choice needs the page's own words; two unworded sources both stay.
- Never filter a way out in a view. The graph is built whole (`QuestGraph.full`), cut once, and everything reads the
  result. Only the Sell words, old steps, the wiki guide and the reuse check read the whole graph; the Keep line must not.
- A way that is a quest of its own is built beside the plan (`questWayQuests.ts`) and read by the Sell words only. Without
  it a wiki rewrite of the Monk epic lost seven sell warnings.
- To the player there is one word, "Optional" (owner: "you're splitting hairs about what optional means"). One switch covers
  steps the page calls optional and the steps of a way not shown. Never explain the difference on screen.
- The data's `optional` mark proves nothing by itself: the Shaman Epic's first four kills wore it. A step hides only when
  its line or heading says the word, or it was read on the page (`questOptionalSteps.ts`), and no drawn step needs it.
- With Hide complete off, a finished step still offers its other ways.
- An other way (an edge of 0 beside a counted source of the same item) never holds a step back from Ready
  (`questOtherWayKeys`).

### What is a step, a note or story

- Only actions are steps (owner: "the app only needs to show ACTION items to users"). Advice joins the note of the step it
  belongs to; when unsure, it is an action. A step's id never changes for this.
- The page's cautions reach the player as notes (owner: "we should show information to the person so that they can make
  educated decisions").
- Story is dropped from notes only when it matches a closed shape and says nothing a later step does not
  (`questStoryNote.ts`; owner: "filter them out, but make sure our AI agents extract anything important"). Unsure is kept.
  An AI reader's own label or note is shown as written.
- A read line is advice unless the page says it is required.

## The screens

- Three views: Graph, List and Tree. List is every step once in doing order, the final hand-in last; Tree is the nested
  form (owner: "move the LIST format to the TREE tab, and have the LIST just be a list of steps (in order)").
- The Tree indents every child, an only child too (owner: "Token of Mastery comes from Rykas and has to be turned in to
  Jahsohn Aksot. So one of them is dependent on the other"), ten levels deep at most (owner).
- The view switch sits directly above the graph or list, with nothing between them (owner: "DIRECTLY ABOVE").
- The graph has no inner vertical scroll. Below 900 px the list is the default; below 600 px there is no graph.
- A box stands beside what it connects to (owner: "why stack this step way up at the top instead of directly to the left?").
  `questRows.ts` sets the rows. Its weights `W` and `TALL` were measured over the whole pack: change one only with the
  numbers of every mode beside it. A line that skips columns has `via` points: draw or measure it with `questEdgePath`,
  never from its two ends.
- Baseline for a layout change (2026-12-16, all 916 quest pages laid out with Group by zone): 853 line crossings, 0 lines
  through a box, 455 extra zone pieces. Higher is worse. Measure again with a scratch script that lays out every page of the
  shipped pack.
- One zone is one bubble where the order allows; bubbles never overlap. A zone visited again later stays a separate bubble,
  so the trip shows. Trap: `localeCompare` put steps with no zone first; use a plain compare.
- An extra box drawn for an item used in several places is display only (`questGraphBoxes.ts`, `boxOf`): counts read the one
  node. Open: a shared item that is a kill's drop stays one box (Taskmaster Earring).
- Putting a talk before the things it asks for was built and removed: it sent the player back to town in more zones (452
  extra zone pieces to 617). Ask the owner before building it again.
- Next cards rank by how close the parent step is to ready. Ranking by depth was tried and made some quests worse;
  `questNext.ts` `farDown` holds back a step far down its page instead.
- Hide complete hides a finished step only with its whole finished sub-tree. The owner turned down keeping finished inputs
  in view; "1 of 3 in hand" says it instead, worked out on the full graph.
- A Done box is a sibling of the step's button, never inside it. A node no quest's own steps carry has none: the tick would
  write nothing.
- Hover lines on the graph are drawn on their own layer by attributes, with no React state, so no box re-renders.
- Marks have fixed shapes and player-chosen colours (`questLegend.ts`; every palette colour is tested at 4.5:1). Call a mark
  highlighted, never "loud": the owner read that as sound.
- A finished step dims its text only.
- A favourite is the pin: one list, `QuestProgressState.pins`, read and written by other tabs through `useQuestFavorites`.
  Key quest lines by page, never by index, or a star click loses the focus.
- Everything that counts quests in the list applies the list's own filters, "Zone I'm in" included.
- Epic quests stay hidden until Kunark is in play; the tab itself is always visible.
- A page the wiki tags `{{Delete}}` with a reason is hidden behind "Show not in game"; a bare tag stays listed. Both are
  marked in the wiki's terms (owner: "just indicate the same (wiki has this marked for deletion)"). Plans, pins and the
  overlay keep every tagged page.
- The step panel opens on its focus block: what to do, what it needs, what it gives (owner: "it's hard to focus on what i
  need to do").
- How to raise a needed faction is a closed fold in the step panel with the best few kills (owner: "we don't want to
  overwhelm them. They can always go to that page"). It shares its reading with the Factions tab
  ([raids-and-factions.md](raids-and-factions.md)).
- A kill step names a few sources; the item card has the rest (owner: "we don't want to see 500 ways to get an item in that
  little node").
- A dropper that both the item page and the mob page name is the headline source; one-sided ones come after it, marked
  (`questDropWitness.ts`; the Rhino Hoof page wrongly named a succulent).
- The raid mark reads the mob page's own raid category (`raidTarget`), never `raidZones`: that also holds a raid zone's trash.
- "Ever acquired" in the side panel is information only. It never feeds held, done or ready.
- Items are shown by our record's name, not the page's shortcut (`questItemShownName`; owner: "I prefer the REAL item names,
  and not shortcuts"). `questItemGameName` maps the few wiki titles whose article the game does not print. It is a map, not
  a rule: 111 quest items start with an article and many keep it in game. Add a row only from a log line. A name with no
  record at all does answer to the game's spelling without its article (`questItemSpelling.ts`).
- Item names use `QuestItemCard` or `QuestItemText`, never a bare tooltip. A link inside a button is not allowed: put the
  wiki arrow beside it. A name that carries a card sets `title=""` so two hovers never show at once.
- There is no wiki link for a zone: a zone name used as a page title is wrong for East Freeport, Cazic Thule and Chardok.
- "Open in Tradeskills" shows only when the recipe book makes the item. Most crafted quest items without one are quest
  combines; three are plurals the book spells singular, left unlinked rather than guessed.
- A quest opened from another tab starts a fresh trail (`navArrive`), or Back goes to the tab's last page instead of the
  tab the player came from.
- Before main answers, progress reads as empty. The seam says `loading` until progress and quest data have both arrived, and
  add and remove are explicit: a toggle sent in that window once removed a planned quest.

### The wiki guide

- It is optional reading in the side panel, never a main view (owner: "Guide needs to be optional they can read ... just not
  the primary thing"). Whether it is open is page state, so Back brings it back; where it is docked is a view choice.
- Wiki text is never shown without `WikiCredit`. Text from before the wiki's notice of 2026-12-24 is
  CC BY-SA 4.0, later text CC BY-NC-SA 4.0, and the shown text stays under them (licenses/LICENSING.md). The page's revision
  decides which the credit names (`mayHoldNewWikiText`, `shared/wiki.ts`).
- Wiki text anywhere in the app goes through `shared/wikiText/`, `lib/WikiTextView.tsx` and `lib/WikiCredit.tsx` (owner:
  "reusable classes, methods, and modules"). A tab adds only its own links. A template we have words for goes in `MAKERS`;
  any other says nothing, never `{{...}}`.
- What is drawn as a checklist: the wiki's `{{CheckboxList}}` marker first, then the section's title, then the page's shape
  (`questGuideSteps.ts`). `scripts/community/quest-guide-survey.mts` counts the pages.
- `wikiTextSource` must stay idempotent: the shipped text is its output and the screen runs it again. Hints for formatting
  are a second pass (`wikiTextHints.ts`), so the shipped text does not change.
- The guide's text ships as 16 chunks loaded on demand: 911 pages, 3.85 MB, nothing at startup (2026-12-05).
- Trap: write private-use characters and dashes as escapes; a file-writing tool may decode `\uXXXX`.

## The graph stays fast

- The graph is reused while the evidence agrees on what it read (`questGraphReuse.ts`). A build that starts reading another
  evidence field must add it there, or the graph goes stale on screen.
- Evidence is one chain of kept slots per window (`questEvidenceStore.ts`). A slot's key must name every input its compute
  reads, and the inputs must be the window's shared snapshots. Some are compared by identity.
- `progression` is read at most every 15 s: its snapshot is 0.6 to 3.2 MB and moves on every kill, loot and experience line.
  A pure kill can therefore take 15 s to tick; a looted corpse ticks at once.
- Shared data that loads late is a store read with `useSyncExternalStore`. A module cache copied into a component's state
  left the overlay on "Loading your quests" for minutes.
- Open: a plan graph of several quests is about a third taller than its busiest column needs, because siblings fan out. A pass that pulled
  it together broke the bubble rules and was taken out again.

## The Quests overlay

- It works nothing out. The main window's publisher builds the rows with the tab's own graph and writes
  `eq.questOverlay.rows` on change; the overlay sorts and filters them.
- A tick in the overlay is a request. The publisher writes it only if its own Done box still says the same. A row ticked
  there stays listed, struck, so a slip can be undone.
- The main sort is the plan's steps in doing order, numbered per quest, with the next step in a box on top (owner: "is it
  obvious what i need to do next from this?"). Ready and Focus never change which step is next; This zone does.
- Ready hides a step only for a known lack (owner: "Ready should HIDE quests that are not doable"). Coin and a standing with
  no export stay, with a question.
- Loading waits for stored progress and quest data only, never for the log.
- An overlay must re-read its storage key after it attaches the `storage` listener: a write between the first render and the
  effect reaches nobody.
- Never use a step's or NPC's bare `zone` to decide "here" or a distance. Ask `questStepZones`, `questSourceZones` or
  `npcZones`: a gnoll pup's zone "Various" hid Monk Headband Quests in Blackburrow. `n.zone` is only the one zone a header
  names.
- A copied waypoint takes the step's own spot, then the giver's, the NPC's, the item source's, the NPC whose step spawns the
  target, and last a point from the player's own log. Log points have no time, so the note gives no date. The gaps snapshot
  behind them is about 1.9 MB, so it is read only while a row needs it, once a minute.
- Every location in the app can be copied as a waypoint (owner: "all locations in the app should be copiable /way commands"):
  use `components/CopyLoc.tsx`.
- A mouse click must not leave a button focused: when the window came back after keyboard input, a focus ring appeared on it
  (`keepFocusOnMouse`, `useNoStaleFocus`).
- Known limit: the overlay's folded and opened quests are kept per overlay, not per character, and are cut to the plan on screen. After a
  character switch the other character's folds are gone.

## Warnings before an item is lost

- Tracked items are the plan's and the epic keep list's. Keep fires when the count was short before the loot, Offer when a
  merchant names a price and the count is no more than needed, Lost when it is short afterwards. A loot the plan already has
  enough of says nothing (owner: "Don't warn on every loot").
- The three alerts are silent by default (owner: "this better be opt in"). Only the Offer shows a banner by default.
- A replay never warns: rows older than 2 minutes are ignored. A restart or a switch of character inside those 2 minutes may warn about
  the same loot again (read in the code, not seen).
- A sale line states no count. It is the coin over the merchant's price per one when that divides evenly, else 1.
- Standings never change what the plan needs, so the watcher asks for no faction evidence.
- A ground pickup writes no line we have a sample of. Forage raises no warning, but counts toward what is held.
- Before a release the sell-warning check compares every warning with the last release's (QUEST_REVIEW.md, "When the bar or
  the decide rules change").

### Items set to Sell in the game's loot filters

- The Plan page reads `<EQ root>/userdata/LF_<Character>_<server>.ini` and never writes it; an automatic fix is the owner's
  call.
- The file has no sections in spite of its name: a header `#ITEM_ID^FILTER_ID^ICON_ID^ITEM_NAME`, `^` between fields, CRLF.
  Filter 4 meaning Sell is inferred (its 123 rows in the owner's file are vendor trash), not confirmed in game. 1, 2 and 3
  are seen and not understood: never state a meaning for them.
- The box exists only when there is a warning (owner: "Don't show if nothing to warn"): no all-clear line, no box for a
  missing file.
- No focus listener, timer or file watch (owner: "no flickering or wasted CPU cycles"). It asks when the Plan page opens and
  on a character change, and reads the file only when its time or size changed.

### The epic keep list

- Every epic's items are warned about, in the plan or not (owner: "yes, any epic, configurable ... show all and they can
  remove what they don't want"). It is noisy on purpose; gems and staples are for the player to untick.
- Era is not a filter: epics are Kunark quests, but their pieces drop in classic zones.
- What is stored is what the player took off, so an epic a data refresh adds is on.
- One warning, never two: an epic in the plan is left to the plan, and an item the plan needs is the plan's alone.
- A count is the most one step asks, never the sum, because pages list alternatives.
- `questCountKey` drops a leading `Spell: ` or `Song: `. It does not drop an article: 22 page pairs are different items
  (`A Ruby` and `Ruby`); those go through the record the pack found.
- An epic item with no wiki item page (the Necromancer symbols, Orb of Vapor, Redblade's Legacy) matches only if the game
  spells it as the page does.
- Later, when the owner asks: an Epics root tab (plan F5.6).
