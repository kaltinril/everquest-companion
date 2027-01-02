# Inventory, loadout gear, Loot and Auction House

Read this before changing the Inventory tab, Gear > Character's carry table, prices, what a loadout wears, the Loot tab or the
Auction House tab. What counts as held for quests, Sky and currencies: [held-counts.md](held-counts.md). Asks: inventory,
owned-items, loot-*, bazaar-tab and collections in [requirements](../../requirements/).

## The log between exports

- A log line changes an answer only when it is newer than the export it would change. Each storage has its own export time.
- Depot and key ring lines are moves: held totals never change for them.
- `You have finished scribing X.` proves a spell. `Beginning to scribe` does not, because a scribe can fail.
- A looted piece "merged in your collections" goes to the book at the tier the line creates; its source ends before ` and merged it`.
- One spellbook answer serves the whole window (`useSpellbookDump`, `lib/sharedAsk.ts`). Never give a reader its own copy: a deleted
  export went on counting that way. A deleted file is seen at the next ask.

## "No known use"

- A player destroys an item on this claim. Say it only when nothing the app holds gives the item a job: quests, recipes that use it,
  equip slot, effect, bag space, scroll, wiki note. The item's page alone is not enough; judged that way, the owner's unlock
  tokens, keys and potions came out useless.
- A page's `relatedquests` does not say which side of the quest the item is on, and it lists zones too. A quest that only gives the item
  is not a use.
- A loose exaltation or ornament shares its item's page name. Key its mark and price on `markName`, or the two share them.

## Prices

- There is no combined price (owner: "VENDOR | WIKI | BAZAAR | Manual"): four columns.
- A vendor sale line names no count. It is priced from the merchant's offer just before it (same merchant and item, within 10 minutes),
  or left out.
- A typed price is stored in the Auction House watchlist, as a watch that alerts on nothing. There is no second store.
- `+N` stays in a price key; `+0` is dropped.

## Cleanup

The rules are in `src/shared/cleanup/`, one file a question, with every reason in `reasons.ts`. Asks: requirements/inventory.md, "Cleanup".

- **A false Safe is the worst failure.** What the app does not know is "Check first", and "No use found" is never Safe.
- **Beaten means in every number**, as levelled and at +0; only an attribute no class or board of the player ranks may be lower. A weapon is beaten
  only by one of its own skill. Rings, ears, wrists and one-hand weapons need two that beat them.
- Gear is judged again until no Safe item leans on another that is leaving too.
- An export older than the time the log filed a piece says nothing about that piece.
- The game's Add All From Inventory takes from the bags, and from the bank only while it is open; never from the Dragon's Hoard.
- `useSteps` must not set state during render, nor start over when its key changes: with a live log it would never finish.
- A spare copy of a collected piece can be combined into the collection by hand (seen in game by the owner, 2026-12-27), so Cleanup says Combine.
- An item's `quest: true` can mean only that its wiki page links a quest, not that one takes it. Cleanup never calls such an item Safe.
- After any change to `src/shared/cleanup` or the item data run `node --import tsx tests/cleanupSweep.mts` and read its sample of Safe answers.

## Currencies

- They are a place on the Inventory tab. A currency row leaves blank every column it has nothing for, a price included.
- The paste bar listens only while Currencies is pressed, or it would take every picture pasted on the tab.
- The table draws only visible rows at 32 px each, so a note stands beside the name. A test finds a row by search, not by scrolling.

## What each loadout wears

- No game file holds a loadout's gear. The `_LO<n>.ini` files hold hot buttons, socials, spells and auto-skills; the export lists only
  what is worn now; the log has no swap message. Which `_LO` file was written last proves nothing.
- Nothing is filed without the player's click (owner). A new export waits as a card. An export after a swap the log never showed
  was once filed under the wrong loadout.
- An older export never replaces a newer one. The newest export time ever seen is kept, so Forget and Dismiss last.
- The guess compares every worn slot, sockets too, and is offered only at max(3, 15%) or fewer differing slots and no tie.
- A loadout's stored classes always come from a `/who`. Classes worked out another way are used on the card and never stored.
- An item's class list is used only when every word in it is a class code; the wiki has stray ones.
- Stale days are per character (owner: "Each character is separate").
- A move on the loadouts sent during a character switch is refused (held-counts.md), and the page drops the old character's list at once.
- On screen, exaltations are never "gems" (owner: "they are not called gems"). The feature is marked beta.
- Reads made while a character attaches run before the window hears of the switch, so they must not push. One did, and the last
  character's Sky turn-ins were saved into the new character.

## Auction House

- Two modules, never mixed: the player's own sales, and prices seen in trade chat. A chat price never reaches a total.
- A wrong count is worse than a missing one (owner). An offer the reader has to guess at is listed, but gives no price, median or alert.
- A sale made while away prints only its money at pickup, and its price is for the whole listing. Never remove pickups as duplicates by
  their text: two of the same amount in one second are two sales.
- A sale's money arrives as a parcel of an item named platinum, and can land before the line that names the parcel.
- The view id and stored keys are still `bazaar`.
- The item is found from every entry, never from the filtered list. An item the player traded is never hidden by Hide No Drop.
- A spacer row's colSpan over a fixed-layout table must equal the columns drawn, or an extra column takes the free width.

## Loot tab

- Search words have one matcher, `shared/searchTerms.ts`, and one box, `ChipTermSearch.tsx`. Enter or a comma makes a chip; text left in
  the box is a word too.
- An item's marks (`lib/itemMarks.ts`): no answer yet and "unknown" are both null, and the `unsettled` set tells them apart. Write the
  placeholder only through `hold`, and clear it only in `settle`, on success and on failure. A name left unsettled makes every later ask
  wait for ever. `fetchItemMarks` resolves when every name has its answer, whoever asked. Do not return early on "nothing missing".
- The flat ledger is newest first within a second. By item is on again after a character switch, and there ties sort A to Z.
- Group by item is kept per character; the Wiki Gaps grouping is one for the app.
- "Hide tradeskill items" has one rule for the table, the held tail and Notable pickups, and is off by default. Something with an equip
  slot is never only a tradeskill item. Marks still on their way hide nothing.
- Loot times are 24-hour, the same string in the engine (`views/loot.rs`) and the app (`formatShortStamp`): change both.

## Reading prices from trade chat

- The rules (`bazaar_words.rs`, `bazaar_parse.rs`, `bazaar_stacks.rs`):
  - Thousands commas are joined before the text is split. "+4,500pp" is not one number: it is tier 4 at 500pp.
  - `1,5k` is a guess (1.5k). "4, 1k" has a space and is a count and a price.
  - A stack's price is never one's: "500p per stack of 20" is 25 each, "500p a stack" is listed and not counted.
  - A price of 0 is no price. A price before "for" prices one item; "3k each:" prices every item after it.
  - A lead price with no unit is a guess, as a bare price after an item is.
  - Two different prices in a row make the offer unsure, unless "for" or "if" follows ("2500pp, 2000pp for multiples": 24 good offers on
    the owner's log).
  - An item with a price before it and another right after its name is listed with no price.
  - After "3k each:" an item with another price of its own is listed with no price, the raw line beneath. Not a defect: the owner's
    ruling for irregular price lines (2026-11-23, `../../requirements/bazaar-tab.md`).
- To measure a change set `BAZAAR_CORPUS` to the trade lines of the live log and the archives; the live log alone has too few. On
  2026-11-19: 1,972 trade lines, 2,326 offers, 1,376 priced, 1,309 counted. Fewer counted without a reason is a regression.
  2026-12-31 (live log and archives to that day): 2,176 lines, 2,503 offers, 1,435 priced, 1,354 counted.
- `alertingWatch` decides alerts and `findWatch` what the panel shows. A tier's watch with neither box ticked mutes nothing.
- Prices the player types, and the price in an alert, are written with `formatPlatExact`. `formatPlat` rounds, so it is for tables. A new
  unit in `parsePlat` needs its line in `EXACT_UNITS`.
- A price box that cannot be read stores nothing and goes back. Stored as "any price", a typo made every offer alert.
