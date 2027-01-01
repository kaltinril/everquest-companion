---
name: start-companion
description: Start the EQ Companion dev app from this clone for the owner to test. Use when asked to start, launch, run, or restart the app, or to bring it up after a merge.
---

# Start the dev app

`scripts/start_companion.ps1` does the whole launch: finds Node 24, refuses if this clone's Electron is already running, installs missing `node_modules`,
rebuilds the release engine when `engine/` sources or the data built into it are newer than `engined.exe`, clears `ELECTRON_RUN_AS_NODE`, clears the vite
pre-bundle and the dev Electron caches when what they are built from changed (`-ClearCaches` clears them anyway), backs up the game client's data files when a
patch changed them (`docs/community/agent/CLIENT_FILES.md`), then runs `npm run dev`. A person runs it from the repo root with `powershell -ExecutionPolicy
Bypass -File .\scripts\start_companion.ps1`.

## The procedure

0. **The installed build is not running.** The dev app is not run beside it (owner). Check for `EQ Legends Companion TEST.exe` first; if it is up, do not launch
   and **never close it**: say so and ask the owner to quit it (tray Quit) or to say when. The settings copy in step 2 can still be done while it runs.

0b. **Loot to the wiki is OFF in dev before every launch** (owner). Uploads happen only from the installed build, so the wiki gets one correct stream.
   - Read `%APPDATA%\everquest-companion-dev\wiki-observations.json` and check that `enabled` is `false`. If it is `true`, set it to `false` with the dev app
     closed, and change nothing else in that file. If the file is missing, nothing is sent.
   - Never print `passwordEnc`. Never copy this file from prod to dev: step 2's list leaves it out on purpose.
   - Tell the owner it was checked ("Loot to the wiki is off in dev") when you say the app is up. If the dev app is ever switched to "Send in the
     background" while it runs, stop and tell the owner.

1. **Nothing is mid-merge in this clone.** `npm run dev` is `--watch`: a change under `src/main` relaunches Electron, so a merge or checkout here while it
   runs crashes the app on the owner. Finish merges first. `-NoWatch` does not make merges safe: the renderer still hot-reloads against the old main. While
   others keep merging, launch with `-Prod` (built once, nothing reloads); rebuild and relaunch after the merge the owner wants. WORKFLOW.md has the trap.

2. **Settings: not on a relaunch** (owner: "stop re-copying settings", after a copy wiped work done in the dev app). A relaunch of a dev app the owner has
   been using copies nothing. Copy only when asked, or ask first when the dev copy is clearly stale (the owner played on the installed build since).

   **The copy, from the installed build to dev, never the other way.** Prod is `%APPDATA%\everquest-companion-test` (the build the owner plays on), dev is
   `%APPDATA%\everquest-companion-dev`. With the dev app closed (the installed one may stay open), copy prod over dev with no backup of dev (owner):
   - the files `everquest-companion-progress.json`, `message-overlay.json`, `resist-ledger.json`, `shot-settings.json`, `item-knowledge-cache.json`,
     `mob-knowledge-cache.json`, `spell-resist-cache.json`;
   - the folders `gaps-characters`, `picture-inbox`, `image-cache`, `soundpacks` (`robocopy <prod>\<dir> <dev>\<dir> /E`);
   - `message-overlay.json.journal` and `resist-ledger.json.journal` when prod has them; delete dev's when prod has none, so a copied file is never paired
     with dev's old journal (`agent/areas/engine-and-log.md`, "Saved engine state").

   Leave `Local Storage` and every other Chromium folder alone: prod holds a live lock on its own.

3. **Launch it in the background** (PowerShell tool, `run_in_background: true`), sending the output to a log in the session scratchpad:

   ```powershell
   powershell -NoProfile -ExecutionPolicy Bypass -File C:\git\everquest-companion\scripts\start_companion.ps1 *> "<scratchpad>\dev.log"
   ```

4. **Wait for the engine**, not just the window: poll the log until a line matches `connected to the engine` or `engine attached` (a cold engine rebuild
   takes minutes, a warm launch about 20 s). Also stop on `already running`, `not found`, `npm ERR!` or the background task exiting, and report what the log
   says.

5. **Tell the owner it is up**, with the branch (`git branch --show-current`) and the short HEAD.

## When the owner is playing on it: `-Prod`

`-Prod` builds once and runs the build instead of the dev server. It is about twice as fast on every tab switch, uses the same userData files, and nothing
a merge does in this clone reaches it until the next launch. The build adds a minute or so to the launch.

**Trap: the renderer's localStorage is keyed by page origin.** The dev server serves `http://localhost:5173`, the build serves `file://`, so `-Prod` sees a
separate, nearly empty store: the Gaps tab's Done marks, kept pictures, filters and every other remembered view choice look gone. Nothing is lost; a dev
launch shows them again. Launch the dev server unless the owner asks for `-Prod`, and say this when they do.

## If it is already running

The script exits with `already running from this clone (pid N)`. Do not kill Electron or `engined`: ask the owner to close the window, then launch again. A dev
task this session started can be stopped with TaskStop, which ends the watcher; the window may still need the owner to close it.

## If clicks do nothing in the app

Suspect a stale vite pre-bundle before the code. Relaunch with `-ClearCaches`: a plain launch clears it only when the lock file, the installed packages, a vite
config or the Electron version changed.
