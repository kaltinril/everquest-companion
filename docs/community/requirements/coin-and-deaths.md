# coin-and-deaths: what was asked for

Every request this feature has taken, newest at the bottom. Read it before changing the feature;
nothing listed here is removed or narrowed without the owner's word (RULES.md, rule 19).

| Date | Asked by | The ask | Status |
| --- | --- | --- | --- |
| 2026-10-10 | owner | Coin income and deaths from the log, shown inside an existing tab (too small for a tab of their own). | built (Leveling tab range stats: coin chip with pp/hr, deaths chip with killers on hover, Coin and Deaths zone columns) |
| 2026-10-10 | owner | Coin counts what the log says was received: corpse coin and the coin auto-sold loot was sold for. | built (vendor sales count too) |
| 2026-10-13 | owner | Coin per hour on the XP overlay, beside XP, AA and motes. | built (a Coin row: pp/hr on the overlay's hour, the total beside it, its own footer toggle) |
| 2026-10-13 | owner | Anything looted in a zone counts toward that zone's platinum per hour; a vendor sale of loot carried out of a zone is that zone's income. | built: each sale credits the oldest kept loot of that item still unsold, whole (a stack is one), at that loot's time; a sale with no such loot stays where it happened |
| 2026-10-16 | owner (bug hunt, 2026-10-16) | A destroyed item stayed queued, so a later sale of that item was credited to the destroyed copy's zone. | built (a destroy removes the oldest pending loot of the item) |
| 2026-11-12 | owner | The XP overlay shows Fragments of Potential as well as Motes of Potential: the same ranks, separate items. | built: one row per fragment rank, labelled "<rank> frag", under the motes toggle; never added to the mote counts |
| 2027-01-01 | review | Coin totals and rates read low once a log held more than 20,000 coin lines: the oldest were deleted, and the XP overlay and the Leveling guide's Gold did not say so. | fixed: the oldest lines are merged into short stretches of time, never deleted (`progression_coin.rs`; how exact: agent/areas/leveling.md, "Rates") |
