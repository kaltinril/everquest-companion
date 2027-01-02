# Log archive: keep the history, let the log go

Upstream issue [#37](https://github.com/jmoyers/everquest-companion/issues/37) asks for log
rotation. This folder is the design of the fork's answer to it, **built** 2026-10-03 to 2026-10-08 and changed since. The rules in
force are in `docs/community/agent/areas/log-archive.md`: where it and this folder differ, it is right. What was asked:
`docs/community/requirements/log-archive.md`. Code comments cite the step numbers in the phase files.

## The goal

A player can archive their EverQuest log and start a fresh one, and every tab still shows the
history it showed before.

## Why it needs a plan

Three facts, each read from the code or measured on a real log (2026-09-26):

1. **The log is the only copy of most history.** The engine folds the whole file from byte 0 at
   every launch. Kills, loot, level and AA history and past fights are rebuilt each time and are
   stored nowhere else. Quest turn-ins are the one exception
   (`ProgressState.questTurnIns`), and they are stored for exactly this reason.
2. **Filtering the log does not solve it.** On a 250.7 MB log covering 45 days, 71% of the bytes
   are combat involving the player's own party. Lines the engine does not parse are 13.8%, chat
   is 2.8%, and bystander combat is 2 to 3%. Removing everything that looks like noise saves 10
   to 20%.
3. **Counts are small.** The long-horizon facts of those 45 days fit in about 0.45 MB as counts,
   plus about 1.6 MB for fight summaries. gzip takes the raw file from 250 MB to 22 MB.

So the shape is: keep the raw log as a compressed archive, keep the totals the engine already
computed from it, and show both together.

## The rules every step follows

| Rule | Where it comes from |
|---|---|
| The game's log is never rewritten: no line is removed or changed. It is moved whole, put back whole (step 3.6), or left alone. | `AGENTS.md` ("Never write to the game log") |
| The engine stays the only thing that folds a log. | One reader of the log. The first build changed no engine file; the fork has since (`respawn.history`, the epoch order) |
| A count is never stored twice. History from an archived stretch is shown only when the live log does not contain that stretch. | The creator's note on seeding a fold with what it is about to re-derive (JOS-231; `docs/community/agent/areas/engine-and-log.md`, "Testing a fold") |
| The raw archive is always kept. Stored totals are a convenience; the archive is the record. | Parser fixes keep landing, and only raw lines can benefit from them |
| The whole feature is off until the player turns it on, by hand, in Settings. Once on, a log over 100 MB, or the size the player chose, is archived by itself. | Owner rulings, 2026-10-03 and 2026-10-06 ([the switch](#the-switch)) |

## The switch

The feature has one switch, **Summarize and archive log**, and it is off for every player, new or existing.
Only the player can turn it on, in the Log archive section of Settings.

While the switch is off:

- the app does not capture, back up or move anything;
- the app does not open the archive folder, and every tab shows exactly what the engine served,
  with one exception: the Factions tab still reads the faction ledgers an earlier archive left,
  because they correct today's standing rather than show history (step 4.16);
- the Log archive section shows the switch, a plain statement of what turning it on allows, and
  the size (fork #68, 2027-01-01: turning the switch on archives a log already past it, so it is chosen first).

While it is on, a log over the player's size (100 MB unless they change it) is archived by itself, one per app run (owner, 2026-10-06: "the switch is the only thing a player
touches"). The first design asked for a click and a confirmation each time.

Turning the switch off again stops the history from being shown. Segments and archives stay on
disk, and turning it back on shows them again. The panel says so before the player turns it off.

## Three choices behind the design

1. **Reading before writing.** With no archived segment on disk, every read returns exactly what the engine served.
2. **Capture everything, merge gradually.** A segment stores every module the engine publishes, so a merge rule written later also works
   for logs archived earlier. A module with no rule shows the live log only.
3. **The log is the last thing touched.** A verified archive exists before the player's log is moved.

## The files

| File | What it holds |
|---|---|
| [0. Rulings](phase-0-rulings.md) | The owner's decisions, and the measurement that the log can be moved while the game runs |
| [1. History store](phase-1-history-store.md) | The segment format, when a segment may be shown, the first merge rules |
| [2. Capture and backup](phase-2-capture-and-backup.md) | How a segment and its verified compressed copy are made |
| [3. Rotation](phase-3-rotation.md) | Moving the log, recovery, putting it back, the zone across the cut |
| [4. More history](phase-4-more-history.md) | One merge rule per module, with its named differences |
| [5. Engine files and re-derive](phase-5-engine-files-and-rederive.md) | Resist and learned-message history; refreshing stored totals |

Step 6.3 in code comments: the switch shows in every build since 2026-10-04, off by default (owner).

## Words used in these documents

- **Live log**: the file the game writes, `Logs\eqlog_<Character>_<server>.txt`.
- **Segment**: one archived stretch of a character's log, with its identity, the totals captured
  from it, and the path of its compressed archive.
- **Capture**: asking the running engine for its module snapshots and writing them into a
  segment. Reads only.
- **Backup**: making a verified compressed copy of the live log. The live log is not changed.
- **Seal**: marking a segment as history that may be shown. Only a segment with a verified
  archive can be sealed.
- **Rotate**: moving the live log away so the next session starts a fresh one.
- **Merge**: answering a read with the live snapshot plus the eligible sealed segments.

## What is lost even when everything is built

These are stated here so nobody discovers them later.

- **Context at the start of a fresh log.** Until the next zone line, level line or group line
  prints, the engine does not know the current zone, level or group. The app files kills and
  respawn deaths before the first zone line in the zone the archive ended in (step 3.8), when the
  archive's own kills say which tier that zone had. Since then the level is
  carried over for display too (`shared/logArchive/carryOver.ts`); the group recovers within minutes of play. Carrying them in the engine would need a new input to it, which is the creator's decision.
- **Detail inside archived fights.** Fight summaries are kept. The per-fight breakdown is about
  14.5 KB per fight (92 MB for the measured log) and is not kept. An archived fight opens as a
  summary.
- **Alerts and the event feed** are live only, today and after.
- **Up to a minute of resist and message history** before each archive: what the engine had
  not yet written when the log was moved. A second archive of one character without a relaunch
  in between keeps none of that log's resist and message history (step 5.2).
- **The engine-fed loot ledger** (the optional data-source toggle on the Loot tab) reads the
  engine directly and shows the live log only. The default ledger shows merged history.

## Not planned

- **Removing lines from a log.** See the first rule above.
- **Offering it upstream** (owner, 2026-10-04).
