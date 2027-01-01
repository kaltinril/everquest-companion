# Rulers of Kunark: what is still open

Read this before Kunark work. The expansion opened 2026-12-08 (14:00 UTC is the instant the app uses). Everything the
sources stated as fact is built: level cap 55, +11, spell rank XI, the era, several pets, the Auction House lines,
Collections, aliases, zones, the raid board and the token tracker. This page keeps what nobody has seen yet and the
owner's answers. Item numbers are the old ones, because code and the asks cite them.

- Sources, word for word: [sources.md](2026-11-28-kunark/sources.md) (announcements, FAQ, Artes),
  [client-files.md](2026-11-28-kunark/client-files.md) (the game client's own text),
  [the 2026-12-08 patch notes](2026-11-28-kunark/2026-12-08-patch-notes.md).
- What each patch changed: [2026-12-08 and 2026-12-10](BASICALLY_DONE/2026-12-08-patch-check.md),
  [2026-12-15](BASICALLY_DONE/2026-12-15-patch-check.md).
- How the app treats eras: [areas/eras.md](../agent/areas/eras.md). Stats at +11 and the Amplification:
  [MEASURED.md](../agent/MEASURED.md), "Items and upgrades".

**The rule for this work** (owner, 2026-12-01): "Do what we can that we are aware of for kunark sure, but some stuff we
won't know until that day the 8th." So a log line's shape or a number is never guessed. The client's own message table is a
good source (owner, 2026-12-08: "if we can get real data from eqstr_us.txt why not?"), marked unconfirmed until a log shows it.

## Waiting for a line or a window (was "Launch day (Dec 8)")

**Item 17, several pets.** Up to three summoned pets per owner is a best guess from the Artes page
(`KUNARK_SUMMONED_PET_CAP`, `combat/petcap.rs`). With a log of two or three pets, check:

1. After `/pet leader` for each and a fight, every pet has its own row on the Combat tab under "Its own bar", and none reads
   "owner unknown". If one does, keep the lines from the summons to that pet's first swing.
2. What each pet is called: a name from the table, or a number (`Gobekn 2`, `Pet 1`). A name outside the table
   (`eqlog/src/names.rs`) breaks the guess of a group mate's pet.
3. What a pet says when it is commanded alone or sent away (`/pet get lost`). With a dismissal line the engine could end that
   pet at once instead of waiting for the cap.
4. Summoning one again while the others live: is there any line when the old one vanishes?
5. With one pet class only, summon twice. If the old pet shows as a wrong row in later fights, the rule may have to read
   the Arte and invocation lines.
6. A group mate who casts two or three summons in a row: each pet reads `Pet (X) - <Name> (guessed)`.
7. The limit line (`You cannot have more pets: you have N, and the Summoner Arte allows M.`). It is parsed from the client's
   text; no log has shown it. Its M becomes your cap.
8. One buff cast on all pets, and a Quick Buff in a group with a pet class: which pet does each landing name, and do all land within 5 seconds.

**Item 18, Artes.** The activation lines are parsed from the client's text, not confirmed. Three are named: Triumvirate,
Summoner, Unyielding. `classes.json` has none yet: scrape it again when the wiki lists them. An Arte could also prove the
class mix (`combo/evidence.rs`).

**Item 8, the token's crawls.** The eight Kunark zones come from the FAQ, not from zone lines. Does New Sebilis count? Do the classic
eight still count ("a set of Classic or Kunark dungeon crawls")? The task's `has been updated` line settles each.

**Item 6, mote grade 11.** `moteGradeCap` stops at 10. No source and no log states an 11.

**Item 3, disciplines.** Merging a discipline the spell data lacks is refused, and the Upgrades tab values only spells in the
catalogue.

**Item 1, fragments.** Zone history counts a stack of motes as one.

**Item 2, "Race 18".** The game's `/alt list` prints this placeholder name. It is not Ayr'Haeth, which is Half Dark Elf.

**Item 22, zones.** Lake Nerius, Nektropos Castle and New Sebilis Expedition have no era of their own, so routes never go through them.
`oldkaesoraa` is in the map set and nothing names it.

**Not modelled, until a log shows them:** race and class unlock tokens, the AA potion's buff line, numbered pet names.

## Refused or left alone, so nobody builds it again

- An "only Kunark gear" filter (owner: "no everything uses Current Era, and the user defines Current era with those checkboxes").
- An Auction House sales tracker was put off until the lines were seen (owner, 2026-12-02). They have been: MEASURED.md, "Auction House lines".
- The bands `lvl 36-50` and `lvl 51+` in `tierWeights.ts` are item drop levels, not the player's cap. Moving them would
  reshuffle every Best in slot score.
- The haste caps already cover levels 51 to 59. `/who` takes any number of classes.

## Questions for the owner

Answered 2026-11-28, in the owner's words.

- **Q1, when the era flips:** "Lets flip it automatically on Dec 8, but put a section somewhere in prefernces where they can have checkbox to
  include expansions like base, nektroplos castle, kunark, etc with the dates they were released."
- **Q2, the token tracker:** part of the leveling guide.
- **Q3, the Bazaar tab:** "we'll need to rework it, it may become obsolete, but we can investigate at that time".
- **Q4, Collections (item 16):** a fancy view, with "in bank", "in bag", worn, on pet or in the collection on each piece. The full ask is in
  [collections.md](../requirements/collections.md).
- **Q5, log samples:** "yes ill be doing all that when it goes live".
- **Q6, reading the new lines for players too:** "we won't know until it goes live".
- **Q7, unticking:**
  - The base game cannot be unticked ("no, that makes no sense to untick the base game").
  - An untick never beats the player's own log; a red "!" says that the two disagree.
  - Velious sits under Unannounced, off, and can be ticked for research.
- **After testing it:** "No, the kunark needs to be UNTICKED until the day, and then it will auto tick for them, they can then turn
  it off, and it will never auto tick again".
