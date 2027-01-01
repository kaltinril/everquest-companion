# Macro editor (fork #11, #12)

Read this before Macros tab work. Built: the library, the character-first page with its buttons, Send to the game file with copies and
Restore, layouts, groups, the Reference section, the hotbars view, side by side. The laws the code follows are in
[../../agent/areas/macros.md](../../agent/areas/macros.md); the asks in [../../requirements/macro-editor.md](../../requirements/macro-editor.md).

## Still owed

- **The test that decides the feature:** with the game and LaunchPad closed, Send a macro to a character, log in, and see it there.
  Spell sets are in the same file and the game reads those only when it starts, so expect to need a full start
  ([areas/spells.md](../../agent/areas/spells.md), "Saved sets").
- Not tried in game: whether an edit of a page 1 macro is written to the file (the app leaves page 1 alone); a macro moved to another
  slot with a hotbar button pointing at it.
- Which of the guides' commands work here (below).

## Not built

- **Hotbar repair:** rewriting `E<n>` when a macro moves. Review warns instead.
- A share code between players.
- Marking the AAs the player owns in the AA list; an `/alt act <name>` hint.
- A zone's waypoint macros made from the app's own mob locations (an idea, nobody asked).
- Taking off or renaming one's own tag; a file watcher; scrolling to the editor in a narrow window; a mark for which page holds changes.

## What the game stores

The format, the limits, the hotbar codes and the AA numbers: [MEASURED.md](../../agent/MEASURED.md), "In-game macros". Also:

- Macros are in `<Character>_<server>_LO<n>.ini`, not in the `UI_` file beside it. An empty line is not written, and keys are not in
  slot order. `<Account>_characters.ini` lists every character as `CharacterN=<name>,<server>`.
- **A hotbar button stores a slot number, no name,** so it fires whatever sits in that slot.
- The game's own Copy UI Settings window has three boxes (Hot Buttons, Loadouts, Socials) and copies every macro from another character,
  all or nothing.
- Its macro window is a list with a search box, a "show blank" box and "New Macro: add a new macro in the first blank slot".
- `/Hotbutton [Name] <Color> [Text]` takes up to 255 characters of text. No message about a macro limit exists. A session that changes no
  macro or hotbar does not rewrite the file.
- Commands named in the game's own text (`eqstr_us.txt`): `/alt act <Ability Activation ID | Name>` (8344), `/memspellslot <Spell Gem Slot>
  <Spell ID | Name>` (10009), `/cast <gem>` or `<name>` (10051), `/doability <skillname>`, the first skill that starts so (13256),
  `/target <name>` or `/target group <number>` (13267), `/help <normal | emote | guild>` (13125). `/help normal` is the game's own full list.

## What public guides say

From guides to the older EverQuest, read 2026-11-20. The app marks these rows `guide`; none is checked in this game (the owner skipped it).

- `/pause N,` before a command: the command runs first, then the wait. N is in tenths of a second, up to about 70 seconds. A macro does
  not wait for a cast to end.
- `%t` is the target's name. `# text` after a command is a comment.
- "If you're logged in while you edit them EQ likes to eat the changes when it logs out." There is no reload in game.
- Players copy macros by copying `[Socials]` lines and renumbering them by hand.
- No other macro editor, share format or import command was found for the unmodified game. The tools that exist are add-ons to a client
  injector, which this app does not touch.
- Macros players share: assist, pet attack with an announce, auto forage, aggro announce, a cure hail, invites, follow on and off, a tell
  reply.
- Sources: eqlegends.wiki/guide/ui-macros, almarsguides.com, everquest.allakhazam.com/wiki/eq:macros, redguides.com threads 83097 and 94565.

## Character-first flow

The owner found the first screen (Library, Sets, Characters) clunky: "feels random". The page now follows one sentence: pick a
character, click a button to edit it, press Send. Keep it that way.

- Two working sections, Characters first, then Library; Reference is a lookup beside them. A character's buttons are there the first time
  the tab sees its file; no "make a set" step.
- The grid is the editor. An empty button offers a new macro or one from the library.
- **An edit changes the macro everywhere it sits.** The editor names where else, and offers "Change only here" (a copy).
- Changes against the game are marked before anything is sent, a removed one too. Nothing reaches the game until Send.
- Layouts are how macros move between characters and how a set is swapped in at the game's limit. Copying a group lands on empty buttons
  and never replaces.
- Undo and Redo cover the library and the layouts, not a send or a restore: those have the dated copies.
- A character's own layout is the set `chosen[fileKey]` points at (`isCharacterLayout`); every other set is a saved layout.

## Writing the game file (P2)

`src/main/macros/gameFileSend.ts`. The rules, in order, stopping at the first that fails:

1. The name is a character file of the folder's own listing, and every macro can be written faithfully (no character above U+00FF, no
   control character, no empty name, no slot off the grid).
2. The game is not running. "Cannot tell" also refuses. The check is the app's own scan; it starts no process
   (`tests/noChildProcess.test.mts`). Anything run from the game folder counts, the launcher too. The owner saw the refusal and said "so
   this is fine".
3. The file is still the one the screen read (sha256).
4. **A copy first** (owner: "We should always backup the ini before the first time we touch it"; it binds an agent's hand edit too). Two
   dated copies beside the ini: the original, made once and never replaced, and the last one before the latest write. No copy, no write.
5. Temp file, flush, rename, read back; put back from the copy when wrong. Only `[Socials]` changes: page 1's keys, lines that are no
   macro key and every other byte stay.

- A restore puts the whole file back, hotbars too, and keeps the current file as the last copy first.
- **A read of the game file is a three-way merge** (`gameMerge.ts`). Without it a macro made in game after the first read showed as removed,
  and a send would have deleted it. A change on both sides keeps the player's and is marked "Changed in game too".
- Known edges: another Windows user's client is not seen; the game could start between the check and the rename; a crash can leave
  `<file>.companion-write.tmp`, which the next send removes; a read while the game writes can show macros as removed until the next read.
- A loadout file is never labelled with classes from `/who` (owner: "do we even care?").
