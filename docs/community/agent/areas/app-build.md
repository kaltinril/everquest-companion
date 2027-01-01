# Building the app: identity, dependencies, updates and stored settings

Read this before changing the app's identity, a dependency, the bundler config, the updater or how settings are stored.
How to release and the frozen names (appId, exe, package, settings folder, `channel: test`, `test.yml`):
[RELEASING.md](../../RELEASING.md). Test and build commands: [WORKFLOW.md](../WORKFLOW.md).

## Identity

- This is the project's own app. Nothing points a player at the original by default; it is credited and labelled "no
  longer updated". "CE" is a display name only: every name the installer or updater matches stays as it was.
- `src/shared/releaseNotes.ts` holds the original app's notes and is left alone. Ours are generated from the release
  commits. Notes for test.1 to 12 are under the tag `archive/local_all_changes_testing-2026-09-15`.

## Dependencies

- A lockfile is written again, never merged as text: move the packages, then `npm install --package-lock-only` on Node 24.
- Held back: TypeScript 7, because typescript-eslint 8 allows `typescript <6.1.0`.
- Tried for size and refused: English-only locale files (changes how dates and numbers read for other locales) and
  `compression: maximum` (the installer is packed at that level already, byte for byte the same).
- ESLint: react-hooks 7's presets bring the React Compiler rules (131 findings), so only its two old rules are named.
  `no-useless-assignment` and `no-meaningless-void-operator` are off.
- An ESM-only `dependency` used by main (electron-store, chokidar) must be in `externalizeDeps.exclude`: main is CommonJS,
  and `require()` of an ES module gives its namespace, so `new Store()` throws.
- Those two are therefore packed twice, bundled and as packages. Moving them to devDependencies needs the
  `node_modules/conf` check in `publish-release.sh` dropped in the same change, then a real dist.
- koffi's binary is its own package (`@koromix/koffi-win32-x64`), and koffi's `.cjs` loader files must ship.
- onnxruntime carries Microsoft's telemetry and opens HTTPS to `mobile.events.data.microsoft.com` during synthesis unless
  `ORT_DISABLE_TELEMETRY=1` is in the process environment before it starts. Main sets it: a worker's `process.env` does not
  reach native code. After a bump, check with `Get-NetTCPConnection` on the speech process: it must open no connection.
  The runtime also needs `MSVCP140_ATOMIC_WAIT.dll`, which `speech/pinned.ts` brings.
- Electron 44 and later: `clipboard` answers with promises and has no `readImage`; a picture is an `image/png` item.

## Bundles

- `json.namedExports` beats `json.stringify` in Vite 8, so both bundles turn it off.
- Rolldown still writes the chunk of an `import()` guarded by another module's constant. A build-time strip keeps its
  `false` in the same module. After a bundler bump compare the file list of `out/renderer/assets` with the
  last build's.
- The renderer is minified. Main and preload are not: errors.log stacks and the error budget's `file:line:func`
  fingerprints read their lines (measured while the big data files were still in main: 21.7 MB against 17.3 MB on 61 lines).
- `electron-updater` and `tesseract.js` load on first need. `autoUpdater` is undefined until the first check: a new use goes
  behind `runCheck` or `libraryLoaded`.

## Trying the installer on a clean machine

- **A published release, by an agent:** `gh workflow run installer-test.yml --repo kaltinril/everquest-companion --ref main_community
  -f tag=community-<version>`. What it checks, how long it takes and what it does not cover: RELEASING.md, Procedure, step 6. `-f from=community-<older>`
  updates from another release. GitHub starts it only once the file is on `main_community`, and runs the scripts of the branch in `--ref`.
- The checks are `scripts/sandbox/installer-test.ps1`, for the runner and for Windows Sandbox alike: Windows PowerShell 5.1, ASCII, no Node.
  It looks inside the app over Chromium's debugging port. **It refuses every other machine, and must:** it removes the app and its settings.
- On a PC with Windows Sandbox (Windows 11 Pro or Enterprise, the feature `Containers-DisposableClientVM` on; the owner's desktop is Pro, and Sandbox is not installed there, 2027-01-01):
  `scripts/sandbox/run-installer-test.ps1 -Tag community-<version>`, or without `-Tag` for a local `npm run dist` (fresh install only). One
  sandbox at a time per PC. Never open the `.wsb` file by itself.
- **An installer change before any release, with no VM or sandbox:** build two stub Electron apps from `build/installer.nsh` with every name swapped (appId, product,
  exe, package, shortcut, settings folder, the literal `RMDir` path, publish off). Install the old one, run the new one with
  `--updated /S`, with `--updated /S --force-run` and bare, then uninstall and remove what is left. **Refuse to run if a real
  name survives in a live line of the patched script:** that `RMDir` deletes real settings, and the stock installer's `taskkill`
  matches the exe name. Fingerprint the real install, settings and shortcuts before and after. This proves the installer's
  mechanics, not the real payload or the network update.
- If electron-builder cannot unpack winCodeSign on a PC, run `scripts/seed-wincodesign.ps1` once.

## Updates

Asks: [auto-update-toggle.md](../../requirements/auto-update-toggle.md).

- With the switch off the app makes no request the player did not ask for. Do not add a forced check, for a remembered
  build or an interrupted one either.
- "Ready" is never stored; only a check in this session brings it back. What is stored is the version downloaded.
- An interruption is not a failure: it counts no failed check and shows as interrupted.
- "Up to date" may be said only when a check completed and found nothing newer.
- Trap: electron-updater adds its quit handler only when a download resolves while `autoInstallOnAppQuit` is true. Setting
  the flag later does nothing; `rearmApplyOnQuit()` resolves the cached file again.
- Trap: a failed download step always means nothing valid is staged.
- Trap: the download runs after its check has returned. What should change the next delay after a download is armed in the
  event handler, and after `runCheck` never with a fixed period: a 4 hour wait would replace the short retry.
- `userDataSeed.ts` (the first-launch copy) imports only fs and path, because it runs before everything. A new entry in its
  list needs its own late copy and `toppedUp` mark, or installs already seeded never get it.

## Stored settings

- The settings file is written behind (400 ms of quiet, 2 s at most). A script or e2e step that reads
  `everquest-companion-progress.json` while the app runs may see the value of 2 seconds ago: read it after quit. A new way
  out of the process must flush too; `app.exit()` sends no quit event.
- Settings were "recovered" only when a salvaged file was also written back. One that could not be written back is a reset.
  The notice waits in the store until the player presses OK.
- A broken file is set aside in the first free of five slots, and the last is used again when all are full, never the first.
  `renameSync` replaces an existing file on Windows. The resist ledger does the same: it holds other characters' learned
  resists, which no log on this PC can give back.
- Macros: only a missing file starts an empty library. Any other read failure loads nothing and saves nothing.
