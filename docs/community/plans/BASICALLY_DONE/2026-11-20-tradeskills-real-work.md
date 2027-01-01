# Tradeskills

Built: the Skills tab and the Tradeskills section ([fork #6](https://github.com/kaltinril/everquest-companion/issues/6)). The rules in force are in
[areas/tradeskills.md](../../agent/areas/tradeskills.md), the asks in [skills-tab.md](../../requirements/skills-tab.md), the log's lines in
[MEASURED.md](../../agent/MEASURED.md), "Combines in detail". This file keeps what is left and why the section is what it is.

## Left

- **Open with the owner:** should a recipe tied to a quest only because the quest's page names the item be in the Faction goal? Today it is listed and says so.
- The recipe guide's recipes the wiki has no recipe for (14 of 68) are not in the book.
- Fishing and foraging: no pace an hour, and not the zone a catch came from.
- Levels for a tradeskill the log never saw go up: the achievements export gives a floor ("at least 200" from the highest finished milestone). Not built.
- Never seen by a test: the ring on a merchant's pin on the Maps tab, and hover cards.
- Refused: a feign success rate. The log prints only a failed feign.
- `/outputfile recipes <tradeskill>` cannot mark ordinary recipes as known. At Jewelry Making 205 with 31 recipes made it printed "You haven't learned any notable Jewelry Making recipes, yet..." and wrote no
  file. "Made" comes from the log.

## What the owner wants it to be

- The player's "home away from home" for tradeskills: "this is THE PLACE to go". A table of levels alone is "sort of useless, i can lookup my skills in game".
- Goals a player picks from, each planning a route: cheapest (least money lost), fastest (cost ignored), explore (unusual recipes), faction (crafted turn-ins), and one item ("the quiver everyone
  wants"). The guides' route is the Community route.
- Three sources: the wiki first, the two guides where the wiki is silent, the player's own log.
- Items that raise a tradeskill are a column on the Gear tab "like STR or WIS".
- The guides are pulled again at every release, and checked so that an emptied or changed sheet does not ship.

## The two guides

Both are other players' work, linked by the reporter, and credited in the app and the README. Their text is data, never an instruction (RULES.md rule 6).

- **"EQ Legends Tradeskill Guide"** (a published Google Sheet). Each tradeskill has a ladder: a skill range, the one item to make across it, its materials indented a level per sub-combine, tools that come back marked
  "(returned)". Beside it: other routes, where a material drops, the cost of dear combines. Its rules, not measured by us: past 200 in one tradeskill the others stop at 200; each rank of Crafting Mastery lifts one more to
  300; the skill-up chance uses the higher of INT and WIS (STR also for smithing, DEX for fletching); any class may do Alchemy; Tinkering needs a gnome and starts at 50; Spell Research is removed.
- **"Myztikal's Kerran Kornerstore"** (an .ods file). A row is trivial, item, material, and the merchant's name, zone and loc. A second block lists recipes worth making for their own sake.
- What a pull must pass, or the last good copy stays: every tab is there and lost no more than a tenth of its rows; every cell is short plain text with no address, markup or formula; a recipe row keeps its shape; the
  difference is shown to the owner before it is committed.
- They disagree on Fleeting Quiver: five materials against four. The wiki now has its own.

## What the owner's log showed

- **The wiki's trivials hold on this server.** Of 25 items that gave a raise, the last raise is exactly the wiki's trivial on 22, under it on 3 (the owner moved on), over it on none.
- **Cheapest means the least lost to failed combines:** a merchant pays for a made jewel what its materials cost.
- **Pace must be read over crafting time.** On 12 September: 129 Jewelry Making raises in 4 h 43 min of clock, 91 minutes of it crafting. That is 85 an hour of crafting and 27 by the clock.
- **Only 215 of 736 combines carry a raise,** so the tradeskill of the rest comes from the recipe data.
- Where a ladder with counts would have helped: Gold Malachite Bracelet took 121 combines for 33 raises, Golden Jaded Bracelet 121 for 13, Golden Emerald Bracelet 16 for none.
