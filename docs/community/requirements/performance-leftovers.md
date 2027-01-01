# performance-leftovers: what was asked for

Every request this feature has taken, newest at the bottom. Read it before changing the feature;
nothing listed here is removed or narrowed without the owner's word (RULES.md, rule 19). Source: audits/2026-10-20-performance-review.md.

| Date | Asked by | The ask | Status |
| --- | --- | --- | --- |
| 2026-10-29 | owner | Do the performance review's leftovers ("performance improvements are good"): the engine "met" module (loot/kills stop re-fetching per kill) and one engine connection served in order. | built: a kill no longer re-reads loot and kills (~7.4 MB to ~15 KB). The one-connection item was measured and not built (audit, "Done 2026-10-29") |
| 2026-11-21 | backlog (open-work item 6) | A pickup does not re-send the whole loot history to each window. | step 1 built the same day (next row); the later steps are not built: `plans/2026-11-21-loot-append-frames.md` |
| 2026-11-21 | owner ("if we can fix lag and make things better for a user do it as long as it doesn't compromise correctness") | A pickup does not re-send the whole loot history; a window's ledger is never spliced, reordered, duplicated or stale. | step 1 built 2026-11-21: append frames for the main window and XP overlay, no engine change. Unit tests and a seeded walk against a full read pass. Covered since by the e2e `loot-append`; the time before and after is not measured |
| 2026-12-12 | owner | "check for performance issues on the raid target tab and other tabs" | built, not seen on screen. Left: By class loadout still redraws its cards on a cast |
| 2026-12-12 | owner | the same ask ("check for performance issues on the raid target tab and other tabs"), the second list: what the measuring pass found | built, not seen on screen: Raid Targets, Pets, Loot, Factions, Quests, World map and Best in slot. Known limit: Find on the page cannot see a storage row that is not drawn, as in the other long tables. Left: Pets works out Best gear's plan again on every return (about 80 ms); Currencies, Plane of Sky counts and Tradeskills still ask for the held places per row (`WhereTip`) |
