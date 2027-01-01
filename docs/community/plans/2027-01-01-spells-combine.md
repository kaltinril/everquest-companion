# Spell sets in one screen (fork #64)

**Status:** built 2027-01-01, merged, seen in the e2e harness only. What was kept, and how it was checked: [No-loss check](#no-loss-check).
Mockup: [spells-combine-mockup.html](2027-01-01-spells-combine/spells-combine-mockup.html).

LeBigNasty asked on fork #64 for the three tabs to become one or two: start from saved or suggested, then drag to reorder, and default to the
current loadout. The owner kept the three tabs on 2027-01-01 when **Edit this set** shipped (0.1.93), and then agreed to combine them the same day (his answers are at the end).

## Recommendation

One screen, no tabs inside **Spell sets**. Left: what to start from, the suggested sets and the saved sets in one list. Middle: the set
itself, always editable. Right: the spells to pick from, which is today's Spell Lines list.

- It extends Spells > Spell sets. It reads what the three panes read now: `suggestSpellSet`, `spellLineReference`, the staged sets.
- Links stay: the Buffs tab's chip opens it on Buffs, and the Spell set overlay keeps its feed.

## The tabs before

Spells > **Spell sets** has three: **Suggested**, **Saved Set Workbench**, **Spell Lines** (`SpellLinesView.tsx`; stored ids `lines`, `sets`, `ref`).
The player's "spell lines" is the third, as their screenshot shows.

| Tab | Does | Only here | Linked from |
| --- | --- | --- | --- |
| Suggested | Best spells per kind for the classes and level; save, overwrite, compare | Options, totals, stacking, left out, missing, next motes, Swap and Exclude | Buffs tab chip; a stored view of the old Loadout tab; the palette's "change" |
| Saved Set Workbench | The sets in the game file: gems, names, delete, copy | Drag, file picker, find, + New, Copy in, Copies, look-alike tags | Edit this set; Edit in the unsent bar |
| Spell Lines | The newest spell of each line, by job | "next: X at level", "Only spells in a line" | nothing |

**True overlap:**

- The workbench palette works out the same suggested sets again, and its "All" is the Spell Lines list without the "next" words.
- A spell can be replaced in two ways: Swap on Suggested (kept as a rule), a click on the workbench (this set only).
- Classes and level are drawn twice, and the workbench sends you to Suggested to change them.
- The unsent bar is on two tabs.

**State kept today:** view picks in `eq.spells.setsView`; classes in `eq.spells.loadout.classes.byCharacter`; picks and exclusions in
`eq.spells.setPicks.byCharacter`; the group per machine. Typed level, Undead and staged edits are in memory only. All stay, except the class
pick (below).

## Layouts weighed

| Layout | For | Against |
| --- | --- | --- |
| **A. One screen** (recommended) | One place to start, edit and compare; no second palette; the spell list is beside the set that uses it | The biggest change; at 900 px the left list goes behind a button |
| B. Two tabs: Sets, and Spell Lines | Keeps the 2026-12-01 ruling on the long list | Still two copies of one list: the editor needs it beside the gems anyway |
| C. Three tabs, more links | Cheapest | Does not answer the report; 0.1.93 was this step |

## Where everything goes

| Today | New place |
| --- | --- |
| Suggested: Buffs, Permanent, Heals, Combat, Pet | Left list, top, with their counts |
| Classes and level, Change, detected chip, use my level | Top line, once |
| Options (Undead, Mote up, Hide missing, Simulate upgrade, Show ranks, Group) and their chips | Top line, unchanged |
| Gem row: number, icon, rank, level, job, figures, tags, details | Middle. Saved sets get the same row |
| Name box, Save as new set, Overwrite, Copy as text | Middle, over the gems. Copy as text works on one saved set too |
| Edit this set | Gone as a button: every set is editable where it is. A changed suggestion says "changed by you, not saved", with Back to suggested |
| Swap | Click the gem, then a spell on the right; spells of the same job come first. "Always suggest it" keeps it as a rule, as Swap does now |
| Undo on a swapped gem; picks that cannot stand, with Remove | The same words, in the gem row and over the list |
| Exclude, Put back, Put all back | Same place, on suggestions |
| Compare fold, its picker, Overwrite, matching spells | Same fold. New: a saved set compares with the suggestion too, and each line has Use or Keep mine |
| Missing and Next motes folds | Same folds |
| Totals, stacking line, group blocks, Left out | Totals becomes a fold; the rest stay under the gems |
| "Saved as X, not in the game yet", its name box and Edit | Gone: after a save the new set is the one open, with its name box |
| Spells left out of a save because the spell file lacks them | The same note, over the gems |
| Unsent bar: count, Undo, Undo all, Send to game, warnings, answers | Top of the middle, once, still one game file at a time |
| Character file, "K of 60", Find a set, + New, Copy in, Copies (with Copy as text for the file), beta chip | Left list, over the saved sets |
| Set rows: tick, dot, look-alike tag, count; Delete several | Left list. New: a tick for all |
| Rename, Duplicate, Delete, look-alike line | Middle, on a saved set |
| Gems: click, empty, drag to swap | Same. New: dropping between two gems moves the spell there; Alt and the arrows do it from the keyboard |
| Palette: suggested kinds, All, search, faded spells, hover cards | Right panel, one picker and one search |
| New set from it, Fill with it | Open the suggested set, then Save as new set or Overwrite |
| Spell Lines: jobs with counts, level, casters, line, next, Only spells in a line | Right panel, "Spell lines: all" |
| The game's own "Save Set" tip; the no-file, no-class and no-spell-file messages | Same words, in the panel they are about |

Clicks stay as built for the owner's 2026-12-01 ask: saving a suggestion is 1, changing a gem is 2.

The mockup leaves out or only names: Put all back, the picks that cannot stand, the stacking line, the group blocks, the beta chip, the
look-alike line in the middle, the insides of Next motes and Copies, and the error messages. They are to be kept in the build.

## The open half of fork #44: which spells the palette shows

typical-usual-chaos asked for three scopes. The layout covers all three, in one picker at the top of the right panel:

| Asked | Here |
| --- | --- |
| This build: the detected classes | "your classes", the default; it follows the top line |
| Up to 3 classes, saved with each set | "this set": a saved set keeps its own classes. A set saved from a suggestion remembers the classes it was made for |
| All spells, with class and level shown | "all classes" |

- With it, a player edits another build's set without touching the top line, so fewer old picks are left behind.
- The set's comparison uses its own classes too.
- The game file has no room for classes, so the app keeps them, by character file and set name. They follow a rename made in the app; a rename in game loses them. This is the
  player's own pick or the classes a set was made from, never a guess, so it does not go against "no class label on a loadout file".
- `searchSpells` already searches every class when given none, and returns class and level. It stops at 30 hits. The full list for all classes is
  long, so the app asks for a search first.

## Decisions this changed

1. 2026-12-01, tab names "Suggested \| Saved Set Workbench \| Spell Lines": the names go.
2. 2026-12-01, "way too much information on 1 tab ... side/by/side or a different tab": the line list comes back beside the set, in its own
   scroll box, about 11 rows at a time.
3. 2027-01-01, the three tabs stay.
4. 2026-11-19 and 2026-12-01, picked classes are kept per character and across restarts: a pick ends when the loadout changes.
5. 2026-12-27, Swap is a standing pick: a replaced gem counts for this set only, until "Always suggest it".

Kept: spells come first, one Send button, the name editable before saving, newer spell wins, staged until Send.

## Why other classes were shown

An old class pick, not a detection fault. In the screenshot the chip "detected: Druid, Shadow Knight, Wizard" stands beside SHM / PAL / ROG.
`useLoadoutClasses` (`LoadoutClasses.tsx`) shows that chip, outside the open picker, only when a stored pick differs from detection, and a stored
pick never ends by itself. So a pick made for an earlier loadout stays through swaps and restarts.

Two ways it can reach a character nobody picked for: a pick made while no character is attached is stored under `*`, and every character with no
pick of its own reads it (`ownClassPin`, `spellParty.ts`); so does the single pick from before picks were per character. Which one the reporter hit
cannot be told from the screenshot.

**Fixed 2027-01-01** (branch `spells-small-fixes`, merged): a pick ends when another loadout is detected, and no longer reaches another character
(`shared/loadoutPins.ts`).

The save target has a like weakness: until a file is picked, `shownFile` takes the character's lowest-numbered loadout file, and nothing read so far
says which loadout is on. The file must stay visible and be the player's pick.

## The other asks in #64

**Rogue poisons.** Fixed 2027-01-01 (`spells-small-fixes`): all 20 are in the lists, and Permanent names one utility poison. What was found:

- The client file has 20. `spells.json` has a page for each, but only 9 state a class, so Spell Lines and the suggestions know 9. The other 11, all the
  venoms among them, are found only by typing their name in the palette.
- They are disciplines: `classes.json` lists them so, and column 99 of `spells_us.txt` is 2 for these 20 and no other player ability, 0 for every
  spell. So they very likely cannot go in a gem.
- **Settled 2027-01-01** by the player: "They are abilities, not spells. They have hotkeys and do go on spell effects, but not spell gems." Branch
  `poison-no-gem`: no set gives one a gem, and Permanent names them under its gems (areas/spells.md, "Rogue poisons").

**Lifetap proc for SHD / DRU / WIZ.** It was suggested, but not where or how the player looks. Fixed 2027-01-01 (`spells-small-fixes`): the row says
"Weapon proc (lifetap)", and Combat's "left out" names it. What was found:

- Permanent holds Scream of Death at 43 and Vampiric Embrace at 30 (run with the real spell file). They are learned at 37 and 15. The row says only
  "Weapon proc".
- The game's text for both: "a vampiric property, allowing a chance to steal life from your target".
- Combat does not name it. Shroud of Death (55) is marked Velious, so it is out of era.
- A Combat gem for it would go against the split between lasting and timed buffs, so it has none.

**Clear all sets on all characters.** Built 2027-01-01 on the owner's word, without waiting for the in-game tests: areas/spells.md, "Clear all
sets…". It is one button, `<ClearSpellSets files={files} />`, and the new screen has it under the saved sets in the left list. What was weighed before:

- The write code accepts an empty list of sets by reading; no test covers it. Needed: a window that lists every file with its set count and a tick, two
  warnings, and a loop in main. About 6 files and tests.
- Rules that apply ([areas/spells.md](../agent/areas/spells.md)): the game and launcher fully closed; the file unchanged since it was read; a forced copy
  first, or no write; read back, and put back when wrong; only `[SpellLoadouts]` changes; nothing live.
- For many files: check all of them before the first write; write one by one; stop at the first failure and say which were cleared. It cannot be all or
  nothing. Red button. Offer "Put them all back" from the copies. Only the first copy and the newest 20 are kept.
- Unsent edits for a file must be sent or dropped first.
- **Not before in-game tests (a) and (c)** of the [spell sets plan](BASICALLY_DONE/2026-11-29-spell-sets.md): no delete or restore by the app has been
  checked in the game.
- The cheap half is in the mockup: a tick for all sets of one file, through the normal Send.

## Build

One pass, one release, with a What's new line (RULES.md, rule 23.2). Sizes are estimates.

1. The class pick that ends with the loadout: about 3 files and tests.
2. The screen, about 20 to 25 files: `SpellLinesView`, `SavedSpellSets`, `SuggestedSpellSet`, `SuggestedHead`, `SuggestedSave`, `SuggestedGemRow`,
   `SuggestedSwap`, `SpellSetList`, `SpellSetSlots`, `SpellSetPalette`, `SpellSetSendBar`, `spellSetsViewPicks`, `spellSetStageStore`, `spellSetStage`,
   the Buffs chip, 3 or 4 new parts, and 2 or 3 unit test files. The main process, the set builder and the file write do not change. `moveGem`
   (`spellSetsEdit.ts`) already moves a gem and has a test; nothing in the app uses it.
3. The classes kept with a set (fork #44): about 4 files and tests.
4. The app test: `spell-sets.e2e.mts` and its five helper files (about 1,450 lines) open panes by name, so most steps change.
5. A stored `pane` of `sets` opens the last saved set, `ref` the first view.
6. STYLE_GUIDE checks: the app's own controls, `SpellTooltip` and icons, 900 x 600, keyboard.

A changed suggestion is a new kind of state: in memory, per character, classes and kind, not per level (`spellSetDraft.ts`). Another class pick has its own. Saved sets carry no figures today, so the shared row needs each spell looked up at the player's level.

## The owner's answers, 2027-01-01

1. One screen as in the mockup, replacing the three tabs? "as long as we don't lose functionliaty or give a worse UI/UX experience".
2. Picked classes go back to your loadout when it changes? "sure".
3. A spell replaced in a suggested set counts for this set only, with "Always suggest it"? "sure".
4. Clear all sets on all characters: no waiting for the in-game tests. Two questions and something to type; the player can test it.

## No-loss check

How each row was checked: **E** a step of the app test (`spell-sets`, `spell-sets-clear`), **U** a unit test, **P** a picture looked at, **C** read in the
code only.

**Different from before, or a click more:**

- A suggested gem's spell page is opened from the row's details: 2 clicks, was 1. The spell list has a page button on each row.
- Clicking the open suggested kind no longer closes it. Buffs is open on the first visit, where the lines list was.
- Three columns need about 1,290 px of window with the app menu open. Below that the left list is behind a "Sets: X" button.
- In a small window the spell list goes under the set while the Next motes table is open.
- Swap's own list is gone. Its older castable spells are in the spell list under "Older spells too", and its standing pick is "Always suggest it".
- "Hide missing" now counts in the spell list's suggested sets too; the old palette did not follow it.

| Function | Checked |
| --- | --- |
| Suggested kinds with counts; Pet only for a class that has one | E, P |
| Classes and level, Change, use my level; detected chip, pick that ends with the loadout | E |
| Undead, Hide missing, Simulate upgrade, Show ranks and their chips | E |
| Mote up higher spells; Group | U for the rules, group strip present in E |
| Gem row: number, level, figures, tags, details. Icons | E, P. Icons C: the test has no game client |
| Name box, Save as new set, Overwrite, Undo of each | E |
| Copy as text, for a suggestion, a saved set and a file | U for a suggestion's text, E for the button; not pressed, it would write the owner's clipboard. The other two C |
| Edit this set (now: every set is edited where it is) | E |
| Swap (now: gem, then spell), "Always suggest it", Undo | E, U |
| Picks that cannot stand, with Remove | E, U |
| Exclude, Put back, Put all back | E |
| Compare, its picker, matching spells, older rungs; a saved set against a suggestion | E, U, P |
| Missing; Next motes with its table, column widths, ranks, link to Upgrades | E, P |
| Totals, stacking line and stacking notes | E |
| Left out, and why | E, P |
| Spells left out of a save | U |
| Unsent bar: count, Undo, Undo all, Send, warnings, answers, another file's changes | E, U |
| Character file, "K of 60", Find a set, + New, Copy in, Duplicate, look-alikes | E |
| Copies, Back up sets, Restore this copy | E, byte for byte |
| Clear all sets… | E, byte for byte |
| Rename, Delete, Delete several, Tick all | E |
| Gems: click, empty, drag to swap; new: drop between two, Alt and the arrows, Delete, Enter to the search | E |
| The old palette: kinds, all, search, faded spells with why, hover cards, page link | E, P |
| Spell lines: jobs, level, line, next, Only spells in a line | E |
| Whose spells: yours, this set's, all classes (fork #44) | E, U, P |
| The "Save Set" tip; no character file | E |
| No class, and no spell file, messages | C |
| Buffs tab's chip opens Buffs; Back returns to the same set and search | E |
| Stored picks of the three tabs, standing picks, exclusions | E, U |
| Spell set overlay: suggestion, ranks, not moved by a change for one set | E, P |
| Send: refusals, copy first, only the sets change in the file | E, U; the write code was not touched |

Not checked: the real game, the owner's own files and a screen reader.
