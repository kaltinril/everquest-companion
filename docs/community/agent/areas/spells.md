# Spells

Read this before you change the Spells tab (spellbook, lines, suggested sets, saved sets), spell names and ranks, spell
sources, "Spells to share", how the app works out the player's classes, buff lengths, or the resist words.
Asks: [spell-sets.md](../../requirements/spell-sets.md), [spell-upgrades.md](../../requirements/spell-upgrades.md),
[spell-copytext.md](../../requirements/spell-copytext.md), [class-detection.md](../../requirements/class-detection.md),
[buff-durations.md](../../requirements/buff-durations.md), [buff-tracking.md](../../requirements/buff-tracking.md),
[con-card-standing.md](../../requirements/con-card-standing.md). Measured facts: [MEASURED.md](../MEASURED.md), "Spells".

- [Names and ranks](#names-and-ranks)
- [Spell data](#spell-data)
- [Lines and suggested sets](#lines-and-suggested-sets)
- [The Spell sets screen](#the-spell-sets-screen)
- [Saved sets and the game's file](#saved-sets-and-the-games-file)
- [Where a spell comes from](#where-a-spell-comes-from)
- [Spells to share](#spells-to-share)
- [Spellbook](#spellbook)
- [Which classes the player is on](#which-classes-the-player-is-on)
- [Messages learned from the log](#messages-learned-from-the-log)
- [Buff and debuff lengths](#buff-and-debuff-lengths)
- [Resist words](#resist-words)

## Names and ranks

- **One spell key**, `spellCanonKey` (`shared/spellKey.ts`) and `spell_canon_key` (engine `eqlog/src/names.rs`): the rank word
  cut, quote marks dropped, lower case, inner spaces kept (the client has names with a double space). A rule change goes in
  both and in `tests/fixtures/spell-key-parity.json`, which both sides test.
- Saved data under an older key is folded again when read, never dropped.
- When two catalog rows share a key, the one that spells more apostrophes wins: the game writes the possessive in full.
- **How the log prints a name.** A cast or merge prints the spell's own name plus the upgrade numeral (`Cannibalize`, then
  `Cannibalize I`). A spell whose own name ends in a numeral gets a second one (`Yaulp II I`, `Burnout III X`). Fade, block and
  memorize lines print the name alone. An activated AA casts its own numbered spell (`Cannibalization I`).
- So two numerals are spell and upgrade; one numeral is the spell when `shared/spellNumeralNames.json` lists the name, else an
  upgrade. The list is made by `npx tsx scripts/gen-spell-numeral-names.mts` (the wiki delta runs it).
- A numbered spell (`Clarity II`, `Rune III`) states no rank on its card: "Rank I" would claim the upgrade.
- **Not solvable:** `Yaulp II` is the spell Yaulp II or Yaulp at II. The owner cast both within a minute. It reads as the
  catalog's spell and claims no upgrade.
- Divine Aura, Rampage and Stoicism are both a spell and an AA: see [alt-advancement.md](alt-advancement.md).

## Spell data

- A new pass over the spell list goes in two places: `loadSpellDb` and `buildLevelUnlocks` (`levelUnlocks.ts`) each read
  `spells.json` for themselves.
- A change to the key rule or the row shape read from `spells_us.txt` raises `SPELL_RESIST_CACHE_VERSION`. The file's columns
  are defined once in `shared/spellsUsColumns.json`; the engine's copy is tested against it. The two parsers are still two.
- The preference between wiki pages runs after the corrections.
- Two pages with one name but different messages are two spells. Pages are folded only when their three messages are the
  same (Healing Water broke on this). `levelUnlocks.test.mts` fails when two spells stay under one name: rename one in the
  corrections. Nothing later folds by name.
- **Armor Class lines are rewritten to the game's numbers.** The game prints the client value / 4; the wiki mostly writes
  x 0.3, up to a fifth too high. The rows are in `main/data/spellAcUnits.json`; never edit it by hand, see
  [DATA_REFRESH.md](../DATA_REFRESH.md). Open: a caster's spell window may divide by 3 (MEASURED.md names the window that
  settles it).
- A Recourse spell is folded onto its parent: Siphon Strength's buff on you is the recourse row, and that row answers
  stacking. A group-mate's recourse never reaches you.
- Archetype AAs are not listed among unlocks, because the class data gives them no classes.
- The one spell hover is `SpellTooltip`, and a spell name in text is `lib/SpellName.tsx`: see the
  [style guide](../STYLE_GUIDE.md). Overlays have no hover cards (owner). A disabled button fires no pointer events, so put
  the card on a wrapper.

### Spells the wiki has no page for

- An ability with no wiki spell page (many AA abilities) is not in `spells.json`, so its landing is never seen and it never gets a row
  on the Buffs tab. Never add it to `spells.json`: the next scrape writes that file whole. Add it to
  `src/main/data/spellAdditionsList.ts` and run `npm run gen:engine-spell-overlay`, which hands it to the engine. A wiki page of the same
  name wins later.
- Name it as the log does, with its rank: `Frenzied Burnout I`, not `Frenzied Burnout` as `classes.json` has it.
- Look for its landing text on other spells first. " enters an accelerated frenzy." is shared by all 26 Frenzied Burnout ranks and Frenzy of
  the Dead I, so a second row with that text makes one line fit two spells.
- Not known: whether the game prints a line when Frenzied Burnout ends (the client's wear-off text is empty).

## Lines and suggested sets

- **There is one set builder, `suggestSpellSet`.** The Loadout tab was folded into it (owner: "loadout and spell set should
  be combined into 1"). Never build a second one for a view.
- **One rule for the newest spell of a line**, `shared/spellRungs.ts`: a later spell you cannot cast yet replaces nothing, and
  it is judged per class. Used by the lines list, the sets and the Spellbook's Newest only.
- **A newer buff or debuff replaces an older one only when it is worth at least as much as a whole**, both at base rank
  (`spellWholeWorth.ts`, owner 2026-12-27: Spirit of Bih`Li keeps its gem from Spirit of Scale). Otherwise both stay listed. Kinds with
  no readable worth keep the line's order.
- **A buff that breaks on the first attack or cast is worth nothing** (`UnlockSpell.fragile`, the page's `Make Fragile`, the client's
  effect 94: Scale of Wolf, Spirit of Scale). It takes no Buffs gem and replaces no other spell (fork #64).
- A short sprint is not a version of a long buff: a line in `spellLines.json` that says so hides the long one everywhere (Spirit of
  Cheetah did it to a shaman's Spirit of Wolf; Summon Companion did it to a shaman's pet summon at 40). Fix it in `CORRECTIONS` of `scripts/gen-spell-lines.ts`, never by hand. A general
  "a short buff replaces no long one" rule was tried and is too broad: it moved Yaulp, Lich, Augmentation and Strengthen.
- **No motes for no gain** (owner, 2027-01-01: "why would i waste time moting up a group spell that has the exact same stats as the
  single target?"). "Mote up higher spells" reads a spell at the rank it needs, so at equal stats it beat the one you cast at your own
  rank, and it hid the older spells of its line. A spell that needs motes now keeps its gem only when it beats what it displaces with
  both read at the needed rank.
  - Buffs: `spellMoteGain.ts`, whole solves compared by the solver's own score, so a buff that pushes out two must beat both. Heals and
    Combat: `spellMoteCasts.ts`, by the figure the table or the role already ranks by, and only against a spell outside the set.
  - A rival read at a higher own rank stays there. Of two that need motes the cheaper wins a tie. A group target or a longer time is no gain.
  - A missing spell is a rival too (it needs no motes). "Hide missing" and "keep out" take it away, and then the higher spell is offered.
  - Not judged, the newer one stays: a dispel, a weapon proc and a pet, which state no strength the app reads.
  - What loses is under "left out" with why (`SuggestedLeftOut.noGain`), and Best in slot's hover says the same (`spellSetUsable.ts`).
    The player can still put it in by hand.
  - Trap: in the node tests the Kunark spells are out of era until `liftedUnlocks`, and ranks lower levels only through `rankedUnlocks`.
- Buff weights go by class (`buffWeights`): Charisma counts only for a Bard or an Enchanter. A pet's buffs keep the default table.
- A spell's cost in motes is always `spellMotes.ts` over the Mote calculator's `mixPlan`. What to get is never above Major
  (`SURE_DROP_TOP_TIER`).
- The newest castable spell always takes the gem. An older one that beats it at the rank the player holds is a hint.
- **Buffs and Permanent are one solve, split afterwards.** Solved apart, a timed gem could be one that a permanent buff blocks.
- The player's set and the pet's are solved apart.
- **Buffs hold what you keep up**: 20 minutes or more at level 10 and up (`BUFF_KEEP_MINUTES`). At 50 no class has a buff
  between 16 and 27 minutes, so the line falls in a gap. An illusion needs a real gain (`ILLUSION_MIN_WORTH`): riders score
  10 to 32, purpose-made ones 46 to 300. No floor on worth works for all buffs: the owner keeps Agility at 22.
- Damage shields are Combat's last role (owner: "damage sheilds can be combat but lower priority"). A shield is in Combat or
  in Buffs by its length, never both.
- A flat per-tick heal under 2 is a buff's rider only when the base length is 10 ticks or more. Under a minute it is a heal.
- Proc buffs of different lines stack in game, so only the newest of each line competes.
- Without the client's spell file, stacking is guessed from shared stats. Exceptions go in `spellStackSeen.ts`, and only when
  the log and the client's own stacking check agree.
- A group-mate adds only spells that can reach another player, read at your level.
- Percents, regens and procs do not grow with rank. "Simulate upgrade" moves figures, never picks.
- **The player's picks are laid over the finished set; the solver never sees them**, or the rest would move under the player.
  An exclusion goes in before the solve. A pick that cannot stand stays stored and says why. Best in slot does not read picks.
- Excluding a spell excludes that spell, not its line. An older one of the line came next for 78 of 150 suggested spells; the
  owner decides if that should widen. Names are matched without apostrophes: the catalog has "Turgur's Insects" twice.
- **Next motes ranks by the real gain, never by percent** (`spellRankGain.ts`; owner: "Inner fire adds so little"). Every nuke gains 6% and
  every buff stat 3%, so a percent ranks by rounding alone: 20 HP to 21 beat 365 to 376. The order reads the gain before rounding, per mote
  point; the screen shows the rounded one. Damage, short weapon procs, healing, buffs and debuffs have no common number and are never compared.
  - A stat another gem takes away can only come from a player's own pick: the solver keeps only buffs that stack.
  - A gain that shows 1 point in all stands after every bigger one (`gainTier`), whatever it costs. A first rank costs 1 point and the
    eighth 128, so by cost alone every +1 leads as soon as the big buffs are upgraded. Test an order at mixed ranks, not only at base.
  - Length counts only for a weapon proc buff recast in the fight, never for a long buff. Which ones: `isShortProcBuff`, Combat's own rule.
    It is said without seconds: the owner's log has Spirit of the Puma VIII at about 175 s, and a tenth of the base a rank gives 108.
  - A regen kept up claims no gain: its rate is in doubt (MEASURED.md, "What a rank adds").
  - Trap: five pages (Temperance, Blessing of Aegolism, ...) state the health on cast as a second HP line. The ranking counts it once; the set
    builder's score still counts both.
- Open: Spells > Upgrades (`spellUpgradePlan.ts`) still ranks by percent per mote, in one list of damage and healing.
- Upgrade advice never names a rank to stop at (none is measured) and never advises motes on a spell the export proves the
  player lacks.
- The Upgrades tab reads a spell at the level it is gained, the set at the set's level, so their figures can differ. The
  Upgrades tab still shows no bigger stat for a ranked buff.
- Open: `spellLoadout.ts` still has its own `DEFAULT_STAT_WEIGHTS` instead of the Plan's `roleWeights`.
- **The pet summon has no fixed Combat gem** (owner, 2026-12-30: "unless it dies why would I waste a spell slot?"). It takes one only
  when one is left after everything else, for every class. It is the Pet set's first gem (`spellPetSummon.ts`), outside the pet buffs' solve,
  totals and left-out list. The Pet chip shows for a summon or a pet buff (`hasPetSpells`).
- One short weapon proc buff (Spirit of the Puma, Call of Fire, Boon of the Garou) gets a Combat gem after the order is settled
  (`spellCombatProc.ts`, fork #64): a free one, else the lowest in the set that is a second nuke, an area spell or a second cure. Never the
  best nuke's, a DoT's or a role's, so the DoT ruling stands. None to take: the set does not move.
  A set of pure casters (with no class that has disciplines) gets none, unless a group-mate it can be cast on melees.
  The game's spell file makes Call of Fire permanent, so with it the spell is in Permanent, not Combat.
- `SuggestedSet.left` names, with why, the pet, the best cure of each kind, the proc buff and the best area spell when they have no gem. `more`
  does not count them again.
- **A summon that lasts seconds or one fight is not the pet** (`SHORT_SUMMONS` in `spellPetSummon.ts`: four names, each with its evidence). It is
  not in the Pet set, does not show the Pet chip, and has a Combat gem only after the pet. After a patch or a wiki delta that adds summons, check
  the new ones: effect 152 in `spells_us.txt`, or "until it or the target dies" in `dbstr_us.txt`.

## The Spell sets screen

One screen since 2027-01-01 (fork #64; [the plan](../../plans/2027-01-01-spells-combine.md) says where every old function went). `SpellLinesView` lays out three
parts: `SpellSetList` (left), `SuggestedSide` or `SavedSide` (middle, both on `GemRow`), `SpellPanel` (right).

- **The spells come first** (owner: "Seems all messy and overwhelming"). Nothing new goes above the list: a setting goes under
  Options, advice becomes a fold. One line of help per area at most.
- Words: "newer spell" is another spell of the line, "rank" is the mote rank, "missing" (the owner's word) needs an exported
  spellbook, "not seen" means only that the log is silent.
- A choice on this tab is kept in `spellSetsViewPicks.ts`, not in component state (owner: "when i swtch tabs i'm losing my
  selections"). To link to a set, write the pick there, then switch the view. The three old tabs' stored picks (`pane`, `palette`) are
  still read there: keep that.
- **A changed suggestion is a draft** (`shared/spellSetDraft.ts`, `suggestedDraftStore.ts`), in memory, per character, classes and kind but not level. It
  is laid over the suggestion again whenever that changes. The set builder still does the sums (`query.hand`); the overlay never reads it.
  "Always suggest it" must also take the spell out of the draft (`madeStanding`), or Undo of the standing pick leaves it changed.
- **Whose spells the panel lists** (fork #44): yours, the set's own, or all classes. A set's classes are kept by file and set name
  (`shared/spellSetClasses.ts`, `eq.spells.setClasses`), never guessed. Until Send they sit with the staged edits, so a rename carries them
  and an Undo drops them. Main and the game's file know nothing of them.
- The panel drops doubles by `panelKey` (`shared/spellPanel.ts`), which keeps a name's own numeral. By the rank-folded key a search hid Yaulp
  while Yaulp III was listed.
- A saved set's comparison picks the closest suggestion by spells in common and job first. By spells apart alone every small set was like Pet.
- Widths are of the content, not the window: three columns from 1040 px, two from 560 with the left list behind "Sets: X". Below 940 the
  spells go under the set while the Next motes table is open (`data-fold="advice"` and `:has`), or the table is cut off.
- After a set opens, the panel waits until the pointer moves (`usePointerMoved`): the second half of a double click placed a spell.
- E2E traps: a resize needs time to settle (`sized`); the panel's source and scope outlive a step, so set them; no named functions inside
  `page.evaluate`.
- A set compared with the suggestion is shown as swaps, one row a spell. Rank words are kept in that comparison: the spell key
  would fold Clarity II onto Clarity.
- Trap: what spans under a row of the list needs `contain: inline-size`, or a long note squeezes every row.
- The Combat pane reads the page's lengths and the overlay the client's. A spell whose two lengths fall on either side of 20
  minutes could differ; none is known.

## Saved sets and the game's file

- **The game reads `[SpellLoadouts]` only when it starts.** A camp does not read it again. A send needs the game fully closed,
  and nothing can change a set live.
- Every write into a character file first forces a copy and refuses without one. Copies live in
  `<userData>/spell-set-backups/`, never in the game folder. The first copy is never pruned, and a restore spares the copy it
  reads from.
- The order in `main/spellSetSend.ts` is the safety: game closed, file unchanged since it was read, copy, read again, replace
  by rename, read back, put back when wrong. A file that changed since it was read is refused, never merged. When only another
  section changed, the staged edits stay.
- A restore puts back the sets only. The macro editor's restore puts back the whole file.
- The game's own files number sets 1 to n with no gaps and order them by lower-cased character code, not by locale.
- `SPELL_SET_NAME_MAX` (15) is the owner's longest name, not a known game limit. A name the file already holds is never
  refused.
- **No class label on a loadout file** (owner): the game writes no class in it, and the guess was wrong. It is "loadout N".
- Spell ids not found must not be cached: the spell list stayed grey after the spell file gained the names.
- **Clear all sets…** (fork #64; `ClearSpellSets.tsx`, `shared/spellSetsClear.ts`, `main/spellSetClear.ts`) empties the sets of the character
  files ticked. It has no write of its own: it uses the send's guards, forced copy and checked write (`keepCopy`, `writeKept`).
  - The order: the typed words, every name, the game closed, every file as it was shown; then a copy of every file; then every file read
    again; then one file at a time, asking about the game before each. It stops at the first failure and names each file's state. Files
    cleared before that stay cleared.
  - Main works out the words to type again from the file names, so a window cannot skip the second question.
  - A file with unsent changes has no tick. A cleared file stays in the file list because the app holds a copy of it, so Copies can restore it.
  - Cancel takes the focus at each step, and nothing is a form: Enter never goes on. It is one dialog with changing steps, because a second
    dialog loses the focus to the first one closing.
  - It ships before the in-game tests (owner, 2027-01-01). Not known: what the game shows for a file with all 60 slots unused.
- **Anything that remembers a staged set's key must check it at every change** (`liveMarks`, `spellSetStage.ts`), because keys are given out
  again: `new:1` after an Undo, `slot:3` after a send. Save as new set and Overwrite leave such a mark (`SavedMark`); Undo of that
  save goes back to the suggestion by it.
- One Send button on the screen, in the unsent bar (`SpellSetSendBar`). It sends one game file; the bar names another file with unsent changes.
- E2E `spell-sets` runs against a fake game folder, but the "is the game running" check has no seam: with EverQuest open, its
  send and restore steps fail as refused.

## Where a spell comes from

- The verdict is `shared/spellSource.ts`: sold when the wiki or the log names a merchant; drop only when the wiki says drop and
  nobody sells it; else unknown. Only the player's log, the wiki and the game's files count.
- **The wiki's Kunark vendors are classic EverQuest's** (Firiona Vie, Overthere). EQ Legends sells those spells in New Sebilis
  Expedition.
- **One sighting may be a player's resell** (owner: "we have to be careful"). A merchant counts as selling a scroll only on
  evidence: a later visit, bought twice, or a vendor of that class (`shared/spellVendorStock.ts`, with the measurement). A row
  seen once says so, and stays out of the text to paste on the wiki. Every screen reads `judgedVendorRowsBySpell`.
- For items, a merchant's stock is never generated from the log. Spells are the exception, because the owner asked.
- Copies with a `+N` are skipped: they are resells.
- `spellNameKey` drops punctuation and reads `vs.` as `versus`. Scroll names it still cannot match have no wiki page, or
  another name there.
- Done marks on the Gaps list use their own key: the general one is written whole and would drop them.
- Not built: the merchant's greeting `Have you seen the Spell: X I just got in?` as a sighting; the merchant pages' scroll
  lines; the place and location of a wiki vendor row; the price as a wiki field.

## Spells to share

- **What another player typed is never shown.** Only spell names the app or the player's `spells_us.txt` knows, the app's own
  words, and a parsed price.
- `Spells available: ` and `EQLCE:SpellsAvail - ` open the app's own messages and other installs read them. Never change
  them; add a new one. The message is cut at 255 characters and each line repeats the marker, so each reads alone.
- Whether ordinary chat offers a spell is decided in the engine only (`bazaar_offers.rs`); no trade word is read in
  TypeScript. The Auction House index never gets the scrolls. A "want" must read as nothing: add the line to
  `bazaar_offers_tests.rs`, then measure again with `offers_corpus` (usage in the test's header; figures in MEASURED.md, "Spells
  offered in ordinary chat").
- Trap: the parser splits `Spell: X` at the colon, so a plain index key never matches a scroll.
- Trap: an alert's `message` is the whole log line, time first. Test lines must carry the time.
- A repeat of an offer starts its ten minutes again; one player sets off at most 5 alerts in ten minutes. Offers hold at most
  10 of the 30 shared lines, so other players never push quest items out.
- Look names up with `spellsByAnyName`: the game writes the new name, the app's list may have the old.
- An alert seeded on its own must also be in `resetAlerts`, or Reset alerts loses it for good (`tests/spellOffers.test.mts`).
- Not built: `Song:` scrolls in the list to share. Offers of them are read.

## Spellbook

- The app follows the `/outputfile spellbook` export: main watches the file and every reader asks again. Overlays cannot read it.
- `spellbookColumns.ts` fits only the picked columns. The default five fit an 824 px pane (1100 px window, nav open).

## Which classes the player is on

- **Not every cast says something about the class** (owner: "illusion can be cast by MANY classes, and there are ITEMS that can
  cast things"). Not evidence: zone ports (cast from the Rituals tab on every loadout), illusions, invisibility, levitation, a
  spell four or more classes share, a spell an item clicks, and a cast an AA may have printed. A proc prints no cast line, so
  it does not mislead. The list is in the engine's `combo/evidence.rs`.
- **Casts must still count**: the game prints no line when the loadout is swapped, so a class's own spells are the only
  witness between two `/who` rows. Dropping all casts was measured and refused.
- Baseline: casts within 5 minutes of a `/who` row agree with it 98.4 to 99% of the time; of the casts still counted, 29 of 4,179
  (owner) and 8 of 1,943 (a second player) disagree. More means a change let bad evidence in. All variants are in the requirements file.
- To measure: run `parity <file> --part combo` over the archives and the live log joined (MEASURED.md, "Analysis methods"), and
  count stretches.
- The group's classes come from the player's own `/who` (`roster_who.rs`). A row never adds anybody to the group.
- The level the log states is the loadout's lowest class, not the class that casts (MEASURED.md).

- In Spell sets an empty class pick is stored as "follow detection". The picker stays empty on screen until the next pick
  (`shown` in `LoadoutClasses.tsx`); drawn from the detected classes it filled itself again as it was cleared (fork #44).

## Messages learned from the log

- The miner learns a spell's landing and fade text from lines near a cast. `spell_facts.rs never_a_spell_message` lists what is
  never one: faction lines, item focus lines, weapon will, runes, forage, eating and the like.
- Why a list is needed: the miner asks for one distinct spell in the window, and a player who repeats one nuke always has
  one. Six faction lines read as Mana Shock landing 447 times each.
- A landing the catalog names for another spell is never learned for your cast. Trap: build that owner table from the parser's
  finished landing tables, not from the catalog rows. The corrections change only the parser's index.
- Hidden rows stay in the saved file: a bucket is only replaced whole.

## Buff and debuff lengths

- Every bar's length comes from one engine function, `SpellStats::estimate_for`. Automatic is the spell data's length, raised to
  the longest of the last five clean cycles, so one long outlier sets the bar. The player's own choice comes first.
- "From my log" is the median of the last five clean cycles, with no floor from the data.
- The Preferences card and the Buffs tab each hold a copy, so main merges a saved length. Saving one whole copy would wipe the
  other's.
- A new field in `BuffDurationOverride` needs `npm run gen:protocol`.
- Across archives only the newest stretch's summary is kept: it holds a median, and medians do not add. A true total needs
  the engine to serve counts per length.
- How the game sets a length (the caster's level, the duration codes, focus): MEASURED.md, "Spells".

## Resist words

`shared/resistModel.ts`, `resistFormula.ts` and `resistRow.ts`; the review behind them is in
`plans/2026-12-13-review-queue.md`, section 2, with its numbers. The owner took its parts A, B and D and declined C and E.

- A spell that never shows a landing counts as blind only after 3 different mobs resisted it. Below that it counts normally.
- Casts with an unknown mob or caster level are counted and shown as "level unknown". They are never dropped in silence.
- Under 8 casts the word is "likely". The count is shown beside it.
- The word does not flicker: a mob becomes resistant below 50% and stops only above 70%. The memory lasts one launch and is
  shared by the mob page and the con card.
- The numbers follow the fight: see "Resists while playing" in [engine-and-log.md](engine-and-log.md).
- A mob whose only sign is lower damage can read "resistant, 0 of 12 resisted". That is part E, declined.
- To check a change, replay logs through `mobResistProfile` and `notableChips`. A stream of damage lines alone makes every
  slow and mez look blind.
- While the word is "likely", the level-unknown casts stay beside the count (`1 of 1 resisted · level unknown 12 of 12`,
  `labelCountText`). From 8 known casts they are in the row's details only.
- Open: a mob 21 or more levels above the caster is left out with no label.

## Spell names and the client table

- The client spell table (`parseSpellsUs`) files each row under its family key. A spell whose own name ends in a numeral
  (`Cannibalize II`) has a second row under its own name. To find a spell by name use `clientSpellRow` (own row first, then family).
  Family readers (the resist ledger, buff durations, ports) use the family key. Never file the table by own name only: about 49 such
  spells (Muscle Lock, System Shock, Feeble Mind) have no base row.
- A numbered spell's order in a line comes only from `linePath`. To test a rank use a name with two numerals (`Burnout III X`).
- "Known" folds case, apostrophes and backticks (`foldName`). A saved spell set matches the character by the alias group's main name
  and the server.
- The wiki writes numbers with a thousands comma ("by 1,044"). `dropThousands` folds whole groups of three only; teleport coordinates
  are left alone.

## Loading the client's spell file

- The files come from `resist/spellFiles.ts` and its engine twin `spell_files.rs`: `spells_us.txt`, else the first other
  `spells_<suffix>.txt`, with its text files falling back to `_us`. Change both.
- The table reloads when the folder or the file changes, so it can go from a table to nothing and back. Do not hold a table or
  assume it stays. A file that goes missing during a session reads as missing.
- One load runs at a time, because two would race for the cache file. An ask made during a load waits and then checks again
  (`pending !== mine || stale()`). `stale()` alone is false while a load runs, so a second waiter would keep the old folder's table.
  The test holds two waiters for this reason.
- Every reader of `spellTableStatus()` also calls `spellTable()`, because that is what starts the reload.
- A renderer pull made once per window must be dropped on `eqconfig:changed` when its data comes from this table (`heldPull.ts`), or a
  wrong answer lasts the whole session.
- The group (`eq.spells.party`) is one per machine, by decision.

## Rogue poisons (`shared/poisons.ts`, `shared/procBuffs.ts`)

- 20 poisons: 15 utility, of which one is on at a time, and 5 combat venoms in three lines, one of each line on at a time.
  `poisonSlot` is that rule. The suggested sets read it, not the spell line: the utility poisons fill two spell lines.
- 11 pages state no class and say `Instant`. The class and level are rows in `spellCorrectionsColumns.ts` (`from: null`), so a wiki delta
  keeps them and reports one the wiki has since filled in. `lastsUntilDeath` (`spellUpgradeCategory.ts`) makes all 20 permanent.
- Stunning Venom is level 14 in the client file and the patch notes. The wiki's Rogue page, and so `classes.json`, says 15.
- **A poison never takes a spell gem** (player, fork #64, 2027-01-01: "They are abilities, not spells. They have hotkeys and do go on spell
  effects, but not spell gems."; the owner: "it's a poison applied to the weapon"). `noGemReason` (`procBuffs.ts`) is the rule and its words.
  Anything new that fills a gem asks it. The spellbook export lists poisons, so an export is no proof that one fits a gem.
  - They are solved apart from the buffs (they stack with all of them) and come back as `SuggestedSet.onWeapon`, Permanent only. So gems,
    saves, Copy as text, missing spells, next motes, the stacking tally and the totals count spells only.
  - They stay in the Spellbook and in the spells to pick from, where the row says why it goes in no gem. Exclude still works on one.
  - A standing pick of a poison, or in place of one, is kept and not used ("picks that cannot stand"). A saved set that holds one is not
    changed; its row says it takes no gem.

## Weapon proc buffs (`shared/procBuffs.ts`)

- What a proc does is a hand-read table there (poisons: from `poisons.ts`), because the pages often leave the proc's name out. To add
  one, read effect 85 of the buff in `spells_us.txt`, then the slots of the spell it names. A buff with no entry reads "Weapon proc".
- A proc buff that lasts until death is a Permanent gem, never a Combat one. Combat names it under "left out" (`lastingProcs`,
  `spellCombatProc.ts`).

## The picked classes on Spell sets (`shared/loadoutPins.ts`, `LoadoutClasses.tsx`)

- A pick is stored with the loadout detected when it was made, under its own character only. It ends when the log shows another loadout
  (owner, 2027-01-01, fork #64), and is stored as ended, so going back to the old loadout does not bring it back.
- Only evidence ends a pick. Empty or partly known detection does not, and nothing is asked until the log is read to its end: while it is
  read, the combo module passes through every loadout in the log.
- Clearing the picker stores "follow detection", but the picker stays empty until the next pick (fork #44). The "detected:" chip follows
  detection too, with the picker filled.
- Each `useLoadoutClasses` reads storage when it mounts. A class change on the tab bumps `classesRev`, which remounts
  `SpellSetOverlayPublisher`. Every write reads storage again first, because both can write.
