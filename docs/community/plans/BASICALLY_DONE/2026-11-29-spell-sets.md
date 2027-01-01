# Spell sets and the newest spell of each line (fork #13)

Built and released: the suggested set, the newest spell of each line, the Saved Set Workbench with its write to the game file, the copies,
the overlay. How it works and its traps: [../../agent/areas/spells.md](../../agent/areas/spells.md); the asks:
[../../requirements/spell-sets.md](../../requirements/spell-sets.md). Left: the in-game tests, all owed by the owner.

## In-game tests owed

- (a) With the game and launcher closed, rename a set, change a gem and delete a set in the workbench, Send, start the game, load the
  changed set: are the gems right and the deleted set gone?
- (b) Delete a set in the middle and send, so the sets after it move up a slot: does the game list every set and save cleanly again?
- (c) Restore a copy, start the game, load a restored set.
- (d) Save a set in game after a send: does the game keep the editor's other sets?
- (e) Does the game keep a set name longer than 15 characters? (It raises the editor's limit.)
- (f) Clear all sets for one character (2027-01-01, fork #64), start the game: does it show no sets, and save a new one cleanly? Then (c).
- Never tried: whether the file is written at the moment a set is saved; whether Copy UI Settings, "Loadouts", copies spell sets; the gem
  count below level 50 (14 at 50); what number the limit message says at a 61st set; whether `/memspellset <index>` is the file's slot number.

Not built: dragging whole sets; a check per gem that the level can memorize it.

## What the game stores

Measured 2026-11-29 on four files of the owner's install, 20 and 27 sets each.

- `<Character>_<server>_LO<n>.ini`, section `[SpellLoadouts]`: the macros' file, not the `UI_` one. CRLF, Latin-1.
- `SpellLoadout<N>.inuse=1|0` for N = 1 to 60 comes first, in order. Then, for each slot in use, `.name=` and `.slot1=` to `.slot14=`. An
  empty gem is `-1`. A slot not in use writes no name and no gems. So the limit is taken to be 60 sets; the game's message ("You have
  reached the limit of %1 spell sets") gives no number.
- A gem is the spell's id in the player's `spells_us.txt`, field 0 (158 is Stamina). The game's own spells run from about 74000.
- **The game sorts the sets by name, case folded, when it saves,** and leaves no gaps (95 sets, 39 saves). A set's number therefore moves
  when another is added.
- Names keep spaces, colons and case. No length limit is in the UI files or the message table.
- `/memspellset < index | partial name >`. The log prints `Spell set X saved.`, `loaded.`, `deleted.`
- **The game has its own guard against saving over a set:** Options > Automations > "Save Set" (`SaveSetConfirm=1` in `eqclient.ini`).
- No file names the classes of a loadout. Guessing them from `/who` rows and file times was built and removed: it was wrong on the owner's
  own file.

**When the game reads and writes it** (the owner in game, the file edited beside it, 2026-11-29):

- An edit while logged in is not seen by loading the set again, nor after a camp to character select. After a full quit and start it is.
- After a camp the gems are the ones last memorized, not a set, so a test must load the set.
- The game did not write over the edit on a load, a camp or a quit. It writes the file when a set is saved.

## Choices in the spell data

Pinned by `tests/spellLinesOddities.test.mts`.

- A `Self` spell's Decrease Hitpoints is the caster's cost, not damage (Cannibalize, Mana Conversion, Modulation, the Lich family).
- A flat Increase Hitpoints beside an Increase Max HP of the same number is the buff filling itself, not a heal (Temperance, Harnessing of
  Spirit).
- The Shrew spells are 30% speed plus Ultravision, another buff than Spirit of Wolf: never one line.
- A target type that names a kind of creature (Undead, Animal, Summoned ...) ranks after every general spell and says "undead only".
- Twenty-seven line names are shared between classes, each class with its own rungs. That is right.
- One-offs on purpose: Promised Renewal, Feedback, Elnerick's Entombment of Ice.
- Left for a separate pass: 24 line members whose names the catalog no longer has (`Torbas Poison Blast` against `Torbas' Poison Blast`,
  rogue poisons, teleports).
- The Combat set misses, against the owner's own shaman sets: Spirit of the Puma (a proc buff) and Tortoises Healing (a 24 s snare heal).
