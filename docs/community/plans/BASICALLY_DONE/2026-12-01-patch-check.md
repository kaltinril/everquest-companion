# The 2026-12-01 patch: what is still open

Checked on the patched client files and on a live log written after the patch. Nothing had to change in the app. The owner's
wiki edits: [2026-12-01-patch-wiki.md](../2026-12-01-patch-wiki.md).

## Still open

- **Death lines that name a spell.** The notes say "Death messages for deaths caused by spells now include the spell's upgrade suffix."
  None of the 401 death lines read after the patch has one, nor any in the owner's logs up to 2026-12-29; a spell kill still prints the caster only. If the line turns out to be
  `X has been slain by <player>'s Plague IX!`, the kill still counts, but the killer becomes `<player>'s Plague IX` and is split from the
  player in the meters, the death recap and the progression ledger. The fix is to take a trailing `'s <spell>` off in `classify_death`
  (`engine/crates/eqlog/src/parse/world.rs`), with a test from a real line.
- **The pet limit line: the new text is read since 2026-12-08** (`engine/crates/eqlog/src/parse/petlimit.rs`), from the client's own text; no log
  has shown it. What to check when one does is item 17 of [the Kunark plan](../2026-11-28-kunark-readiness.md). The old text,
  `You cannot have more than one pet at a time.`, was still printed on 2026-12-24.
- **`Insufficient Endurance to activate this ability!`** is a new line since this patch, and a common one (381 in the owner's logs up to 2026-12-29). Nothing reads it. An alert like the one for
  mana (`alertGroups.ts`) would be new work.

## The layout of `spells_us.txt`: how to check it

The same rule is written twice: `src/main/resist/spellsUsLayout.ts` and `engine/crates/fold/src/spells_us/layout.rs`. Patches keep adding a
column in the unread block before the effect slots. The layouts so far are in [CLIENT_FILES.md](../../agent/CLIENT_FILES.md), "Known layouts".

1. Join the old and the new file by spell id. Every column the readers take must be unmoved, apart from rows the patch changed.
2. Look at rows the app leans on: Plague (32), Scourge (31), Strength, Harnessing of Spirit, Infusion of Spirit, Talisman of Altuna. Ice Comet
   must read `Cold (-10)`; `Cold (0)` means a reader took the raw column without the shift.
3. Add a row of the new width to the tests of both readers.

What hangs on it: buff stacking, spell icons, resist types, spell figures and the Gaps tab's spell page.

## What the patch changed in the file

Drain Touch (74132) target type 5 to 13. Manifest Elements (1936) cast time 0 to 8 s. The Firiona Vie ports (2287, 46843, 58472) are named
"Tomar's Terrorfields". Rage of Keras (4725) slot 2 is haste, no longer AC. New rows Bloodbound (74150) and Vigor Convert (74153), which no class
learns. Healing Touch: no change in a column the app reads. The endurance cost column was not compared; no reader takes it.
