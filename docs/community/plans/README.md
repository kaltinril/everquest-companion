# Plans

One file per piece of work, named `YYYY-MM-DD-<topic>.md`, with an optional folder of the same
name for its evidence (screenshots, sources, mockups). Every plan has a row in
[../agent/INDEX.md](../agent/INDEX.md) saying when to read it.

## Folders

| Where | What |
| --- | --- |
| `plans/` (top level) | Open: phases still to build, or the work is still in progress. |
| [BASICALLY_DONE/](BASICALLY_DONE/) | 90% or more built. Only small leftovers remain, and they are listed below. |
| [DONE/](DONE/) | Built and finished, and still the only home of a decision or a fact. When nothing is left to teach, delete the file: git keeps it. |

A folder with a plan's name holds that plan's evidence. `2026-11-25-aa-window/` and
`2026-11-29-aa-reincarnation/` have no plan: they are evidence for
[../requirements/alt-advancement.md](../requirements/alt-advancement.md) and
[../agent/MEASURED.md](../agent/MEASURED.md). Code links to them, so they stay where they are.
Keep every picture, and say in a `README.md` or `NOTES.md` beside it what each one shows.
`2026-12-01-quests/mockup/` stays: a test and eslint read it.

## Upkeep

When a plan's work lands, update the plan's status line and its INDEX row in the same branch.
When a plan is finished or close to finished, `git mv` it (and its folder) into `DONE/` or
`BASICALLY_DONE/`. Then grep the whole repo for the old path, including code comments, and fix
every link. Relative links inside the moved file gain one `../`. Keep the list below up to date.

## What BASICALLY_DONE still has left

When an item is finished, cross it off here. When a plan has nothing left, move it to `DONE/`.

| Plan | Left |
| --- | --- |
| [2026-10-20-screenshot-to-wiki](BASICALLY_DONE/2026-10-20-screenshot-to-wiki.md) | Local icons across the app; the capture of spell windows; the choice of font reader. |
| [2026-11-19-own-project](BASICALLY_DONE/2026-11-19-own-project.md) | The owner decisions listed in it. |
| [2026-11-20-macro-editor](BASICALLY_DONE/2026-11-20-macro-editor.md) | The in-game send test and the small in-game checks, which the owner runs; the list "Not built" (hotbar repair, a share code, AA marks). |
| [2026-11-20-tradeskills-real-work](BASICALLY_DONE/2026-11-20-tradeskills-real-work.md) | One owner question (the Faction goal); 14 guide recipes the wiki lacks; fishing and foraging pace and zone; a level floor from the achievements export. |
| [2026-11-29-spell-sets](BASICALLY_DONE/2026-11-29-spell-sets.md) | The in-game tests (a) to (e), which the owner runs. |
| [2026-12-01-patch-check](BASICALLY_DONE/2026-12-01-patch-check.md) | A death line with a spell's rank, if one is ever logged; an alert for `Insufficient Endurance` (not asked for). The wiki edits are their own open list: [2026-12-01-patch-wiki](2026-12-01-patch-wiki.md). |
| [2026-12-02-collections](BASICALLY_DONE/2026-12-02-collections.md) | The owner's ruling on reading the install's files; 6 pieces with no wiki page; a done mark for a whole book; what the pet wears. |
| [2026-12-03-quest-map](BASICALLY_DONE/2026-12-03-quest-map.md) | Your own XP rate per zone; wished items from vendors and ground spawns; map settings in Preferences; the next stop on the quest overlay; a check of Kunark's spots and of small windows. |
| [2026-12-04-pets-tab](BASICALLY_DONE/2026-12-04-pets-tab.md) | The five in-game tests, which the owner runs; links from Gear and Best in slot; the names of numbered pets; the ideas the owner holds. |
| [2026-12-08-patch-check](BASICALLY_DONE/2026-12-08-patch-check.md) | Nine lines or windows to look for; Q3, Backstab between tiers. |
| [2026-12-15-patch-check](BASICALLY_DONE/2026-12-15-patch-check.md) | Q4, Sacrifice (the owner); lines, lists and windows to capture; six wiki edits. |
| [2026-12-22-competitor-features](BASICALLY_DONE/2026-12-22-competitor-features.md) | "Needed here" on the Zone & loot overlay; U10, instance charges, once a line shows them; bug rows 8, 9, 11, 20 and 25. |
