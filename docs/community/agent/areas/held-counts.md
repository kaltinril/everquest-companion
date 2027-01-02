# Held counts, exports and currencies

Read this before changing how many of an item the app says the player holds: the inventory export, what the log adds to it,
the Exports menu, Wind Runes, motes and the Loot tab's Currencies table. The Sky, Quests, Gear and Loot screens all read
the same number.

Facts about the export and the currency window's lines: MEASURED.md, "/outputfile dumps". Asks:
[requirements/quests.md](../../requirements/quests.md), [loot-currencies.md](../../requirements/loot-currencies.md),
[sky-rune-count.md](../../requirements/sky-rune-count.md).

## The rule

- The inventory export is the count (owner: "only show what's in the outputfile inventory"), plus what the log shows arriving
  after it, less what was handed in, destroyed or sold after it. The next export resets it (owner: "attempt to track from
  inventory export to next one, what if someone forgets to run it, are we reminding them?"). With no export there is no
  number, and the screen asks for one.
- "Count items from" offers other sources; none is forced. "Log only (loot minus hand-ins)" came from fork #2, which the
  owner closed: "mark #2 as can't fix and stop discussing it". Do not raise it again.
- An item sold in an earlier launch reads held until the next export. That is decided (owner: "If they sold it and quit, their
  own loss, we can only be so helpful"). Items traded to a player still read held: we have no line for them.
- Owned is not "on you" (owner: "It's not in my hand it's in my bank!!!!"). `have` is every copy; `questAway.ts` splits off
  what is in the bank, shared bank, depot, hoard, collection or on a key ring, Equipment or Activated (owner: it must be moved out by hand).
- One fold of the export says where the copies are: `shared/outputs/heldWhere.ts`, read through `useHeldWhere` or `WhereTip`.
  Never fold the export a second time.
- Quests evidence is filed under `questCountKey` (quotes dropped; `-`, `,` and `.` read as spaces), because the game writes
  "Torn, Frost-Covered Book" and the wiki "Torn, Frost covered book". Every quest reader uses it, never `itemCountKey`. The
  reconcile's own hand-ins and sales stay on `itemCountKey`. A `+N` copy counts as the plain item.
- A new reader of bag counts must call `skippedBags`: loot stored in the collections never reached a bag.
- `foldInventory` (`lib/itemName.ts`) is the one fold of the export's names (`*` and `+N` dropped). Look a held count up by
  `itemCountKey`.

## Pieces in the collection book

Asks and rulings: [owned-items.md](../../requirements/owned-items.md).

- A piece in the collection book is owned and usable (owner: collected items "can be take out and put back in at will"), but no
  inventory export names it. Taking it out un-completes the page in game; the achievement stays.
- So no screen reads the export alone for what the player owns. Gear, Best in slot, Plan and Gaps read `useGearOwnership`; held counts
  read `useOwnedProgress`; main reads `ownedPayloadFor` (`src/main/owned/ownedFor.ts`). `shared/owned.ts` adds the pieces and holds the
  words ("In collection", "take it out of the collection window").
- `tests/ownedSeam.test.mts` fails when a new file reads the export around these. Its lists of allowed files are capped: move the
  reader, do not add to the list. A reader that wants only what is worn needs none of this.
- A collected piece's +N is the one in the newest export that still named it, or the log's when that is newer; else unknown. It is kept in
  main's storage snapshots (`tiersSeen`), not in `localStorage`, which differs between the dev server, `-Prod` and the installed app.
- Never offer a collected piece for selling or destroying.

## Exports taken in the field

- An export without a storage never removes that storage's items (owner: "we should not penalize them and REMOVE items from
  their possession that are in their bank"). Each storage keeps the newest export that saw it, with its time; an `Empty` row
  counts as seen.
- The client writes the bank into every export, as it was at the last bank visit. Only the Dragon's Hoard and the Tradeskill
  Depot need their window open.
- An item moved out of a carried-over storage counts twice until a full export. Accepted: it reads high, never low.
- A quest item whose count fell with no line to explain it, in an export that did not see the hoard or depot, is kept as
  "probably moved". Ordinary materials are not: a combine eats them silently.
  The engine says what the log explains, a moment after the export is read ([engine-and-log.md](engine-and-log.md), `exportWitness`).
- Archiving a log saves the exports beside the segment (owner, after a hoard-open export was lost). A storage the live state
  holds, even an empty one, is never replaced from an archive.
- The Exports button's warning dot has an off switch per character. Nothing turns it back on by itself.
- Grab from bank counts nothing itself. The log prints a withdrawal only for the Tradeskill Depot, so bank and hoard rows are
  ticked by hand.
- The parser counts `Hoard N` rows as held, but `storagesCovered` has no entry for the Dragon's Hoard, so it cannot say an export covered it.

## Trades

- A trade window can close with no cancel line. What drops every open offer, and why two offers of one item are two items:
  MEASURED.md, "Currency in the log". Not every "told you" line drops one: a pet's `Attacking X Master` is one too.
- A trade with a player is not closed by a banker's greeting.
- `turnins` rows carry `items` (everything offered) and `given` (what the trade took). Crediting reads `given`; an old
  archived row without it falls back to `items`.
- Loot and trades must come from the same log window, or a count subtracts a hand-in whose loot it never saw.

## Currencies

- Wind Runes are in no export. They are counted from the log, in less out (owner: "LEDGER counted (INCOMING vs OUTGOING)";
  `shared/currencyLedger.ts`).
- Motes and fragments are never counted from the log: upgrades spend them with no line (MEASURED.md, "Currency in the
  log"; owner: "The change is flawed beyond belief"). They show only from a read of the currency window. Before adding a
  currency to the ledger, check that spending it prints a line and compare with the player's window.
- In the Currencies table a screen read wins. A rune then adds the ledger's moves since; a mote does not. An unknown count
  says "Unknown".
- The table is a section of its own, not a ledger filter: the ledger shows loot events in a window of time. Its words say
  where a number came from, with no jargon (owner: "what the heck does looted less handed in mean").
- Weekly raid tasks are counted from the tasks' own lines, because Kunark's print no "given" line. An "updated" line is not a
  finished task where the raid updates once per boss (Veeshan's Peak and the Chardok Royals: 3 each).
- Void motes given in archived months appear only after that segment is read again. A dev build keeps the released version, so
  test on a refreshed history (Preferences > Log archive > Refresh).
- Reading the currency window: OCR finds the rows and names, the number comes only from the game font on a crop of the
  Expansion and Quantity columns. On the whole picture the font finds no scale, and OCR alone read 11 as 1. A digit that does
  not fit exactly counts only when OCR agrees; otherwise the row is left out (`currencyShot.ts`).
- The table reads the currency ledger `heldItemsOf` already made. Never fold the loot ledger a second time for it.

## Sky

- The Sky overlay is fed through `localStorage` by the main window, and only while it is open, because its counts read the
  whole loot ledger. Its key belongs to the main window, so resetting an overlay must not clear it.
- The overlay's icons come from `items:marks` in one batch, never one lookup per item.
- "Favorites" on the overlay means starred quests. The tab's "Favorites only" also shows quests that need a starred item; that
  the overlay does not was our reading, not an owner ruling.
- A count set by hand is one control in both places (`HandCountCell`). It is per item, so it moves every quest naming it. A
  Cleanup row set to 0 is gone from Cleanup; its trace is the summary chip, and it is undone from the quest row.
- A refusal line prints with its trade (141 of 141 within 1 s) and never names the item. The rows keep what came back in `back`, and
  `shared/turnInRefusals.ts` settles it from the quest list.
- "You must turn in all quest items at once" does not return the items: they stay in the window (5 of 12 such sessions then completed).
  Never read it as a cancel.
- A turn-in recorded with "+" lowers a count only as a witness beside the log: always when counting from the log, and with both sources
  only where the log holds more than the export. It never lowers an export's count. A count set by hand is the exception.
  `tests/skyRecordedTurnInCounts.test.mts` ties the hover's words to the real arithmetic.
- Known inexact: counting from the export with no dated export behaves as "both", while the "+" hover still says counts stay the same.
- Main replaces a quest's whole list of turn-ins, so each click adds the clicks still in flight (`turnInActions.ts`). A take-back is held
  only until its own reply; held longer, a trade could never be taken back again.
- The undo hover reads `undoTakesLogTurnIn`. Never work it out from the two counts: a hand turn-in older than a log one makes that lie.
- A turn-in, held count, tick or wish sent while main is switching character is refused, not written for the new one: the page sends the character it shows (`main/ipc/shownCharacter.ts`), and a
  refused click is told (`EditRefusedNotice.tsx`). The Zone & loot overlay's heart is refused too, without a notice.
- **Any new write to the active character's own state goes the same way:** `handleShownWrite` in main, `invokeForShown` in preload.
- Every count source waits for both the loot and the turn-ins modules, the export too. Until then the overlay says so
  (`countsPending`). At launch it first draws the last session's rows.
