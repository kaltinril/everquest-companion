# Buffs and debuffs on screen

Read this before changing what the Buffs tab or its overlay draws, how long a row runs, or a spell's landing words. Several pets:
[pets.md](pets.md). Asks: [buff-tracking.md](../../requirements/buff-tracking.md).

## What is learned

- What the log teaches never reads a choice the player made: `automatic_estimate` for learning, `estimate_for` for what is drawn.
- Anything that changes an estimate without a log line must call `restat_all`, or the table and the cards disagree.
- An `Unknown source` row never teaches a duration. The one guard is `push_sample`; do not add another.
- Past the estimate is "overdue" for every source, and the estimate alone decides it (`format.ts estimateState`, since 2026-11-23): an
  observed estimate can sit above the usual length, and the card said "past estimate" with time left on its bar.

## How long a buff is drawn

- For your own casts, first answer wins: the client's formula at your level, the wiki's level range, the catalog's number.
- Your level is the highest stated since the last rebirth, not the newest: a loadout's level is its lowest class, and a higher class casts
  at its own. Its cost: a loadout of low classes reads a little long until the next rebirth.
- A named caster, an unknown source and a cast before any level statement use the catalog's number. Owner: "do not guess". An instant
  click prints no cast line, so it cannot be told from a group member's buff.
- The formula exists twice (`client_duration.rs`, `spellMetrics.ts`); one fixture pins both. Codes 5, 13 to 15, 50, 51 and 200 up are left
  to the page.
- Some mobs' dispels take time off a buff instead of removing it. The log names neither buff nor amount, so a bar can run long.

## What draws a row

- A landing on you that nothing explains draws as `Unknown source`, when its sentence names one spell the wiki calls beneficial. Landings
  on others, debuffs and shared sentences still need a cast.
- That switch is an engine input, not a filter in the window: an unknown landing replaces your own row in the engine. Turning it off
  changes the next landing only. Removing live rows was tried, and the window announced each one as dropped.
- Not measured: a bard holding one song past the 10 s window may see that song as `Unknown source`. Measure on a bard's log first.
- By design, tell testers: two mobs with one name, debuffed in different seconds, share a row; 30 quiet minutes with no login line clear
  every row; a zone line clears all debuffs.
- **An item's proc prints no cast line, and its landing words print before the swing's own line** (5,769 of 5,769), on a miss as
  readily as on a hit. So a debuff your weapon procs is tied to the swing that follows it in the same second (`buff_procs.rs`). It is
  behind a switch, off by default: a group-mate swinging the same weapon at the same mob prints the same words.

## Wording corrections (`spellCorrections*.ts`)

- When the wiki words a landing on others wrongly there is no alert, no bar and no recent fire, while the landing on you works. Check the
  log, then the client's `spells_us_str.txt`, then add a correction and run
  `npm run gen:engine-spell-overlay`: the engine reads the corrections from the file it writes.
- A correction needs a logged line of that spell, or a player's report. The client's table names suspects only. The log disagrees with it
  for Scarab Storm, Siphon Strength and Shroud of Hate, and one name can have several client ids (Levitation prints two sentences).
- The client's table moves with a patch, and a correction pinned to the old words goes silent: `being` became `begin` for the snail, tortoise
  and sloth heals on 2026-12-14. After a patch, compare the corrected sentences with the new file.
- No cast line is not "no proof": Quick Buff and a bard's aura print none. That the spell was memorized for exactly those lines is proof.
- Stun on you keeps `You are stunned!`, the line of any stun (owner: "leave it unless we are getting a complaint or issue"). Its own line
  would stop a Stun alert from firing on the others.
- Waiting for the owner's word or a player's report, since no log has the line: Aria of Asceticism, Ethereal Elixir, Mark of Retribution,
  Moonfire, Ward of Alendar, and Boon of Immolation's `in lava`.
- The four ranger arrows (Searing, Flaming, Burning, Scorching) are left out on purpose: each is a hit and a 6 s burn, so nearly every shot
  would draw a row (21,339 in one player's log). They need the owner's word or a rule against short rows.
- Of the client's 85 player damage-over-time spells, 76 draw a bar. The rest are those four and five with no wiki page. Guard:
  `fold/tests/dot_timers.rs`.
