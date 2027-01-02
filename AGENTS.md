# AGENTS.md — EQ Legends Companion

The code manual: rules that hold everywhere and the design they rest on. The rules of one feature
are in its area file ([docs/community/agent/INDEX.md](docs/community/agent/INDEX.md) lists them):
read that file whole before changing the feature. [docs/community/RULES.md](docs/community/RULES.md)
wins on branches, merges and trust.

A ticket number (`JOS-nnn`) is the name code comments use for a rule. The long story behind most of
them is in git, under a heading with the same number: `git show 53fdf4944:docs/agents-archive.md`.

## What this is

An Electron (electron-vite), TypeScript, React and MUI desktop app that reads the **EverQuest
Legends** log in real time. A Rust process, the engine, parses and folds the log; the app shows it
in tabs, alerts and floating overlays. Layout: `src/main` (Node), `src/preload`, `src/renderer`,
`src/shared`, `engine/crates` (Rust), `protocol/` (the schema between the two), `tests/`, `scripts/`.
The committed game data is in `src/main/data` (items, spells, classes, respawns) and beside the features that use it.

- The original repo is public: github.com/jmoyers/everquest-companion.
- The game log is `<EverQuest folder>\Logs\eqlog_<Char>_<server>.txt`. The folder is found by itself
  and can be set in Settings: never write a path into code, go through `effectiveEqRoot()` and
  `eqLogsDir()` (`src/main/log/config.ts`). The log is live and growing.

## Working rules

How work is organised here (branches, worktrees, merges, gates, commits, flakes) is in
[docs/community/RULES.md](docs/community/RULES.md) and
[docs/community/agent/WORKFLOW.md](docs/community/agent/WORKFLOW.md).

- **Look at the real log first** (grep, or a throwaway `scripts/_*.mts` run with `npx tsx`; delete
  it after, a leftover breaks `typecheck:node`). Never write to the game log.
- **Golden-window tests are the law.** A "the model is wrong" report becomes a fixture first: cut
  the real log span (`tests/fixtures/*.log`, by `tests/extract-*.mjs`), read it by hand, write the
  expected state, then fix until green.
- **Fixtures are committed and scrubbed** (the scrub law). Every extractor goes through
  `tests/fixture-scrub.mjs` (`scrubKeep`). The scrub drops a line and never rewrites it, because a
  rewritten line still parses, into an event that never happened. Kept word for word: the pet-claim
  tell (`... Master.'`), the pet-voiced says (`shared/logScrub.ts PET_SAY_LINES`, exact sentences,
  never a pattern), the `/pet who leader` answer (exact shape) and the user's own `/who` row.
- **A player's log slice never becomes a fixture.** The window stays the owner's bytes; the one
  missing sentence is injected as a parsed event in the test, quoted word for word, and the header
  says so.
- **Headless app test** (`npm run test:e2e`): `EQ_E2E=1` (src/main/e2e.ts) is the whole test mode:
  no window shown, no single-instance lock, a temporary userData. Its input is a committed fixture
  staged by `tests/e2e/logFixture.mts`; `appendAt()` plays the live half. How to run it: WORKFLOW.md.
- **Wait for the condition, never for the clock** (`tests/e2e/settle.mts`; WORKFLOW.md, "E2e tests").
- **Frozen numbers rot.** An assertion over a full log or a data file is an identity, a floor or an
  invariant, never `== <today's count>` (WORKFLOW.md, "Unit tests").
- **Regression gate:** a refactor of the model proves the untouched parts byte-identical. Run the
  baseline before the change and compare after.
- **The awaiting-sample law:** no file format, log line shape or era claim ships from imagination.
  An outputs kind refuses, typed, until a real fixture proves it (`src/shared/outputs/kinds.ts`).
  "Structurally covered" is not "verified": say which.
- **Plans go stale while agents fly.** Line ranges, counts and tables in a plan describe the day it
  was written. Work them out again.
- **Keep the tree buildable:** create any file you import, even an empty stub, before writing the
  import, and keep `npm run dev` compiling between edits.
- **DLL resolution:** a native `.node` file looks for the DLLs it needs in its own folder before
  System32. An app-local C runtime goes beside it, never on PATH (JOS-274).
- **Engine comments state the rule, not the story** (owner, JOS-524): one to three lines with the
  reason in one, for a rule or limit the code cannot show. No build history, ticket trail, essays on
  alternatives or pointers to another header. An observed behaviour or measured threshold that
  nobody can check from the code is kept, in one line.

## Toolchain gotchas

- In a fresh shell node, git and gh may be missing from PATH. Prepend `C:\Program Files\nodejs`,
  `C:\Program Files\git\bin`, `C:\Program Files\GitHub CLI`.
- **Windows ignores case in file names.** Two files that differ only by case (`AlignedGrid.tsx` beside `alignedGrid.ts`) break
  the build (TS1261). That is why the panel beside `exaltationAudit.ts` is `ExaltationAuditPanel.tsx`.
- **No raw control bytes in source files.** Write the escape (`\u0000`), not the byte: with a raw NUL
  git treats the file as binary, and diff, blame and grep go dark (JOS-133, JOS-150).
- EverQuest names with a backtick (`` Innoruuk`s Chosen ``) break an inline `node -e`: use a temporary
  script file.
- **Check the error log first when anything is odd.** Main and renderer errors go to
  `<userData>/errors.log` and to the dev console; grep `[everquest-companion:error]` (the tag names
  the source, such as `main:uncaughtException` or `renderer:ErrorBoundary`). `<userData>` differs per
  channel ("Product identity" below).
- The large data JSONs are read through `readCorpus` ([performance.md](docs/community/agent/areas/performance.md)).
  A small one is ES-imported so the bundler inlines it: a path-relative `readFile` would miss in
  `out/main/`. Bundler and JSON options: [app-build.md](docs/community/agent/areas/app-build.md).
- TypeScript: a discriminated union whose tag is itself a union needs a guard on its own
  (`if (ev.t !== 'dmg') return`). A value import from `@shared/*` needs the renderer's
  `resolve.alias`. **A pure module that node tests load uses relative value imports** (a type-only
  import may keep the alias).
- Setting the standard scrollbar properties (`scrollbar-width`, `scrollbar-color`) makes Chromium
  ignore every `::-webkit-scrollbar-*` rule, silently. The themed scrollbar is in `theme.ts` and
  `overlay.html`; its values must move together, because the overlay has no MUI and cannot import
  tokens.
- **`flexWrap` converts content overflow into HEIGHT.** A compact bar means `nowrap` and one group
  that can shrink and ellipsize for text from the game (the tooltip keeps the full text); controls
  never shrink.
- Chromium's `navigator.clipboard` needs a permission this app denies. Clipboard writes go over IPC
  to main's clipboard.
- **A dynamic `import()` is bundled, not left out.** A dev-only package is not kept out of a release
  by being a devDependency: one build shipped 917 kB of AWS SDK behind a boolean. Main code that is
  dev-only must also be external in `electron.vite.config.ts`. Measure the built output.
- **Never reference a vite `define` bare, and anchor a dev-only flag on `import.meta.env.DEV`.** A
  define exists only from the start of the dev server, so under an older server a bare name is a
  `ReferenceError` that blanks the app. One guarded reader per flag:
  `import.meta.env.DEV && (typeof __X__ === 'undefined' || __X__)`; log the value once at boot. A
  change to defines, entries or externals needs the owner to restart `npm run dev`: say so in the
  report.
- **Dev-only tools** (dev restart button, `UNRELEASED`, boot diagnostics) are gated on plain
  `import.meta.env.DEV`.
- MediaWiki: an anonymous `eilimit` stops at 500, and more than 50 page ids in one revisions request
  returns HTTP 200 with no pages and no warning. The batch of 50 is measured, not tunable.
- **`setTimeout(n)` in the main process does not last n ms.** Windows timers end at the next 15.6 ms
  tick. Anything that paces itself with a timer must measure what it got and carry the difference;
  `setImmediate` is not a pause at all.
- **`setFocusable` moves the foreground window on Windows** (JOS-199). `setFocusable(false)`
  deactivates the window, and Chromium then brings the first visible window below it to the front:
  under an overlay, that is EverQuest. The call is not idempotent and must never be "re-asserted".
  Set it in the constructor (`focusable:`), and later only when `isFocusable()` disagrees.
  `tests/overlayFocusPolicy.test.mts` pins the one call site.

## Linting (ESLint 10 flat config + the ratchet)

`npm run lint` gates the release workflow. The reasons are in the header of `eslint.config.mjs`: read
it before touching a threshold.

- Two layers: correctness (typescript-eslint's strict and stylistic type-aware sets, react-hooks) and
  factoring. The factoring numbers were set from the real tree with `npm run lint:measure`; never
  change one without running it again. Line counts skip blank lines and comments.
- The bars, for TypeScript and the engine, and what to do at one: WORKFLOW.md, "Size and shape of code".
- **The ratchet only shrinks.** `config/eslint/eslint.ratchet.mjs` is a generated list of today's
  violations: a debt register, not permission. Work deletes the entries it fixed. Adding one is the
  integrator's call, and `npm run lint:ratchet` to make a red build green widens it silently.
  `EQ_LINT_NO_RATCHET=1 npx eslint .` shows the true state.
- **The engine has bars too** (JOS-523). `npm run check:rust-factoring` names each violation and
  `tests/rustFactoring.test.mts` holds them; the register is `engine/factoring-baseline.json`.
- **Refactor-wave law:** a refactor of the ratchet's files is BEHAVIOR-PRESERVING only, with no fixes
  along the way. `config/eslint/lint-worklist.md` splits the inventory so agents do not overlap.

## Architecture

**The fold is in the Rust engine.** One child process parses, folds and serves; this app is its
client. The design and the owner's rulings on it: `docs/plans/data-server.md`. Main's half:
`src/main/dataServer/README.md`. The engine: `engine/crates/engined/README.md` (the process) and
`engine/crates/fold/README.md` (adding a module). What each may read, cursors, saved state and
character identity: [engine-and-log.md](docs/community/agent/areas/engine-and-log.md).

```
EverQuest client ──appends──► log file ──► ENGINE (engine/crates/engined, below-normal priority)
                                             tail + scan + parse → fold (the modules + combat)
                                             → module snapshots and views (render-ready rows)
                                             → JSON over loopback TCP, one line per message
   Electron main ──spawns/supervises──┘         │
     supervisor.ts (spawn, token, respawn, READY on a proven round trip)
     engineClientHost.ts (attach, the streams, engineRequest)
     rendererBroker.ts (byte relay: a window gets its OWN connection; main never parses a frame)
   Windows ─── useModule(id) / useView(descriptor) ──┘   loading / error / reconnecting states;
                                                  a view's rows are never re-sorted or re-filtered
                                                  (config/eslint/eslint.domainMunging.mjs)
```

- **The engine has speed budgets** in `engine/crates/engined/tests/budget.rs`. `npm run budget:ci`
  judges them on a release build; no workflow runs it, so run it after a change to the parser, the
  fold or the serve path. `npm run budget:g3` prints the same for one big real log.
- **The renderer never munges domain data** (`config/eslint/eslint.domainMunging.mjs`, scoped to
  `src/renderer/**`). An exemption is inline with its reason, and their count only shrinks
  (`tests/domainMunging.test.mts`).
- **The host names the log's clock, and a silent UTC is a defect** (JOS-536). A log stamp is local
  time without a zone. The engine's own probe fails under Wine and on some PCs, and falling back to
  UTC moves every event by whole hours, so fights close on every beat. `session.attach` therefore
  carries the PC's zone name and offset; `eqlog::resolve_zone` ranks host name, own probe, fixed
  offset, UTC, and an offset that disagrees overrules the name. `clockSkewMs` in `perf.snapshot`
  measures the newest live line against the PC clock: a whole number of hours is a wrong zone, never
  lag.
- **`mapFromLoc` is the one step from `/loc` to the map** (`mapX = -ew`, `mapY = -ns`, y grows south;
  JOS-65). Wiki pins and the player's own marker go through it and then through `project`. A second
  copy of those minus signs is a bug this repo has shipped once.
- **A window that reads a fold needs the increments and the rebuild** (JOS-172). A historical read
  sends no increments, so something must say "ask again". That is the epoch: a character switch or a
  respawn raises it, every client drops what it holds and asks again. Anything that watches a list
  for removals must be told which kind of change it sees: `timerDrops` takes a `rebuilt` flag and says
  nothing across a rebuild.
- **A module with a second input reports its own revision** (JOS-87), not the last event's `seq`.
  Every reader drops an answer whose `seq` it already has, so a correction made on an idle log was
  dropped for good. Use a private counter raised by anything that can change the state, and make the
  change publish. `tests/e2e/loadout-override.e2e.mts` caught it; a unit test cannot.
- **Character epochs:** what belongs to a character (levels, AA, loot, kills, turn-ins, live buffs)
  starts again at the official launch, 2026-07-28, because beta logs share the file. Never use a drop
  in level for this: a loadout swap changes the level too. What was learned about the game (durations,
  messages) carries over.
- **A logout pauses your character, not the world, so buffs freeze and debuffs do not** (JOS-134). The
  game goes on with a buff's remaining time at login; a debuff you left on a mob keeps running. The
  boundary is evidence, never a timeout (JOS-262): only a line that could have been printed for this
  character alone (`in_world_evidence` in `fold/src/session.rs`) ends an absence. A stranger's kill
  while reconnecting proves the client is connected and nothing about you. So an absence can read a
  little long, never short. The learner refuses both halves of a buff's life that spans an absence
  (`spanned_gap`): both err long, which a maximum is most sensitive to. Zoning is not a logout.
- **Spell data:** `src/main/data/spells.json` (from the wiki), our corrections, removals and additions
  over it, `messageOverlay.baseline.json`, and what this player's log has taught (which wins over the
  wiki). Learned counts are filed per source and a re-read replaces its own bucket (JOS-231); never
  seed a fold with what it works out itself. `SpellEntry.effects` is the wiki's effect list word for
  word and `spellEffectClass.ts` reads it. Its rules match at the start of the effect sentence, never
  part of a name (`charm` found `Naki's Charm of Pernicity`). A new scrape is a data change: read its
  diff.
- **The derived hold roster disagrees with the crowd-control stems** on about 20 spells, `Ensnare`
  among them. Which is right is an open owner ruling; `tests/spellEffectClass.test.mts` pins the derived
  answer meanwhile.
- **The corrections layer can rename, and a name is a join key** (JOS-161; evidence bar and drift
  classes in `src/main/data/spellCorrectionsList.ts`). A name correction writes every row of that
  name, and reports `unknownSpells` when it goes stale. Every index keyed by spell name must read the
  corrected entries: a raw-`spells.json` importer that looks up BY NAME is a silent miss. The log and
  `spells_us.txt` outrank the wiki on names, always (JOS-440).
- **The removals layer makes two different claims** (JOS-440, `spellRemovals.ts`): no player can learn
  this spell (a person's word, dated); or this page is a second page for one spell and the row named in
  `supersededBy` stays (the client's `spells_us.txt`, dated). The surviving row must outlive the whole
  load, and removals run before corrections, because a rename may land on it.

### Alerts

How an alert is timed and seeded: [alerts.md](docs/community/agent/areas/alerts.md). A definition is
JSON: an event kind with `where` matches, a raw regex, an app signal, or `any` / `all` of those over
one event. The engine evaluates live lines only; the app plays the sound. App signals fire from single
always-mounted detectors.

- **A deleted sound pack stays deleted, and the player can pick the default** (JOS-273; owner: "if
  someone deletes alan rickman, they should be able to set a default and it should persist"). Every
  picker, suggestion and seed asks `defaultPackId`; `removedPackIds` stops the shipped pack from being
  fetched again until the player installs it. A sound that no longer exists resolves through the
  default in its own category, and when nothing can answer the alert's row says so.
- **A `where.spell` matcher tests the whole candidate list, never the first pick** (JOS-84). The game
  prints one landing or wear-off sentence per spell family, so `spell` on an event is a first guess and
  `candidates` is the truth.
- **Spell ranks decide nothing in the alert system** (JOS-259, JOS-276; owner: "it should be
  compatible with any rank"). Some lines carry the numeral and some do not. A literal spell name
  matches every rank, also on `damage.skill` for spell and dot damage; a `/regex/` is taken as written.
  A definition pinned to a rank still fires on it. In the engine: `folds_rank`, `fold_reaches`
  (`alerts_rules.rs`).
- **Capture groups speak the log, and the threat model is in the code** (JOS-103,
  `src/shared/alertCaptures.ts`: read its header first). Alert definitions are shared between players,
  so a capture has a stranger at each end. The engine harvests (`alerts_captures.rs`)
  and the app checks again: shared sanitizers; 48 characters at most; a value comes only from the text the alert's own condition just
  tested; names only, never GINA's `{S1}`; one pass, left to right, with a function as the replacer.
  An unknown token is printed as written. A loose raw pattern can still match a chat line, so
  `subjectCapturePattern` anchors `^\[[^\]]*\] `.
- **`{target}` is the one token the app fills in itself** (JOS-353, `src/shared/alertTargets.ts`: read
  its header before adding a second). Owner: naming the mob a spell affects must not need a regex. The
  value comes from a closed table of parsed name fields of the same event, so a raw trigger gets
  nothing; same sanitizer and cap. The parser's `self` and `pet` read "you" and "your pet", matched
  with case, so a player called `Self` stays `Self`. It leaves the engine only when the phrase asks for
  it, and a capture group of that name wins. `tests/alertTargetAudit.test.mts` fails when an event kind
  gains a name field without a decision, and holds the TypeScript and Rust tables equal.
- **An offered template is a claim that the alert can fire** (JOS-103; `suggestionTemplates` in
  `spellDb.ts`, pinned by `tests/spellCatalogTemplates.test.mts`). `lands` is not offered where no
  landing can be seen. A family with no typed event gets a raw trigger. No test drives a suggested
  definition through the engine.
- **A mez has no `buffExpired`** (JOS-161): its end is `cc {refresh:true}`, which the `breaks` template
  uses. It says "it ended", never "it ended early".
- **Windows can silence this app at volume 0 without muting it** (JOS-442). The mixer's slider is
  stored per program and per device, survives restarts and comes back with the device; the app's row
  shows only for some seconds after a sound. So "no sound, nothing muted, mixer empty" is this, and the
  answer is the Windows volume mixer. Owner: "we don't need any special audio debugging tools at all"
  (JOS-443). A failed sound load is never cached, and each failure is one line a minute in errors.log.
- The e2e suite makes no sound: every launch passes `--mute-audio`, which silences the output, not the
  code.

### Electron trust boundary (do not weaken)

- **One `WEB_PREFERENCES()`** in `src/main/windows.ts` builds the webPreferences of every window: the
  main window, every overlay and the tray's popover (`tray.ts`). Never write a second set.
  contextIsolation and webSecurity are on. nodeIntegration (also in workers and sub-frames),
  webviewTag, allowRunningInsecureContent, experimentalFeatures, enableBlinkFeatures,
  navigateOnDragDrop and spellcheck are off. They are stated even where Electron's default is the
  same: a default is someone else's decision.
- **`sandbox: false` is a packaging blocker, not a choice.** The preloads `require()` a shared chunk,
  and a sandboxed preload can load only `electron` and a few polyfills (measured: turning it on gives
  `module not found` and no `window.eq`). Nothing in the preloads needs Node, so `sandbox: true` (and
  `app.enableSandbox()`) becomes possible once `electron.vite.config.ts` emits each preload as one
  self-contained file.
- **Navigation, new windows and webviews are policed once,** from `app.on('web-contents-created')`
  (`hardenWebContents`), never per window: a window added later must not be able to miss it.
  `will-navigate` allows only the bundled renderer folder, or in dev the dev server's own origin.
  `setWindowOpenHandler` always denies, and hands only an allowlisted https URL to
  `shell.openExternal`.
- **That allowlist is the boundary, not a formality** (`EXTERNAL_LINK_ALLOWLIST`, `security.ts`). Links
  are built from wiki page titles (`shared/wiki.ts`), and an unchecked `openExternal` would let one ask
  Windows to run `file:///…exe`. Widen it on purpose or not at all. An entry is a host plus an optional
  path: write the narrowest that serves the link (owner, JOS-263). Today: the wiki hosts whole, because
  a wiki path is a title we cannot predict; the two repos' paths on github.com; and the two
  licence deeds of the wiki's text on creativecommons.org. The path is matched by segment (`…-companion-evil` is not inside
  `…-companion`) on the normalised URL, so `..` and `%2e%2e` are resolved before the check.
- **All permissions are denied** for every session (`hardenSession`); this app needs none. The pure
  policy is in `src/main/security.ts`, pinned by `tests/security.test.mts`, which never skips.
- **A string from a window that reaches `join()` is validated at the IPC handler** (`sounds:getData`'s
  pack id goes through `isSafePackId`), not trusted because today's only caller is our own page.
- **`img-src` never lists `https:`.** Pictures load from the app, `data:`, `blob:` (main window only)
  and `eqimg:`; the cursor page allows `data:` only. That is what makes "every downloaded picture is
  cached" true. The fix for a picture that will not load is to send its URL through the `eqimg://url`
  route, never a wider policy.

## World-model laws (hard-won; do not relearn these)

They say what the fold means. Where one names a file or function without a path, it is in
`engine/crates/fold/src`. The rules of the meters, pets and crawls are in
[combat.md](docs/community/agent/areas/combat.md).

1. **Messages over inference.** Casts, targets and endings come from explicit lines (landing on you or
   others, wears-off, "Your illusion fades.", resists). An estimate is a countdown on screen only.
   Anything inferred is labelled inferred; never silently guess.
2. **Names are dirty: canonicalise at the boundary, show them raw.** Keys ignore case (`idKey`): a
   death line writes `a rat` where a damage line writes `A rat`. Strip a spell's rank (casts say
   `Swift Like the Wind I`, fades have no rank) and an item's ` +N` only where things are counted.
   Strip a leading a/an/the to match a boss. Our own labels are dirty too: the world model adds a
   ` (N)` ("the 14th capturer this session") that no log line has; `mob_key` strips it.
3. **Shared messages are the norm.** 123 families of spells share a wears-off sentence ("Your speed
   returns to normal." is nine hastes). The parser carries the candidates; the model picks by what is
   active and what you cast.
4. **Entities, not names; disposition, not identity.** A buff is (spell, entity). "Pet" is not a
   class in the data: you are drawn first, others second. A broken charm keeps the entity and its
   buffs, and charming the same name again without a death or a zone is the same entity.
   - **How many summoned pets.** Before Rulers of Kunark (2026-12-08) one: the new pet's claim is the
     only sign that the old one is gone. Since then up to three, or the number your own limit line
     states (`combat/petcap.rs`), and a claim
     retires one only when the owner would hold too many. A charm retires nothing in the combat model.
   - **The claim triggers it, not the summon** (JOS-188): an upgraded pet is a new name. Every route
     to a claim goes through one `bind_pet_claim`; a second path is a retirement one model forgets.
   - Retired is not deleted: the pet keeps its points and only stops being yours from then on.
   - At a zone line you and your summoned pet keep buffs; charmed pets and hostiles are left behind. A
     death retires.
   - **An ending we could not see is censored, never counted** in a duration. Never track a buff we
     did not cast (a 10 s cast window or a Quick Buff burst); the opt-in exceptions are in
     [buffs.md](docs/community/agent/areas/buffs.md).
   - **A healer of yours is not always a player** (JOS-48): your own lifetap prints `<mob> healed you`,
     and filing that mob as a player deleted every pet swing at it. A name you have damaged is a mob
     (`ever_struck`). "Anything that ever fought us" was measured wrong: a mind-controlled healer hits
     you first. Being hit happens to you; hitting is what you do.
5. **Aggregates lie; derive from identities.** AA earned is the net allocation (the newest purchase
   per ability and rank, without free grants) plus unspent (the last "You now have" minus later
   spends). Adding up the gains counts a respec's refund twice. Durations: the database, else a
   recency-weighted MAX (a median reads low, because of samples cut short).
6. **Say what the log cannot say, and never invent it:** main hand or off hand; double and triple
   attack (extra swings print nothing; `combat/rounds.rs` infers them by source, verb, target and
   second, one by one only for verbs with a reuse timer, and as a labelled rate for weapon verbs); your
   own Rampage; an item picked up off the ground; the end of most self buffs; a mob's hit points.
   A live fight is named after the mob in front of you; a finished one after the mob that took the most
   damage. Both keep the `+N` for the others (`encounter_name`).
7. **Encounters close on evidence:** every engaged mob dead plus 5 s; your live mez holds the fight
   open; 60 s idle is the fallback for a mob that fled. What else holds or closes one, and what DPS
   divides by (the fight's clock unless the player picks another), is in combat.md. A zone change
   finishes the zone's total and keeps it in a capped history without its per-event ring
   (`ZONE_HISTORY_CAP`), so an earlier zone can still be picked.
8. **A miss and a resist are first-class and carry no damage.** They get the same attribution as
   damage (you, pet, incoming) and no amount, so every total stays the same. The tripwire, per source:
   the sum of the category totals equals the source total. Hit % is hits over hits and misses; resist %
   is resists over casts and resists. Neither opens or extends a fight: before the first hit they count
   for the zone only.
9. **One time base per chart.** Vertices, markers, axis and hover all read one `{t0, t1, bucketMs}`;
   samples sit at bucket centres; a live window moves in whole buckets. Mixing an index-based and a
   time-based mapping put markers a bucket off, and a wall-clock window made them swim. Canvas is never
   the answer to arithmetic that disagrees. Hover uses pointermove and pointerleave only and does
   nothing while a button is down; a drag owns down, up and cancel.
10. **Intervals that can be revised are joined when read; nothing stamps their ids.** Class-combo
    intervals change after a later `/who` or a correction, so ask by time (`comboAt`,
    `groupByCombo`). Stored corrections are keyed by time; an interval's id never leaves the renderer.
11. **An "only with X" claim depends on the rate.** "Never fired without X" needs enough time without X
    to expect at least 3 firings at the lane's own rate, never a flat number of swings. A lane that did
    fire without X settles it. Two states active for the same firings say so together.
12. **A different name in another source is knowledge, never a fuzzy match.** Log, mob catalogue and
    map files disagree by name (The Ruins of Old Paineel is The Hole). `shared/zones.ts` is the one
    hand-checked table. A closest match would join zones that are different. A new gap gets a checked
    row.
13. **A gap between two deaths is an upper bound, not a measurement** (JOS-194, `shared/respawn.ts`).
    It is the respawn plus your delay, so the smallest gap wins and prints as `≤` with its sample
    count. Your typed number comes first, then your kills, then the wiki (few pages state one). A clock
    at zero says **due**, never "spawned". How the wiki's time and your gaps combine, shared names and
    tiers are in [timers.md](docs/community/agent/areas/timers.md). The rest of the law:
    - A gap counts only when both deaths fall in one stay in the zone (any zone line ends a stay).
      Two deaths of one name within 60 s are two mobs in one pull.
    - **Watching is opt-in per mob, and the display is per zone** (owner): names repeat so much that a
      clock nobody asked for is about a mob the app cannot identify. The zone is part of what is shown,
      so a zone line raises the module's revision.
    - **A clock yields to the log naming the mob** (owner). A newer `seenTs` reads **UP**, above every
      countdown. It comes from parsed events, never from a text scan, and a corpse is not a sighting.
    - **A sighting never moves the schedule.** It proves the mob is up, not when it spawned. "Start
      clock here" does that, on a click, for this session.
    - **Unwatch is on the mob wherever you meet it** (owner), through one channel
      (`respawn:unwatch`). It takes the name off and keeps the rest, so watching again gives the same
      clock.
    - **A watched row never vanishes;** only its "seen" state ages out. The overlay has no editing.
    - The committed wiki time keeps the page's own words beside the seconds (`--reparse` works them out
      again without the network).

## The fold checkpoint

A launch resumes from a saved engine state instead of reading the whole log. The rules are in
[engine-and-log.md](docs/community/agent/areas/engine-and-log.md), "The fold checkpoint", and the
design in [the plan](docs/community/plans/2026-12-05-engine-checkpoint.md), with why the original's older
checkpoint was removed (JOS-230). Never seed a fold with what it will derive again (JOS-231).

## Log-format quick reference (all validated against the real log)

The committed fixtures (`tests/fixtures/*.log`) and their tests are the authority on line shapes. Here
are the ones that surprise. The parser is `engine/crates/eqlog/src/parse/`.

- **Melee verbs conjugate:** "You slash" and "slashes". Missing `smite` and `cleave` once hid 22% of
  all damage. The modifier in brackets can hold several: `(Riposte Slay Undead)`.
- **A verb that names a class skill gets its own lane; a weapon verb does not** (JOS-77, JOS-81).
  `melee_skill` (`parse/combat.rs`) splits off Backstab, Bash, Kick, Frenzy, Flurry, Cleave (WAR),
  Smite (PAL), Ranged and Strike; slash, pierce, crush, hit, slice, claw and gore share "Melee". The
  table is written by hand against `classes.json`, never a matcher over spelling. The proof differs per
  lane (counts in [combat.md](docs/community/agent/areas/combat.md)), and all kept law 8:
  - Smite: skill-ups tick under the name `Smite`. A spell called `Smite` exists too, and the two must
    never merge.
  - Ranged: `shoot` ticks under `Archery`. The verb is the only discriminator; no thrown lane exists,
    since no line for one was seen.
  - Strike: every monk special prints it. The verb earns the row; a name comes only from the state line
    below, never from the first special of the class.
- **Special attacks print no verb of their own.** Dragon Punch, Eagle Strike and Tiger Claw print `You
  strike …`; Round Kick and Flying Kick `You kick …`. The game names the live one once: `You will now
  use <X> while auto attacking.` or `… instead of <Y> …`. So the lane's name is state
  (`combat/others.rs`). `Slam instead of Bash` is refused: the lines cannot be told apart.
- **A heal without a number** (JOS-86, the monk's Mend): `You mend your wounds and heal some damage.`
  It is its own kind, `healUnstated`, with no amount at all, and enters no sum; a heal of 0 would be a
  lie. First person only.
- **Zone:** `You have entered X.` Refuse the false zones ("an area where levitation…"). **The zone name
  is the only line that states a difficulty** (JOS-166; `zone_tier`): `(Awakened|Adaptive|Fused|Refined)`
  is d1 to d4; `- Solo` or `- Group N` without an adjective is d0, the base instance with a weekly
  lockout; a bare name is the open world, no lockout; an unknown adjective is unknown. A bare name can
  still be an instance: the creation notice settles that (JOS-521). Only the five difficulties count for
  a weekly raid rung.
- **Loot** (the lines that put an item with you): `--You have looted X from Y's corpse.--`; `… and
  stored it in your` Dragon Hoard, tradeskill depot or currency; `… sold it for <money|free>.`; and `You
  have fashioned the items together …`.
- **AA:** gains `…gained N ability point(s)! You now have M` (M is unspent). A spend prints the ability
  in quotes for rank 1 and `improved X <rank>` from rank 2 up, so one line is one rung of a ladder
  (`shared/aaLedger.ts`). Cost 0 is a free grant. A respec prints the purchases again and no refund. Not
  read on purpose: `completed achievement` (it repeats a gain) and `You activate X.` (AA, disc or
  poison look alike).
- **A class skill grant uses the AA verb:** `You have gained the ability to use <Skill>.` It has no
  ` at a cost of`, and that is what keeps it out of the AA spends.
- **Resists, three shapes:** `<target> resisted your <Spell>!`; `<target> resisted <caster>'s <Spell>!`
  (test yours first: 712 spell names contain `'s`); `You resist[ed] <mob>'s <Spell>!`. Show the rank,
  key without it. Misses: `tries to … but misses!` and its dodge, parry, riposte, block and absorb
  forms.
- **Stances:** two groups that exclude each other within the group. `You assume a/an X stance.` and `You
  begin reciting the X invocation`. "begin to change your …" is not a state.
- **Quick Buff** (AA): `You activate Quick Buff.`, then a burst of landings with no cast lines.
  Permanent Illusion (AA, known from its purchase) makes your own illusions permanent; an entity has one
  illusion, and `Your illusion fades.` removes any.
- **That burst is the only line that names your group** (JOS-85): two or more `You healed <X> … by
  <Spell>.` in one second. It proves who received it, not who is in the group, so a name counts only
  after `You gain party experience!` in the same session. It is the weakest rung, `buffed`, in
  `modules/roster.rs`.
- **Whose summoned pet:** pets have random names and cross zones; charmed ones do not. Three claims:
  - `<Name> told you, '… Master.'` The pet says it only when ordered (JOS-47). It binds from there on,
    never back.
  - `<Name> says, 'My leader is <You>.'`, the answer to `/pet who leader` (JOS-52): the exact sentence,
    never a `/leader/` pattern. Your name in it is the whole guard. The say is public and can be forged;
    accepted.
  - Your own pet-only buff landing on it (JOS-188): your cast arms it, one landing uses the arm up, and
    the landing's candidates must hold that spell. Every model hears of it, not only the meter
    (JOS-454).
  - A pet neither ordered nor buffed stays unknown (owner, JOS-49): the answer is to order it once. The
    meter says so in one sentence after a summon, for 45 s, then keeps quiet for 5 minutes
    (`combat/petnudge.rs`, JOS-258). It coaches and never adopts: the unbound pet's damage is still not
    yours. A claim from a name ever seen charmed arms the charm again, never the permanent bind.
- **Experience:** `You gain (party )?experience!( (N.NN%))?` The percent is a step of the current bar.
  None stated means the level cap: undefined, never 0. The line comes before its kill's line in the same
  second (4,887 of 4,909), so it joins the next credited kill.
- **Your `/who` row** states the loadout; it is matched to the character's name, never a constant.
  Skill-ups: `You have become better at <Skill>! (n)`. The wiki and the client name skills differently
  (`1 Hand Slashing`, `1H Slashing`): `classes.json` has the aliases.
  **A `/who` row is the truth at its time and inference never outranks it** (JOS-192, JOS-287). An
  interval may not contradict a row it covers, nor reach back over evidence against it. Two rows are two
  statements: a merge may move or absorb an inferred boundary, never a `/who` one
  (`modules/combo/intervals.rs`).
- **`Your <item> shimmers briefly.` and `feels alive with power.` are a worn focus,** not a cast from an
  item (JOS-79). They say nothing about class.
- **Feign Death prints only its failure:** `<Name> has fallen to the ground.` (owner; the wiki's Monk FAQ).
  No line says it worked. The line is the same for anyone nearby, so a group mate's failure fires the
  `feignDeath` alert too.
- **A tell's tense says who sent it** (JOS-69): `tells you` is a player, `told you` is the game. The
  capital does not (`A gorgon told you, …`). There is no tell event in the parser and the scrub drops
  speech, so the `tells` alert is a raw trigger and its test makes up the sentence. The Chat tab reads
  tells itself (`modules/chat_parse.rs`).
- **Slows are a family, not a name** (JOS-69): the spell changes as you level, and on you the sentence
  names the family only. `Your speed returns to normal.` is hastes, not a slow. The roster has two sides
  (JOS-233, `SLOW_LADDERS` in `src/shared/alertGroups.ts`): both Largo's binding songs are on the mob
  side only, because on you `The strands fade away.` also ends a good buff. The wider binding line
  has no ruling and stays silent.
- **Charm and mez are families too** (JOS-84). `Your <spell> spell has worn off of <mob>.` is one
  sentence for a charm ending, a hold ending and an ordinary fade; the spell's name decides. Charms come
  from the effect list (`charm_roster`, stems as fallback), holds from name stems (`cc_stems_test`). **A
  message family is not an effect family:** Solon's Bewitching Bravura has the mez words and is a charm
  (JOS-200); Largo's songs are movement debuffs, not holds (JOS-225). Adding a member is a claim about
  the game with log lines behind it, never a way to quiet an alert.
- **Which window a timer belongs to is decided by the spell, never by its target** (JOS-213). Calm
  spells are Beneficial, yet what they time is a mob's state, so `calmsTarget` sends them to the debuffs
  window. "The target is a mob" was tried and sends real buffs there. A pacified mob can be killed.
- **The friend system announces nothing** (JOS-69): no login or logout line. `/who` rows are the only
  source ([overlays.md](docs/community/agent/areas/overlays.md), "Friends online").
- **Motes** arrive in ordinary loot lines: `Mote of <tier> Potential`. Nothing in the game's data ranks
  the ten tiers.
- `LogEvent.raw` begins with the `[timestamp] `: a raw alert regex anchored with `^` on the sentence
  never matches. Anchor on `\] `.

## Data sources

- **Scraper etiquette (LAW):** these are fan-made sites. One request a second at most, in bulk through
  the site's API where there is one (MediaWiki `prop=revisions`, 50 pages, `maxlag=5`), back off on 429
  and 5xx and obey Retry-After. A `maxlag` refusal arrives as HTTP 200 with an error body, so it needs
  its own retry. A script can be run again: cache hits skip the network and a partial run resumes.
  Every request goes through `scripts/sources/wikiApi.ts` and into the ledger
  ([wiki-usage](docs/community/wiki-usage/README.md)). How to refresh each file:
  [DATA_REFRESH.md](docs/community/agent/DATA_REFRESH.md).
- A quest cell on the wiki is read by its `<li>` items: splitting on `<br>` dropped the last items
  without a hint.
- **An item or mob the committed data lacks** is looked up on the wiki by the app, politely and one at a
  time, and kept in userData, misses included. The engine has no network.
- **The wiki art ships in the box** (JOS-198, `src/main/bundledImages.ts`, `resources/wiki-images/`):
  item icons and boss portraits are committed, because a build must not depend on two volunteer wikis
  being up. `npm run fetch:images` makes them again with `manifest.json`. Files carry the cache's own
  name (`cacheFileName()`), so the bundle and `<userData>/image-cache` cannot drift.
  `electron-builder.yml` names `resources/wiki-images/**`, never `resources/**`. A source build without
  them works and fetches. Credit is part of the feature: both wikis are named in the app and the README.
- **No picture the app fetches is ever fetched twice** (`src/main/imageCache.ts`): no expiry, no
  eviction; written only if the bytes are an image, and atomically. A refusal is remembered in memory
  only, and only when the host answered; a network failure is not. `eqimg://item/<id>` serves icons;
  `eqimg://url/<encoded>` has a strict list of hosts (exact hostname, https only). Never widen the
  page's policy instead ("Electron trust boundary").
- **Sound packs** come from the og-packs registry (peonping.github.io/registry). The one shipped default
  (`alan-rickman`, pinned to a commit and a SHA-256 of its files) is not in git; the app fetches it at start and honours a deletion
  ("Alerts"). `migrateAlertSounds` moves alerts off retired packs. Pickers start from the preference,
  never from `packs[0]`.
- **The player's own sounds: `my-sounds` is a reserved pack with its own folder** (JOS-68),
  `<userData>/my-sounds/`, beside `soundpacks/` and not in it, so no registry pack can collide. The file
  is copied and its id becomes the file name (`userSoundId()`), so moving the original never mutes an
  alert and no text of the player's reaches a path. Main shows the file dialog; no absolute path crosses
  to a window. A missing sound falls back to the default's line. Removing one names the alerts that use
  it and leaves them alone. Limits: `shared/userSounds.ts`.

## UI conventions

**How it looks and what it says is in [STYLE_GUIDE.md](docs/community/agent/STYLE_GUIDE.md).** Read it
before changing anything a player sees. Rules that code comments cite by name as being here are there
in full:

- NO EM DASHES IN USER-FACING COPY; SAY WHAT THE LOG DID, NOT WHAT WE DID TO THE NUMBER: "Words".
- NOTHING IS HIDDEN WITHOUT A WAY BACK: the section of that name.
- WHICH CONTROL: "Which control".
- State, never process: "Principles".
- TOOLTIP AND CAVEAT DIET: "Hovers and links".
- Formatting (rates, totals, dates, tier chips): "Numbers and dates".
- A growing list lives in a FIXED-height scroll box: "Tables and long lists".

What stays here is how the UI behaves.

- **Back means where you came from, and there is one mechanism for it** (JOS-43): the origin stack in
  `navOrigin.ts`, fed by the `useAppRouting` openers. A link to a place parks the tab it leaves; a plain
  opener, a manual tab change or a drill inside a tab clears. Never add a `cameFrom` prop to a view: five
  of them are five opinions. A Back control names where it goes. It lasts for the session.
- **The mouse's Back button presses the Back control on screen** (JOS-201, `backTargets.ts`): the
  innermost registered one wins, and each registers the same action its button runs
  (`useBackTarget`). The input is an `app-command` listener on the main window (`src/main/appBack.ts`),
  because Chromium takes the button before the page does. No global shortcut, no mouse hook, nothing
  while EverQuest is in front. Forward works the same way. More rules:
  [app-ui.md](docs/community/agent/areas/app-ui.md).
- **A view unmounts on every tab switch, so `useState` in one is a promise you cannot keep** (JOS-90,
  JOS-97, JOS-116). What the user set on purpose goes in a renderer preference (`eq.<feature>.*` in
  localStorage) or above the tab switch. An effect cannot tell a click from a mount, so a reset belongs
  in the change handler. A stored value that no longer fits degrades, never errors. Prove it with a spec
  that navigates away and asserts the view was GONE first (`sky-filters` is the template).
- **Search:** the input echoes instantly; filter on `useDeferredValue`; work out a lowercase `searchKey`
  once per data change; window a long list of fixed rows with `lib/useWindowedRows`, cap and page one of
  uneven rows. These surfaces are render-bound: no workers, no databases.
- **Hydration is a state, and the UI must show it.** While the log is read every snapshot is about the
  past. `CombatSnapshot.hydrating` shows a quiet "Reading log…", never a meter that seems live.
- **Fight or Overall is a scope the player picks, never an automatic switch.** One filter,
  `scopeOptions()` in `dashboardData.ts`, serves the Combat tab and every meter overlay, so a fight meter
  cannot show zone data. Between pulls the last fight stays, labelled as last; with no fight there is an
  empty state. Switching to the zone by itself was tried: it moved the ground under the player.
- **A celebration fires once per live transition;** the first state after a load is a silent baseline,
  and a manual action never celebrates. A switch of character must deliver a snapshot, never a delta: one
  delta with the incoming history celebrated all of it (JOS-60). Do not cover that with a time window;
  do not send the delta. A repeat boss kill counts (owner: "every time is worth celebrating"), when it is
  credited to you: the log's experience line joined to the kill (`KILL_EXP_JOIN_MS`). A group mate's
  blow counts, a passer-by's does not.
- **TWO TEXT SIZES, two mechanisms** (JOS-123). The main window has an Electron zoom factor on fixed
  steps (`shared/uiScale.ts`). An overlay has its own `textScale`, a CSS zoom on its content only, so its
  header still fits the real window width. A line drawn beside the content goes in `ScaledContent`; Map
  pins scales names and notes, never a mark's place (`tests/overlayTextInScale.test.mts`). Never give the
  main window a `textScale` or an overlay a zoom factor.
- **A colour the user picks reaches a style property** (JOS-125). `normalizeRingColor` takes `#rgb` and
  `#rrggbb` and nothing else, so a settings file can never write CSS. One function, `ringStrokeColor`,
  makes the drawn colour. Its transparency and shadow are not settings.

## Shipping

- Releases: [RELEASING.md](docs/community/RELEASING.md) and the community-release skill;
  `.github/workflows/community-release.yml` builds on a `community-<version>` tag.
- **After any `npm ci` or `npm install` run `npm run deps:electron`.** `.npmrc` sets
  `ignore-scripts=true`, so no dependency's install hook runs (that is how npm attacks arrive), and
  Electron's download is a step of its own. `npm run <x>` is not affected.
- **Least privilege in the workflow:** `permissions: {}` at the top; only the `release` job may write.
  Never fold the checks or the build into it, and never run npm in it: it publishes files the `package` job
  hands over. The signing secrets belong to `package` alone. Every `uses:` is pinned to a commit SHA, because a tag can move; get
  the new one with `gh api repos/<o>/<a>/git/ref/tags/<t> --jq .object.sha`. Releases also publish
  `SHA256SUMS.txt`.

### Installer architecture

- `npm run dist` is `electron-vite build`, `build:engine`, then electron-builder's NSIS (`electron-builder.yml`). **The
  per-user install is load-bearing:** `oneClick: true, perMachine: false` installs under
  `%LOCALAPPDATA%\Programs` with no UAC prompt, which is what lets an update install itself and restart.
  Never flip perMachine.
- **The engine ships signed, and the shape of its entry is what signs it** (JOS-473).
  `npm run build:engine` builds `engined.exe`; `extraResources` copies it to `resources/engine/`, outside
  the asar, where it can run. The entry must be a folder with a one-name filter: a `from:` that names the
  file ships it unsigned. electron-builder only warns when the binary is missing, so `build:engine`
  checks. `tests/enginePackaging.test.mts` pins it.
- **Windows 10 gate** (`customInit` in `build/installer.nsh`, JOS-32): one message, then quit. Not
  `preInit`, which would also stop the uninstaller. An unmanifested process is told it runs on Windows 8;
  only NSIS 3's default `ManifestSupportedOS` lets the truth through, so test again if electron-builder
  sets that. `/SD IDOK` keeps a silent run from waiting.
- **An older installer asks before it replaces a newer install** (`eqAskBeforeDowngrade`, also in
  `customInit`): No by default, and a silent run answers Yes. Under Wine the "app is running" check is skipped (`customCheckAppRunning`).
- **Add/Remove Programs:** the entry is under `HKCU\...\CurrentVersion\Uninstall\<GUID of the appId>`, so
  search by DisplayName. `customInstall` copies InstallLocation there. Our file is included before
  `UNINSTALL_REGISTRY_KEY` exists; use `UNINSTALL_APP_KEY`. The other compiles and then dies with
  0xC0000005.
- **An installed app with files and no uninstall entry is a race.** The uninstaller deletes the files
  first and the keys last, and runs from a copy in %TEMP% while the process you waited for has already
  ended. After an uninstall, wait until the folder and the key are gone before installing again.
- **Uninstall asks before it deletes settings.** `deleteAppDataOnUninstall` stays false; the only
  deletion is `customUnInstall`: "Keep your settings and history?", Yes by default, and No removes
  `%APPDATA%\everquest-companion-test`. A `/S` uninstall never asks and always keeps. It must never reach
  `%APPDATA%\everquest-companion` (the original app), `everquest-companion-dev` or `eq-tools`.
  `${Silent}` is useless there (oneClick sets it after its own dialog): read `/S` from
  `${GetParameters}`.
- **First run stands on its own:** the sound pack fetches itself, the data is in the bundle, the
  EverQuest folder is found from the environment, the registry, then the drives. No logs is a quiet empty
  state, never an error.
- **Finding the folder starts no other program** (JOS-184): registry and drives are read in-process
  through koffi (`src/main/log/winRegistry.ts`), never `reg.exe` or `wmic`, which antivirus scores on.
  `fixedDrives` skips mapped drives that are offline (`tests/eqDiscovery.test.mts`).
- Updates and dependencies: [app-build.md](docs/community/agent/areas/app-build.md).

### Product identity + channel isolation (Task #58)

- The names an installer or updater matches never change; the list is in RELEASING.md and
  `electron-builder.yml`, pinned by `tests/communityIdentity.test.mts`. The install folder and the
  updater's cache come from package.json `name`, not productName. "CE" is display only.
- `src/main/channel.ts` decides the channel and must be the first import of `index.ts` that does
  anything (only the clock stamp `bundleStart.ts` is above it), before electron-store is built. Nothing else writes a userData path: everything asks
  `app.getPath('userData')`.

  | channel | when | userData |
  |---|---|---|
  | prod | `app.isPackaged` | `%APPDATA%\everquest-companion-test` |
  | dev | not packaged | `%APPDATA%\everquest-companion-dev` |
  | e2e | `EQ_E2E=1` | a temporary folder (`EQ_E2E_USER_DATA` or `mkdtemp`) |

- Chromium keys the single-instance lock by that folder, so the installed app, the dev app and the
  original app can run together. When a second instance quits, check the channel; never weaken the lock.
- **One-time copy** (prod and dev, never e2e): when the channel's folder does not exist and the original
  app's `%APPDATA%\everquest-companion` does, a list of files is copied and `migrated-from.json` written.
  The old folder is never changed. A later addition to the list is topped up once
  (`userDataSeed.ts`; app-build.md, "Updates").

### Settings migrations (persisted store schema)

- **LAW: a commit that changes a stored shape ships its migration in the SAME commit.** Raise
  `CURRENT_SCHEMA_VERSION` in `src/main/storeMigrations.ts`, append a step to `MIGRATIONS`, add a
  fixture. A store written by any past build must load today, and updates skip many versions.
  `MIGRATIONS` is append-only: never renumber, edit or delete a shipped step.
- The version is a whole number inside the file, not the app's version: dev runs unstamped, so
  electron-store's own migrations fire in odd orders. No number means 1.
- The chain runs once at startup, before `new Store()`, so no reader sees an old shape. Do not fix shapes
  in the readers.
- **Startup never dies here.** An unreadable file is left alone. One that does not parse is set aside and
  the app starts fresh (app-build.md, "Stored settings"). A step that throws keeps what succeeded and
  tries again next launch. Before the first write the original is copied to
  `<name>.v<from>.backup.json`, once per version.
- **A file newer than the build** is backed up and left alone: no step back, no reset. Every reader has a
  default for a missing key, and unknown keys survive a rewrite. `tests/storeMigrations.test.mts` drives
  all of this with the real old shapes.

### Overlay windows

Each overlay's own rules, sizes, Linux and hotkeys:
[overlays.md](docs/community/agent/areas/overlays.md). The rules for every overlay window:

- One `overlay.html` bundle; the kind comes from `?kind=` (`OVERLAY_KINDS` in `src/shared/types.ts`).
  Each kind has its own stored config under `overlays.<kind>` and all can be open together. Every overlay
  IPC channel takes the kind first. The overlay bundle has no MUI. Stored bounds always win over a
  default.
- A meter overlay's drill is part of its config, so a locked window still shows it; an id that is gone
  shows the first level and is not cleared.
- The toast and the con card open by default; every other kind starts closed. The toast has no sound of
  its own: the seeded alerts speak on the same events.
- EverQuest's own "Fullscreen" is a borderless window (owner, JOS-375), so an overlay can lie over it.
- **Scrolling and click-through cannot both be true of one pixel** (JOS-138). A locked window forwards
  mouse moves only; a wheel turn goes to the game. So a strip over the scrollbar (`SCROLL_GRIP_W`) takes
  the mouse while the pointer is on it, and only while the rows overflow. The event log and the buff
  windows take it over their whole window while hovered.
- **The smallest overlay size is one measured rectangle** (`OVERLAY_MIN_SIZE`, 140x90; JOS-278), so a
  window can never be dragged tiny and lost. Change it from a measurement
  (`tests/e2e/overlayMinSizeSteps.mts`), never by choice. The one exception is the stat line's height.
- **A bar on a timer row is a claim** (JOS-89). A stated duration counts down. One that nobody states
  counts up, with a `+` and no bar. One this log taught us is not stated (`durationSource`). What counts
  as stated is in buffs.md. A crowd-control wear-off does not reach the buff's own fade, so the overlay
  corrects that itself (`endedByCc`).
- **Buffs and debuffs are two windows over one model** (JOS-119). `buildTimerRows` runs once and
  `timerRowSurface` routes each row. Test trap: `setBounds` called from main raises no `moved` or
  `resized`, so a test of saved bounds writes through `overlay:setConfig`.
- **A hidden window cannot paint, so `hide()` is never how you clear one** (JOS-120): `show()` brings its
  last picture back. Clear before you hide, or, for a state that ends in a few hundred ms, empty it and
  leave it visible (`ringDisposition` in `src/main/presenceProtocol.ts`: `idle` against `parked`). When a
  slow poll gates a faster consumer, the ratio is what matters, not either period.
- **Native code and threads** (JOS-182, `src/main/presence.ts`). The watcher for the game window was a
  hidden `powershell.exe`, which antivirus took for a thief; it is a worker thread calling Windows
  through koffi.
  - A native dependency must bring prebuilt N-API binaries as ordinary npm packages, because install
    scripts are off and nothing is compiled (`.npmrc` header).
  - Never `worker.terminate()` a thread that may be inside a native call: it aborts the whole process.
    Ask it to stop by message.
  - Taking work out of a child process must not put it on main's thread. A worker is its own bundler
    entry, because `new Worker(path)` loads a file.
- **Graphics compatibility is two settings, and neither is instant** (JOS-40, `shared/graphicsPrefs.ts`;
  `auto`, `on` or `off`). Safe mode (`app.disableHardwareAcceleration()`) must be called from
  `index.ts` at module level, before `ready`, so it applies at the next launch; `EQ_DISABLE_GPU=1` forces
  it for one. Opaque overlays (`OPAQUE_OVERLAY_BG`) apply when an overlay is next opened. The cursor
  overlay is never opaque; a card that comes and goes is shown only while it has something. Neither
  setting joins a shared settings profile: they describe one PC's driver.
- **Wine** (JOS-31, JOS-352, `shared/wineDetect.ts`). `resolveGraphics` is the only place that decides:
  `EQ_DISABLE_GPU`, then the player's choice, then detection, then off. Detection must be conservative,
  since a false hit costs a Windows user the GPU: Wine's own tools in `system32` by exact name, or the
  variables Wine's ntdll sets, not `WINEPREFIX`. Under Wine `auto` means safe mode **off** and opaque
  overlays on: safe mode uses Microsoft's WARP, which Wine lacks, and the window stays white. Two flags
  (`--disable-direct-composition`, `--in-process-gpu`) go with it, only when Wine is detected, never by a
  preference, because the second gives up crash containment. Why the GPU process crashes there is unknown:
  measure again when Wine or Electron moves.
