# Measured game facts and how they were measured

Facts about EQ Legends from real logs, exports, game windows and the client's files. Use these, not classic EverQuest lore.
Each one says where it was read, how many samples stand behind it and what is still unknown.

"The owner's log" is one character's: from 2026-08-12, mostly WAR/MNK/SHM. "The second player's log" is another player's (Froglok
RNG/WIZ/MAG and others), from 2026-08-07, in `player-logs/<name>/` (git-ignored: never commit its lines).

| Topic | Sections |
| --- | --- |
| Working with logs | [Reading a player's history](#reading-a-players-history), [Analysis methods](#analysis-methods), [Known log gaps](#known-log-gaps) |
| Spells | [Spells](#spells), [From the game's patch notes](#from-the-games-patch-notes) |
| Items | [Items and upgrades](#items-and-upgrades), [Exaltations](#exaltations-socketing), [Converted items](#converted-items-pet-illusions), [Prices](#prices) |
| Fighting | [Stats, combat, procs](#stats-combat-procs), [Pets](#pets) |
| Growing | [Alternate advancement](#alternate-advancement), [XP per kill](#xp-per-kill), [Zone experience modifiers](#zone-experience-modifiers-zem-measured-2026-12-09), [Dungeon Crawls](#dungeon-crawls) |
| The world | [Progression and world](#progression-and-world), [Instance lines](#instance-lines), [Respawns](#respawns), [Moving about](#moving-about) |
| Loot | [Motes](#motes-fragments-and-loot), [Corpse coin and loot lines](#loot-and-coin-lines), [Bzzazzt's loot](#bzzazzts-loot-on-eql) |
| NPCs and quests | [NPCs, quests and factions](#npcs-quests-and-factions), [Veeshan's Peak "Drolvarg Looters"](#veeshans-peak-drolvarg-looters-what-the-log-shows) |
| Crafting | [Tradeskills, fishing and forage](#tradeskills-fishing-and-forage) |
| Files the game writes | [/outputfile dumps](#outputfile-dumps), [In-game macros](#in-game-macros) |
| Chat and trade | [Spells offered in ordinary chat](#spells-offered-in-ordinary-chat), [Auction House lines](#auction-house-lines) |
| The app itself | [The engine against a large log](#the-engine-against-a-large-log), [The font atlas off Windows](#the-screenshot-readers-font-atlas-off-windows) |

## Reading a player's history

A player's history is not just the live log. The live `eqlog_<Name>_<server>.txt` holds only what came after the last archive
cut. The rest is in `Logs\companion-archive\` beside it: raw `eqlog_<Name>_<server>_<from>_to_<to>.log.gz` files, plus the app's
`*.segment.json` and `*.buckets.json`. The owner also has `Logs\eqlog_<Name>_<server>.before-language-strip-2026-10-17.bak`.

- Any question about the past (levels, kills, XP, loot, "have I ever...") reads all of them in time order and drops duplicate
  lines, because two archives can overlap. Of the owner's two `2026-08-12_to_2026-10-06` archives, read only the `_2` one: it
  holds the other plus 40 KB. The `.bak` copies Oct 6 to 17.
- A helper's brief that gives a log path also names the archive folder (owner, 2026-12-05: "you keep forgetting there are
  archived logs").
- Other players' zips (`player-logs/<name>/`) have the same layout.

## Analysis methods

- **Replay a log offline:** `cd engine && cargo build --release -p parity`, then `engine/target/release/parity.exe <log>
  [--snapshots]` (`--part <module>/<part>` for one part; `scopes[]` holds every fight's rows). The file must be named
  `eqlog_<Char>_<server>.<tag>.txt` (one extra dot part) or parity refuses it. For a whole history, join the archives and the
  live log into one such file. The copy and the output are a player's log: keep them out of the repo. Each snapshot is one giant JSON line, so count with `grep -o <token> | wc -l`, never `grep -c`. To find a line that breaks the
  replay, slice the log (`awk '/^\[Sat Aug 15/,0'`) and replay the slices.
- **Find lines the parser misses:** take parity's `kind:"unknown"` rows and group them by template (digits to N, chat folded)
  and by the last four words, with a count per week. A changed format shows as one kind dying while an unknown family is born.
  This does not find lines that are read wrongly: also look at the fields of a replay.
- **Fit a rate from the log:** group by the rank printed in the cast or tick line and take the mode per group. Crits and partial
  resists drag a mean. Compare inside one level and one day. A tick's size is not changed by death, dispel or a recast. The
  number of ticks can only be cut short, so use its mode. Cast time, reuse and mana cannot be read from the log, because stances
  and AAs move them.
- **Cut a log into zone stays:** split at `You have entered`, then count per stay. Level-up lines do not name the class: split
  them into rising runs and name each by the class spells cast in it.
- **Compare percents by exact pairs, never by medians:** see [XP per kill](#xp-per-kill).
- **Test a loot claim** by searching the item from every mob first, not only the one mob's corpse
  ([Bzzazzt](#bzzazzts-loot-on-eql)).

## Known log gaps

- `spells_us_str.txt` holds each spell's landing and wear-off text by id. Only the Gaps tab reads it, for a spell page's
  messages (`src/main/gapSpellFacts.ts`); the log parser does not. About 36,000 unknown lines are landings it names, all of
  them Legends-only spells (ids 74xxx). Reading it in the parser touches the original design's rule
  that the parser stays pure, so the owner decides. Related: issue #56 on the original repo.
- Not read as events: `Your <item> (Exaltation) flickers with a pale light.`, `<mob> tries to cast a spell on you, but you are
  protected.`, and a mob absorbing your damage shield (owner's rule, 2026-10-25: no damage passed, so nothing is counted).
- A charmed ally's binding to its owner drops at every zone line. A summoned one is kept, because a summoned pet zones with its
  owner (one pet lost 319,000 damage over three zones when every binding dropped).
- `X regains concentration and continues casting.` is printed for others too, and is not read.

## Spells

### What a rank adds

| What | A rank adds | Evidence |
| --- | --- | --- |
| Damage of a nuke | 6%, floored | Shock of Venom X: floor(510 x 1.60) = 816 |
| Tick of a DoT | 3% | Odium 387, V 445, VII 468, both exact; Envenomed Bolt 422, IV 473; Plague 180, IV 199 |
| Healing | 3% | Superior Healing VII to VIII on one day, same gear, 48 and 27 casts: median 888 to 917, p90 940 to 970, max 961 to 985 |
| STR, AC, ATK and other stats of a buff or debuff | 3%, rounded | eight spell windows at rank IV, listed in `spellScale.ts` |
| Length of a debuff | 10% | the same windows |
| Cast time | 4% off (a nuke 2% off) | the same windows; Shock of Venom X to XI |
| Resist adjustment | -15 | Shock of Venom, through XI |
| Proc of a buff | 3%, because the proc is cast at half the buff's rank | Puma Maw 154 at I (n=3,453), 172 at IV (196), 181 at VI (1,735) |
| Length of mez, charm and stun | about 8 to 10%, read by the app as 5% | "Crowd-control duration growth", below |

The direct hit of a spell that also ticks takes the nuke's 6%. The app's rules are in `spellScale.ts` and `spellUpgrade.ts`.

- **Which readings to trust.** The game's spell window printed base damage at every rank until the patch of 2026-10-22, while its
  mana, cast and reuse moved. Since then it prints upgraded stats and ticks in green. A figure with no green value may be one the
  window does not show yet, so check it in the Stats window or in a log line.
- **Rank X and XI of a nuke, and the Amplification Glyph.** Pictures:
  `../screenshots/2026-12-24-spell-rank-11-glyph/` (the owner's Shock of Venom at level 55; client row 3573: 400 + 2 a level = 510,
  cast 4 s, mana 227, resist 0).
  - X (512/1024): damage 510 (816), resist -150, mana 227 (112), cast 4 (0.78), recovery 1.5 (2.8), reuse 1 (1), range 200 (224).
  - XI with "Amplification Glyph: First Glyph": damage 510 (877), resist -165, mana (112), cast (0.76), recovery (2.7), reuse and range
    the same.
  - So no mana cut at XI, and the cast step is the nuke's 2%. The figures in brackets carry the character's gear, AAs and stance:
    only their step from X to XI says anything.
  - **Open: the damage at XI.** The rule says floor(510 x 1.66) = 846. The window says 877 = floor(510 x 1.72), one extra 6% of base.
    Either First Glyph adds it or the step to XI is 12%. The app reads 846. A window of an XI with an empty glyph slot settles it.
- **Healing moves with gear more than with rank.** Superior Healing at rank IV alone climbed from 698 (Sep 8) to 870-943 (October).
  Read the higher of the two numbers in `You healed X for N (M)`: the lower is the capped landing or the value before a crit. A crit
  heals exactly double and the line ends `(Critical)`. Across weeks the heal fits only about 2% a rank (IV median 834, n=140, to VII 888,
  n=48), so never fit from old lines. To measure again: two ranks of one heal in one session, same gear, ten overheals each, compare the
  highest two.
- **DoT ticks are less certain than procs.** One reading inside a fixed level gave 0% for Plague. To settle: rank I and IV of one DoT on
  one mob in one session. Write-up: `docs/plans/spell-upgrades-and-loadout.md` §0.9.
- **Two regens do not grow with rank.** Form of the Bear IV reads +1 HP regen and +5 WIS in the Stats window, its base figures; Chloroplast
  stays 16 a tick at VIII, where the rate says 19 (`MEASURED_STATIC_MAGNITUDE`, `spellUpgrade.ts`). So the rate for regens is in doubt.
  Open: Harnessing of Spirit.
- Heart Flutter's tick reads 24 to 27 at rank IV, where 3% floored says 26.
- **Not measured:** haste and other percent stats and resists by rank, and an odd buff rank's proc (is half of V rank II, 172, or 177?).
- Known fault: the Upgrades tab multiplies a HoT's total by the size rate and so counts longer duration twice.

**Crowd-control duration growth: about 8 to 10% a rank, kept at 5%** (2026-12-22, the owner's archives Aug 12 to Dec 18, every live log
and the fixtures). A cycle is your cast, `<mob> has been mesmerized.` within 12 s, and `Your <spell> spell has worn off of <mob>.` with no
`awakened by` within 2 s and the mob still alive. Many cycles with no waker still end early, and the wear-off prints 0 to 7 s late, so only
the top group counts as full.

| Spell | Client length | Full cycles seen | Growth |
| --- | --- | --- | --- |
| Mesmerization, base | 24 s | 24 to 31 s, 260 cycles, none longer | |
| Mesmerization III | 24 s | 30 to 36 s, 18 cycles (5 ticks) | 25% over 3 ranks |
| Dazzle IV | 96 s | 136 s, once (`w63-dazzle-break-vs-full.log`), so 129 to 136 held | 34 to 42% over 4 ranks |

Only that one Dazzle cycle tells 5% from 10%: five ticks fit any rate from 4% to 12%. `rank_scale_pct` keeps 5% because the timer's lowest
estimate must sit under every full cycle, and 10% (31.2 s for Mesmerization III) sits over three cycles of 30 and 31 s
(`the_crowd_control_floor_sits_under_every_measured_full_cycle`, `rank_scaled_floor.rs`). To settle: several full Dazzle or Mesmerize
cycles at two ranks well apart, on mobs nobody wakes. No usable cycle exists for Entrance, Enthrall, Glamour or roots.

### How long a buff lasts

- **The caster's level sets it, by the client's table.** `spells_us.txt` fields 11 and 12 (0-based) are the duration code and its cap in
  ticks of 6 s. The codes, which ones the app reads and the casts they were checked against are in
  `engine/crates/fold/src/client_duration.rs`. Two differ from what others publish: code 2 is L/2 + 5 (not 0.6 x L), and code 6 is L/2
  (not L/2 + 2; the wiki's 30 code-6 range ends all state it).
- So a flat wiki time can be wrong at a lower level. Shield of Lava's `15 Min` holds only from caster level 47 (14:30 at 45). Kilva's Skin
  of Flame gives 9:48 at 44 and 11:00 at 50, never the page's 13:00; that potion goes by the drinker's level. 266 catalog rows state a flat
  number the table scales below its cap.
- A base-rank buff ends one to two ticks over the code, because the wear-off prints on the tick after the last. Focus multiplies: Celerity
  ran x1.20 of the code at 40 to 42, Chloroplast x1.06, Feedback x1.05.
- Of the catalog's 1,043 rows with a duration, 910 carry a code the engine reads; at level 50, 688 equal the catalog, 130 are shorter and
  92 longer. Not seen below a cap in the log: codes 4, 7, 8, 11, 12.
- **The level the log states is the loadout's lowest class, not the caster.** Alacrity (code 9, cap 110) ran its full cap while the dings
  said 23, where level 23 gives 56 ticks. O`Keil's Embers followed the class that was levelling, its own. The engine takes the highest level
  stated since the last rebirth (owner, 2026-12-05). No line reports a level going down.
- **NPC partial dispels take time off a buff, not the buff,** and the log does not say how much (Aug 12 to Dec 5: 808 dispel lines, no buff
  ended by one). In the client file their dispel effect (SPA 27) is negative: Beholder Dispel -10 in four slots, Phobocancel -15 in two, Avatar
  Power, Lava Breath and Frost Breath -20. Full dispels are positive: Cancel Magic 1, Nullify Magic 4, Annul Magic 9, Strip Enchantment 1. On
  you: `You feel very dispelled.` (Beholder Dispel, Strip Enchantment), `You feel a bit dispelled.` (Cancel Magic, Phobocancel), `You feel
  dispelled.` (Nullify Magic). Most buffs ran full length through them (Spirit of the Puma, 54 of 58); nine ended 26 to 589 s early, with no
  fixed amount per dispel, and no line names the buff that lost time.

### What the spell window prints

- **AC is the client value / 4, floored** (three windows, 2026-12-14). Guardian IV (id 389, base 35, formula base + level, cap 80) at 55 reads
  "Increases Armor Class by 20 (22)"; Heart Flutter (-30) reads 7; Golem Plating's worn effect (48) reads 12.
- The wiki writes most AC lines as value x 0.3 (Guardian 23 to 24) and a few as value / 4: of 148 lines with a client row 94 fit x 0.3 and 20
  fit / 4. The app rewrites 109 lines from the client's formulas (`scripts/community/gen-spell-ac-units.mts`, `data/spellAcUnits.json`).
- **Open: a caster's window.** All three windows are a melee or hybrid viewer's, and the emulator divides a caster's spell AC by 3. One window
  of a Magician's Shield of the Magi or Greater Shielding settles it.

### Stacking

- **The log states the verdict:** `Your Dexterity spell did not take hold. (Blocked by Harnessing of Spirit.)`. The owner's 40 pairs are
  `tests/stackGroundTruth.test.mts`. When a stacking question is open, ask for more such lines.
- **Compare effects wherever they sit, except for block directives.** Matching an effect in any slot caught 40 of 40 pairs; the emulator's
  slot-against-slot walk caught almost none. A block directive (SPA 148) looks only at the slot it names and compares the row's base value:
  Harnessing of Spirit refuses nine stat buffs with STR or DEX in slot 1 and lets Rage stand, which has them in slots 6 and 7
  (`spellStack.ts directiveBites`, settled 2026-10-20 by the log).
- **Spells a cast triggers stack too.** Form of the Great Wolf triggers spell 40593 (SPA 475), which holds run speed in slot 2, so it conflicts
  with Bih`Li. The check compares everything a cast lands (SPA 340, 374, 475 at 100%, spell id in `limit`).

### The client's spell file, names and icons

- **`spells_us.txt` gains columns with patches.** 173 fields at first with the effect slots at 172; 174 on 2026-10-13; 190 on 2026-11-16; 191 on
  2026-12-01 (shift 18, up to the client of 2026-12-09); 192 on 2026-12-15 (shift 19, one more column right before the slots, now at 191;
  since the client of 2026-12-14). Icon 76, resist adjustment 79, good effect 127 and aemaxtargets 144 have stayed since
  2026-10-13. The rule reads the shift from the file itself: `src/main/resist/spellsUsLayout.ts` and
  `engine/crates/fold/src/spells_us/layout.rs`, one rule in both.
  - **Sign of a new shift:** `resistBaseline` and `stackGroundTruth` go red on an untouched trunk (they read the install's file) and every
    spell parses with no slots.
  - **To place the columns,** join today's file by id to an older `spell-resist-cache.json` (a `.bak` of the dev userData) and score each
    column. A fix also raises `SPELL_RESIST_CACHE_VERSION`, because the bad parse is cached under the file's own size and time.
  - The patch routine is in [CLIENT_FILES.md](CLIENT_FILES.md).
- **Icons need no network.** Field 75 of a 173-field row (0-based) is the gem icon; field 76 is a decoy. Sheets are
  `<eqRoot>/uifiles/default/Spells01..63.tga`, 256x256, 6x6 tiles of 40 px: icon `n` is sheet `floor(n/36)+1`, tile `n%36`. Some sheets are
  RLE (type 10, Spells05). Sheets 1 to 4 are stored top down, 6 and up bottom up. The art is Daybreak's: read it at runtime, never commit it.
  Served at `eqimg://spell/<id>` (`src/main/spellIcons.ts`).
- **Names differ:** the client writes `O`Keil's`, the wiki `O'Keils`, so keys fold the backtick, the apostrophe and typographic quotes. About 125
  wiki spell names have no client row, because Legends renamed them (Fay Gate is Greater Faydark Gate).
- **Count a spell's name in the raw log, never in parity's output.** Spell families share landing and fade lines (`is bound by strands of solid
  music.` 32 spells, `You feel replenished.` 29, `stumbles.` 62) and the engine fills in the database's name, so a wiki typo looks like the
  log's spelling. Count `begin singing`, `casting X`, `resisted your X`, `Your X spell has worn off`, scribe and vendor lines. The owner's 5.37
  million lines never name Largo's Assonant or Absonant Binding, Cantata or Cantana of Replenishment, or GelatRoot; for those
  `spells_us.txt` is the game's spelling (`audits/2026-10-11-data-gaps.md`, "Three spell names").
- **A discipline is activated, not cast:** `You activate Skull Bash.`, `Duvad activates Asp Venom.` (the same shape as an AA, `You activate Quick
  Buff.`). Another player's rank shows on a damage line: `... by Asp Venom Strike III.` Not seen: `You activate <disc> II.`, or a discipline's
  merge line. An activation with a numeral counts as a cast; a merge of a discipline the spell database lacks is refused.

## From the game's patch notes

What the notes say, not measurements. The wiki's `Patch Notes` page (pageid 57054) was read whole on 2026-11-15, revision 200638: 2026-05-22 to
2026-11-10. Re-read the cached page (`scripts/sources/cache/pages/page-57054.wikitext`) after a delta. Later patches:
`plans/BASICALLY_DONE/2026-12-01-patch-check.md` and the ones after it.

- **Spell ranks.** 06-29: a rank lowers mana, cast, recovery, reuse and resist, and raises duration; an item's proc that is also an upgraded spell
  fires at base rank. 07-07: damage and healing bonuses; small durations are rounded; mez and charm cap one level higher a tier (07-14: pacify,
  fear and stun too); 10% a tier not to use a reagent, none at tier 10 (09-22: Alter Plane spells too); a summon-item spell summons the item at
  the spell's tier; a proc buff casts its proc at half the buff's tier (`Vampiric Embrace X` casts V). 07-28: a Void-Touched Potential is +1 rank
  to an item or spell, three a week from raids. 08-25: pets gain from pet proc spell upgrades. 11-10: disciplines upgrade with motes; Fragment
  Motes are rare drops with more power; on-expire effects upgrade with the spell (not Promised Renewal); Cancel Magic casts half a tier of levels
  higher; stun, mez, charm and lull windows show the upgraded max level.
- **Spell windows.** 10-22: descriptions "adjusted to provide more specific and accurate information ... More effects will be implemented over
  time".
- **Stacking.** 06-09 and 06-11: the Paladin, Shadow Knight and Ranger self proc buffs all stack, with each other, with Boon of the Garou and with a
  Rogue's poisons. 06-11: a duration reducer does not dispel a permanent buff. 09-01 and 09-09: a detrimental spell never overwrites a beneficial
  one of the same effect (haste and slow, run speed and snare, HoT and DoT).
- **NPC dispels.** 06-09: Avatar Power, Lava Breath, Frost Breath, Beholder Dispel and Phobocancel "now only reduce the duration of the effected
  buff".
- **Pets.** 06-02: Necromancer and Shadow Knight pets are Shadow Knights, Magician earth pets Rangers, Enchanter animations Paladins; every summoned pet
  is also a Warrior; a multi-class pet has double health. 06-11: Shaman wolves are Beastlords. 06-29: so are warders. 07-07: a pet's level is its
  base plus the spell's rank, up to the player's level - 1 (10-13: the player's level); each added level is +6% hp, +1 base damage, +5 skill; pets
  gain ATK, HP regen and mana regen from items. 08-18: no secondary-only item beside a two-hander. 09-09: pets proc AoE spells again. 09-15: pets
  respect Lore Equipped. 10-13: pet weapon damage follows the ratio far more than the base damage. 10-22: fixes to that; pets gain mana from WIS and
  INT and HP from STA; Monster Summoning pets are Warrior/Berserker.
- **Combat.** 05-22: attack range is reciprocal. 05-26: a point-blank area spell hits at most 8 targets (`aeMaxTargets`). 06-09: the out-of-combat
  timer is 9 s (was 12). 06-11: a lifetap heals what it taps. 07-07: the low-level item haste cap is gone. 07-28: a stun leaves a short immunity; an
  NPC's charm on a player lasts 30 s at most. 09-22: upgraded weapons gain accuracy, and backstab damage scales with weapon upgrades.
- **Motes and loot.** 05-28: motes drop within 10 levels (was 5). 06-21: a Constructed Potential condenses motes two to one (ranks 1 to 8). 07-14: motes
  cannot be traded. 07-28: none at the class lock cap or on a kill that gave no experience. 07-29: loot rolls the difficulty's tier or higher (+1 or
  more in D1). 09-09: nothing respawns in a Dungeon Crawl, and finishing it pays motes, experience and a bonus chest.
- **Quests and faction.** 05-22: the smallest faction hit is 5; race unlocks check the faction achievements, not the standing now. 05-28: a Paineel NPC
  gives at most 100 faction a hit. 08-25: a bulk turn-in is worked out at once and shown in at most 4 chat blocks; NPCs take coin in any
  denomination. Not checked: whether the faction lines the app counts survive that limit of 4 blocks.
- **Levels.** 06-23: zone experience modifiers changed. 08-18: grouping gives a small experience bonus. 11-10: reincarnation puts each class and the race
  of a level-50 three-class loadout back to level 1 for reincarnation AAs.
- **Log lines.** 07-07: the rank is in `begin casting` lines; heal crits are logged. 08-25: several item rewards print a count. 09-15: the rank is in
  interrupt, fizzle, wore-off and damage lines.
- **Spell levels the notes moved:** Lifespike to Shadow Knight 5 (08-18), Enchant Steel to Enchanter 21 (06-29). The client file agrees; the wiki pages
  said 8 and 46 on 2026-11-15, and the edits went to the owner. The app does not correct them, because a class correction also goes into the engine's
  spell data. Shaman heals: Snails 14, Tortoises 28, Slugs 42 (catalog and client agree; the June levels were changed later).

## Items and upgrades

`src/shared/itemUpgrade.ts` is the maths and quotes every game window it was read from. The tests hold the windows number by number:
`itemUpgrade`, `itemUpgradeKunarkWindows`, `itemWindowFixKunark`, `itemUpgradeBoStaffLadder`, `itemUpgradePlus11Windstriker`,
`itemUpgradeAmplified`, `itemUpgradeAmplifiedDonor` and `itemUpgradePenaltyLaunch` (`tests/*.test.mts`). What the app does with them:
[areas/gear.md](areas/gear.md), "Upgrade maths".

### The rules, +1 to +11

T is the tier, P the total progress (2^T plus the points in the bar), so log2(P) is T at a whole tier.

| Number | Rule | Windows that prove it |
| --- | --- | --- |
| AC, HP, Mana, End, attributes, resists over 10 | floor(base + base x log2(P) / 10) | Bloodsoaked Gauntlets +1 and +8 at 79/256, Pyrosilk Robe +5, Seahorse Scale Cloak +3 |
| The same, base 1 to 10 | base + T | Bloodstar Pendant +8, Engineer's Ring +11 |
| Weapon DMG | base + floor(base x log2(P) / 10) | Dagas +6 at 2/64, Mithril Champion Arrows +4 at 8/16, Blood's Unity +5 |
| Range | base + 10 x T | Mithril Champion Arrows 150 to 220 at +7, Blessed Champion Arrows 170 to 270 at +10, Windstriker 200 to 310 at +11 |
| Backstab | base + floor(base x T / 20) | Torturer's Signature, Thornstinger; not measured between tiers |
| Accuracy on a weapon, bows too | 2.5% x log2(P) | Bo Staff of Trorsmang +3 at 2/8: 8.3%; Windstriker +10: 25%, +11: 27.5% |
| Haste, regens, a stated SV Void | base + T | Talisman of Kejaar Kerrath +10; Blood's Unity Void 30, 35 at +5, 40 at +10; Belt of the Four Winds +11 |
| Weight | shrinks by 9% x log2(P), up to the next tenth | Windstriker +10: 0.4 from 4.0 |
| Elemental damage, Delay | never move | arrows at +10 and +11 |
| SV Void not on the page | T, when the item has two or more bonuses among AC, HP, Mana, End, attributes, saves and regens | next point |

- **A penalty is not a bonus for that SV Void.** Rod of Annihilation (INT -200, Mana -500, SV Magic +10) and Stonemelder's Band (AC its one bonus)
  show no Void line. The regens do count: the Talisman has only three regens and reads SV Void 10. Whether one single bonus is ever enough has not
  been seen.
- **+11 is the same rules at level 11.** No +11 window has shown a regen or a stated Void, or a weight over 5.0.
- **The window's Dmg Bon** is the wiki's damage-bonus formula at the viewer's level and the drawn DMG, floored; see below. Ratio has up to three
  decimals.
- A stats block can carry `DMG: 11 Fire DMG: 3`. The parser names five elemental keys; `repairElementalDamage` (`itemsDb.ts`) reads stored blocks again
  at load.

### The Amplification slot at +11

The slot opens at +11 and can stay empty. The exaltation in it can come from **another item, the donor**, and everything added is the donor's.
In an export it is the worn slot's `-Slot11` row.

- **A stat of 1 to 4 takes no amplification.** AC, HP, Mana, End, attributes and resists add **floor(20% of the donor's +0 value)**, even when the host
  has none of that stat. An attribute's share is drawn apart in yellow ("16 +1"). Pictures: `../screenshots/2026-12-24-amplification-small-stats/` (Ton
  Po's Shoulder Wraps: a 4 reads 15 both empty and amplified).
- **Amplification takes the DONOR's numbers, and narrows the classes** (16 windows of a player's, pictures in
  `../screenshots/2026-12-22-amplification-donors/`):
  - **DMG adds 10% x (donor's +10 DMG / donor's delay) x host's delay,** rounded to nearest, an exact .5 going down. Hammer of Exoneration with a Gnoll
    Slayer: 10% x 30/40 x 60 = 4.5, so +4. Wind Saber with itself: 2.6, so +3.
  - The host's classes become those both items share. The donor's click comes along. A proc comes only from the Proc slot.
  - SV Void +2 flat, also on an item whose empty +11 shows none.
  - Nothing is added to Accuracy, Range, Bane DMG, Delay or Dmg Bon.
- **A penalty that grows takes the 20% too,** sign kept: the Rod's Mana -1050 becomes -1150. "10% of the +11 value" would say -1155.
- **Backstab adds floor(20% of the donor's +0)** (Thornstinger 12, +2).
- **Haste adds floor(10% of its +11 value):** Belt of the Four Winds 52% to 57%, where 20% of the page's 41 says +8. One item; a second would confirm it.
- **Ammunition gets the SV Void only** (Blessed Guardian Arrows, the second player's window). A bow takes the DMG share. A throwing weapon is not seen.
- **Not known:** the share for a penalty that shrinks, the regens and a stated SV Void.
- The wiki's ItemLevelSlider rules rev 6 state the same rule and transfer list; it says nothing of Backstab or Haste. Its text "floor(10% of their +10
  values)" gives a stat of 4 a +1 the window does not show.
- The wiki's Gnoll Slayer page was out of date on 2026-12-22 (DMG 6, Delay 28); its windows state DMG 15, Delay 40, SV Disease 25, Companion Spirit. The
  Blessed Guardian Arrows page says Range 150, but the +11 window's 280 needs 170.

### Penalties

**On an older item a penalty shrinks toward 0; on an item new since the Kunark launch it grows** (owner, 2026-12-10: "the old stuff did shrink to 0, the
new kunark stuff appears to do the opposite, but there is no way from the item to tell this").

- **Shrink:** -10 to -1 lose one point a tier; past -10, base + floor(|base| x log2(P) / 10). It stops at 0, and a penalty of 0 has no line. Windows:
  Hammered Golden Hoop, Stonemelder's Band, Fungus Covered Scale Tunic, Poison Wind Censer, Tainted Shield of Blessed Faith.
- **Grow:** the bonus rule on the size, with the sign put back, so it rounds toward 0. Windows: Bracer of the Witless +1 and +2, Rod of Annihilation +4,
  +10 and +11.
- **What decides it, best reading: the item ID.** The original game's items shrink: Fungus Covered Scale Tunic 2735, Hammered Golden Hoop 5716, Poison
  Wind Censer 6205, Stonemelder's Band 14761. EQL's own grow: Bracer of the Witless 181451 (Juggernaut's Trinket 181460 and Thurible of Efficacy 181461 are
  its neighbours). The Rod's ID is the one that would settle it, from an inventory export of someone who holds one (the second player does).
- **What the app uses,** because it has no ID for an item nobody holds (`main/itemLaunchClass.ts`), in order: a game window (`MEASURED_GROW`,
  `MEASURED_SHRINK`), the wiki's `|Neg=yes` (it says grow; its absence says nothing), then "states a penalty and is not among the 342 names that
  had one on 2026-12-07" (`data/penalty-items-before-kunark.json`). An unknown item shrinks.
- The Kunark banner does not tell them apart: the tunic and the censer carry it and shrink. The name rule is wrong for classic Kunark items the wiki
  wrote up after the launch (Tainted Shield is one). Growers no window has checked: Demi Lich Skullcap (the likeliest mistake), Iksar Hide Manual,
  Gauntlets of Brute Strength, Gromlok's Basher, Bracer of the Feeble.
- The Rod's window reads `Class: MAG` at +10 and +11 and NEC WIZ MAG ENC at +4. Cause unknown; an amplification that narrowed it is likely.

### The item window's damage bonus

For a page that states none: the wiki's formula at the viewer's level and the drawn DMG, floored (`meleeModel.windowDamageBonus`; checked 2026-12-16).

- One hand: 0.8 x max(level, DMG) x min(delay, 50)/40 x level/100, nothing below level 28. Rod of Annihilation at level 55: +4 (DMG 84) 36.96, reads 36; +10 (DMG 120) 52.8, reads 52. So it moves with the
  tier only once DMG passes the viewer's level.
- The owner's own windows at 55: 10 of 10. Claw of the Savage Spirit with delay 22 reads 13 and with delay 21 reads 12, which only level 55 gives.
- Pages that state one (73 weapons): 38 fit level 50, 68 fit some level from 46 to 55. A page holds the bonus its editor saw. The five that fit none look
  like page errors: Flameweaver, The Butcherblock Hammer, Torrid Corruptor, Silver Dagger of Destruction, Ornate Rune Falchion.
- The wiki's generated line (`DMG Bonus: N @ lvl 50`): 86 of 87 fit; Thelvorn's is written by hand. Class does not matter. No bow or throwing page
  states one.
- Below level 46 nothing of ours checks it, and the wiki's table is a point higher there at delay 24 (level 32: 5, the formula 4.9).

### Using an item

- **An item's click needs a class on its `Class:` list, worn or not,** `Any Slot`, `Can Equip` and `Must Equip` alike, by the loadout on now (owner,
  2026-12-15: "no you have to be that class to use it, they 'could' change loadout and then click it I suppose"). A red item name in the game window means
  the loadout cannot use it. The click also needs its `Required Level`. The route panel's rule: [areas/maps.md](areas/maps.md), "Ports".
- **Lore limits what is equipped, per wearer** (owner, 2026-12-18): "a player can have 1000 copies of a lore item, they just can't equip more than 1 on
  their character, and separately only 1 on the pet. 2 equipped total between the pet and player". Every Lore flag, "Lore Item" too, means this;
  none limits holding, because merging needs many copies at once.
- **No tier bar means the item cannot be upgraded:** Juggernaut's Trinket and Thurible of Efficacy, from the Karnor's Castle chest
  (`shared/itemNotUpgradeable.ts`).
- **Race codes the window prints** (`RACE_CODES`, `shared/itemVocab.ts`) are in `eqstr_us.txt` 3050-3063 (`HUM` to `VAH`), 4044 `FRG`, 305 `DRK`, 16111 `HDE`,
  16112 `DTM`. `HDE` is Half Dark Elf, also called Ayr Haeth (`racedata.txt` race 994, `dbstr_us.txt` 994). `DTM` is race 995 and nothing names it, so it is not in the
  table. The wiki writes `KER` for Kerran; the window prints `VAH`.
- **When a number in the game disagrees with the app,** first compare the live slider source with `src/shared/itemUpgrade.ts`:
  `https://eqlwiki.com/load.php?modules=ext.itemLevelSlider&only=scripts&debug=true` (one request). The slider changes.
- `src/main/data/items.json` holds about 12,000 items, keyed by lowercase name. Use it instead of a wiki fetch. It has no merchant data and no game item
  IDs.

### Prices

- **The instant sale on loot pays the base price / 1.4,** to the nearest copper, the same at every tier (2026-10-11, 9,129 `sold it for` lines: x 1.4 is a
  round gold figure for 222 of 224 sales of 20 gold or more; 225 items seen at two tiers or more). So base = sale x 1.4.
- A vendor at the owner's usual standing pays base / 1.05 = sale x 4/3 (80 of 95 lines). That moves with CHA, faction and merchant; the instant sale never
  does. 1.05 and 1.4 are classic EverQuest's best and worst vendor multipliers.
- **A free sale is not a price.** A worn item is bound and a vendor pays nothing for it. `for free` on a loot-line sale does mean a worthless item, because
  that item was never worn. Take the most frequent priced sale, and show nothing rather than 0 for an item only ever sold for free
  (`derivedPrices`, `shared/gaps.ts`).
- The wiki's `merchant_value` is typed by hand at varying CHA (964 pages, median 0.745 of the instant sale), so it is no base to compute from. Two items can share a name at two
  prices (Gold Ring: 6 gold from Gynok Moltor, 12 in the Karanas).

## Exaltations (socketing)

- An exaltation carries its donor item's effect, one kind per socket. In an export the child rows are `-Slot7` Focus, `-Slot8` Click, `-Slot9` Worn, `-Slot10` Proc,
  `-Slot11` Amplification, `-Slot2` Ornamentation (`shared/planner/inventorySlots.ts`).
- The donor's slot must match the host's (a belt's exaltation goes in a belt). The classes must overlap, and the host is then limited to the classes both allow.
- Effects of one name do not stack: one per family, the highest rank. Procs are the exception: they belong to the weapon, and the same proc in both hands fires from both.
- **An item's own effect is itself an exaltation** (owner, 2026-12-04): "Fangol (Exaltation)", Combat Effect Fangol's Breath, Req Level 50. From the +N at which its
  socket opens the export shows it there: Razing Sword of Skarlon +3 in Worn, Eye of Innoruuk +7 and Bladestopper +6 in Click. Below that +N it is built in and has no row.
- **Haste procs can be moved** (owner, 2026-12-04): "Earthen Blade (Exaltation)" (Haste, Req Level 25) sits in the Proc socket of a Fangol +10. The wiki FAQ's "haste cannot
  travel" is wrong for a combat Haste. Whether worn or click haste can be moved is not seen; the app locks those (`planner/normalize.ts isHasteLocked`).
- A socketed +6's window names what is in it ("Click Exaltation: Refugee Shroud", "3 empty slots"). `/pet inventory check` prints names and +N only.
- The export writes `Ear`, `Wrist`, `Fingers` and `Any Slot` twice. A socket row follows its own item, so its host is the nearest item row above it.
- Not known: whether taking an exaltation out loses it. Never claim it either way.

## Converted items (pet illusions)

- An item window can show "Converts to <item>". The converted form is a pet illusion for the Pet tab's list, and nobody wears it: its page says `Class: NONE`, `Race: NONE`, no
  stats, sometimes `Pet Illusion: <race>`. Known pairs: Amulet of Necropotence to Collar of Necropotence, Guise of the Deceiver to Guise of the Deceived.
- One kept unconverted in Storage > Activated Items is not in the Pet Illusion list. Activated rows are counted as held since 2027-01-01 (`HELD_KEYRING_CATEGORIES`):
  the ring is a bin of real copies (a looted Mask of Obtenebration +4 was on it and nowhere else in the export), and the game says "Only Activated items may be placed in the Activated key ring."
- Not known: whether it can be turned back. Open: the game shows Amulet of Necropotence +4 as `Class: ALL`, the wiki as `ENC MAG NEC WIZ`.

## Stats, combat, procs

- DEX sets proc rate, weapon and rogue skill-up speed and a bow's average hit. Melee hits and damage come from STR and ATK. AGI under 75 costs a lot of AC (eqlwiki
  Statistics).
- Proc rate measured on a dual-wielding Warrior: about 1.3% a swing, 0.81 procs a minute over both hands. That is under the formula the wiki carries unchecked.
- An AA lets ranged characters fire at melee range, so the planner scores Ranged STR and ATK at 0 (owner, 2026-09-26).
- **Melee verbs:** `slash` a two-hander's swing, `cleave` the extra hits, `punch` and `claw` hand to hand, `reave` the Shadow Knight's automatic special, `kick` and `strike`
  the monk's specials, `bash` the Warrior's.
- **Specials auto-fire.** `You will now use X instead of Y while attacking` prints only on a change made by hand, and the choice can go back with no line. `You have become better
  at <special>!` shows which one fires.
- **A loadout swap prints nothing, and the choice survives it.** On 2026-12-06 a Cleric/Ranger/Shadow Knight's 829 kicks and strikes read as Round Kick and Tail Rake from lines of
  the day before; back on the Monk loadout on Dec 8 the Flying Kick was still set. So the app holds the name back while the last own `/who` has no class with that special,
  and does not drop it (dropping would misname about 29,000 later swings). `You have become better at Kick!` never prints while a Round or Flying Kick is set.
- A low-level class in the loadout lowers the displayed level and everything that scales from it.
- **Disarm** (`npx tsx scripts/disarm-stats.mts`, every log Aug 12 to Nov 8): 357 successes in 32,458 tries, 1.1%. A mob disarmed once is never disarmed again in that fight (0
  of 655). Named mobs lose their weapon more often (Knight V`Tal 8.1%, Avatar of Fear 5.8%, Korven Nisere 5.7%, Master Yael 2.8%; Teir`Dal trash 1.4 to 1.8%). Lines: `<Mob> was
  disarmed!` (anyone's), then `You disarmed <mob>!`; `Your attempt to disarm failed.`; "too far away" and "no target" are no try.

### Combat lines (the EQLogParser review)

**EQLogParser review: six parsing fixes** (2026-12-13, the owner's four archives and live log, 12.4 million lines). Requirements:
[log-parsing.md](../requirements/log-parsing.md).

- **`(Riposte Strikethrough)` on your hit strikes through the mob's riposte; it is not your riposte.** 1,626 lines, 918 on your own hits. 17,713 of 17,738 `You ... (Riposte)` hits
  follow `... but YOU riposte!` within a second; only 122 of the 918 do. No hit on you carries the pair of words. A defence line can carry its own tag (`... but YOU
  riposte! (Strikethrough)`).
- **`` <Owner>`s warder ``** names a pet by its owner: 41,399 mentions; `familiar` (35) is the only other word seen.
- **Other casters** print `X's Y spell is interrupted.` (47,857) and `X's Y spell fizzles!` (558), players and mobs alike.
- `X has been healed over time for N hit points by Spell.`: 23 lines, each an NPC's echo heal (Renewing Echo, Celestial Echo, Blooming Heal). There is no `You have been healed
  over time` line.
- `You magically mend your wounds and heal considerable damage.` is a critical Mend (918, against 4,825 plain) and states no amount.
- **Tags:** `(Double Bow Shot)` is one tag (87,359 lines, 108,261 with others beside it), and so is `Twincast` (860, `Critical Twincast` 168). `(Wild Rampage)` (19) is
  read as Wild and Rampage on purpose, so it counts as a rampage.

**Your ticks while you are not in control** (2026-12-30, the owner's whole history from Aug 12, 44,904 own ticks). Between `You lose control of
yourself!` and `You have control of yourself again.` your ticks print as `<mob> has taken N damage by <spell>.`, with no `from your`.

- 167 ticks had no caster in those stretches; 66 of them (67 with one after a death while feared) came at most 13 s after your own tick of that spell on that mob name.
- While in control there were about 5,400 ticks with no caster (strangers'), and none came that soon after one of yours. So the rule takes no
  stranger's damage in this history.
- 9 of 150 stretches never print their end. No own tick prints inside one, so the next `from your` ends it.
- All 44,904 own ticks are in the right fight on the meter, by count and damage. A row with one tick is common (14.5%) and true.

### BiS sheet research

Sourced, not measured by us (2026-11-24), for the Best in slot sheet. Code: TAKP/EQMacEmu (github.com/EQMacEmu/Server: `zone/client_mods.cpp`, `attack.cpp`, `mob.cpp`,
`client.cpp`, `special_attacks.cpp`, `common/ruletypes.h`) and EQEmu (github.com/EQEmu/Server, `zone/client_mods.cpp`). Guides:
almarsguides.com/eq/endgame/classguides/classic-por/<class>/. Legends wiki: Statistics, Game_Mechanics, Skill_Archery (read through `scripts/wiki-call.mts`).
wiki.project1999.com refuses fetches (403).

- **HP** = L*F/10 + L*F/10*STA'/300, with STA' = 255 + (STA-255)/2 above 255. F at 60: WAR 300 (rising from 220), PAL/SHD 260 (from 210), BER as PAL/SHD (EQEmu), RNG 200,
  MNK/BRD/ROG/BST 180, CLR/DRU/SHM 150, NEC/WIZ/MAG/ENC 120. HP per STA = L*F/3000. The Legends Game_Mechanics page gives the same factors at 50 and 60. The app uses the
  client's own table when the install has it ("Class pools and AC soft caps", below).
- **Mana** from WIS (CLR DRU SHM PAL RNG BST) or INT (NEC WIZ MAG ENC SHD BRD): S' = S, or 200 + (S-200)/2 above 200, plus 1.5*(S'-100) above 100; Mana = S'*15L/200 + 15L. Per
  point at 60: 4.5 below 100, 11.25 from 100 to 200 (the Legends wiki saw 11.27), 5.6 above 200. Hybrids get none before level 9.
- **STR:** melee offense = skill + ATK + (2*STR-150)/3 from STR 75. It raises the average hit, not the top one. No effect on archery in Legends (eqlwiki test, STR 199 to 299: no
  gain), though the P99 wiki says otherwise for P99.
- **DEX:** archery offense in place of STR: DEX 139 to 338 took the average bow hit 118 to 153 and DPS 34 to 45 (Legends test). Proc chance (0.000417 + 0.0000114*DEX) x delay, DEX
  counted to 255. Warrior crit +DEX/90, ranger archery crit +DEX/34.
- **AGI:** AC loss below about 38; avoidance -25 to 0 below 40, +6 to +53 from 75 to 200, none above; mitigation +AGI/20 above 70.
- **AC:** item AC x4/3 except NEC/WIZ/MAG/ENC; anti-twink cap 6L+25 below 50; mitigation softcap 350 to level 50, then (Velious) WAR 430, PAL/SHD/CLR/BRD 403, RNG/SHM 375, others
  350. The Legends wiki says "caps are changed in EQL".
- **ATK:** worn cap 250.
- **Haste:** worn haste does not add up, the highest counts; item haste is capped at 10% up to level 25; the total cap is level+25 (1-50), 85 (51-59), 100 (60+). The Monk's Unbound Alacrity
  rank 4 raises current and maximum haste by 12% (`/alt list`), so at 55 the total is 185%, or 197% for a monk, and the room for items and spells stays 85 (owner,
  2026-12-12).
- **Regen caps:** worn endurance regen 15 (owner, Legends). Worn mana regen 15 and HP regen 30 are classic numbers, not checked here.
- **Caps:** classic 255 a stat; Legends 510 (515 for a Magician; eqlwiki, eqlegendstools). A reincarnation raises the soft cap by 10, and a point past it counts 20%. Planar Power
  raises it 5 a rank. The owner's window read 553 on every attribute = 510 + 30 (3 reincarnations) + 3 (Half Elf 1) + 10 (Planar Power 2). Resists: 500 by the wiki, but that window
  shows over 1000.
- **Attributes with no gear and no buff** = race + all three classes' modifiers + Innate Eminence 2 a rank. Iksar WAR/MNK/SHM at rank 7: STR 70 + 10 + 5 + 14 = 99, and the window read 397
  with 298 STR of gear on.
- **Resists:** about 6 points per 1% (EQEmu; unchecked for Legends), never under 5% or over 95%.
- **No public formula for an item's stat budget exists.** Our fit over the item data: items of one drop level and slot differ about 4x in total stats; one attribute is worth about 3 mana, and
  3 to 6 points of one resist; AC follows the armour type.
- eqlegendstools.com/char-sheet/ is a Legends planner with weights 0 to 100 and publishes none.

### Skill Mod: Offense 5%

On Pawbusting Gloves, the only item with it. **About 5% more damage, by missing less; it does not make hits harder** (owner, 2026-12-12, WAR/MNK/SHM 55, bare hands, one guard, Trooper Kraer; punches and strikes
only, berserk swings left out). It is scored as 11 ATK (`skillModWorth.ts`, 0.88 ATK x 12.5 skill points).

| | Swings | Miss | Average plain hit | Damage a swing |
| --- | --- | --- | --- | --- |
| Without | 1,633 | 27.9% (+-1.1) | 85.7 | 62.3 |
| With | 1,720 | 23.7% (+-1.1) | 85.9 (+-1.3) | 65.7 (+5.3%, +-3.3) |

- The mod is not in the shown Attack: the window's gain of 8 is the gloves' 13 STR by the STR formula above.
- **It stays 11 until the test is repeated** (2026-12-27, after a player asked why no pick changes). How 11 was worked out is in the header of `skillModWorth.ts`; damage is a product, so 5% more is 5% of one factor, never of every melee point. The classic hit roll would need 28 to 104 ATK for 5% and
  the archery test above gives 25, but one test has a wide band. At 25 no Best in slot pick changes; on the Plan tab the gloves go from 2nd to 1st for Hands in two class mixes.
- Weak points: the gloves' 13 DEX came along, and nearly all rounds without came before the rounds with. The classic to-hit formula predicts under 1 point. **To repeat:** swap the gloves every round; a second
  drop of about 4 points confirms it. Defense is not tested.

### Class pools and AC soft caps: the client's own tables

Read 2026-12-15 (owner: "sure if we know them"). TrioForge (github.com/dumpstering/trioforge) pointed at the files; nothing of theirs is copied. The files' columns are in
[CLIENT_FILES.md](CLIENT_FILES.md).

- **`Resources/basedata.txt`:** HP per STA = HP / 300 and mana per point = mana / 200 on every row to level 80: the shape of the classic formulas with Legends' own numbers, which rise faster past 40. No mana for WAR,
  MNK, ROG, BER. Columns `a` and `b` are the same for every class (2 and 5 at level 1, 7 and 15 at 55; maybe regens). What the endurance factor multiplies is not stated.

  | At 55 | HP | HP a STA | AC soft cap | Rate past it |
  | --- | --- | --- | --- | --- |
  | WAR | 1750 | 5.833 | 420 | 0.35 |
  | PAL, SHD | 1680 | 5.6 | 402 | 0.33 |
  | RNG | 1610 | 5.367 | 386 | 0.315 |
  | CLR, BRD | 1540 | 5.133 | 368 | 0.30 |
  | MNK | 1488 | 4.958 | 368 | 0.30 |
  | ROG, SHM, BST, BER | 1488 | 4.958 | 356 | 0.28 |
  | DRU | 1400 | 4.667 | 344 | 0.265 |
  | NEC, WIZ, MAG, ENC | 1400 | 4.667 | 336 | 0.25 |

  Mana at 55 is 1050, 5.25 a point, for every class that has any.
- **The owner's log checks the HP.** Perfect Self "heals you for #2% of your maximum health" (`dbstr_us.txt` 74134; base 50), so twice a full heal is maximum HP. While a wizard levelled beside a Warrior and a Monk at 55
  it read 4,046 at level 35, 4,150 at 36, 4,360 at 38, 4,570 at 40, 4,780 at 41, 4,990 at 42, 5,412 at 44. The file fits all seven to 2 HP with one constant. So the pools are the file's, and **every class's pool follows the displayed (lowest) level**.
- **The two largest pools count** (`classPools.HP_POOLS_COUNTED`). The readings need STA' of about 382 if two count (330 with Natural Durability), 176 if all three, 961 if one. The owner's STA was 321 before any buff.
- **`Resources/ACMitigation.txt`:** the soft cap rises 2 a level (WAR 312 at 1, 410 at 50). The client's AA text says what it is: "The armor class soft cap is the amount of armor class that functions at 100%
  effectiveness. Armor class gains in excess of this cap are reduced in effectiveness by a percentage based on your class and level." Combat Stability raises it 10% (then 13%), Physical Enhancement 2%. Natural Durability
  "increases your maximum base health (derived from your stamina) by 15.75%".
- `Resources/skillcaps.txt` holds every skill cap by class and level (`class ^ skill ^ level ^ cap ^ 0`; 16 classes, 78 skills, 130 levels; WAR Defense, skill 15, is 230 at 50 and 250 at 55). The app does not read it.
- **What the app builds:** 1 STA = the two largest pools' HP per STA added (WAR/MNK/SHM at 55: 10.8). 1 WIS or INT = the best class's mana per point x 2.5, the classic band from 100 to 200, which the file does not state. Without the
  file, the classic formulas.
- **INT or WIS when classes cast from both: the owner's statement, not measured** (2026-12-16: "the game supposedly uses your best highest state for mana, so if you have 300 int and 200 wis, it uses the int and the wis
  does nothing"). The client's texts, `basedata.txt` and the cached wiki say nothing either way; eqlegendstools' "INT and/or WIS by class mix" can be read both ways. To measure: such a character, the Stats window
  with and without an item that adds only to the lower of the two. Mana that does not move proves it.
- **Not known, so not built:** how two casters of one stat combine their mana, the WIS and INT bands, endurance's inputs, the +5 constant and the bend at STA 255, whole-character totals. For AC: which AC the cap is compared with, which class's
  cap a trio uses, and the shield. So no score caps AC. No log line states maximum mana or endurance.
- **The one screenshot that settles most of it:** the owner's character at 55 WAR/MNK/SHM, the Inventory window (HP, Mana, Endurance, AC, ATK, the seven attributes) with no buff on or the Buffs window beside it, and an `/outputfile inventory`
  of the same minute. The same window after taking off one item with only AC gives the rate past the cap.

## Pets

The rules the Pet Den shows, each with how sure we are and its evidence, are `PET_RULES` in `src/shared/pets/petRules.ts`. What the app does with them:
[areas/pets.md](areas/pets.md). In-game tests still to do: [the plan](../plans/BASICALLY_DONE/2026-12-04-pets-tab.md), "Open tests".

**How to read a pet in a log.** `<pet> says, 'My leader is X.'` or `<pet> told you, 'Attacking <mob> Master.'` ties a name to its owner. A pet's life runs from one successful summon cast to the next. The same
name can be somebody else's pet another day. Lines:

- Melee `<pet> slashes <mob> for N points of damage.` with `(Critical)`, `(Flurry)` or `(Riposte)`; a miss `<pet> tries to slash <mob>, but misses!` (or the mob dodges, parries, blocks).
- Spells and procs `<pet> hit <mob> for N points of <kind> damage by <spell>.` A resisted proc prints nothing.
- Its damage shield `<mob> is burned by <pet>'s flames for N points of non-melee damage.`
- A finishing blow prints only what the mob had left (`claws ... for 2`), so leave it out of tops and medians. Leave crits out of tops.
- **Trap: a shaman spirit's bare-hand verb is `claws`,** not `hits`, `strikes` or `punches`. A search for those found nothing.

### Pet melee

A hit is **bonus + 2 x (fist + weapon)**, where the fist is the pet's base damage raised 10% a rank and the weapon is its ratio x 28 for one hand or x 42.5 for two hands (Pet Guide, for the patch of 2026-10-13). Hits fall on a ladder of
20 steps, and the mob decides the step, not the weapon.

| Pet and weapon | Works out as | Top seen |
| --- | --- | --- |
| Frenzied Spirit X (fist 40), Fangol +10 (58/35) | 11 + 2 x (40 + 70.4) | 231, 290 of 1,127 slashes |
| The same, two Wu's Fist of Mastery +10 (32/22) | 11 + 2 x (40 + 41) | 173, both hands |
| Greater Conjuration X air (fist 42), Dagas +10 (22/21) | 18 to 21 + 2 x (42 + 29.3) | 160 to 164 |
| The same, Wu's Fist +10 in the off hand | 19 + 2 x (42 + 40.7) | 184 |

- **The weapon hit carries the pet's fist, the off hand's too.** Without it Fangol would top near 152 and the off-hand Wu at 93.
- The bonus grows with pet level: about 5 at pet level 33, 11 at 46, 18 to 21 at 50.
- Swings before 2026-10-13 do not fit: the game changed how pets use weapons that day. (the second player's Earthshaker +9 topped at 154 where the rule says more; every such swing was before it, and the item window matches the app:
  `petBestGear.test.mts`, "EARTHSHAKER +9 MATCHES ITS ITEM WINDOW".)
- **No off-hand swing beside a two-hander:** none in about 38,000 swings of the owner's pets with Fangol, nor in 82,501 main-hand swings of 113 of the second player's pets with Earthshaker.
- **Off-hand swings per main-hand swing with two one-hand weapons:**

  | Pet | Log | Pet Guide | Main-hand swings |
  | --- | --- | --- | --- |
  | Frenzied Spirit X (pet level 46) | 0.57 | 55% | 28 |
  | Air, Minor Conjuration | 0.320 | 34% | 6,002 |
  | Air, Lesser Conjuration | 0.512 | 50% | 3,661 |
  | Air, Conjuration | 0.574 | 58% | 4,145 |
  | Air, Summoning | 0.273 | 28% | 1,884 |
  | Air, Greater Conjuration X | 0.887 | 69% | 10,567 |

  So rank may raise it. Not seen: whether a pet with one one-hand weapon swings a bare off hand.
- **Every pet cleaves with its main hand, any weapon, about once every 4 of its rounds.** Haste speeds it like the rounds; it is on no clock. A cleave is the size of a main-hand hit (mean 155.3 against 154.9) and lands as often (65%). The off
  hand does not join. The guide: every pet is a Warrior, and Warriors get Cleave at level 5. Cleaves at the target per main-hand swing (`PET_CLEAVE_BY_KIND`):

  | Kind | Rate | Main-hand swings |
  | --- | --- | --- |
  | Shaman spirit | 0.25 | 78,252 |
  | Magician elemental | 0.209 | 274,411 |
  | Beastlord warder | 0.200 | 31,012 |
  | Necromancer and Shadow Knight undead | 0.196 | 9,994 |
  | Enchanter animation | 0.349 | 8,086, 27 pets |

  It adds 0.03 to 0.07 more at other mobs in front (up to 3).
- **Two Wu's Fists beat Fangol by 9% in single-target melee** on that spirit (18% without cleave): per main-hand swing Fangol does 1 + 0.25 cleave at 1.33 times the hit, the pair 1 + 0.57 off hand + 0.25. Procs, spells and the bonus are left out.
- The two-fist stretch is Dec 5, 14:48 to 15:15, on Garer, and is the only one of the owner's 264 pet days with a fist. Until the next zone the main hand still printed `slashes`, the verb of the weapon it held before.

### Water pet backstab and the weapon's Backstab

- The Pet Guide: a water pet's top backstab is 8 x its backstab damage, which is its own fist, or the weapon's Backstab when that is higher. The guide itself asks for a new test since the patch of 2026-10-13.
- Tops that fit 8 x the fist: Elemental 72, Lesser Summoning IV 120, Conjuration 152, Greater Conjuration X 336 (368 from Oct 22). Summoning IV read 144 = 8 x 18, where the table says 134, so Summoning: Water's base may be 13, not 12.
- **Whether a weapon's Backstab ever counts is not tested.** Nobody knows what those pets held (owner, 2026-12-08: "we didn't start exporting pet equip until later so it's not valid to assume").
- Backstabs per main-hand swing: 0.114, 0.135 and 0.167 on the owner's low pets, 0.19 to 0.23 on the second player's Greater Conjuration pets. The score uses 0.15 (`PET_BACKSTAB_PER_SWING`), because the weapon only matters on low pets.

### The magician's epic pet and pet weapon procs

the second player's, fighting beside the owner Dec 8 to 18 (the owner's archives).

- **Manifest Elements X has a fist of 76, base 38.** The Rod of Annihilation +10 (ratio 3) tops at 337 and Dagas +10 at 228, which is 2 x (76 + ratio x 28) + 17 for both. At rank XI the off hand went from 243 to 250. Which weapon tops at 243 (ratio
  about 1.31) is not known. It prints `Elemental Mastery Blast` and `Strike`.
- Off hand 0.76 a main-hand swing (4,356 of 5,749), cleave 0.23, backstab 0.18 with a top of 564. Its delay is not known: rounds came every 1 to 2 s under unknown haste.
- **Pet weapon procs,** per swing of either hand, misses included: Earthquake on the owner's shaman pets 708 in 15,980 (0.044, 2.0 a minute) and 697 in 19,300 (0.036, 1.6 a minute); Blaze on the epic pets 89 in 4,514 main-hand swings (0.020, 1.1 a
  minute). Not seen: a Conflagration proc from a pet, or the off hand's own rate.
- A buff's proc is another thing: Puma Maw came on 10.8% of swings.

### Pet spells and mana

Combat minutes are runs of the pet's actions with gaps of 10 s or less.

| Pet (combat minutes) | Melee % | Spells % | Procs % | Damage shield % | Casts a minute |
| --- | --- | --- | --- | --- | --- |
| Water (1,925) | 91.2 | 3.1 | 5.2 | 0.6 | 7.3: Water Elemental Attack, mean 38 |
| Earth (2,127) | 88.3 | 4.3 | 1.8 | 5.6 | 11.0: Earth Elemental Attack 3.3 (a root, no damage), Ensnaring Roots 2.6, Tangling Weeds 1.5, Careless Lightning, Immolate, Call of Flame |
| Air (1,001) | 95.7 | 0 | 3.8 | 0.5 | 0.5: Air Elemental Attack (a stun, no damage) |
| Beastlord warder (650) | 83.0 | 5.7 | 11.1 | 0.2 | 6.5: Tainted Breath, Frost Dagger, Drowsy, Sicken, Ice Spear |
| Undead (208) | 84.8 | 13.3 | 1.8 | 0.1 | 6.6: Lifedraw 3.9, mean 104 |
| Enchanter animation (371) | 93.1 | 6.6 | 0 | 0.3 | 6.4: Furor 2.9 |
| Shaman spirit X (864) | 83.4 | 3.5 | 12.7 | 0.3 | 4.8: Ice Spear 1.7, mean 181 |

- **Mana hardly matters.** No line says a pet is out of mana, and casts do not slow in long fights (Ice Spear every 20, 21, 20 s). A full pool gives at most 9% more casts in a first minute. So no pet score counts mana.

### The second player's pets

The second player's log, Aug 7 to Dec 5: 568 pet lives of every summoning class.

- **Class skills the score leaves out:** water pets (WAR/ROG) backstab for 15 to 21% of their damage. Earth pets (WAR/RNG) kick 0.36 and bash 0.37 a main-hand swing (kick is 8 to 14% of damage). Air pets (WAR/MNK) kick 0.31, bash 0.32 and strike
  0.44.
- **A proc needs the pet's level, and the game says so.** Short Sword of the Ykesha's proc (level 37) fired from pets of level 37 and never from pets of 33 the same evening. The game then prints `Your pet's will is not sufficient to command its
  weapon.` (3,271 lines in the second player's logs, 1,972 in the owner's archives). An Animate Dead IV pet, level 19 by the wiki, did proc Winter's Roar (required level 30) 33 times in 21 minutes, from a Shaman-only weapon while the owner was WAR/SHD/MNK: the wiki's level and class rule are
  both behind the log there.
- **The level in the log is not the pet's cap.** Greater Conjuration VII pets fired that level 37 proc while the log said 17 to 30, because a lower class was levelling.
- **Stored pet gear goes on every new pet,** at each summon, zone-in and charm, and the game names each item it will not wear: `Neither you nor your pet has an eligible class to equip <item>.` or `Your pet prefers what it already has equipped and
  declined <item>.` (a second item for a filled slot). So `/pet inventory check` lists what that one pet wears.
- Kills by the pet print `<mob> has been slain by <pet>!`: 1,063 against 12,131 `You have slain` (Nov 12 to Dec 5).

### Pet owner guesses

How often the app's guess of an unnamed pet's owner is right (the owner's archives, Aug 12 to Nov 20, real replay): 91 guesses, 25 proved right, none proved wrong, 57 with no later leader line, 9 with one only after the stretch ended (8 of them name the guessed
owner). 88 of 91 are one group mate's, so the true error could be up to about 11%. Not tested: a stranger's pet that joins inside the window.

## Alternate advancement

What the app does with this: [areas/alt-advancement.md](areas/alt-advancement.md). Pictures and raw list texts: `../plans/2026-11-25-aa-window/` (the owner's window, the owner's Special rank panels, the second player's window on RNG/WIZ/MAG with every row in
`malkil-rng-wiz-mag-2026-12-01.txt`) and `../plans/2026-11-29-aa-reincarnation/` (another player's Special tab and the Completionist chat).

- **The AA point cap stops AA points, not experience.** `You have reached the AA point cap, and cannot gain any further experience until some of your stored AA point pool is used.` is printed on each kill beside the ordinary `You gain experience! (N%)`
  (7,278 lines of the second player's, 43 of the owner's), and the dings keep coming. AA points are also earned while levelling, so those are what is lost.
- **`/outputfile` has no AA kind.** The game's list: achievements, faction, guild, guildbank, guildhall, inventory, missingspells, raid, realestate, recipes [argument], spellbook.

### `/alternateadv list` (`/alt list`)

It prints to the log, every AA the loadout can see, all in about one second (118 blocks on the owner's log). One block:

```text
Ability #<id>: <name>
Description: <the rank's text>
Cost per Level: <n>
```

- No rank number. An unowned AA prints rank 1. One partly bought prints a block for the rank held and one for the next. A maxed one prints one block. The id never changes.
- **It follows the loadout in force and includes AAs not owned.** It ignores level: a level-1 character sees level-50 AAs. So a fresh character's list cannot show an AA's top rank.
- **Trap: a list taken soon after a purchase can be out of date until a swap or a zone,** and can print a rank the game does not sell. Right after a rank-3 purchase Pottery Mastery printed ranks 2 and 3 back to back and a "rank 4" at cost 20 about
  seventy blocks later; after a swap it was one block, 3/3. Again on 2026-12-28 23:44, seconds after buying the top rank: Circular Breathing 7, 8 and a "9" at cost 10, Combat Fury
  7%, 10% and "227%" at cost 40; the window shows 8 and 6 as the last ranks. Why it printed them is not proven. So the same id twice in one run is not a new run. Every run measured opens on `#1` Innate Eminence.
- **For the Unbound AAs and Rampage the number of blocks goes with the character's level, held ranks included.** With all four ranks held, Unbound Wrath printed 10, 20, 30 and 40% at level 22
  (2026-12-27), 20, 30 and 40% at 49 (12-28 23:49) and 40% alone at 55 (12-12 12:19): the rank the level allows (12/30/50/55), then each held rank above it. Rampage's four ranks printed 4, 3
  and 1 blocks in the same runs. The list of 12-28 23:44 lacks 12 blocks that the one of 23:26 had: ranks 1 to 3 of Unbound Cascade, Wrath and Alacrity, and three of Rampage, which is what a run at
  55 prints. No `/who` stands beside it; the nearest says 55, two minutes later. Bought ranks of other AAs (Combat Fury 5) print the same at every level.
- **Unbound Destruction rank 3 is 5% since the Kunark patch** (6% in the list of 2026-11-25; the page still says 6): the lists of 2026-12-08 (level 33), 12-12 and 12-28 (level 49) print 4% then 5%, both
  at cost 0, with rank 2 held. A rank 4 block of an Unbound AA costs 5. Rank 4 has not been printed: it needs a Wizard loadout at 50 or more.
- It prints no requirements, no timer, and for an activated rank neither its passive half nor its refresh.
- `Class Reincarnation: <class>` rows (#26000 to #26044) print Thrash's text as their description since at least 2026-12-06: the game's mistake, never data.
- Since the Kunark patch a maxed AA prints its top rank and a new rank above it.
- **Ranks can print the same flurry percent:** Burst of Power's ranks 3 to 8 all say "by 15%" and differ in the double attack part and the price. Ranks 1 to 8 cost 3, 6, 9, 11, 13, 15, 17, 19: rank 6 at 15 (2026-12-17) and rank 7 at 17 (2026-12-23) from
  the purchase lines, the pair 17 / 19 in the list of 2026-12-27. The page leaves 6 and 7 at `?`. Double attack: 3, 6, 9, 9, 9% at ranks 4 to 8; ranks 7 and 8
  add a 2 and 5% chance of an extra attack with 2-handed weapons.
- **Kunark ranks the page left at `?`, from the owner's lists, purchase lines and window (2026-12-08 to 12-28)** are in `shared/aaOfficial.ts` with a date each. Read, but with
  no field of the table to hold them: Technique of Master Wu's first strike 20/40/60/80% (then one sure strike and 25% at rank 5); Virulent Paralysis rank 2 (id 171, refresh
  0:02:00, 1:36, resist modifier 20); Rabid Bear rank 2 (id 50, refresh 0:32:00: "Reduces the reuse time of this ability by 4 minutes", else rank 1's words).
- Levels in the Next Rank panel, 2026-12-28 (`../plans/2026-11-25-aa-window/`, `aa-2026-12-28-*-next.png`): Burst of Power 8 at 53, Circular Breathing 8 at 54, Combat Fury 6 at 53 (the page says 55), Finishing Blow 4 at 51, First Aid 7 at 51,
  Healing Boon 4 at 51, Healing Gift 4 at 52, Mental Clarity 5 at 51, Rabid Bear 2 at 53, Virulent Paralysis 2 at 53.
- A pair prints the lower rank first: all 270 readable pairs of 39 runs (2026-08 to 2026-12-27). One pair did not, Natural Durability on 2026-12-08 (13.25% before 12%), so code must not rely on the order.

### The window

- Tabs General, Archetype, Class, Special; columns Title, Cur/Max, Cost, Timer. Archetype and Class show only what the loadout can take. Cost is blank once maxed and 0 on Special rows.
- The rank panels show the text and "Requirements: Level: 1, No previous ability requirements".
- **`Ability Timer(s): <n>` and the Timer column are a shared reuse group, not a time.** The refresh is the time. All activated reincarnation ranks share timer 90 with a refresh of 2 minutes. The timers of both windows are in the wiki's table now
  (`aaTable.generated.ts`); other classes' activated AAs are unchecked.
- A reincarnation line at rank 3 is the activated ability, with the passive at rank 3's value beside it: Warrior #26000 (melee damage -6%), Monk #26024 (dodge +6%), Shaman #26036 (beneficial non-heal mana -9%), Beastlord #26056, Magician #26048, Ranger #26012,
  Wizard #26044. The ids seen are 4 apart in class order. Every rank value seen (both players' panels) is the wiki's.
- **Every class line has 3 ranks, Banestrike 4,** `Reincarnation: Completionist` 3.

### Where the game and the wiki differ

- Race lines are `Race Reincarnation: <race>` in the game, `Class Reincarnation: <race>` on the wiki.
- The list has `Race Reincarnation: Drakkin` (#26145) and `Race Reincarnation: Race 18` (#26151), both with an empty description; neither window shows them. Race 18 is the client's `DTM` (race 995), which nothing names; it is not Ayr'Haeth, which is Half Dark Elf (#26148).
- Race ids step by 3 from #26100 in this order: Human, Barbarian, Erudite, Wood Elf, High Elf, Dark Elf, Half Elf, Dwarf, Troll, Ogre, Halfling, Gnome, Iksar, Kerran, Froglok, Drakkin, Half Dark Elf, Race 18.
- The client's files print "#" for every per-rank value: the server fills them. So rank numbers come only from the window or the list. The datamined post
  (`../plans/2026-11-29-aa-reincarnation/reddit-datamined-reincarnation.md`) agrees with the wiki on names, effects, durations and ranges. Its other claims (stat caps, token trade, rank caps, passives for the whole character, a week's wait, 3 tokens a
  week, Steadfast Will caps) are not proved and stay off the screen (owner: "only the facts").

### Ranks that depend on the classes

- **Fear Resistance has 4 ranks, or 3 without the right class.** The owner's WAR/MNK loadouts show 4/4, and the log has the purchases (`You have improved Fear Resistance 2/3/4 at a cost of 4/6/9 ...`). The second player's RNG/WIZ/MAG window shows 3/3. Not separated: whether Warrior or Monk brings the fourth, and every class
  but RNG, WIZ and MAG. The check that settles it: a fresh character's window (Max) on ENC/WIZ, ENC/WAR and ENC/MNK.
- Steadfast Will is 8 for a Warrior, 7 on RNG/WIZ/MAG.
- Archetype ranks are held per loadout: Rampage was maxed on the owner's SHD, PAL, ENC and SHM loadouts and at rank 1 on the others.

### Archetype AAs by class

The wiki's Archetype table names no classes. The lists come from `/alt list` runs on 2026-11-25 with WAR + MNK + each other class (`alt-list-runs-by-class-2026-11-25.txt`), from a fresh character's WIZ MAG, ENC WIZ, ENC WAR and ENC MNK
(`alt-list-runs-fresh-character-2026-11-25.txt`) and from the second player's window. **They are data now: `ARCHETYPE_BY_CLASS` in `shared/aaArchetypeClasses.ts`,** with the Kunark patch's new ones by run.

- Still uncertain: a class seen only beside WAR and MNK may also have some of the nine melee AAs those two carry (Point Blank Fire, Finishing Blow, Improved Bash, Ambidexterity, Double Riposte, Acrobatics, Rampage, Intimidation, Burst of Power).
  Daybreak's notes add Rampage for Berserkers, and Point Blank Fire for Rangers, Rogues, Monks and Berserkers. Physical Enhancement was in every loadout measured.
- Every wiki Class table matched the game's per class, except two steeds the game has removed.

### AA lines in the log

- `You have gained the ability "X" at a cost of N ability points.` and `You have improved X 4 at a cost of N ability points.`
- **A free grant is logged up to a second before its ding,** so its level is the next ding's (`Unbound Affliction` at cost 0, then `Welcome to level 12!`). Every paid purchase but one was at or above the wiki's level (Tireless Sprint rank 1 at shown level 8; the wiki says 10).
  `../plans/2026-11-26-aa-wiki-levels.md`.
- **A reincarnation prints one race line and three class lines in one second,** as AA purchases at cost 0 (`Class Reincarnation: Warrior`, then `... 2`). The dings then start again at 2.
- Signs that an AA is owned: `You can use the ability <AA> again in N minute(s) N seconds.`; `You begin casting <AA> <roman>.` (`Rampage II`), which names the rank; `... (Finishing Blow)` after your own hit; `You disable Point Blank Fire.`; `Your Quick Buff combat ability is
  interrupted.` `You activate X.` also names skills (`Skull Bash`).
- Other players: `<Name> begins casting Turn Summoned I.`, `<Name> hit <mob> for 400 points of magic damage by Turn Summoned I.`
- A class swap prints skill lines only, no spell lines.

**The Completionist self-kill in the log.** Rank 3 of `Reincarnation: Completionist` "will instantly return you to your bind point.... with a twist" (ability 26200):

```text
You begin casting Improved Ranger Gate.
You hit yourself for 100000000 points of unresistable damage by Improved Ranger Gate.
You have been slain by <your own name>!
```

It counts as a death (owner: "A death is a death is a death").

So it counts in the deaths, the death recap, the buff wipe and the "You died" alert. The self-hit itself gives no damage or fight. Not seen: whether a `You died.` line follows.

## XP per kill

**Method: exact pairs, not medians.** Join a solo `You gain experience! (N%)` line to the `You have slain <mob>!` of the same second and key it by mob name, player level and zone. One name covers several mob levels, so medians mislead (they gave x1.18 where the
truth is x1.10). For two sets of kills, count how often before / after lands within 0.0015 of a factor: the true one gets dozens to hundreds, the others single digits. The app counts the same way (`levelingGuideMeasure.ts`).

- **XP does not depend on the player.** 327 pairs between two players of different races and classes, on 104 keys, all x1.00. So gear and AAs change only kills an hour, and the log cannot say why those differ.
- **The zone changes it** for one mob level at one player level, so a key without the zone is wrong. So does the mob at one con level: in Splitpaw at 25, a Rosch Mas Gnoll con 30 paid 1.505% and a Tesch Mas Gnoll con 30 2.839%.
- **XP per kill has a cap:** about 9 to 9.7% up to level 17 (9.36% at level 11 for five different mobs, 9.54% at 13). Leave capped kills out.
- **Tier factors** against the plain zone: Awakened x1.15, Adaptive x1.20, Fused x1.30, Refined x1.40 (`src/shared/zemMeasured.json`). The con level of a mob is the same in every tier.
- Multiclass: every active class gets the full amount, and the displayed level is the lowest active class. Dying costs no XP.
- Never use another player's kills in the app; they are a measure for development only (owner, 2026-12-06).
- The con printed for the same name within 5 minutes joins about a third more kills than the con just before the kill within 3 minutes, equally well. Only about a tenth of solo kills have a con at all.

### The reincarnation penalty

**+10% XP needed for each reincarnation of the loadout's most reincarnated race or class** (`shared/reincarnationPenalty.ts`). Not the character's total, not another loadout's highest, not a sum.

| Climb | Highest count | Factor | Exact pairs (next factor) |
| --- | --- | --- | --- |
| Owner, after reincarnation 1 (Nov 12) | 1 | x1.10 | 126 (7) |
| Owner, after 3 (Nov 25), event taken out | 3 | x1.30 | 141 (9) |
| Second player, after 1 (Nov 12) | 1 | x1.10 | 204 (8) |
| Second player, after 2 (Erudite 1, Ranger 2; Kedge) | 2 | x1.20 | 139 (21), with the zone's tier taken out |
| Second player, after 4 (Froglok 1, Ranger 3, Wizard 2, Magician 2), two climbs | 3 | x1.30 | 140 (1) and 206 (0) |

- **Reincarnation penalty proven on a 0/3-class loadout** (2026-12-06). The owner's Half Elf (reincarnated once) with Shadow Knight, Cleric and Ranger (never) at level 26 in open Befallen, against the second player's kills there at 26 before any reincarnation:
  Soldier of V`Zher 1.893 and 1.721, Baron Telyx V`Zher 2.322 and 2.111, Knight V`Tal 1.520 and 1.382. Every pair is x1.100. So the race counts, and the owner's three classes at 3 outside the loadout do not.
- From the Kunark FAQ and the owner, not measured: the cap at +300%, AAs being exempt, and the end of the penalty at the level reincarnated from.
- **An extra x8/7 (1.143) comes and goes in Refined zones,** by the hour and not by the player. Soldier of V`Zher at player level 25 paid 2.954% on most days and 3.376% on Nov 6. It can switch on inside one zone stay (plain at 20h, x8/7 from 21h). Nothing in the
  log says why. A pair of one kill with it and one without reads 8/7 or 7/8 times the true factor (x1.257 beside x1.10), off every step, and can outnumber the true one. So count on the +10% steps and never take the clearest ratio. `levelingGuideMeasure.ts` (`extraRatio`, `plainKills`)
  takes it out.

### XP events

`You gain experience (with a bonus)! (N%)` marks an event. Sep 3 to 7 was +25% (86 exact pairs). From the evening of Nov 25 it was +10% (99 pairs), as announced for Nov 26 to 30. Divide by the event and then by the penalty before comparing climbs. Party lines carry the percent
too: `You gain party experience! (0.718%)`.

### The Dungeon Crawler's Reincarnation Token

- Lines: `You have been assigned the task 'Dungeon Crawler's Reincarnation Token'.`; for each eligible crawl two `Your task 'Dungeon Crawler's Reincarnation Token' has been updated.` in the second it is finished; on the fifth `You have been given: Dungeon Crawlers
  Reincarnation Token` (no apostrophe). While you hold one, each finished crawl prints `You were unable to receive the task for a new Dungeon Crawlers Reincarnation Token because you already have a token.`
- **It takes 5 different eligible zones; a repeat does not count** (owner, 2026-11-28; the Kunark FAQ says "5 of 8"). The patch notes and news sites are looser and never say a zone may repeat. The owner's first token came from Old Guk, Permafrost, Nagafen's Lair, Kedge and Old
  Paineel; four New Sebilis crawls counted for nothing.
- Since Kunark the eight are Kunark dungeons (`shared/levelingGuideToken.ts`, from the FAQ, not yet seen in zone lines). Before it they were Permafrost, Lower Guk, SolB, Kedge, Hole, Hate, Fear and Nektropos.
- Not seen: that a repeat crawl prints no update line.
- Run times by zone, and the fastest zones by level, are data: `src/renderer/src/data/levelingDevRoute.json` ([areas/leveling.md](areas/leveling.md), "The developer's route is GENERATED").

## Zone experience modifiers (ZEM), measured (2026-12-09)

Owner: "if you can use me AND malkil's data to PROVE a ZEM sure lets do it". **The zone changes XP per kill by exact ratios, and four of the wiki's ratios are off.** The log gives percent of a level, never points, so only ratios come out and no zone has an absolute ZEM. The proved ones are
`src/shared/zemMeasured.json`, read by `zoneLevelTable.ts`. The wiki's list is `zem` in `src/shared/zoneRecommended.json`.

| Zone | Wiki ZEM (ratio to Lower Guk) | Measured, Old Guk = 1 | Pairs (next ratio) | |
| --- | --- | --- | --- | --- |
| Old Guk | 86 (1.00) | 1.00 | | the reference |
| Kedge Keep | 139 (1.62) | 1.50 | 154 (6) against Old Guk, 392 (23) against Old Paineel | proved, both players |
| Old Paineel | not listed | 1.00 | through Kedge | proved |
| Plane of Hate | 86 (1.00) | 1.111 | 971 (6) against Old Paineel; Kedge / Hate 1.350, 45 (0) | proved, second player |
| Castle of Mistmoore | 97 (1.13) | 1.00 | 158 (0) | proved only with the x8/7 hours taken out |
| Nagafen's Lair | 86 (1.00) | 1.00 | 16 (0) | too few |
| Plane of Fear | 82.5 (0.96) | about 1.11 | 67 (30) | leaning |
| Splitpaw | 128 (1.49) | about 1.00 | 56 (12), 2 keys | too few |
| Rathe Mountains | 100 (1.16) | about 1.00 | 28 (16) | too few |
| Befallen, Unrest | 119, 113 | the same as each other | 162 (28) | no link to Old Guk |
| Permafrost Keep | 144 | Befallen / Permafrost 0.875 (wiki 0.83) | 322 (116), one evening | not proved |

- If Old Guk is the wiki's 86, Kedge is 129, Hate 95.6, Old Paineel and Mistmoore 86. That is a reading, not a measurement.
- **Kedge at 26, the owner's question:** the highest factor measured. A plain Kedge kill (1.5) also beats the same mob level in a Refined Old Guk or Mistmoore (1.4). The rest of its lead is higher mobs (con 40 and up).
- **To measure again:** both players' logs in time order, kills between two dings (27,106 of them). Zones share few names, so key by player level and the mob's level from `/con`, using names that showed one level in that zone. Divide by the event, the penalty and the tier; drop party XP, seconds with several
  kills and capped kills; level the x8/7 hours inside each zone; then count exact pairs between zones. `You have entered an area where ...` is not a zone line.

## Dungeon Crawls

### Dungeon Crawl kill counts

From 95 finished crawls in the owner's logs, 2026-08-12 to 2026-12-03 (engine `crawlKills`). The counts by zone line are data: `MEASURED_CRAWLS` in `shared/crawlKills.ts`. Rules in [areas/combat.md](areas/combat.md), "Dungeon Crawl kills".

- **The game prints no progress.** The completion line comes before the slain line of the kill that finished the crawl, in the same second, so count that second's kills in. The order: `You gain experience`, `You have completed the Dungeon Crawl and earned reward loot!`, `You gained reward experience from the Dungeon Crawl!`, `You earned a refund of your instance
  charge.`, `You have slain X!`. Loot reads `... from Reward Chest`.
- **What counts:** kills by you, your pet, the group and the entrance guards (New Sebilis: Trooper Axyl, Trooper Kraer, Trooper Loxra, Crusader Graez, each with a `<guard> pet`). NPC pets (`a spiderling pet`, `Flaming Wraith pet`) do not.
- **The number is nearly fixed per zone line, not exact.** New Sebilis Expedition 4 needed 37 in 32 of 39 runs (36 to 39). Longer runs ended on a named that is not always up; the short ones follow a death of the player's. So the app shows the most common count and the spread.
- Since Kunark the Plane of Hate needs a lower share of its kills (patch notes), so its old counts no longer hold there.

### What a Dungeon Crawl gives

From 126 finished crawls in the owner's logs, 2026-08-12 to 2026-12-28. Measure again: run `parity --snapshots` on a log and read `gains` in `crawlKills`.

- **The 2026-11-10 patch moved the reward chest from motes to fragments.** Per run:

  | Runs finished | Runs | Motes from the chest | Fragments from the chest | Motes from corpses |
  | --- | --- | --- | --- | --- |
  | before Nov 10 | 13 | 6.69 | 0 | 10.54 |
  | Nov 10 to Dec 8 | 86 | 0.69 | 3.95 | 3.57 |
  | after Dec 8 | 27 | 0.81 | 3.78 | 4.15 |

- The chest is opened 0 to 283 seconds after the completion line, and always before leaving.
- `You gained reward experience from the Dungeon Crawl!` carries no amount, so a run's XP is its kill XP only. 2,331 kills printed no amount either.
- Mobs can be killed after the end: 13 motes came from those corpses. They are not the run's.
- An unfinished private instance reads like a Normal instance that is no crawl, so abandoned runs cannot be listed.

### Dungeon Crawl rares

- The in-game tracker shows the percent and the rares killed. None of it reaches the log. The only sign of a rare is the con: `<mob> - a rare creature - <faction> -- ...`.
- Seen that way: New Sebilis (any tier) A Vitrified Skeleton, Abomination of Ro, Flaming Wraith, Spirit of Dessication; The City of Mist: Wraith of Jaxion; Castle of Mistmoore 4: A cloaked dhampyre, A dark librarian, A fallen noble, A glyphed ghoul, An imp familiar, An undead knight, Enynti, Lasna Cheroon, Princess Cherista,
  Xicotl. The wiki's placeholders name the same four for New Sebilis, and Lord Ghiosk for the City of Mist. The wiki's "named" list is no rare list: it holds guards and quest NPCs.
- **The crawl asks only for the rares that spawned:** the 39 New Sebilis runs finished with all four slain in 14, three in 16, two in 8 and one in 1.
- Not known: Lhranc and Lord Rak`Ashiir (City of Mist) have neither a rare con nor a placeholder.

## Progression and world

- **One character per server** (owner, 2026-12-04). Characters on other servers cannot trade with it, so their storage does not matter to it. The app's "alts" are always on other servers.
- **Death:** no XP loss. `Slain by <groupmate or pet>` means you were charmed (`You lose control of yourself!`). Every death puts you at the safe point of the zone you died in, never at your bind (25 of 25: `Returning to Zone Safe Point. Please wait...`).
- **Instance charges:** at most 2, one back an hour.
- **A class loadout can be changed** in cities and a few other zones; `shared/zoneLoadoutSwap.ts` lists them with a witness each. Steamfont Mountains is on it by the owner's word.
- **The game opens the log by path on each write,** so the live log can be moved while EverQuest runs and the game makes a new one.

### Places of a zone

- **A zone's tier is in its line:** `You have entered <Zone> <N> (<Word>).` with 1 Awakened, 2 Adaptive, 3 Fused, 4 Refined; no number is +0. Difficulty sets loot and XP.
- **The open zone** has all five tiers, which anyone can join; `/pickzone` moves between them, five minutes apart. **A private instance** is announced by `Player <You> creating instance <Zone> <Id>.`, starts with every mob up, and is closed by the next one. **Both print the same zone line** (owner, 2026-11-03). The respawn time is the same in every
  place of a zone (owner).
- **` - Group` and ` - Solo` lines are raid instances, in every zone** (`shared/lootPlace.ts isRaidZoneLine`, engine `loot_place.rs is_raid_line`). Every log of the owner's, Aug 12 to Dec 27: 196 such stays, and none finished a Dungeon Crawl, while all 125 completions came in a plain zone line. Entering one assigns the weekly "Fragment of the Void" raid task. Raid instances have a `Reward Chest` too. In Fear, Hate, Permafrost, Nagafen's Lair, Old Paineel and
  Kedge Keep the raid bosses died only there. Both are created alike:

  ```text
  Player <Name> creating instance Karnor's Castle 484.
  You have entered Karnor's Castle - Group 2 (Adaptive).          <- raid
  Player <Name> creating instance Karnor's Castle 2062.
  You have entered Karnor's Castle.                               <- crawl, finished 20 minutes later
  ```

- **So no zone line says "crawl".** Only `You have completed the Dungeon Crawl and earned reward loot!` does.
- Re-entering can open a fresh instance with its mobs up (Chief Goonda killed again 4:34 after dying, on a 14 to 21 min respawn). Clocks are still kept per tier across visits (owner), so a clock can show for a mob that is already up.
- Instance ids show in `/who` too: `ZONE: New Sebilis Expedition 954 (newsebexp_954)`.

### Con lines

- **`<mob> - a rare creature - <faction> -- <difficulty> (Lvl: N)` marks a rare spawn** (11,901 cons, Aug 12 to Nov 28). It is steady per mob: 3 of 180 marked mobs had a plain con, all in August. A boss, raid mob, city or quest NPC never has it, so its absence says nothing about "named". One name can be both (`a death beetle`: plain in Unrest,
  marked in Nagafen's Lair). Code: `shared/planner/namedVerdict.ts`.
- **A leading `*` marks some named and quest mobs** (`*Deep`, `*Trunt`, `*Miragul`) on every line about them: con, combat, `You have slain *Deep!`, `from *Trunt's corpse`, speech. Their con ends `(Lvl: N) (loot locked)`. No wiki title carries the star, so `mobKey` and `consider::mob_key` drop it for joins and the display keeps it.
- Con colours (`src/shared/conColor.ts`) were read against the highest `Welcome to level` so far, because in a multiclass loadout the last ding is noise.
- **How often a tier's level range overlapped the same mob's plain range:** Adaptive 17 of 28, Fused 23 of 27, Awakened 34 of 39, Refined 163 of 185. So an Adaptive con says little about the level on a page.

## Instance lines

The owner's logs, archives and `.bak`, Aug 12 to Dec 14 (444 instances), with later checks on both players' logs. For the XP overlay's Instance filter, the loot place and the respawn clocks.

- **Yours:** `Player <You> creating instance <Zone> <Id>.` (288). It uses the zone's base name, and the zone line 8 to 30 s later carries the tier. A group mate's creation is never printed.
- **A group mate's:** `<Mate> has asked you to join the instance: <zone line>.        Would you like to join? ...`, then `<You> has been added to <Zone>.` (no tier, ` - Group` kept), LOADING, and the zone line named in the invitation without ` 0 (Normal)`. Accepting prints nothing of its own.
- **The end:** `<You> has been removed from <Zone>.` (350): 257 while inside, 87 some time after leaving (median 3 minutes, up to 20). There is no expiry line. **100 instances (23%) never print one:** mostly a finished crawl, then a gate out.
- Going out and back into the same instance prints LOADING and the same zone line (42 times); a login can land straight in one (11).
- Of 142 deaths inside, 8 were followed by the removal.

### Which side of an instance a repeated zone line is

2026-12-16, fork #33. The truth to test against: a removal line with LOADING within 3 s means you stood inside (267), without it outside (88).

- **The rule in use:** from inside, the same line is the step out to the zone's open version (a login excepted). From outside it is the step back in when the line before it was this zone's at any tier. Walking in from another zone lands in the open version. It is right for 264 of 267 and 86 of 88, and in the minutes no removal line tests. Simpler rules were worse: "only
  `creating instance` starts a stay" gets 252 and 87.

### A pick or a step into the instance

2026-12-16, fork #33, both players' logs. What tells an open tier picked with `/pickzone` from your own instance of that tier:

- The wait line (`... using /pickzone.  Remaining wait: 115 seconds.`, 274 of them) dates the last pick to a LOADING line within 2 s.
- Two picks are never under five minutes apart (373 changes, none under 296 s). A move to +0 does not count: a gate, a walk and leaving an instance also land there.
- Out of a tiered instance you land in +0. So the same tiered line twice, with no login or evacuation between, is the open tier and then the instance.
- `You cannot use /pickzone while in combat.`, then LOADING 5 to 18 s later, is a pick (81 sure ones, one exception).
- An evacuation (`Lesser Succor`, `Lesser Evacuate`) prints the zone's line again 2 to 11 s after the cast and leaves you in the instance.
- A mob with three agreeing gaps of five minutes or more that is up at least 15 s early belongs to the open tier. With two minutes instead of five it was once wrong in 61.
- Not usable: strangers fighting beside you, the length of the loading. No line names the side at the entry. **Not knowable:** 16 entries in four months, from another tier five minutes or more after a pick with nothing said after. They are read as the step in.

## Respawns

What the app does: [areas/timers.md](areas/timers.md).

- **A respawn estimate is death-to-death only when nothing named the mob between.** It runs from the death to the first line naming the mob alive (owner, 2026-10-11), because a fight adds 60 to 90 s. Hoptor Thaggelum in Lower Guk 4 comes back in exactly 570 s (569 to 571, seven cycles; the wiki says 9 min), while death to death read 634 s. The wiki keys that
  page as "the ghoul lord", so its time never matched the name (`scrape-respawns.ts` handles that pair).
- **Respawn constants** from the owner's kills in Castle of Mistmoore 4: Lasna Cheroon 8:50 (49 of 50 gaps at 526 to 532 s; the wiki agrees), Princess Cherista 8:48, a dark librarian 8:49, a cloaked dhampyre 8:50, Enynti 8:50 (31 gaps, and three more on Nov 12; the wiki says 22 minutes), Xicotl 4:55, a fallen noble 5:54. A named buffs itself the moment it spawns
  (`begins casting Greater Shielding`), so its gaps are exact to the second.
- **A common name whose gaps cluster at one minute is two spawn points,** not a respawn (a deathly usher, the gargoyles).

### A zone nobody is in runs its respawns slower

2026-12-16, fork #33, asked because an instance "pauses the respawn timer or something like that". Read from mobs with a steady respawn, killed, the zone left, and the player back before they were due.

- **It runs at about 73% speed while you are out, from the first second.** A respawn comes 0.27 of the time away later (20 cases within 5 s of that line, 4:53 to 13:31 away, 4 days, 2 players: Corrupted Kedgespawn 12:10, Discarded Experiment 12:07, Lake Nerius). `RESPAWN_EMPTY_LATE`, `shared/respawnLate.ts`.
- Open +2 to +4, 34 cases: 20 on the line, 14 later (nobody was looking), none earlier. So it does not simply run on. "It stops after 4 minutes" is contradicted by 31 of 34.
- Open +0: 5 of 10 cases came sooner than the line, because other players pass through. So the rule reads as "a zone with nobody in it"; that reason is inferred.
- Private instances: only three cases judge it, and all three fit the slow clock and rule out a stop.
- **Not known:** any other zone, more than 15 minutes away, and whether an instance starts over after a long absence. A group mate inside could never be shown.

## Moving about

- **Movement speed tiers** are Velocity as the Stats window shows it, in units a second (owner's screenshots, 2026-12-06): running 39; Journeyman's Boots (36%) 41; Spirit of Wolf (55 to 56%) 46; Spirit of Bih`Li (55%) 47; Spirit of the Cheetah (115%) 64. `/loc` pairs agree. **Velocity is not linear in the percent,** so never work a tier out from a percent: read it in game or show
  "-" (`shared/zoneSize.ts`).
- Mounts come in four speeds by material (horses rope, leather, silken, chain; Drogmor drums small, plain, large, giant): Very Slow, Slow, Moderate, Fast. Only Fast states a Velocity, 64. Bristly Boar Reins is Moderate, and its store text calls that "roughly equivalent to Spirit of the Wolf", so the app shows about 46. Not read: walking, Selo's, the three slower mounts.
- **`/loc` is in the log:** `Your Location is -790.65, 173.39, -12.01`, in the order y, x, z, the order of the wiki's `|location`.
- Two `/loc` points of one mob: standing NPCs 36 to 50 apart, roamers 273 to 878. `gaps_locs.rs CLUSTER_UNITS` is 20 (owner: "20 or so").
- **The bind line:** `You feel yourself bind to the area.` The bind zone is the last `You have entered X.` before it. A refusal: `You cannot seem to develop an affinity for this place. Try a city.` `You have entered an area where Bind Affinity is allowed.` is an area notice, neither a zone line nor a bind.

### Rituals

- **The Actions window's Rituals tab lists every port and utility spell the character has, from all its class loadouts,** and casts them whatever the loadout now (owner, 2026-12-04). Examples: Bind Affinity, Gate, Shrink, the named Gates, Portals, Circles, Rings, Succors and Evacuates.
- **Lesser Succor, Lesser Evacuate, Egress, Abscond, Succor and Evacuate are not rituals** (the wiki's Rituals page, 2026-06-20): they need a druid or wizard in the loadout. Rituals: Succor to Butcherblock, East Karana, Lavastorm, North Karana, South Ro; Evacuate to Greater Faydark, Nektulos, North Karana, South Ro, West Karana.
- Players in General (2026-11-21): "ritual drains all your mana and end".
- **What the log says about ports:** a cast names its spell (`You begin casting Nektulos Gate.`), so a port you were seen casting is one you have. Scribing says only `Your spellbook has been updated!`.

### Pick Difficulty and the succor point

- **Pick Difficulty puts you at the zone's succor point** (owner, 2026-12-18, fork #42: "when you succor, you end up at a specific X/Y/Z. When you change diffiuclty, you end up at the succor point"). A raid exit does not: "Exiting from a RAID takes you back to the voidling".
- No line says where a pick or a new instance puts you; only a `/loc` typed after it does. The few there are neither prove nor disprove it (Timorous Deep's instance: -6322, 2831 after 74 s, the wiki's point -5392, 2194). Loading takes 10 to 19 s.
- **The points are the wiki's** (`succorPoints.json`, `shared/succor.ts`, 115 zones): the zone page first, else the Travel Guide's "Evacuate Locations" table. The numbers are a `/loc`, Y first: read so, 28 of 32 that name a zone line land within 400 units of it. An exact 0, 0 means no data.
- Pages and guide differ much in Highpass Hold, The Northern Desert of Ro, The Southern Desert of Ro, The Rathe Mountains, Splitpaw and, less, Oasis of Marr. No point: Neriak Palace, Chardok: The Halls of Betrayal, Veksar, and the zones that state 0, 0 (Howling Stones, Halas, Misty Thicket, Permafrost Keep).

## Veeshan's Peak "Drolvarg Looters": what the log shows

The achievements export names them as the 7th target of `Conqueror of Veeshan's Peak`. No log line does. One run only (2026-12-13, `Veeshan's Peak - Group 2 (Adaptive)`), after Venril Sathir and one guardian wurm:

- Five named members, two with a pet: Drolvarg Mender, Brute, Tracker, Shocktrooper and Scoundrel, killed in 27 s. `You have completed achievement: Conqueror of Veeshan's Peak` came 13 s later.
- **Mender, Brute and Shocktrooper are also Commander Grimsnarl's adds on every run.** Tracker and Scoundrel died only in the pack, so only they tell it apart.
- `You will not evade me, <player>!` is said by every mob in the zone: no sign of the pack. The achievement comes once per character, so it cannot mark a weekly kill.
- **Only the Scoundrel has to die** (owner, 2027-01-01: it "is the only mob you have to kill for the 'looters' in VP, the others
  despawn and the chest appears once this one is dead"). So one Scoundrel death in the Peak is one Looters kill (`kills_alias.rs`).
  The rule before it waited for all five and missed most kills.
- Not known: whether the Scoundrel ever has a pet; the two pets logged are the Mender's and the Shocktrooper's.

## Motes, fragments and loot

- **Motes:** the grades are Infinitesimal, Minor, Lesser, plain, Major, Greater, Superior, Grand, Ascendant, Infinite. Yellow and red cons give 7 to 10 per 100 kills, blue 4.2, green 3.1.
- **Each difficulty has its own mote:** +0 Infinitesimal, +1 Minor, +2 Lesser, +3 plain, +4 Major. Each is about 2% of kills, Major 5% (49.7 per 1,000 over 46,308 kills). Greater and higher drop only at +4. At +4 a mob under level 10 gives Infinitesimal and Minor, 10 to 19 Lesser and plain, 20 and up Major. Named mobs give Major about twice as often. Tables, method
  and the app's rule: [the drop rate audit](../audits/2026-12-06-mote-drop-rates.md) (both players, Aug to Dec 6).
- **Read the audit's "DC" columns as raid instances, not Dungeon Crawls.** It took ` - Group` and ` - Solo` zone lines for crawls, and those are raids ("Places of a zone"). They give 2 to 5 times the open rate. In the owner's logs, Aug 12 to Dec 27: 263 motes and 23 fragments, at the instance's own difficulty. From named raid bosses: 62 motes Aug to Oct, 4 motes and 7 fragments in Nov, 0 and 1 in Dec. A game change is possible, not confirmed; nothing in the app changed for it.
- **Fragments of Potential** exist since the 2026-11-10 patch, mostly from Reward Chests: Major 154 from chests, 74 from corpses. Line: `You looted N Fragment of <grade> Potential from <source> and stored it in your currency`.
- **Points carry over** (owner, 2026-12-16): "if you are at 15/16 on a +4 and you put 1 major in at +5, it goes to 4/32 as a +5". A step from +N costs 2^N points on items, spells and disciplines. What a mote gives is on its window (`Item Upgrade`, `Spell Upgrade`; items.json).
- **Item Max Tier is the tier a mote raises an item to.** Major (5) does +4 to +5 and nothing after. The wiki's "limit +4" is the same thing said the other way. Fragment of Minor Potential's window (2026-11-22): Item Upgrade 3, Item Max Tier 2, Spell Upgrade 4.
- Open: Mote of Minor Potential on a spell is 1 on its page and 2 in the Mote Guide. The calculator counts 1.
- **Loot has the difficulty's tier:** +4 for 7,988 of 7,989 pieces of gear at +4, +3 for 629 of 635, +2 for 416 of 427, +1 for 325 of 402 (76 were +2). A +N copy merges for 2^N points, so a +4 drop is worth 16.
- **Gear looted per kill at tier 4 (Refined)** (the owner's own loots, mobs with 10 kills or more): raid bosses 1.83, named 0.99, common 0.39. One item from one mob: Innoruuk's jewellery 21 to 43% a kill (14 kills), Grandmaster R`Tal's Indicolite 33 to 42% (12), the same Indicolite from Hate's trash 1 to 4%.
- Drop chance of an ordinary item is its drops over all kills of that mob; the two players agree (Bone Chips from a decaying skeleton 47% and 47%). A Minotaur Horn came from 22 of 281 minotaur slavers (7.8%).
- **Upgrade points an hour at level 50 in Refined zones,** condensed two to one (70.8 active hours of motes, 64 of fragments):

  | To raise a | +4 | +5 | +6 | +7 | +8 | +9 |
  | --- | --- | --- | --- | --- | --- | --- |
  | Motes | 18.6 | 12.5 | 7.8 | 4.55 | 2.6 | 1.45 |
  | Fragments | 5.04 | 3.79 | 2.76 | 1.89 | 1.38 | 0.97 |

- Raid pace: one boss at +4 1.3 kills a week; each plane at +4 1 to 3 times a week.

### Void motes

- **What a void mote gives:** the whole step, 2^N points, at most 512, and **banked points stay** (windows of 2026-12-16: `Upgrade: +1 Tier`, `Max Upgrade: 512`, `Max Tier: 10`, the Fragment 11). Bloodstar Pendant went from +7 to +8 and kept its 43. At +10 the 512 is half the bar: on Dec 12 Engineer's Ring took a Potential at 13:54:59 and stayed +10, then a Fragment at 13:55:12 and became +11. Said
  in chat only: two Potentials stop at 1023/1024. Not seen: a Fragment filling the first half; either one on a spell or discipline.
- `You have been given: Void-Touched Potential` prints once per weekly task `Potential of the Void - <boss> - Weekly`, 3 in every week from 2026-08-18.
- **A use has no line of its own.** It prints the ordinary `You have successfully merged two items together to create a new item: <Item> +N`, so a use can only be guessed from single steps seconds apart at a high tier.
- **No line says a Kunark void mote was given** (whole log, 2026-12-16). An old raid's task prints `has been updated` and the given line in the same second (48 of 48). A Kunark one (`Fragment of the Void - <raid> - Weekly`) prints the update alone (6 of 6), and no loot, parcel or currency line names the mote. So the app counts raid tasks done (`shared/weeklyRaids.ts`).
  `Veeshans Guardians` updates once a dragon (Nexona, Hoshkar, Phara Dar), `Chardok Royals` once a royal (Dec 24: Prince, Overking, Queen, each in the second it died); Karnor's Castle, Skyfire and Sebilis once.
- **A void mote can come without a raid:** `Void-Touched Potential has been placed in your inventory!` right after a login (Dec 20 and 21, 2026), as a claim prints. It is no raid task. The most tasks done in one week is 3 (19 weeks of one log), and no fourth was ever assigned. Another app's notes say every raid pays one mote and three a week is the cap: the week of Dec 15 fits (three Kunark tasks, 3 Potentials and 2 Fragments accounted for), but no line proves it. An `/outputfile inventory` right before and right after one Kunark raid would.
- Not seen: which of the two motes a Kunark task gives, and the steps of the other Kunark raids.

## Loot and coin lines

- **Every loot line is the player's own.** No group mate's loot (`<Name> has looted`) or split coin (`as your split`) is ever printed (both players; owner, 2026-12-21: "It doesn't put other player loot in my log").
- Shapes: `--You have looted a X from Y's corpse.--`; `You looted a X from Y's corpse and sold it for N` (or `for free`); `... and stored it in your currency`; `... in your tradeskill depot`; `... to create` the same item at +N; stored in the Dragon's Hoard; destroyed.
- **Corpse coin** is paid at the kill: `You receive <coins> from the corpse.` or `... from <mob>'s corpse.` (5,576 of 5,689 within 2.5 s of a death). A kill with no coin and an empty corpse print nothing, and some mobs pay rarely (a basilisk 2 of 103), so no count proves that a mob drops no coin.
- How often (the second player, Nov 12 to Dec 5): sold at once 9,831 (1,177 for free), dashed 2,482, currency 1,323, depot 1,151, `to create` 915, destroyed 73, Hoard 3.
- Merchants: `You receive <coins> from <NPC> for the <item>(s).`, `You received <coins> from that item.`, and buying `You purchased N <item> from <merchant> for  N platinum N gold ...` (two spaces after `for`).
- An NPC's coin reward: `You receive <coin> from <NPC>.`, or with no source.

### Currency in the log

Both players, Aug to Dec 6. Coin and the currency tab (motes, fragments, Wind Runes) are never in the inventory export.

- **In:** `You looted a Mote of Major Potential from a gnoll's corpse and stored it in your currency`; from a Reward Chest often a stack; older lines `--You have looted a Wind Rune Kala from ...--`.
- **Out:** a completed hand-in (`You offered 2 Wind Rune Ozah to Holwin.`, then `You complete the trade with Holwin.`), to a quest NPC or to the condenser Constructed Potential (one tier per trade).
- **Silent:** what the condenser gives back, motes and fragments spent on an upgrade, coin handed over in a trade. Not seen: a currency reward line, a destroyed currency item, a trade to a player, any total of currency or coin.
- **The ledger against the currency window** (2026-12-06, the owner's windows): looted less handed in matched 13 of 15 Wind Runes, 170 against 172 in all. The two misses were trades that never closed: one refused ("You must turn in all quest items at once"), one cut by opening the bank. So a banker's `Welcome to my bank!`, a zone change and a camp close an open trade. A repeated offer with no
  bank between is two items (19 trades), never a replacement.
- **Motes and fragments cannot be counted this way:** the ledger said 1,056 Major Potential where the window said 0, because upgrades spend them silently.

## Bzzazzt's loot on EQL

2026-12-21, fork #46; the owner's archives Aug 12 to Dec 18. **The wiki page (ten class-test and rare items and "8x Dull Dragon Scale (Always)") does not describe EQL.** The app's rows come from that page, so the fix is on the wiki.

- 36 deaths (20 by the owner). Of what the owner looted there, 9 lines, all were a Wind Rune or a Mote of Infinitesimal Potential. The log shows only the owner's own loot, so this is weak on its own.
- Stronger: every class-test item the owner looted anywhere came from the queen, Bazzt Zzzt, or a Reward Chest (Box of Winds 2, Wind Tablet 3, Silken Wrap 2, Bixie Sword Blade 1), and players in General say so ("only final boss spawn", "only queen").
- Bracelet of Exertion and Whitened Treant Fists drop at random from about 15 Sky mobs, never from Bzzazzt. Acidic Venom, Ganoric Poison, Glowing Sapphire and Dull Dragon Scale were never looted from anything.

## NPCs, quests and factions

### What the log shows behind Gaps and Quests

- **A hand-in's faction lines** come before `You complete the trade with X.`, in its second (all 67 trades that had any). A trade of two sets prints each line twice. A kill prints its faction lines just before its death line.
- **NPCs send no tells** as far as the catalog goes: 77 names sent one and none is a catalog mob. Merchants and bankers use `told you`. The exceptions seen: `*Inte Akera tells you, 'I'm busy right now.'`.
- **Faction:** `Your faction standing with X has been adjusted by -20.`, or at the end of the scale `Your faction standing with X could not possibly get any better.` (or `worse`). There is no classic "got better" line. The con-rung floors in `factionTiers.ts` are classic community values, not measured.

### Slayer counters

- They count by the model's race: a Ghost Dwarf counts as a Dwarf. `I'm a People Person!` counts only the true race. The Clockwork counter counts kills whose name says clockwork.
- `races.Dragon` in mobRaces.json holds An emerald drake, Hoshkar, Nexona, Severilous, Silverwing, Trakanon and Trakanon (triggered) (wiki data of 2027-01-01). Xygoz is `Dragon (Dead)`. Lord Nagafen and Lady Vox are `Lava Dragon`.
- Export lines: Dragonbane `True Dragons`; You Call That a Dragon? `Dinosaurs, Dracoliches, Lesser Dragons, Drakes, Drixies, Raptors, Witherans, Wurms, and Wyverns.`; You Keep Dragon Me Into This `Drakes, Drixies, and Fay Drakes.`; Here Be Dragons! is the first two added (19 + 90 = 109). Sample: `tests/fixtures/slayer-open-Achievements.txt`.
- Not measured: whether An Emerald Drake moves a drake counter. The app reads it as a drake by its name.

### NPC replies to the player's say

2026-12-06, both players' logs.

- **An NPC answers by `says` in the say's second or the next,** all lines of an answer within 3 s (123 of 124). Longest answer 749 characters.
- **Many NPCs give one faction's stock reply to any keyword:** `I didn't know Slime could speak common.  Go back to the sewer before I lose my temper.` (7 NPCs), `Is that your BREATH, ...` (11), `Oh look, a talking lump of refuse.  How novel!` (4), `You need to prove your dedication to our cause before I can discuss such matters with you.` (3), `I wonder how much I could get for the tongue of a blithering fool?  Leave before I decide to find out for myself.` (4).
- **A keyword is answered whatever the quest's state, refusals included,** so the keyword alone is weak proof of a step. Each time the answer was not the page's quote it was a refusal (`Don't take this personally, but I can't quite trust you with such matters.`). A hail is answered for anyone.
- **The pages quote the game closely.** The differences are the player's name (`Soandso`, `______`, `[name]`), quotes cut with "…" (111 of 3,454) and typos on both sides. Two quotes of one NPC can share 22 of 27 words (Vira's broom and shovel), so the likeness bar must be 90%, not 80%.
- To check the talk rule again: `parity <copy> --part npcTalk` on each archive and the live log, `mergeNpcTalk`, then `buildQuestGraph` per page with and without `QuestEvidence.talks`. On 2026-12-06 it ticked 57 steps for the owner and 37 for Malkil, none wrong. More ticks than that by a wide margin means steps are read done through their parents again.

### Items an NPC hands over for a keyword

**The game prints no give line** (Librarian Kesler in Paineel, 2026-12-04):

```text
[Fri Dec 04 23:20:29 2026] You say, 'care for any books'
[Fri Dec 04 23:20:29 2026] Librarian Kesler says, 'Excellent!  I love to see the young so interested in knowledge.  What subject would you like to research? My most interesting topics today would have to be the Hole, old Paineel, the Underfoot, and the history of Paineel.'
[Fri Dec 04 23:20:36 2026] You say, 'the hole'
[Fri Dec 04 23:20:36 2026] Librarian Kesler says, 'Here you are, <Name>.  The book has old bindings and is worthless to most, but the value of knowledge is priceless.'
[Fri Dec 04 23:20:47 2026] You say, 'old paineel'
[Fri Dec 04 23:20:47 2026] Librarian Kesler says, 'Take this book, <Name>.  It contains the history of the ancient city from which we came.'
[Fri Dec 04 23:21:54 2026] Dannis Faleet told you, 'I'll give you 1 copper for the History of the Hole.'
[Fri Dec 04 23:21:56 2026] Dannis Faleet told you, 'I'll give you 1 copper for the Old Paineel.'
```

- The item's name first shows in a merchant's offer about a minute later. The topics in the answer are not `[bracketed]`.
- The only lines that do name a received item: `You have been given: <item>` (task rewards), the parcel pair (`You have received a new parcel delivery containing ...`, `Klok Koglin hands you the ... that was sent from ...`) and the key ring's.
- **The pairing rule** (`shared/gapNpcGifts.ts`): an item first named by an offer or a hand-in within 10 minutes of a say the NPC answered goes to the say that shares most words with its name, then to the says whose answer hands over ("Here you are", "Take this", "I hope you enjoy"). Over the whole history (1,191 NPC visits, 126 items) it paired 5, all right.
- **What it must refuse: a turn-in.** A say to the NPC the item is later handed to is no gift (Karam Dragonforge's wedding ring, Trantor Everhot's Tumpy Tonics), unless that answer hands the item over by name (Metallurgist Mirakzin's Sealed Sack).
- An item first seen in an export gets no giver: the export's time says nothing of when it came.

### Hand-in reward inference

**Tried and refused** (2026-11-21, 6.6 million lines, 563 completed trades): "an item's first sighting within 60 s of a trade is its reward". Of 15 known rewards it found 2 and missed 13, and one of its other firings was wrong. At 300 s: 3 right, 2 wrong. The game prints `You have been given: X` for some rewards and nothing for others (Beacon Mount), so a silent reward cannot be read.

### The Painting's repeatable hand-in

- 4 Capt. Orlin's Spiced Ale to Palatos Kynarn: +5 Craftkeepers, +5 High Council of Erudin, -1 Heretics (High Guard of Erudin was at max; the wiki says +5). An ale costs 52 copper, so a hand-in costs 2 gold 8 copper.
- **A stack counts:** one trade of 100 ales gave 25 replies. 426 hand-ins took two factions to max in about 8 minutes.
- The quest's items (Beacon Mount, Ak`Anon's Portrait) print no line; only the NPC's words hint at them.

### An item's right-click text in the log

- **It is one plain line with no speaker:** `[Sat Dec 05 14:46:11 2026] As you stare into the fading embers within your palm, ...` (694 characters for Burning Soul of the Pious). The parser knows it as nothing, so a line is a read only when the whole text is a known one (`questReads.json`; [areas/quests.md](areas/quests.md)).
- The wiki has it word for word once quotes are straightened and spaces folded: `|bookcontents =` on the item page, or the quest page's quote. The three Burning Souls share their first 54 characters, so a prefix does not tell them apart.
- Not measured: whether a book shown in the book window prints anything.

## Tradeskills, fishing and forage

- **Skill-ups:** `You have become better at <Skill>! (<n>)`, always with the number (5,071 lines, 61 skills). At the cap it repeats a number (`Specialize Evocation! (50)` 37 times in 7 minutes) and a skill can go down between lines (200, then 50).
- **Feign Death** prints only its failure, `<You> has fallen to the ground.`, and `You are no longer feigning death, because a spell hit you.` No attempt and no success line, so a success rate cannot be worked out.
- Skill-mod items: `Skill Mod: Fishing +5% (10 Max)` in `stats.flags`; four Fishing and one Baking in items.json on 2026-11-20.

### Combines in detail

The owner's archive of 2026-08-12 to 2026-10-06: 736 combines, 606 made and 130 failed, 43 items. What the engine does with the lines: `crafting.rs`.

- Made: `You have fashioned the items together to create something new: X.` Failed: `You lacked the skills to fashion X.` Neither names its tradeskill.
- **A raise shares the combine's second:** before the line of a made combine (160), after the line of a failed one (55), never the other way. No two combines share a second.
- `Consumed N x <item> (leaving M) from your personal depot.` comes before a combine made from depot stock, one line per ingredient (328 combines). `You have deposited N <item> to your personal depot.` and `You have taken N <item> from your personal depot.` give no count left. A combine from bags does not say what went in.
- `You can no longer advance your skill from making this item.` comes before a trivial combine, made or failed, within a second.
- A by-product, `You have fashioned the items together to create an alternate product: Bottle.`, comes in a failed Brewing combine's second and is no combine of its own.
- Not a combine: `Sorry, but you don't have everything you need for this recipe in your general inventory.`; `Requesting favorite recipes...` is the window opening. A point bought from a trainer prints the skill line and then `You have increased your skill in Alchemy.`
- **The wiki's trivials match the game:** of 25 items that gave a raise, the last raise equals the page's trivial on 22 and is under it on 3.
- **Merchants pay for a made jewel what its materials cost** (Golden Ruby Ring 141.75 pp both ways), so the loss is the failed combines. Four crafting days: 28,823 pp paid, 13,452 received.
- Speed: 369 combines and 85 raises an hour of crafting (Jewelry Making 2 to 205).
- The game's Tradeskill Window lists only recipes within about 30 of the skill, and nothing without a name. So a recipe far above the skill cannot be checked there. `/outputfile recipes Jewelcrafting` lists only "notable" recipes: at skill 205 with 31 made it wrote no file.
- No one has measured how often a combine fails or raises the skill, so the app shows no chance and no combine count.

### Fishing and forage outcomes

The owner's three logs to 2026-11-20. The parser reads none of these lines; `crafting_gather.rs` takes them from the unknown ones.

- **Fishing:** `You cast your line.` 131, then 11 to 30 s later `You caught X!` 59, `You caught something...` 5 (no name; the player destroyed junk after each) or `You didn't catch anything.` 62.
- `You lost your bait!` 4, `You spill your beer while bringing in your line.` 16 and `Your fishing pole broke!` 2 are not outcomes of their own: `You didn't catch anything.` follows each in its second (32 of 32 over two logs).
- 13 of 203 casts had no outcome: `You stop fishing and go on your way.` (printed twice) or nothing. Refused, with no cast line: `You can't fish while holding something.`, `Trying to catch land sharks perhaps?`
- **Forage:** `You have scrounged up X.` 550 against `You fail to locate any food nearby.` 588 in the live log, 659 and 659 in October, 159 and 357 in August. A few names carry an article (`a Tuft of ...`). Refused: `You must wait longer before you can forage.`, `You can't try to forage while attacking.`, `You must be standing to forage.`

## /outputfile dumps

**What /outputfile inventory holds.** One file per character, `<Name>_<server>-Inventory.txt` in the install folder, written whole each time with no history. Tab-separated: `Location Name ID Count Slots`. An empty slot is a row named `Empty` with ID 0.

| Part | Rows | When |
| --- | --- | --- |
| Worn | `Head`, ... ; `Any Slot`, `Ear`, `Wrist`, `Fingers` twice | always |
| Sockets and ornament | `Head-Slot7	Batfang Headband (Exaltation)`, `Head-Slot2	Rubicite Helm (Ornamentation)` under their item | always |
| Bags | `General 5	Spacious Rucksack`, contents `General 5-SlotN` | always |
| Bank | `Bank1..24` and their bags; `SharedBank1..6`, which read `Empty` in every export seen | always, as of the last visit to the bank |
| Key rings, after the `KeyRing` header | `Equipment` (the Storage tab, not worn gear), `Activated` (illusions, mounts, Petamorph Wands), `Augmentation` (exaltations) | always, with an empty Count; `Equipment` is not always complete (62 of 68 once) |
| Dragon's Hoard | `Hoard N` | only if its window was opened this session |
| Tradeskill Depot | `Personal-DepotN` | only if its window was opened this session |

- **A field export keeps the bank:** taken in Lake Rathetear three hours after the last bank visit, it listed all 24 bags.
- **Never in it:** the currency tab, coin, and the pet's gear (`/pet inventory check` in the log is the only way to read that).
- **Spellbook:** `<Character>_<server>-<CLASS>-Spellbook.txt`, one `<level>	<name>` a line, no header. The name carries only the first class of the loadout. It is the character's whole book: the level is the loadout's lowest, and `255` marks a spell none of its classes casts. It holds no message text and is as fresh as its last export.
- **Factions:** `/outputfile faction` (singular) writes `<Char>_<server>-<CLASS>-Factions.txt` in the install folder: `ID/Name/StandingValue/PointsToMax`, standings within +/-2000. Standing + PointsToMax is the faction's cap: 2000 on
  224 of 225 rows, -501 on Venril Sathir (files of 2026-12-17 and 2026-12-27; -628 + 127, then -2000 + 1499).
- **Achievements:** the export holds what the window shows, so its Show and Complete boxes matter. `General: Keys` and `EverQuest: Keys` are printed twice. `General: Class` (epics) and `General: Skills` name the current loadout's classes.
- The Kunark patch changed no column in any of them (2026-12-08).
- **Reading a picture of the currency window** (`tests/fixtures/shots/currency-window-*.png`): the game font read every quantity on all six pictures once cropped to the Expansion and Quantity columns; on the whole picture it found no scale on three of them. OCR found every name but slipped on digits (1 for 11).

## In-game macros

Reading the files: [areas/engine-and-log.md](areas/engine-and-log.md), "The game's other files". Measured 2026-11-20 and 2026-12-07 on seven character files against screenshots of three hotbars.

- Macros are in `<Character>_<server>_LO<n>.ini`, `[Socials]`, one file per class loadout. A new loadout's file starts as a copy of the first. No file names its loadout or classes.
- A name has 15 characters; a macro has five lines of 255 characters. 10 pages of 12 buttons; page 1 is the 12 built-ins and is not in the file. Colours are 0 to 19 (RGB in `EQUI_SocialEditWnd.xml`).
- The game writes the file again within seconds of a saved macro. Not measured: whether it reads an outside edit of `[Socials]` at login.
- No log line names a loadout switch. The character's own `/who` row names classes and race: `[36 WAR/MNK/SHM] <Name> (Half Elf) <<Guild>> ZONE: ...`.
- **A hotbar button** is `PageNButtonM=<code>,<f1>,<16-character token>,<item id or 0>,<label>,<item name>`; `[HotButtons]` is bar 1, `[HotButtonsN]` bar N. No file says which page a bar shows. Decoded in `shared/macros/hotbarEntries.ts`:

  | Code | Means |
  | --- | --- |
  | `E<n>`, 0 to 119 | macro: n = (page - 1) x 12 + (button - 1). The name is in `[Socials]` |
  | `E<n>`, 120 and up | the AA whose `/alt list` number is n - 120 (`E2136` is 2016 Heroic Leap) |
  | `J<n>` | a skill by its classic number: 8 Backstab, 9 Bind Wound, 16 Disarm, 25 Feign Death, 27 Forage, 29 Hide, 32 Mend, 42 Sneak, 67 Begging, 73 Taunt; `J10` is never named |
  | `B0` | Melee Attack |
  | `P<n>` | a spell by id, its name in field 4 (`P4931` Skull Bash) |
  | `M<n>`, `U<n>` | an item: id in field 3, sometimes its name in field 5 |

  Not decoded: `B1`, `G3`, `G4`, `G12`; `M` against `U`, `M0` against `M-1`, `A<n>` in field 1, and the token.
- **AA numbers:** `/alt list` numbers equal the wiki's Ability Activation IDs on all 45 that both have. The 190 known (2026-12-28) are `shared/macros/aaNumbers.json`; run `npx tsx scripts/gen-aa-numbers.mts <logs or .log.gz>` on a log with a fresh `/alt list` when the game adds AAs (it adds and never drops).
- `/alt act <id>` fires that AA (331 Origin, 4 Quick Buff, 47 Cannibalization). One not trained answers "you don't have this AA", an unknown number "not a valid id". The game's window does not show the id.

## Spells offered in ordinary chat

2026-12-16: 293,037 different chat lines of both players. For [areas/spells.md](areas/spells.md), "Spells to share"; code `bazaar_offers.rs`.

- A scroll link prints as `Spell: X` or `Song: X`; a linked spell prints its bare name with its rank (`Touch of Night X`). **A bare name is never an offer of the scroll** (117 messages with a sale word, none an offer).
- 135 messages hold `Spell:` or `Song:`. 13 offer one in words, and the code reads exactly those, with every price right. The rest are prices alone, wants, merchants and talk. Expect about one a day.
- Thirteen is few, so the same words were tried on every item (6,874 offers read) and random samples read by hand: selling 60 of 60; free or giving away 192 of 200; "anyone need / want" 197 of 200; for sale without WTS 40 of 42.
- "anyone ...": need, want, wanna buy, interested are offers; have, has, got, selling, know, with, giving are asks. `for sale` is an ask after `any` or with a `?`.
- To measure again: `offers_corpus` (usage in `bazaar_offers_corpus_tests.rs`).

## Auction House lines

The owner's logs, Aug 12 to Dec 16.

- **A sale while logged in:** `Your Auction House listing of Spell: Aegis of Ro x18 sold for 1,350 platinum. After commission, 1,282 platinum has been sent to your parcels.` The money is floor(0.95 x price) (38 of 38).
- **The money, one line each at the parcel merchant,** also for a sale made while logged off: `Trooper Zishrin hands you the Money (950p) that was sent from Auction House.` It names no item (70 of 108 had no sale line).
- **A purchase** is three lines in one second: the parcel line, `You send80 platinum to <seller>.` (no space), `You successfully purchased 4 Spell: Manastorm(s) from <seller>. The item has been sent to your parcels.`
- `Your listing has been taken down. The item is on its way to your parcels.` The parcel line after it names the item. `Your item is now listed at the Auction House.` and `Your listing's price has been changed.` name nothing. Also seen: `That listing no longer exists.`, `The Auction House is closed.`
- Nobody else's listing is ever printed.
- **To check the module:** `AH_LOG=<lines> cargo test -p fold --test auction_house_lines -- --ignored --nocapture`. Up to Dec 16 02:00: 102 sales, +270,363p (65 away, 220,347p). Fewer means a line shape is lost.

## The engine against a large log

What size costs, on synthetic logs up to 2 GB and a 99 MB copy of the owner's (2026-11-19, 16 cores, 64 GB, busy PC). Method and caveats: [the plan](../plans/2026-11-19-reading-log-robustness.md), "Measured on a real machine". Today's figures for the owner's log are in [areas/performance.md](areas/performance.md); the engine now also starts from a
checkpoint, so a full read is the first launch or a refused checkpoint.

| Log | Full read | Engine memory |
| --- | --- | --- |
| 99 MB (real) | 9 to 12 s | 0.5 GB |
| 500 MB | 55 to 73 s | 2.2 to 3.1 GB |
| 1 GB | 100 to 150 s | 4.3 to 5.8 GB |
| 2 GB | 208 to 270 s | 8.6 to 11.3 GB |

The app's main process peaked under 1 GB and fell back to about 250 MB at every size.

The engine's memory was measured before finished fights gave their timelines back; it should be lower now and has not been measured again above 97 MB.

- **Answers do not slow with size** once the log is live: a meter 1 to 7 ms, a warm module up to 25 ms, the slowest first build 760 ms (gaps).
- **The loot history is the reply that grows without end,** 122 to 129 characters an item. 32 MiB, where the app stops showing it, is about 260,000 items; 64 MiB, where it stops reading it, about 520,000. At 110,000 rows each pickup held main for 155 to 410 ms when the whole list was sent; since 2026-11-21 windows get only the new rows (`shared/lootFrame.ts`), and the gain has not
  been measured.
- **Only one shape makes the meter's own reply large:** tens of thousands of mobs in one fight or zone stay (about 1,160 bytes a row; 81 MB and 2.6 to 3.4 s at 70,111). The owner's largest fight has 38.
- The engine refuses an ask not answered within 5 s (`world.rs SNAPSHOT_PATIENCE`), but finishes and drops the build, and everything else waits behind it.
- **A starved engine looks dead.** With CPU to spare a health probe takes at most 15 ms. Pinned to one shared core it takes 4.8 s at the median against a limit of 5, while the app's own connection is still answered in milliseconds. At BelowNormal priority that gave four timeouts and no restart in 10 minutes; at Idle, four restarts and a log that never went live. A kill needs two timeouts in a
  row.
- The e2e harness switches the lowered priority off, so no e2e run tests the engine as a real install runs it.

## The screenshot reader's font atlas off Windows

2026-12-22, for question 11 of [the Linux plan](../plans/2026-12-22-linux-mac.md), where the owner's options are. **Drawing the letters from a font file does not work:** the reader needs the exact pixels of the game's text (`EXACT_FIT` 0.02).

- Of 2,681 characters on 10 pictures, GDI Arial (what the app does on Windows) read 0 wrong. Liberation Sans read 1,826 wrong drawn like ClearType and 1,856 in grayscale; Windows' own `arial.ttf` drawn the same two ways 1,731 and 1,701.
- So the font is not the problem. GDI draws hinted letters: x-height 7 rows, cap height 9, stems one full column, and 12 of 95 widths moved by a pixel. On `tests/fixtures/shots/bloodstar-pendant-8.png` the Liberation atlas fits no scale at all.
- A Linux player's game runs under Wine, which draws with FreeType's hinting, so neither GDI nor this matches it. Measure against pictures taken under Wine.
- The prototype is in git: `git show 020e254c5` (`src/main/shot/fontTtf.ts`, `ttfAtlas`, `tests/_measure.mts`).
