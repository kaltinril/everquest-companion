# Pets

Read this before you change the Pet Den: what the pet wears, how its gear is scored, its Best in slot, its exaltations, or the
classes and pets it reads. Asks: [pets.md](../../requirements/pets.md). Measured facts: [MEASURED.md](../MEASURED.md), "Pet
melee", "The second player's pets", "Water pet backstab", "Pet spells and mana", "The magician's epic pet". In-game tests still to do:
[the plan](../../plans/BASICALLY_DONE/2026-12-04-pets-tab.md), "Open tests". Which pet a name in the combat log belongs to:
[combat.md](combat.md) and [pet-rules.md](../../requirements/pet-rules.md).

## What the app can know about the pet

- **The pet's gear comes only from `/pet inventory check`** in the log. The inventory export has no pet location. The check
  gives names and +N, never the sockets. It lists only the player's own pet.
- A check shows what that one pet wore. The game puts the stored items on every new pet and declines the ones it cannot
  use, so a check from a low undead pet lacks what the air pet would wear. Open question for the owner: say so when another
  kind of pet was summoned since the check.
- Storage is the active character's own export: worn, bags, bank, key ring. Never an alt's.
- **The pet you run comes from your newest summon cast, not from your level.** The level in the log is the loadout's lowest
  class: it made a magician's level 46 pets look like the ones for level 17 to 30. A family never summoned keeps the level rule.
- Necromancer and Shadow Knight share pet spell names, so the class in the loadout decides. `Monster Summoning I` and `II` keep
  their numeral.
- **Pet level** = the spell's pet level + its rank, never above the player's level (owner: "up to a maximum of the player's
  level"), and never below the level the spell is cast at.
- Pet names come from the combat snapshot, and only for a pet the log has claimed for you. The tab reads one snapshot when it
  opens, on a new check and on window focus; it does not poll the meter.

## Rules of the game

- **A pet can use an item that its own class pair or the player's current loadout can wear.** Settled by the owner's Pet window
  test (Sode of Empowerment). Otherwise the item sits there in red and gives nothing. With several pets, an item must suit all.
- Pet slots are not wear slots: a pet has N items in any slots, one per wear slot and two for ear, wrist and finger; a
  two-hander takes both hands.
- Lore Equipped limits the pet's own set only. Your worn copy does not count against it. See [gear.md](gear.md).
- **An item's proc is the exaltation in its Proc socket**, and it can be swapped (owner). For your copies the export names it.
  A copy on the pet keeps the base proc in the app, with the words that a swapped one may differ. A proc never lowers an item's
  score.
- A proc above the pet's level does not fire. When the game says `Your pet's will is not sufficient to command its weapon.`, the
  app says it plainly, with no count. The line names no weapon.
- Celestial Fists swing in a pet's empty hand (Malkil). That they swing in its off hand is assumed, not measured.
- Haste procs can be moved; worn and click haste are locked until seen otherwise.
- The shaman spirit's bare-hand verb is `claws`: search logs for that, not `hits`.

## The score

`shared/pets/petScore.ts` explains the formula and `PET_WEIGHTS` holds every weight.

- **Never the player's role weights.** Damage is melee damage per round over a bare pet. Armor scores nothing there.
- INT, WIS, mana and mana regen count nowhere, a casting pet's included (owner: "nah that's silly").
- Every weapon hit carries the pet's fist, the off hand's too. Leaving it out of the off hand made two Wu's Fists lose to one
  two-hander.
- Cleave uses the measured rate of each pet kind. The off hand uses the Pet Guide's figure unless the player ticks "Use
  measured off-hand swings" (owner: the guide by default "so if someone updates the guide we stay in compliance").
- A weapon's Backstab counts for a backstabbing pet only above its fist. The weapon half is the Pet Guide's word, not seen in a
  log.
- `hold`, `balancedDamage` and the STR, ATTACK and DEX percents are chosen, not measured: they make every pair on the second player's
  community list lead. A pet parse with and without a STR or ATTACK item would settle them. `petCommunityPairs.test.mts` holds
  that list against the real items. When a wiki refresh moves a pick, find out why before touching a weight. Balanced is
  close (Dagas over a shield by about 2 points of 370), so a new shield may rightly win.
- Left out of the score: class skills (15 to 21% of a water pet's damage, 8 to 14% of an earth pet's), the pet's spells (0 to 13%)
  and damage shields. Procs count only in Best in slot.

## Choosing a set

- **Never score an item alone.** Worn haste does not stack and hands work in pairs, so the question is always what the whole set
  scores with the item. Picking alone took a hasty weapon beside a hastier belt and lost 23 damage.
- **Never compare a pet item with "the best of the same wear slot"** (owner: "a generic rule for all pet gear"). Only the game's
  limits hold: overlap, a two-hander's off hand, Lore. The wish list once gave an item its full score just because its wear slot was
  empty, though the pet's slots were full of better.
- Best gear (your storage) climbs from what the pet wears, so it never scores below it. One move at a time cannot leave a
  two-hander for a pair, so it also tries both hands at once.
- **Best in slot is exact** (`petBestSet.ts`). The climb stopped up to 0.3% short on the whole item list when haste had to move to
  another slot. `petSheet.test.mts` checks it against every set by brute force in all three modes.
- Items outside the hands add up on purpose in Balanced: that is what keeps the search exact.
- Next best rows show the set's score with the item, including any item that must move or give way, and say so. The first is
  what excluding the pick would bring in, when that is a one-item change.
- An item takes the place of the pet's item in the same wear slot, else of the most valuable one that leaves.

- **"Keep higher ranks" and the purple "can be upgraded" card** are the Gear sheet's rule ([gear.md](gear.md), "Best in slot: a worn
  item's own rank"), judged per copy on the pet by its copy id. The switch is the Pet Den's own (`eq.pets.bisKeepRank`).

## Speed

- Baseline on the owner's export (about 330 storage rows, medians of 5, `tests/e2e/petsSwitchProbe.mts`; `EQ_PROBE_INVENTORY=<copy
  of an export>`): switching to Gear 87 ms (422 before the laws below), to Exaltations 14, to Pet facts 25, to Best in slot 16;
  first opening of Best in slot 72 ms. Slower means one of these broke:
  - A section mounts on first open and is then only hidden. React's `Activity` was tried: it cost about 80 ms a switch.
  - `usePets` returns one memoized object and the sections are `memo`.
  - Every character snapshot (a zone, a `/loc`) is a fresh copy, so `petGear` and `petSpells` change identity with nothing new in
    them. Compare by stamp or content, or every zone sets up the pets again.
- The wish list search costs 50 to 260 ms for the whole item list (300 owned items, 12 slots; up to 410 ms with the "not out yet"
  count), so it works on deferred data.

## Classes set by hand

- The picker is the Pet Den's own (`eq.pets.classes`): it never moves Gear, the Spellbook or Exaltations. Everything on the Pet
  Den follows it, your own exaltation plan included: one set of classes per screen.
- Owner: "manually set values should override for that session sure, but always prompt if we detect something different after that
  point", and "show detected classes only if they differ".
- Removing every chip goes back to the detected classes. "Use detected" removes the pick; it never pins today's classes, so a
  later swap is read again.
- With no character known there is no picker: such a pick would apply to every character.
- E2E trap, cause unknown: leaving the emptied picker focused made an Era chip hang on a click four steps later. The spec clicks away
  first. If a player reports an Era chip that will not open on the Pet Den, start here.

## Exaltations on the pet

- The section shows what the pet wears. Best gear's picks that are not on the pet are a card of their own (owner: it "seems to show
  the items that are RECOMMENDED and not the items that are on the pet").
- **Procs are ranked by what they do**, not by their level: damage and boosts on one scale, then debuffs, then utility, then unknown.
  Whether a haste proc stacks with worn haste on a pet is not measured.
- A Worn exaltation gives the donor's worn effect, not its stats.
- How sure we are (owner's ruling): worn helps the pet; focus "likely helps you, not the pet (unverified)"; click "no use on a
  pet (unless proven)". How to test each is in the plan, never on the player's screen.
- The export lists `Ear`, `Wrist`, `Fingers` and `Any Slot` twice, so a socket row's host is the nearest item row above it, never the
  location alone. A bag is no host: `Bank1-Slot8` holding an exaltation is a loose one in a bag. One reader does both,
  `petProcs socketSeats`.
- Saved records keep the field name `gem` (`eq.pets.sockets`, the worn table's sort column). On screen the word is always
  exaltation.

### Reading the pet's sockets

The player puts all the pet's items in one bag, exports, and gives them back (or notes a socket by hand).

- The app reads it without a click when one bag holds every item of the check and nothing else, and the export is newer than the
  record and every note. The owner did the steps right once and nothing was saved, because the app waited for a button.
- A readout replaces the whole record, notes included.
- Until the next export the pet's items show in the bag too: take them out of storage, or the pet's own item is offered back to it.
- **The log is a second witness that an export was written** (`Outputfile Complete: <file>`). File watching alone is silent on a
  Linux PC that has run out of watches. Keep both.
- When no bag counts, the panel names the reason, the file and both times. Ask a reporter for that line. The Linux player's own case
  (fork #51) is not proved; Wine was not run.
- Not seen in game: that an item taken off the pet keeps its exaltations.
- `petSockets.ts` must not import `petExalt.ts` at runtime: it would be a cycle.

## Words and links

- Pets stays "(beta)" in the nav (owner).
- Say little on the face (owner): when something was seen or checked goes in the hover. A game command is `lib/GameCommand.tsx`. No test
  instructions on the player's screen.
- Links into the tab go through `lib/petsLink.tsx`, so Back returns.

## Buffs on several pets

- How many pets stand is one rule, `combat/petcap.rs PetAllowance`, read by the buff tracker and the meter. Never change it in one of
  them.
- Casting a summon again ends the old pet at the new one's claim, because the client keeps one pet per spell and prints nothing. Without
  this, old rows stayed up to 84 minutes. It works only when one summon is waiting; with two waiting, nothing says which is which.
- A fizzled or interrupted summon stops waiting. A warder is named after its owner, so the same name can be a new pet.
- `Your pet's <X> spell has worn off.` names no pet. The one it landed on first is taken.
- Summoned pets cross a zone line and a camp with you. A charmed pet does not, nor do buffs on group mates, debuffs, or a pet you buffed
  with no summon waiting.
- A pet is known as yours only from its first claim. Rows cast before that are kept over a zone line while a summon waits. The price:
  a group buff cast then also keeps the rows on group mates' pets until yours speaks. Keeping only as many names as summons wait lost 62
  of the owner's own rows, so it was refused.
- A pet sent away prints no line we read; its rows run out.
- Open: a warder summoned again under the same name, while the app still holds the old one, loses the buffs that landed before its first
  claim. The meter has no "one pet per spell" rule (`combat/world/succession.rs`); one shared tracker would serve both.
