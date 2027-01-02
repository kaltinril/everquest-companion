# Log archive ("Summarize and archive log")

Read this before changing the archive, Put back, Refresh, or how archived and live history are joined. What was asked:
[log-archive.md](../../requirements/log-archive.md). Design: `docs/plans/log-archive/`.

## Rules

- Never write to the game log. Never seed a fold with something it works out itself. Combat history loses nothing.
- While the switch is on, a log over the player's size is archived, one archive per app run, because the
  engine holds the archived lines until it is started again.
- The size (fork #68) is 10 to 500 MB, 100 until chosen; why those bounds is in `shared/logArchive/prefs.ts`. Choosing one
  only stores it: a log already past it waits for the next start or daily check, and the card says so. Turning the switch on
  does archive at once, so the size is shown while it is off too.
- Only emptying the log or moving the whole file is clean. The fold does not look at `PollStats.restarted`.
- Logs are found by `/^eqlog_.+\.txt$/i`, not in subfolders. An archive's name must not match it.
- The archive never pushes `respawn.define`. It reads learned respawns with the op `respawn.history`. The old way swapped
  the live watch list, and the Respawn overlay, the Timers tab and the alerts could see it.
- `tests/e2e/log-archive-trial.mts` (not in the suite) runs the whole flow on a copy of a log.
- What it buys, measured 2026-11-19 on a log too big for the Loot tab: launch 4.4 s instead of 24 s, engine 0.2 GB instead of 1.9 GB, and the
  Loot tab works again.
- An archive is read again under a 10 minute limit (`FOLD_TIMEOUT_MS`, `refold.ts`), so one made from a log over about 2.7 GB (at 4.5 MB/s)
  cannot be refreshed.

## Joining the archives with the live log

- What a fresh log cannot know until the game says it again (zone, level) goes in the one table
  `shared/logArchive/carryOver.ts`. The owner asked for "some sort of COMMON CARRY OVER type spot". The live value wins
  once there is one. It is for display and is never seeded into the engine.
- Archived history is joined once and kept per `shapeKey(live)`. A merge rule that tests any other value of the live side
  must widen `shapeKey`. `respawn` and `combo` build theirs from the live state (`ARCHIVED_READS_LIVE`).
- The merged `progression` is not cut to the engine's caps. When it was, 20,000 coin rows hid August to October from the
  XP curve and the Guide. The engine no longer cuts coin (leveling.md, "Rates"). Read a column's start with `floorOf(snap, group)`, never `windowStart`.
- If that merge ever grows too large, totals per archive (each read once more in pieces of 6,000 experience lines) gave
  the same rows in a trial, at about 85 s for 9 pieces.
- Loot from before a log's first zone line names no zone. A login always prints its zone line, so only our own cut makes
  such rows. They get the zone the stretch before ended in, never the zone of the last archived loot row: the player may
  have moved since.
- No archive captures `met` or `chat`. `met` is rebuilt from the other modules; chat is read on demand
  ([chat.md](chat.md)).
- An archive record (sealed) with no readable faction ledger is a known hole: the faction window is then not complete
  (`factionsEvidence.ts lostStretches`). An archive whose record was deleted too leaves no trace and is not noticed.

## Several names, one character

- Each name's log is archived alone, one at a time, the other names first (`logArchive/aliasArchive.ts`).
- The move runs inside the second engine's lifetime, right after its read, so the game has seconds to write into the
  moved file and not a minute. Never put the wait for the state files before the length check.
- That engine writes its state files about 70 s in. Wait for any file in its fresh folder, not for "a write after now".
- Compare times only within one name's log and archives. The names overlap in time, and a check across them hides an
  archive for good.
- Put back joins an archive only in front of its own name's log.
- Lists joined across two names are in stretch order, not time order. Counts are exact.

## The files

- The faction ledger is built from the engine's lines, or from the log when anything is in doubt; main's log says which.
- A stash must stay named `<segment id>.buckets.json`: the launch check takes the id from the name and skips stashes
  already placed.
- An archive of a 99 MB log reads it twice (198 MB) and takes 1.2 to 1.3 s. It was four reads and 2.4 to 2.6 s, so more
  than two means a check has gone back to reading the file itself.
- The separate archives stay in main's memory, about 53 MB for the owner's four: the `archived()` readers use them.
- `captureSegment` refuses when the attached character is not the one the caller read. Keep no await between its return and the rename of
  the log, or a switch slips in.
- Put back can stop anywhere and be finished by the next press. Never open an existing `.restoring` for writing, never rename onto a
  `.part`, and never sweep either at launch: each can hold the only copy of the newest lines.
- A name ending `.partial` is swept at launch. Never give it to a file that holds the only copy of log lines.
- A log that already begins with the archive's bytes is joined already. Without that test a second press doubled the log.
- Put back tries a hard link before any live line moves; exFAT and FAT32 refuse links, and then a copy is made that cannot replace a file
  (`joinLive.ts`). Nothing may write onto the log's name with an operation that replaces a file. After the join, nothing may be
  reported as a failure.
- "Press Put back again" is said only when a second press can finish. Otherwise the message names the files left over; the app never
  removes them.
- An archive that cannot be finished is undone at launch. A sealed archive is never undone. Never clear the journal of a segment that is
  still `captured`: its stash would be deleted.
- A log that was put back is not archived again by itself. This is worked out, not stored: the live log begins with an archive in the
  state `backed-up`. Any other use of that state pauses the automatic archive too. The owner has not confirmed the pause.
- A record's path can be old after the game folder moves: read it through `resolveArchivePath`.
- An archive refused as too large is remembered by the log's head, its size and the app's version.
- The launch recovery must finish before the log is tailed.
