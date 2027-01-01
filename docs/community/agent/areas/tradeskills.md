# Skills tab, Tradeskills section and the two guides

Read this before changing the Skills tab, the Tradeskills section, the engine's `skills` and `crafting` modules, the
recipe parser or the community guides. What was asked: [skills-tab.md](../../requirements/skills-tab.md). The plan and
what is not built: [plans/BASICALLY_DONE/2026-11-20-tradeskills-real-work.md](../../plans/BASICALLY_DONE/2026-11-20-tradeskills-real-work.md).
Pulling the guides: [DATA_REFRESH.md](../DATA_REFRESH.md), "The two tradeskill guides".

## Rules that bind every screen

- **Nothing guessed.** No success chance and no skill-up rate of this game is measured. So no route, plan, AA line or
  faction row states a chance, a number of combines to reach a level, a loss per point, or a total for a stretch. A count
  of combines is a count of materials, never a promise of a level. Where a chance would be wanted the screen says
  "Fail chance unknown" (`FAIL_CHANCE_UNKNOWN`), one plain phrase. The "NOTHING GUESSED" and "NOTHING FORECAST" tests
  (`tests/tradeskillRoute.test.mts`, `tradeskillHeld`, `tradeskillAa`, `tradeskillRouteFaction`) scan every sentence. The
  data holds no faction thresholds either, and a held-materials route cannot say whether the combines it allows reach a
  step's trivial.
- **Wiki first** (owner: "WIKI is our PRIMARY source, and others are secondary. If there are issues with the wiki, the
  users need to find out and fix the wiki"). A guide's materials are read only when the wiki's recipe lists none, and the
  screen then says what the wiki lacks, with a link to the page. A guide that differs is shown beside the wiki, never in
  its place. A wiki error is reported, not patched.
- **Cost ignores what is held** (owner: "the price of the materials doesn't change just because I already have them").
  Cheapest ranks on cost, then the lower trivial. Held counts feed only the aside and the "Only use materials I have"
  switch. Do not put held materials back in the order.
- **A name does the line's own action.** An item name opens its Loot page unless the line has an action of its own
  (a plan, a workbench, picking the row); then the name does that. No second control beside it for the same thing.
- **The recipe icon stays on Tradeskills and the item page** until the owner says otherwise ("put it on the item page,
  but lets not put it everywhere yet"). It opens that item's recipe in Make an item. It follows the recipe book: no recipe
  in the book, no icon, whatever a recipe line calls "Crafted".
- **A tool a combine gives back is counted once** (#60), by the one rule in `shared/tradeskillTools.ts`: the recipe line's own word, else the
  other recipes of the same tradeskill. Never across tradeskills: Tinkering builds a Pie Tin into a Compass. A test that builds a book
  with `buildTradeskillBook` gets the inferred marks only through `withReturnedTools`.
- **An unknown level is never 0 on screen.** A tradeskill the log has not shown says so. The climbing routes start such
  a skill from 0 and say it; the faction rows then call no recipe trivial.
- **A log that shows no AA purchase is not proof there is none:** "Your log shows no purchase", never "you do not have it".
- **Credit and links:** a screen that draws guide data draws the guide's credit as text. The guides' addresses are in the
  README only (owner: "don't put them in the app other than that"); a test scans the payload for one.
- The workbench must not become one long scroll: tabs, and details closed until asked for.

## How the game and its log behave

The lines, their order and how often each was seen: MEASURED.md, "Tradeskills, fishing and forage".

- A skill-up line can reprint a level already stated. A line is a raise only when its level differs from the stored one.
  Lines are not points gained.
- A level can drop. Keep the newest stated, never the highest.
- A skill that never went up in the log has no line at all, so the Skills table is never complete.
- A sale line states no quantity, so Sells is what one sale line paid. `Consumed ... (leaving N)` counts the tradeskill
  depot only, and N is as old as the last draw.
- Fishing: lost bait, a spilled beer and a broken pole are not outcomes. Adding them to a denominator counts a cast twice.
- The wiki says every other tradeskill caps at 200 once one passes it, until Crafting Mastery. Its AA text names seven
  (Baking, Blacksmithing, Brewing, Fletching, Jewelcraft, Pottery, Tailoring), its Tradeskills page says "all other
  tradeskills". Which is right in game is not known, so the 200 note is drawn for the seven only and worded as the wiki's.
- How high a skill goes is measured from the achievements dump, and it is not 300 for all: 300 for Alchemy, Baking,
  Blacksmithing (written "Smithing"), Brewing, Fletching, Jewelcrafting, Pottery and Tailoring; 200 for Fishing; no
  milestone for Tinkering, Poison Making or Spell Research, whose bar states no "of N". A test reads the fixture
  against `skillTop`.

## The engine modules

- Shared with Wiki Gaps, one copy each: `failed_combine_of`, `alternate_product_of`, `is_tradeskill` and `Combines`
  (`gaps_craft.rs`), `coin_of` and `price_of` (`gaps_details.rs`), `caught_of` and `forage_of` (`gaps_players.rs`). A
  change changes both features.
- The span cap (120) and gap (5 minutes) exist twice, in `crafting_spans.rs` (`SPAN_CAP`, `SPAN_GAP_MS`) and
  `shared/crafting.ts` (`CRAFT_SPAN_CAP`, `CRAFT_SPAN_GAP_MS`): change both.
- `bought` and `sold` hold every item bought or sold, not only tradeskill ones, because the engine knows no recipe.
- Per hour on the Skills tab is raises after the first, over the time from the session's first to latest raise, stated
  after 5 minutes. Leveling's slice bar would need a stored row per raise.
- A new field on a skills row must be added to `shared/logArchive/mergeSkills.ts`, which builds an older-only row from
  its known fields.
- An item no raise ever named has no tradeskill in the log; the TypeScript side takes it from the recipe book.

## The recipe book

- Trap: `items.json` files one page under two keys (its title and its `|itemname`), as two copies. Walk it once per page
  (`entry.page`), not per key: 2,518 keys with a recipe are 2,471 pages (2026-12-27).
- Trap: several pages share one in-game name (a bow's Linen, Hemp and Silk pages). A recipe's `id` is unique; its `key`,
  the item name's key, is not.
- Main builds the book from the memos the item lookups already hold. Do not import `items.json` a second time: a new JSON
  import in main has broken the bundle's load order before.
- Marks are set against the whole ladder before the search and the switches take lines away, so a search never moves
  "next".
- Wiki ingredient rows come in several leads: `::`, `**:`, `***`, a bare `**1 x [[Item]]`, and the layout with no bullets
  (`[[:Tailoring]] (108)`, then `:'''Yield:'''` and `:*1 x [[Item]]`). A starred line is an ingredient only when a
  quantity follows; else `:*See [[Patchwork Armor]]` becomes a material. A line with a link opens a recipe only when the
  link is a tradeskill. A "no skill" combine is a recipe only when a yield, a container or a material follows it.
  Before calling a recipe "none on the wiki", open its cached page.
- Also read since 2026-12-30: materials as links alone on a `**` line, joined by `+` or one a line (`[[A]] + [[B]] x 5`,
  nearly all Alchemy); `(Trivial: 302, yields 5)`; a material with no link (`1 x Red Roughy`). A trivial the page doubts or
  bounds (`302?`, `<=61`, `115/17`, about 45) stays blank. `(Trivial: 16 / 36 / 56)` on four arrows is one per nock
  (Large, Medium, Small); the recipe holds the Large nock, so it takes the first. The wiki's Fletching chart disagrees
  with three of those pages on the small nock.
- Still keep only their first item: about 45 rows of linked alternatives (`[[A]] or [[B]]`).
- **A kind of item is no item** (`src/shared/tradeskillKinds.ts`): `Skin (See below)` in the three Unfired Poison Vials, `Egg of
  any kind` in Noodles. The parser stores `anyOf`, the items the page lists as working (`[]` when none). The book gives
  it a key no item has (`any:skin`) and `members`. Drawn as plain text; Have is the members' sum, blank when there are none;
  no price, merchant or drops. A new screen that draws an ingredient must check `members`. The Inventory rows and cleanup count each
  listed item as used by the recipe (`lineItems`), and the held-only route takes the copies off the item itself. The quest pack keeps a kind
  out of a step's needs (nothing can hold it) and names it in the recipe's `kinds`.
- After any change to the recipe parser: parse every crafted record's cached page again and compare. Only the pages you
  meant to change may differ. Then `npm run gen:data-weight` and `npm run build:quest-pack`.
- A quest item that gains a recipe can change how its quest is read: [quest-data.md](quest-data.md), "Reading a page".
- `classes.json` lacks the AAs the wiki writes one cell per line (Full Potential, Widened Perception). The Tradeskills AA
  panel reads its own table, `tradeskillAaTable.generated.ts`, for that reason.
- Era: a made item is out of era, over its own banner, when every recipe needs a material that only drops and only in
  unopened zones (`eraDerive.recipeDropWall`). Do not widen this to foraged or bought materials: Clump of Dough lists every
  kind of egg as an alternative, and Fine Plate molds are sold.
- Gaps in the wiki's recipes, to compare after a refresh or a parser change: 604 of 2,504 recipes lack
  their materials or their trivial, 237 of them the materials (2026-12-30; 709 and 340 before that day's parser fix). Count over `items.json`, once per `page`: each
  `craftedBy` entry with no `ingredients` or no `trivial`. A jump means the parser lost rows.
- Wrong on the wiki, left as it is: Mass Imbue Ivory's page summons Imbued Amber, so Imbued Amber lists that spell;
  Clump of Dough lists every egg as its own material, so its cost and "can make" want them all.

## Cost, Have and shopping

- A material's price is its newest purchase line, per unit. One never bought is costed from the cheapest of its own
  recipes whose every input has a price. A tool the wiki marks as returned is left out. Anything else leaves the cost
  unknown, and the panel names the material with no purchase.
- An "Enchanted X" whose wiki words include "Bought + Enchanted", and that nothing in the book makes, costs the price of X.
  Both the words and the name are needed: an imbued recipe's bar is "Summoned" and stays unpriced.
- A tool the wiki does not mark as returned counts as consumed when the player once bought one. A failed combine is taken
  to lose its materials. The spell that enchants a bar is not in the cost.
- Have is the inventory dump's bags, bank and depot. When the log's depot line is newer, it replaces the dump's depot part
  only. What was made since the last dump is in neither until the next `/outputfile inventory`.
- "Only use materials I have" is strict on purpose: only a recipe's own materials count, or what this tradeskill's own
  lowest recipe can make from what is held, one level deep. Plain bars a spell could enchant do not count. Steps share one
  stock; faction rows and "Can make now" are each judged alone, because they are alternatives.
- Two of the player's recipes that make one item share one history row: the log names the item, never the recipe.
- "trivial for you" is the game's own notice in the log; "trivial" is the wiki's trivial against the level. Two chips,
  never merged.

## Where a material comes from

- "Crafted" beside a material is the recipe page's word, not a fact. When no recipe in the book makes it and a spell, a
  merchant, a drop or forage accounts for it, the cell says that instead (`tradeskillWiki.materialOrigin`).
- Summoned materials list the spells that make them. A spell no class states a level for is left out.
- Merchants from `|soldby` go nearest first, by the World map's own route from the character's zone, one in the
  Buy at cell and the rest in its hover. Out-of-era ones are hidden and counted. A merchant met in the log is always in era.
- A made material always opens in the plan. A material that is sold is a thing to get, so its recipe adds no material or
  skill. Pass `paid` wherever a tree is built for the player, or Home's "Working towards" and the plan disagree.

## The Faction goal

- One quest page can hold many quests with one list of faction changes, so a row can name a faction another quest on the
  page raises. Such rows are marked "shared page" and sorted last, never dropped. Do not turn the mark into a filter
  without the owner's word.
- A quest page also names items nobody hands in (a material of the turn-in). A row tied by the quest page alone says so.
  Whether those rows belong is still open with the owner.
- Never drawn: a number of turn-ins, a standing to reach, how many of the item a turn-in takes. The data has none.
- Pottery and Fletching look rich in factions only because of one item on one long page each.

## The guides

- `tradeskillGuides.json` is never edited by hand; `guides-pull.mts --offline` writes it again from the last good copy.
- Names are the guides' own loose spellings. The join to a wiki item is exact, but for the reviewed
  `GUIDE_NAME_ALIASES`; a row is added there only after checking the item's page. No fuzzy matching. A loose spelling alone
  is not a "difference" from the wiki.
- A step no recipe is joined to says "No wiki item has this exact name". It never claims the wiki lacks the page: the
  guide may have used a short form ("Platinum ruby").
- The leveling guide's ranges overlap and skip (`179 - 196`, then `192 - 202`), so two steps can be open at once, and an
  upper bound can be text (`189 - see side`). A recipe may have no trivial.
- In the sheet a remark sits at most 3 columns right of its name and a side table at least 4 (`NOTE_REACH`,
  `guides/sheetGuide.ts`). If a pull narrows that gap, a side-table cell turns into a note: read the data diff.
- The tips table is found by its heading, "Where to obtain mats:". If the guide renames it, every tip is lost without an
  error; `tests/guideTips.test.mts` holds the tradeskills that have one. Tips match by name only: `scalar mold` and
  `scaler mold` are the guide's two spellings and stay two.
- A guide's `/loc` is in the game's order, and sits within about 15 units of the merchant's wiki spawn point (measured on
  24 merchants; one outlier, Merchant Lanin).
- An older pull kept for the version picker holds that day's parser output. A parser change does not rewrite it, so its
  shape must stay readable (`tests/guideVersions.test.mts`).
- `ipc/tradeskills.ts` cannot be imported by a node test (`import.meta.glob` exists only in the bundle). Keep its logic in
  the pure modules.

## Screens: traps

- `App.tsx` `PlainView` is at the lint's complexity limit. A new plain tab mounts as `<XTab view viewKey />` with its own
  view check, as `SkillsTab` does. A new context for links goes in `lib/appLinks.tsx`, not in `App.tsx`.
- After the recipe table sets its own `scrollTop` it sends a `scroll` event itself. The browser's comes a frame later
  (much later in the hidden e2e window), and until then the table is blank.
- The recipe table's Trivial cell holds a number, the textless notice icon, or nothing: the e2e `rows()` reads it so. No
  link and no words there. A click that only picks a line goes to that cell, because Materials holds links.
- The table is `tableLayout: fixed`: a column is as wide as its head says, padding included, and every pixel lost comes out
  of the one column with no width. That is why it has a minimum width and scrolls.
- `materialGrid.ts` is the one material table. Nesting goes in `nameCell(depth)` only; a margin around nested rows pushes
  Need and Have out of line.
- `tradeskill-tile-level` and `tradeskill-level` hold the number alone; "of 300" is its own element.
- "Nothing yet" on Home waits for both the skills and the crafting module, or it is a guess.
- A wished crafted item that cannot be worn is not in the Gear index: the Wish list groups it as crafted from the item data's
  own mark (`collectWishNeeds`, `isCrafted`).
- The Mobs drop lists, the Recommended plan and the Character tab's depot rows have no link into Tradeskills: the first two
  hold nothing made, and the Character tab links nowhere by design.
- e2e: steps that raise a level, or need one raised, go in `tradeskills-log.e2e.mts`; the rest in `tradeskills.e2e.mts`.
