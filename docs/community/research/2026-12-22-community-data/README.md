# Community data, 2026-12-22

Player reports relayed by the owner. Kept whole so later sessions can weigh them; none is a log
measurement of ours, and none is built yet unless a line says so. Owner rulings that came with them
(2026-12-22): "Everything should go into our calculations" (Accuracy, procs, ratio); "keep all the
data"; the shackle guide: "Save the data for sure" (not built: unconfirmed in EQ Legends).

## 1. Celestial Fists against Wu's Fist of Mastery +10 (reddit r/EQLegends, "MNK Epic Testing")

Source: post by u/Raazael, about 2026-12-11; table image `reddit-celestial-fists-parses.jpg`.
Monk level 52, Offensive stance, Celestial Fists worn in Hands throughout (their tier not stated),
five 5-minute parses on the level-60 test dummy ("Test Sixty").

| Primary | Secondary | Total DPS | Melee DPS | Melee hits | Avg hit | Max hit |
| --- | --- | --- | --- | --- | --- | --- |
| Empty | Empty | 483 | 395 | 440 | 269 | 678 |
| Empty | Wu's +10 | 457 | 368 | 477 | 232 | 697 |
| Wu's +10 | Wu's +10 | 406 | 312 | 507 | 185 | 440 |
| Wu's +10 | Empty | 458 | 364 | 478 | 228 | 678 |
| Empty | Empty (retest) | 494 | 407 | 443 | 276 | 697 |

- Each empty hand swings the fists on its own; a weapon in a hand takes precedence over the fists
  even when its ratio is worse. First measurement of Malkil's 2026-12-18 rule (BRANCH_NOTES
  "Celestial Fists in an empty hand", which says "NOT MEASURED").
- The OP reads the extra hits with dual Wu's as the fists' Accuracy stacking with each weapon's
  own. Commenters dispute it (Wu's is faster); the test that would settle it, dual Wu's with and
  without the fists in Hands, has not been run. A Magician Air pet with the fists alone "missed a
  lot", with dual Wu's added "basically never missed".
- No proc reaches the player through the fists (comments). UNCONFIRMED, one commenter: with the
  fists on, a one-hand Blood Moon in Primary is ignored and the player punches; a two-hander
  (Innoruuk's Curse) still swings. It contradicts the OP's Wu's-in-Primary row.
- The app (2026-12-22 check, `meleeModel.ts`): the order empty > one Wu's > dual Wu's holds only if
  the fists were about +8 to +10; at +6 the app would rank dual Wu's first.

## 2. Bo Staff of Trorsmang +11 against Celestial Fists +6 (a Discord thread, player unknown)

All Offensive stance, haste 197%, Burst of Power 12/12; melee DPS excludes kicks, strikes, cleaves.

| Weapon | Attack | Melee DPS | Avg hit | Crit | Min hit | Max hit | Double attack |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Bo +11 | 892 | 540 | 726 | 8% | 177 | 1.6k | 38% |
| Celestial Fists +6, both hands empty | 861 | 421 | 247 | 9% | 177 | 1.6k | 20% |
| Bo +11, other buffs | 1198 | 937 | 722 | 8% | 219 | 1.6k | 65% |

The third run's full parse (Test Sixty, 2:44): with pet 336.6k, 2.1k DPS; player 326.0k, 2.0k DPS,
763 hits, 9% crit, 89% hit. Melee 150.9k (206 hits, avg 732, max 1.6k, 7% crit); Cleave 71.3k (89,
801, 1.7k, 13%); Kick 33.7k (147, 229, 529, 9%); Strike 24.1k (203, 118, 279, 7%); Bane of Nife VII
16.9k (21, 805, 2.1k, 19%); pet Zobeker 10.6k (163); Puma Maw V proc 9.8k (43, 228, 600, 7%); Odium X
8.1k (17, 479, 517); Plague IX 4.9k (21, 235, 648, 5%); Feral Bite I proc 4.8k (11, 440, 855, 27%);
Blaze proc 1.5k (5, 295, 295). Melee rounds 200, avg 3.23 hits a round, 183 multi-hit, up to 10.

- Measured Bo/Fists melee 540/421 = 1.28. The app predicts 1.30 at level 55 (1.28 at 50 to 52) and
  Best in slot keeps the Bo; amplified Bo (DMG 96) would predict 1.42, so this Bo is likely not
  amplified. Hit size and hit rate are each off a little in the model and cancel (avg hit 2.94x
  measured vs 2.51x by DMG; hits/s 2.29x vs about 2.14x).
- Double attack moves with the buff state (38% -> 65% on the same Bo), not only the weapon.
- Procs here (Puma Maw, Feral Bite, Blaze) are about 16.1k of 326.0k, 4.9%, for one Beastlord-style
  set: a first number for the owner's "procs should count" (Q1, 2026-12-22).

## 3. Iksar Monk shackles, Tynnonium and Whistling Fists guide (player-pasted, likely AI-rewritten)

Full text: `monk-shackle-guide.txt` (unverified data). Checked against wiki page 15184 ("Monk
Shackle Quests", cached), page 15584 ("The Penance") and items.json on 2026-12-22:

- Where the guide disagrees with the wiki it looks like classic EverQuest: Veltar for Steel in a
  Droga jail cell (wiki: Frontier Mountains goblin caves, -2196, 1664); finger sizes 3/3.2/2.4/4.1
  inch (wiki and items: 2.5/3/3.1/4); Tektite in Firiona Vie (wiki: Overthere outpost); Rinmark at
  5000, 3000 (wiki -5055, +2790); Whistling Fists 12 DMG and "+10 all stats" (ours 15/20, +40 End,
  "Jonthan's Whistling Warsong"). No override taken.
- What it adds: the Shackle of Tynnonium (three trials, the ten tattered tomes) and the Whistling
  Fists quest. On 2026-12-22 the wiki had steps for neither. **Since 2026-12-24 it has both**, and the
  app ships them (0.1.85), so this pasted guide is superseded: "Whistling Fists Quest" (page 74560,
  written by Maergoth from a walkthrough by the player Gares, based on a completed Legends run) and
  Shackle Quest No. 7 on "Monk Shackle Quests" (page 15184). The wiki says No. 7's trial steps and
  tome solutions still follow older accounts and need confirming on Legends.
- Where the two differ the app follows the wiki: three keys (not four) to an enslaved iksar for a Coarse
  Iron Needle; Thule Touched Bones (not Remains of Tynn) from Zhaoku at 2230, -1925, -350; scrolls V and
  VI from Mistmoore only; an Earthenware Bowl for the Dim White Tome.
- Our Tynnonium item is tagged Luclin because its own wiki page opens with `{{Luclin Era}}` ("a
  post-Velious (non-Classic) item"), though the quest is Kunark: a wiki fix, not ours.

## 4. Pet Primary and Secondary weapons (author unknown, passed on by Malkil, relayed by the owner 2026-12-23)

Labelled "From community parsing". Malkil got it from someone else (owner, 2026-12-23), so it is not his own
testing; who parsed it, and the parses, are not known:

- "Rod of Annihilation + Shield for maximum tanking"
- "Rod of Annihilation + Claw of the Spiritual Elder (with Conflag exalt) for maximum dps if you have BST in your trio"
- "Rod of Annihilation + Whistling Fists / Celestial Fists for air pet and epic"
- "Rod of Annihilation + Ragebringer for water pets, plus an option for epic pet (but not as good as monk weapons)"
- "Rod of Annihilation + Dagas for an in-between from shield vs dps"

Checked the same day against `petScore.ts` (Greater Conjuration X air or water, every item +10, the pet
already at 40% worn haste, no procs; damage over Rod + shield, which never swings):

| Beside the Rod | Our score | Reading |
| --- | --- | --- |
| Dagas | +34% | agrees; +40 AC, +200 HP |
| Claw of the Spiritual Elder | +41% | level with the monk weapons before its proc |
| Whistling Fists | +42% | agrees |
| Celestial Fists (Hands, off hand empty) | +47% | agrees |
| Ragebringer | +62% | its own haste is 50% at +10; with 50% already worn it is about level with Celestial Fists |

- **Conflagration** (900 damage, level 50) is the Steel Hilted Flint Dagger's proc: RNG BST, Secondary.
  By `socketCompatibility` it fits the Claw (BST) and not Whistling Fists or Celestial Fists (MNK), which
  is why the pick needs a Beastlord. It leaves the Claw Secondary only. The pet must be level 50.
- **The Rod** needs NEC, WIZ, MAG or ENC in the loadout, is Primary only, and goes on the pet first.
- **What we cannot check, and what would settle it:** a pet's proc rate is not measured, so the score
  leaves procs out and cannot confirm "maximum dps"; the epic pet has no damage or dual wield numbers
  (`petFacts.ts`, null), so the Pets tab gives its off hand almost nothing. Needed: the original parses, or a
  log with an epic pet and with a Conflagration weapon on any pet.
- Built 2026-12-24 (branch `pet-procs-1224`): Best in slot reaches all five pairs by its scores; the proc rate and the
  epic pet's numbers are now measured (MEASURED.md "The magician's epic pet and pet weapon procs").
