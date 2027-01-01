# "Reading log": the status, and recovering a read

Read this before changing what the app says while the log is being read, the engine connection, a retry, or a
screen's empty text. The player's reports and the owner's words are in
[fix-combat-reading-log.md](../../requirements/fix-combat-reading-log.md); measurements are in
[MEASURED.md](../MEASURED.md), "The engine against a large log"; the plan is
[2026-11-19-reading-log-robustness.md](../../plans/2026-11-19-reading-log-robustness.md).

## Rules

- A reading engine is never given up on (owner). Only `idle` after an accepted attach means the read ended;
  `starting`, `attaching` and `folding` never end the wait.
- The player is always told that something is loading. Owner, after blank Quests ticks: "there was ZERO indication
  something was loading still".
- Do not build more engine protection without a report. Owner, 2026-11-20: "lets no go wild, lets let the user
  respond". Not built for that reason: a cap on engine relaunches, a restart count, a longer announce wait. An engine
  that dies on one log is still relaunched for ever, with no card.
- There is one status. `composeLogReadReport` decides, and its order of checks is the design. The words, the Try lines
  and the Try actions are three tables over `LogReadWait` in `shared/logReadWords.ts`.
- The report leaves the PC in bug reports, so every string from outside (error text, engine lines, paths) goes through
  `scrubPaths`. A new such field must too.

## The status is pushed

- Main composes it on every poke and sends it when `statusChanged` says so. A fact that moves without a poke leaves
  every window out of date with no sign of it: a new fact needs `noteLogReadTouched()` where it changes. A new wait that
  changes with the clock goes in `CLOCKED` (`main/logReadStatus.ts`).
- Never add a number or a duration to `statusChanged`: it would push every second. Numbers go out at most every 2 s, and
  only while the status shows. So never print a number from a report whose `show` is false: nothing keeps it current.
- `poke()` composes one microtask later on purpose, so the middle of a several-step change is not sent.
- `COMBAT_READ_FRESH_MS` (30 s) must stay above the idle meter poll (10 s), or a standing failure blinks.
- Main never waits on the log file. `main/logProbe.ts` allows one open per path and two in all and keeps an answer 5 s.
  After a read ends, decide only on a look taken after the end (`probeSeenSince`): a kept answer says "it can be opened"
  about a file that just failed.
- A stopping engine is the app closing. It is never shown as a wait.

## What the screens print

- A tab prints its own empty text only when its raw snapshot is not null. Use `useTabLine` or `LogReadInline`, and never
  turn a null into "nothing yet". The line is held 1.5 s first; without that every tab switch flashes a sentence.
- One line per screen, never both the tab line and the "still reading" note. `served` must be the raw snapshots.
- A Try line is printed on every tab, where there is no box. It may not say "box" or name a row only the box has. It may
  promise a retry only while one will come (`watchingFile`).
- The band is read aloud as a whole at every change, so only a wait whose position stands still may show the position
  there (`POSITION_IN_BAND`).
- Overlay labels are at most 22 characters (`LOG_READ_SHORT`).
- An overlay keeps its rows when the same log answers null (an ordinary rebuild is "not live" for an instant) and drops
  them at once for another log.
- Mobs, Maps and Gear have no line of their own and rely on the band. The window's own "reply too large" error is shown
  nowhere.

## Reads that fail

- A read that comes back empty is asked once more, 4 s later (`shared/readReask.ts`). Owner: "sure ask once more". It
  never loops. `LOG_FILL_DEADLINE_MS` must outlast both asks. One-off `getModuleSnapshot` calls do not use it.
- `readShim.ts` keeps two maps on purpose: `inFlight` is what callers wait for, `wires` is the real request. Merged, a
  timed-out read was sent again and again.
- The size of a reply never ends the connection. Over 64 MB a message is dropped and one request fails; over 32 MB main
  does not hand it to a window. A refused frame also drops that window's rows, because later changes would apply to rows
  that missed one. `messageIdOf` needs the engine to write `id` before any nested value.
- The archive's reads must fail on a failed read; only `notFound` means "none". Treating a failure as "none" once moved
  a log aside with a module missing.

## The connection to the engine

- One client per engine launch; its connection is reopened under it (`linkKeeper.ts`). Guards about the connection
  compare the client (`live?.client === client`), never `gen`, which moves on every world rebuild.
- Listeners are registered once per client. One per connect would mean one more after every reconnect.
- A reconnect keeps `attachedTo`, so the log is not read again. That rests on the engine keeping its world when a
  connection drops.
- A clean hang-up is not reported by the transport; `failOnClose` turns it into a failure.
- A window's own connection tries 5 times and then waits for the status words to change. The count is cleared by the
  client's `ready`, never by a connection merely handed over.
- The second opinion runs under its own deadline, 5 s longer than the engine's own connection timeout. Every other request keeps 15 s.
- Open (read in the code, not seen): a connection whose hello is never answered stays `connecting`. No loss is reported; requests end on
  their own 15 s limit.

## Reading again by itself

- Three cases start a full read again, each capped in `dataServer/readRetry.ts`: the file came back (5 per launch), one
  plain retry 2 s after a read ended, and one after the reader stops once live (not twice in 30 minutes).
- Never reset the 30-minute window when the log goes live: a reader that dies after every go-live would be read for
  ever.
- Every read starts through `bumpGen`, which drops any retry that was waiting. A new way to start a read must use it.
- The log named in the attach is echoed back and compared. If main ever attaches with one spelling and compares with
  another, every launch attaches twice and stops on "mismatch".
- Do not call `noteEngineFolding()` per poll: it resets the read's measurement.
- A refused health check does not end an engine the app's own connection heard within 20 s
  (`supervisorHealth.ts forgiven`), or that answers one question asked on that connection. Once live, at most 6 refusals in a row are
  forgiven (`ENGINE_FORGIVE_MAX_LIVE`). Why: a starved engine answers the app's own in milliseconds but a new one only just inside the
  5 s limit (MEASURED.md, "The engine against a large log"). Before that rule it was ended four times in ten minutes.
- Raising `ENGINE_HEALTH_TIMEOUT_MS` (5 s) to 20 s was refused: health checks that overlap took up to 18.1 s, so the margin is thin.

## Finding the log

- Logs are listed by `log/characterLogs.ts`. `Dirent.isFile()` is false for a link, so never filter on it alone.
- A game folder that was good in this run is kept through a failed check, and rechecked at most once a minute.
