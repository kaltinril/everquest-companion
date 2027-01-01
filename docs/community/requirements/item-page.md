# item-page: what was asked for

The Loot tab's page for one item (and the same page as a dialog on the Mobs tab). Newest at the
bottom. Nothing listed here is removed or narrowed without the owner's word (RULES.md, rule 19). The hover card is
`item-hover-cards.md`; the place chips are `loot-place.md`; the recipe icon and the tradeskill links are `skills-tab.md`.

| Date | Asked by | The ask | Status |
| --- | --- | --- | --- |
| 2026-12-16 | owner, after trying a clickable mockup of the page | "eh just have agents go and build it all": the mockup is the spec. Left: the item card, its buttons, "You have N" (where, from the last inventory export), "Sold by". Right: the player's totals, "What it is for" (quests beside recipes), "Who drops it" beside "Where it drops for you", looted over time. | built, seen in the e2e harness only |
| 2026-12-16 | owner, same mockup | Who drops it is ONE list that joins what he saw with what the wiki lists: All / You saw / Only on the wiki, and Most drops / Best chance. | built: a mob both name is one row marked "on the wiki"; of several mobs with one name, the page of the zone it was looted in is the one joined. The Reward Chest is a row, never counted as a mob |
| 2026-12-16 | owner ("what about tradeskills or quests top 5 links?") | Quests and recipes show the first 5 each, then "Show all N"; other long lists the first 8. | built |
| 2026-12-16 | owner, same mockup | Every quest, recipe, recipe skill, mob, zone and merchant is a link that opens the right place in the app, with Back returning here. | built: another item opens in place, and Back walks the items first. In the dialog on the Mobs tab the names stay plain |
| 2026-12-16 | owner, same mockup | Quests and drops from a later expansion go last and are labelled ("comes with Velious"). | built, on zones and merchants too; a later release nobody names reads "in a later expansion" |
| 2026-12-16 | owner, same mockup | Sold by says it plainly when the wiki knows no merchant. | built: "No merchant the wiki knows of." |
| 2026-12-16 | owner, same mockup | Everything the old page and the hover card show stays reachable. | built. The zone colour squares are gone; the db and observed chips became one list with a filter |
| 2026-12-16 | this build's own choice, not asked | The page counts every +N of the item, as the hover card and "You have" do; it counted only the exact name before. | built: "5 looted (2 at +1)" says which. The drop chance counts them all too |
| 2026-12-16 | review of this build, not asked | Numbers the page got wrong. | fixed, each with a test |
| 2026-12-22 | owner, approving Q41 after screenshots of Bone Chips' page showed Who drops it and the new "Reported to the wiki" panel under it naming most mobs twice, with long zone lists and duplicate zones ("Greater Faydark" and "The Greater Faydark", "Lake Nerius" and "Lake Nerius 4 (Refined)") | "sure as long as we can get it looking clean": one pass (RULES.md rule 23, exception 2). The wiki's figure goes onto Who drops it's own rows; the mobs only the wiki reports fold into one line; zone lists at most three, duplicates merged; the mob page's wiki rows laid out the same. | built 2026-12-22, seen in the e2e harness only: "24 times 46% of 52 kills · wiki 70%" on a row, the hover saying it is a share of reported loot, not a chance per kill; "Also reported to the wiki: N mobs" folded; zone lists of three and "+N more"; the mob page the same. Not changed: the player's own Zone table and "The wiki also lists it in" |
