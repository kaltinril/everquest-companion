# Gear

Read this before you change the Gear tab, Recommended (the Plan route), Best in slot, Void motes, Exaltations, the item
upgrade maths or anything that scores or places an item.
Asks: [bis-sheet.md](../../requirements/bis-sheet.md),
[gear-tab-improvements.md](../../requirements/gear-tab-improvements.md),
[gear-progression-plan.md](../../requirements/gear-progression-plan.md),
[exaltation-clarity.md](../../requirements/exaltation-clarity.md). Measured game facts: [MEASURED.md](../MEASURED.md).
Which rows an era or an Era menu hides: [eras.md](eras.md).

- [Rules of the game](#rules-of-the-game)
- [Upgrade maths](#upgrade-maths)
- [Which rows may be recommended](#which-rows-may-be-recommended)
- [Plan route](#plan-route-recommended)
- [Weapons](#weapons)
- [Gear tab](#gear-tab)
- [Best in slot: scoring](#best-in-slot-scoring), [search](#best-in-slot-the-search), [player's choices](#best-in-slot-the-players-choices), [the Amplification line](#best-in-slot-the-amplification-line), [speed](#best-in-slot-speed), [screen](#best-in-slot-the-screen)
- [Void motes](#void-motes)
- [Exaltations and sockets](#exaltations-and-sockets)

## Rules of the game

One helper holds each rule; call it, never copy it.

- **Lore limits what is equipped, per wearer, not what is held** (MEASURED.md, "Using an item"). Never add a "you already
  hold one" rule.
- **An item in the Ammo slot gives no stats** (owner: "all ammo slot items give no stats when in ammo"). Its damage only
  helps a bow in Range. In an Any slot the same item's stats count.
- **A weapon worn in Hands swings in an empty hand** (Malkil: Celestial Fists). Each hand swings its own weapon; an empty
  hand swings the Hands one; the off hand beside a two-hander is closed; a shield fills the off hand. Helper:
  `shared/planner/handsWeapon.ts`. It reads the item's weapon block, not the name; today only Celestial Fists fits, and
  `handsWeapon.test.mts` fails on a second one, which is a new fact to check. The swing carries no stats, effects or flags,
  so nothing counts twice. An item that replaces the Hands weapon also takes its swing out of each bare hand.
  - An empty hand's cell carries the swing with its score (`BisCell.swingsFromHands`); a card or hover reads it with
    `bisHandsText.shownPick`, never the pick alone, or the hover compares with nothing. The total holds the same points.
  - HANDS shows the fists' DMG, delay and ratio as words. Their ratio has no row and no points there, because it swings in the hands.
  - **When the worn weapon is better today, the empty hand's card and hover say so** (`bisHandsText.wornBetterText`, owner,
    2026-12-29): both ratios with the rank each is read at, then "turn on Keep higher ranks", or keep the weapon until the fists are
    raised when that switch would not change the pick. Guard: `tests/bisWornBetter.test.mts`.
- **A bow's ratio** = (its damage + the arrow's damage + half the arrow's elemental damage) / the bow's delay (Malkil).
- **Worn haste does not stack:** the highest counts, once for the whole loadout.
- **A socketed item is usable only by the classes both items allow; no class in common means the game refuses the
  socket** (owner). See [Exaltations](#exaltations-and-sockets).
- **Some items can never be leveled** (owner: "they are not able to be leveled up at all"). The one list is
  `shared/itemNotUpgradeable.ts`; add a name only on the owner's word from the game.
- **A `Temporary` item or a `Summoned:` item is never recommended**, held or not: it is gone at the next camp.
- **Class: NONE** is not "no class stated". `GearRow.noClass` tells them apart; an item for no class is never recommended.
- A weapon ratio counts only in the hands (1H, 2H) and Range (ranged), never in an Any slot. A 1H ratio in Secondary needs
  a class that dual wields. Berserker is left out because the wiki names no Dual Wield for it; that is silence, so ask the owner
  before adding or ruling on it.

## Upgrade maths

`shared/itemUpgrade.ts` is the maths; the game windows it was read from are in MEASURED.md, "Items and upgrades".

- An upgraded item gains `SV VOID +tier` when it has two or more bonuses among AC, HP, Mana, End, the attributes, the five
  saves and the regens. One test, `voidTriggered`, also used to read a window backwards (`itemDelevel.ts`).
- **Open: is one bonus enough?** No window of a single-bonus item has been read. Owned ones to look at in game: Verishe Mal
  Greataxe (END), Basalt Carapace (AC), Glowing Stone Band (AC), Polished Bone Hoop (Mana), Efreeti Scimitar (Mana).
- +11 runs on the same rules as +10, one level on. Only the headline "+N%" stops at +10. There is no "+10" note (owner).
- The Amplification at +11 adds a share of the donor's numbers (the exaltation may come from another item), plus 2 SV Void,
  and narrows the classes to those both items allow. Damage, stats and Haste each have their own rule: MEASURED.md, "Items
  and upgrades". An item that fits only Ammo gets the SV Void alone. A penalty is amplified only on an item whose penalties
  grow, so every caller passes the item's penalty rule. Not known: a shrinking penalty, the regens, a stated SV Void.
- Trap for the window reader: `Cold DMG: 4` must not be read as the weapon's `DMG: 4`.
- The wiki can write a stat so the parser sees a flag (Scalp of the Ghoul Lord, `Charisma: +4`).
- An item page can name one focus in its block and another in `|focus_effect`; both count, so an item can have two foci.
- Class lists or slots the owner has seen differ from the page go in `itemsResearch.json` (`classes`, `slots`).
- Reading a +11 window backwards (`itemDelevel.ts`): an attribute's part drawn apart (`STR: +16 +1`), or the slot's Void two higher
  than the rule gives, means amplified. A Void line with another number is the item's own and says neither: both readings are
  tried, and a number they take back apart stays `?`.

## Which rows may be recommended

- `bisSheet.bisAdmits` is the one gate for Best in slot and the Pet Den's sheet. A new reason to refuse a row goes there.
- **Unobtainable** (owner: "ignore items that are impossible to get before we even start our calculation"): one seam,
  `main/itemsResearch.ts isUnobtainable` (the page's Does Not Exist banner, GM only, or a source the log proves gone). A
  held copy still counts, for as many copies as are held. The Gear tab still lists such a row: it is a lookup, not a pick.
- **Replaced by a newer item:** left out unless held, with no switch and no count (owner: "we never want to see replaced
  items"). The wiki has no field for it; `main/itemReplacedParse.ts` reads the notes. A guess ("may have replaced") is not
  read. Some statements are Project 1999 history and are read as the page states them.
- **Excluded items** never come back through a held or worn copy. Kept per character through `lib/characterMarks.ts`; a new
  per-character set of marks uses that store.
- **Obtainable** (`planner/bisObtainable.ts`): reach is the highest of the Level box and the highest level the character ever
  had, plus a margin (5 by default). A reach at the cap hides nothing, so a capped character keeps raid drops. A crafted
  item is always kept; a level nothing states is kept.
- An owned item is owned: the equip advice (`planOwned.ownedUpgrades`) applies every gate of the route except era.
- The equip advice never names a donor held only as a melted exaltation. A spare off-body copy of a worn ear, wrist or finger item
  that is not Lore may be advised.
- Deity gates the Gear tab, the Plan, Best in slot and Exaltations through `usability.unusableReasons`. No deity known passes.

## Plan route (Recommended)

- Compare and gap-test base against base, never rescaled bars. Bars come from equipped items only.
- For a damage focus, attributes and AC are priced everywhere. Flat HP, resists and mana are worth nearly nothing at the
  "Glass cannon" end and count toward "Wooden sword" (`roleWeights.ts`). Pinned in `planOwned.test.mts`.
- Ranged focus: STR and ATTACK are worth 0, DEX 2, and the blurb says so. Archery buffs and item effects are not scored.
- A stated dropper beats a quest as the source.
- A looted line alone does not take an item off the farm list; an item in the export, or melted into an exaltation, does.
- The route ends at today's level cap: the owner objected to gear shown above it.

## Weapons

`shared/planner/meleeModel.ts` is the wiki's Dual Wield calculator (pages "Skill Dual Wield" and "Game Mechanics").

- The wiki's page text `Dmg Bon` is the bonus at the viewer's level. It is shown, never scored; the model works out its own.
- Not used, unconfirmed: the wiki takes 2 x DMG as the average hit, while the owner's log averages about 5 x DMG a punch
  (17,236 hits). That would make the damage bonus matter less.
- **A ratio is shown as the game shows it first, then what it counts as**: "1H ratio 1.64, counts 1.94 (+0.30 damage bonus)"
  (`bisText.ratioText`; owner, 2026-12-28: "why does the app show the wrong ratios?"). In a hover the cell reads "1.94 (own 1.64)".
- Off hand: weight = Dual Wield skill / 400 (x 1.32 with Ambidexterity, at most 1). It gets no triple attack, and no damage bonus
  below Ambidexterity rank 2, which gives it 20% of the bonus (`meleeModel.offHandBonus`, the AA's own text). Not proven: that the
  text's "minimum damage bonus" is the main hand's bonus. The board's own tick knows no rank and reads as rank 1. Above level 50 only the owner's level 55 skill window is measured (`MEASURED_AT_55`); the rest is the 50 cap.
- The character's logged skills beat the tables. The engine keeps the largest level ever stated for a skill (owner: "keep
  the largest and never re-read").
- A weapon whose logged skill is under half the best weapon skill gets a warning, not a lower score: the wiki has no
  to-hit formula. A skill the log never stated gets no warning.
- The Plan's ratio weight (40) was not tuned again after this model came in.
- Which arrow: Best in slot and Gear BEST ask one function (`bisSheet.sheetArrow`), so both follow the sheet's own Ammo
  choice. Never add an arrow in a view. The Plan has no Owned only, Exclude, lock or slider, so its arrow can differ. The
  Gear table's Ratio column stays the item's own on purpose.
- The unit for Ranged ratio is measured without the arrow (0.303 at level 55). Measured with it (0.530), thrown weapons
  lost 43% of their ratio points and a ranger mix lost its bow to a stat item. With Ranged ratio in A to F no Range pick moved
  on six class mixes when the arrow came in; a change that moves one there is suspect.
- The bow rule lives in four places that must agree: the search's bow variant, `bisCaps bowRuleHolds`, `bisLoadout withArrow` and the
  sheet's Ammo read-back in `buildBisSheet`. With no arrow allowed, Ammo is read off its own list. The
  arrow's copy is held back for Ammo while a bow is in Range, so an Any slot cannot take it.
- Celestial Fists on a Monk: both hands empty beats Whistling Fists at base tier, and the stat total falls because the weapons'
  stats go. That is right. Player parses: Bo Staff +11 against Fists +6 measured 1.28, the model says 1.30
  (`research/2026-12-22-community-data/README.md`).
- The Plan's ratio rule is Best in slot's (`roleWeights.slotRatio`). A caller with a slot passes the row's skill; without it the
  ratio counts in any slot.
- `roleWeights.ts` and `tierWeights.ts` import each other. Never call either's exports at the top level of the other module.
- The Gear tab's EFF columns and the Plan use the cap tables, not the logged skills Best in slot uses, so they can differ for one
  character.
- Open: a caps pass can move a bow in while Ammo holds an item that is not an arrow.

## Gear tab

- Toolbar row one is full at 1280 px; a new filter goes on row two.
- The Zone filter works on map names: 174 spellings in the data are 121 zones.
- A skill mod column shows percent and skill. Nothing says how a tier moves a skill mod, so the upgrade slider leaves it.
- The table's stat columns are the item's own, without its worn effect.
- A column is never narrower than its header's words plus the sort arrow. How far a drag may go is the
  rule for every table: [app-ui.md](app-ui.md), "Tables fit their content".
- Columns the player hides are stored as the hidden list, so a new column shows by default.
- The row has one hover. Over the Source cell it becomes the source card; never give that cell a tooltip of its own.
- Drop mobs and drop zones on a row are not parallel lists: `dropZones[i]` is not where `dropMobs[i]` is. Use
  `mergeItemSources`.
- When an item can go in more than one place, each place is captioned with the worn item's name (owner: "why not just say
  the item directly at the spot").
- A two-hander against two one-handers shows a "Both hands" row from the Best in slot board's model. Never write a second
  dual wield formula. The Plan, Exaltations and Void motes hovers have no board, so they have no such row.
- The slider's memo key must include the Amplified box, or ticking it redraws nothing.
- Players can trade it and a mob drops it = "$" (`shared/itemTrade.ts`). Attunable counts as tradeable. A later screen uses
  that function and its words, never a copy. The Bazaar's and two quest readers' own no-trade tests could be folded in.
- Nobody knows where to get it = "?" (`sourceText.sourceUnknown`), and the player's own loot of it takes the "?" away.
- Class pins are per character. The old machine-wide key is read as the fallback (`'*'`) only while the new key is absent.
- `eq.gear.hiddenCols`: absent means the player never chose (Source and Classes hidden); a stored empty list means show all.
- The toolbar wraps (`GearFilterBar.tsx`, since 2026-12-11), so with every control shown nothing ends past the content.
  `gearColumnSteps.mts` still hides one control before its width check, so no test measures the full toolbar.

## Best in slot: scoring

- **Nothing on the board reads `roleWeights.ts`** except the haste credit, the weapon-kind helpers and `isPureCaster` for the haste
  item rule (owner: "without my old calculations"). The one exception the owner asked for is the Skill mods chip, which prices a
  mod as the Plan does.
- INT and WIS count only inside Mana, STA only inside HP. Resists are their average unless split; a split resist counts a
  fifth, so always divide by `tierWeights.chipUnit()`, never by `model.units` directly.
- A chip's unit is the median over endgame items in era, so S means "what a good endgame item carries".
- HP and mana per point come from the client's own `basedata.txt` (MEASURED.md, "Class pools and AC soft caps"), and from
  the classic formulas when there is no file. E2E has no file. Not applied anywhere: the AC soft cap, Natural Durability,
  the STA knee; nobody knows what AC the soft cap is compared with.
- **Only the higher of INT and WIS gives mana** (owner's statement, not measured). Never add the two. Read the model
  `useBisSheet` returns, not the one you passed in: the sheet decides the side. Comparing the sides needs the points beside
  the gear too.
- Mana is two chips, but its unit, cap and total are one, keyed `MANA`. Read a lane with `laneOf`, never `board.MANA`.
- `TEXT_KEYS` order is the board's text format (`bis2:`), which players share. Append, never insert.
- **Worn effects count** (`planner/wornEffect.ts`), read from the wiki's spell list by name.
  - Where the item's own block already states the same number, it is the effect showing; count it once.
  - Haste is the higher of the item's and the effect's.
  - An effect does not grow with the item's tier, and one effect family counts once in a loadout.
  - A ramp with no stated level reads its low end: no source gives a worn effect's level.
  - Not read: the socket of a held copy that is not worn. Procs, focus, clicks and sight count nothing.
- A skill mod is worth its stand-in stat. Offense 5% = 11 Attack is measured and is not called an estimate; the other skills
  use a 0.3 share and say "(est.)". Mods count nothing in "Hit my targets".
- **Attribute caps** hold for the whole character: race and class start, Innate Eminence, and the suggested buffs, then gear.
  Hard cap 510; the reincarnation soft cap is in [alt-advancement.md](alt-advancement.md).
- Only buffs the character can cast now count (owner). The evidence is the spellbook export, casts, gems and level. Unknown is
  not counted. Uncastable spells leave the data before the set is solved, so the rung the player does hold takes the line.
- Item haste is clamped to the haste cap less the player's spell haste before the search, so the search stays exact. Gear
  BEST does not read spell haste.
- Era: a held copy passes the "in the game today" check, never the tab's Era menu.

## Best in slot: the search

- An exact assignment over the cells, then a pass for caps that moves one cell at a time (a local best when a cap binds).
  Branch and bound was tried and blew a 400,000 node budget, because the Any cells count Lore picks twice in the bound.
- The haste of a card is counted only above the best haste of the other cells. At least one haste item is kept unless every
  class is a pure caster (owner: "yes always at least 1 haste item").
- **Copies** (`copiesOf`): Lore one; owned only, the copies owned; otherwise a held item as often as it is held, and an item
  nobody holds once. An arrow has no limit (a stack). A test fixture that wants two of one item passes `held`.
- With one copy and equal cells, the item is placed in its named slot before an Any slot, and a worn item stays where it is
  worn. The remainder of the caps or targets moves with the item, or a card reads its own stats as already given.
- **A lock is a very large priority, not a shorter list.** Narrowing the cell's list does not lock: the search may leave a
  cell empty, so a one-hander set beat a locked two-hander. Two locks on one item nobody holds must both stand.
- The search must see the top 12 of each weapon kind. Cut before splitting by kind, twelve two-handers left the one-hander
  set with no main hand.
- Rearranging picks costs nothing except a weapon's ratio, which an Any slot does not count; the total says so.
- **Hit my targets** returns the same sheet with target readings. It never scores below the tier sheet's own loadout and
  comes within about 2% of a proven upper bound. It costs 50 to 120 ms over the tier sheet. Its resists do not know the race's
  own resists.
- The Hands weapon is tried as a second whole search (about 40 ms more on a Monk sheet).

## Best in slot: the player's choices

- **Locks** (owner: "i want this item always in this slot"): one a cell; a Lore item in one cell; a two-hander and a Secondary
  lock exclude each other, the newer wins; never Ammo. A lock beats the gates, in its own cell only. A lock that cannot be
  met says so on its card. Lock and Exclude undo each other.
- **Rearranging**: only between cells both items fit; never Ammo; a two-hander never trades; a locked card never moves. The
  arrangement is stored with the picks it was made on, and waits when the sheet changes.
- Reset board keeps the locks, the excluded items and the arrangement (owner, for the locks).
- The Pet Den's sheet has no locks (owner).
- Targets are stored as typed; `aimsFor` is only a reading. A joined Resists target is the average of the ones set, never a fifth
  of their sum.
- `pastCapPoints` takes a folded attribute's surplus (STA is inside HP) off what the chip's cap left, not twice.

## Best in slot: a worn item's own rank

One rule for this sheet and the Pet Den's, `shared/planner/ownRank.ts` (Malkil, 2026-12-28).

- **"Keep higher ranks" is one reading, not a label.** An equipped copy above the slider is read at its own rank by the
  search, the scores, the totals and the worn side alike (`GearRow.ownRank` marks the row). Never show a rank the score was not worked out at.
- Each worn cell reads its own copy. In a cell where it is not worn, a worn item keeps its rank only while no more copies are held than
  worn; otherwise the bag's copy would borrow it. So one item can score differently in two cells: compare `Scored` per cell, never by key.
- Its own rank brings its own Amplification (`gearCompare.sheetWornCell`).
- **A worn +11 with its Amplification slot filled is read amplified as a pick too**, whatever the switch and the Amplified box say
  (`GearRow.ownAmplified`): what is worn counts its own slot, and an amplification cannot be moved. So the Worn line and the
  pick of one item in one cell always read the same, and it can hold a slot against an item read un-amplified. To compare both
  amplified, tick the box.
- **An item is compared for itself: another item's exaltation in its Worn socket counts on neither side** (owner, 2026-12-28), because
  it can be moved to whatever replaces the item. The worn copy is read with its own worn effect, in the scores, the totals, the caps, haste,
  targets and the Zone page's upgrades. The card, the hover and a line under the totals say what is left out (`WornCell.leftOut`).
  An amplification, another item's too, cannot be moved, so it stays counted. The Gear hover and the Character tab show what is really worn.
- **An emptied Worn socket: the pick in that place reads that very copy, without its own worn effect** (`GearRow.ownEmptied`, ownRank.ts
  rule 4). The card and the hover say so. The item's own exaltation in its own socket reads as the item itself (`gearCompare.ownSocket`).
- Look up a socketed exaltation with `wornEffect.exaltationRecord`: a few items are listed only as "<name> (Exaltation)".
- The Zone page's upgrades follow the switch, because they read this sheet. The Gear table and BEST stay at the slider.
- "Can be upgraded" (purple) is judged only for a pick worn in that very cell, so it never meets amber.
- **Never say it when the log has merged that item higher since the export or the pet's check was read** (`mergedSince`, from the `itemTiers`
  module). Which copy was merged is not known, so the worn one's rank is not either. Only a merge raises a rank, so an old check with no later
  merge still holds. A name with no `+N` is +0: the game always prints the rank above it.

## Best in slot: the Amplification line

Each pick and Next best row names the best exaltation for its +11 Amplification slot (Malkil, 2027-01-01). The choice is
`shared/planner/bisAmplify.ts`, the words `gear/bisAmplifyText.ts`.

- The item is read at +11 with each exaltation, whatever the slider says, and scored by the sheet's own `cellScore` in its cell (damage
  first where the board ranks so). Its own stands on a tie.
- **A weapon exaltation's damage follows the host's delay** (MEASURED.md, "The Amplification slot at +11"), so the best donor is the best
  ratio, not the biggest DMG. Windstriker's adds 3 to a Wind Saber, as its own does; it wins there by HP and STR.
  Malkil's ask says the damage stays the donor's own in any host (flat). The windows in
  `../../screenshots/2026-12-22-amplification-donors/` (added 2026-12-22; the day they were taken is not recorded) say it is scaled:

  | Picture | Host (delay) | Donor (delay) | DMG empty | DMG with it | Scaled says | Flat says |
  |---|---|---|---|---|---|---|
  | 08, 10 | Wind Saber (22) | Windstriker (60) | 27 | **30** | 30 | 36 |
  | 02 | Arydryidriyorn (21) | Gnoll Slayer (40) | 25 | **27** | 27 | 28 |
  | 01, 03 | Gnoll Slayer (40) | Hammer of Exoneration (60) | 31 | **32** | 32 | 32 |
  | 01 | Gnoll Slayer (40) | Arydryidriyorn (21) | 31 | **36** | 36 | 33 |
  | 05, 06 | Windstriker (60) | Wind Saber (22) | 94 | **101** | 101 | 97 |
  | 03 | Hammer of Exoneration (60) | Gnoll Slayer (40) | 8, worked out | **12** | 12 | 11 |

  Five of the six tell the two apart, and all five are scaled; the first is the pair Malkil named. Flat would also name another winner:
  the Drolvarg Warbow (delay 70) in the bows, the Blackstone Maul or the Cruel Chain Whip on some melee weapons. The sheet's words
  make no damage claim.
- **It is advice: no score or total counts another item's exaltation**, as with the other sockets. The Amplified box still reads each
  item with its own, or with the donor picked there.
- A donor passes the sheet's gate (`bisAdmits`, so Owned only and Exclude hold), can reach +11, and passes the socket rules
  (`planner/rules.ts`). A lock lets an item into its own cell only, never in as a donor.
- No line on Ammo or on an item that cannot be upgraded. While an empty hand swings the Hands weapon, no exaltation that lowers
  its DMG is named, because that cell's score does not see the damage.
- Not known: whether making or moving the exaltation uses the item up, so one item may be named in several cells.
- Cost: about 40 ms for a sheet, kept with it. Donors another one covers are dropped first; the unit test compares with the long way.

## Best in slot: speed

- The sheet is kept across tab switches in `lib/kept.ts` slots and warmed 5 s after the engine is up (owner: "best in slot
  page loads REALLY slow"). Measurements and how to repeat them: `audits/2026-12-15-bis-speed.md`.
- A new option of the sheet goes into the base slot's key and into `BisWarmSheet` too; `tests/bisSheetKept.test.mts` fails
  otherwise.
- The warm-up has no clock: nothing moved, no work.
- The logged skills in the keys are only those the melee model reads (`meleeSkillsOf`). A new skill read there joins `MELEE_SKILLS`, or the
  sheet never sees it. Before, each Fishing raise ran the search again (about 370 ms in Node).
- Trap: a hook that starts empty on each mount and answers later (the spellbook, the stacking rows) runs the whole search
  again on each visit. Start it from its last answer.
- Any change to the search is compared with those figures; the plan (candidates and choice) is the dear part and
  `readBisSheet` the cheap one. An arrangement must only read again.
- The Pet Den's sheet key (`petSheetKey`) must hold every input. Its test changes each input in turn.

## Best in slot: the screen

- Shared pieces with the Pet Den's sheet are in `gear/BisParts.tsx`; change them there.
- **Names never break inside a word** (owner: "NEVER happens again!"). The name column has no `minWidth: 0` and no
  `overflowWrap: 'anywhere'`; a long name wraps at a space, and a Next best row's marks and place chip go under a name they do
  not fit beside.
- **The number of columns follows the room there is, never the items, switches, slider or filters** (owner, 2026-12-28, "why does turning
  on keep higher ranks make this change to larger widths"). One least card width for both sheets, `SHEET_CARD_MIN` in `BisParts.tsx`,
  with the share of item names it holds on one line; measure again before changing it. It was once worked out from the listed names:
  do not go back. Guard: e2e `cardColumnSteps.mts`.
- **Cards line up in rows** (owner, on staggered tops: "ewwww ugly", and on a stretched empty row before that). An open card
  hangs over the rows below instead of stretching its row (`lib/AlignedGrid.tsx`). Packed columns were tried and refused.
- The page must not scroll sideways: a wide table scrolls in its own box. An `overflow: hidden` box still scrolls on a drag
  select or focus. Guards for all three are in `tests/e2e/pageGuards.mts`. If a player's picture looks cut on the left, ask
  for the whole window first: a crop looks the same.
- The toolbar explains nothing in place (owner: "so it uses less words"): a sentence goes in the control's hover or info icon.
- A hover shows what is; how a number was made waits behind Details (owner: "too much going on here").
- **A menu or a button's tooltip is never under the compare hover.** The compare stays shut while the pointer is on a button,
  a menu is open or a card is dragged (`lib/quietHover.tsx`). A menu's backdrop takes the pointer, so the button never gets
  its mouse-leave; forget "on the button" when the menu opens or closes, or the hover stays dead. MUI's open timer calls the
  `onOpen` of the render it started in, so `onOpen` reads "on a button" from a ref, never from that render's state.
- Lint forbids `.filter` over gear rows in the renderer: filter in the shared model.
- `tests/e2e/bisPageProbe.mts` is a diagnostic for sideways scroll on a real player's export, not a spec.
- Not built: effect chips, a "My tier list" focus on Recommended and Void motes, boards per character, the Lore Group rule.

## Void motes

A Void-Touched Potential adds one whole tier to an item, three a week from raids. The tab ranks what is worn by gain x hours
of play the mote saves. Constants with their measurements: `SUPPLY` (`itemSupply.ts`), `MOTE_RULES` (`voidMotes.ts`) and
`plans/DONE/2026-11-19-void-mote-ranking.md`.

- **+10 to +11 is ranked too** (owner, 2026-12-16). It takes a Void Fragment of the Beyond and one more void mote; copies and
  ordinary motes never buy it. So every worn +10 is priced the same, at 512 points, and ranks by what +11 gains. A Fragment is
  planned below +10 only when no worn +10 gains from one.
- It has its own tab and never goes back on the Gear tab (owner): it asks about what is worn, not the catalog.
- **It is an estimate.** Neither the wiki nor the game gives drop rates. What was assumed is listed in `supply.assumed`; never show a
  figure from it as measured.
- `moteShare` (0.05) decides whether the drops count at all. At 0.5, ordinary motes swamped every scarce item and the tier
  alone ordered the list. After changing it or the runs a week, replay the owner's export and the week in the plan's
  "Review".
- `GearRow.quest` means the item is used in a quest, not that a quest gives it.
- Named or common is read from the mob's name (`isNamed`): the wiki's Named Mobs category has 30 pages, with `a beggar`
  among them. Item pages write `Cazic Thule (God)`; `mobKey` folds it.
- Not modelled: spells (a mote lifts those too), banked progress, an item about to be replaced, the player's own loot.
- The empty text needs two answers: the gear index and the inventory. `compare.ready` is the inventory's only. While the index
  loads, every worn item is skipped, so "no worn piece is below +11" may be said only on the last branch of `moteEmptyText`. For
  the same reason `moteUnranked` names nothing while the index is empty.
- Whether a Proc socket counts asks the cell (`equipSlotOf(host.slot)`), never the item's own first slot: an off-hand item in an
  Any slot is not in a weapon hand.
- Weekly reruns (`SUPPLY.lockoutRerunsPerWeek`, 6) apply to `RERUN_BOSSES` and the items of `RERUN_FAVOURS` only.

## Exaltations and sockets

- **Every socket rule has one home, `shared/planner/rules.ts`**: which exaltation fits which host (`slotFits`), the classes
  left (`socketedClasses`, `socketUsableBy`), the slots left (`narrowedSlots`), proc seats (`procSeatSwings`). Owner:
  "Exaltation rules in general should already exist and apply right?" Socket facts: MEASURED.md, "Exaltations".
- The list hides what your class could not use once socketed, and says how many, with a link to show them.
- An effect with no focus rule or limit counts as helping anyone. A pet focus is recognised by the pet's name, because the
  list writes most necromancer summons as `Summon Pet:`. Spell kind and level limits are not checked: that would hide
  exaltations that help.
- Ranks of one focus family carry the same percent and differ by the spell level they reach, so the level is always shown.
- The board optimizer seats the most families at the highest tiers (a matching, `socketOptimize.ts`). Never invent a value
  across families: a contested seat is named "your call".
- Wanted families go first in the player's order, and an empty list must give the plan as without the feature
  (`tests/socketWanted.test.mts`). A wanted family that got no seat shows one reason, never "or".
- A lock fixes its family only at its own tier or below. Fixing the whole family pulled out a rank II beside a locked I.
- The Character tab and the Pets tab share one stock: what your plan uses is not offered to the pet.
- Advice in the chips and the panel comes from one computation (`useSocketAdvice`).
- Open: whether taking an exaltation out loses anything (never claim either way); the owned filter's choice is not kept
  when the tab closes.
- An empty donor class list reads "its page states no class list"; the socket is still refused.
