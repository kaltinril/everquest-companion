# The engine, the log and the files beside them

Read this before anything that reads the game log or another game file, before adding an engine module or a
saved engine state, and before keying anything to a character. The architecture and the log's line shapes are in
[AGENTS.md](../../../../AGENTS.md); counts are in [MEASURED.md](../MEASURED.md). Related:
[reading-log.md](reading-log.md) (what the player sees while the log is read), [log-archive.md](log-archive.md),
[performance.md](performance.md) (speed and memory baselines).

## One reader of the log: the engine

- Only the engine reads the live log for its lines. It reads the log once at attach and then tails it from its
  kept offset. Main, windows and workers never open it for lines: a feature that needs log data gets an engine
  module, or a field of one, and reads it with `module.snapshot`.
- The owner, 2026-12-05: "we shouldn't be rereading the entire log if we can help it, for anything, ever", and "we
  should only have 1 thing read the log file, and then the parts of the app all consume that, we do NOT want 2, 3,
  5, 10, 100 things reading/tailing the log file".
- A consumer keeps what it took and asks again only when the module's cursor moved (`gapSourceMoves.ts moveCount`).
- One parser per side for each kind of line. Faction lines: `gaps_trade.rs faction_of` in the engine,
  `factionLog.ts parseFactionLogLine` in TypeScript.
- Main still opens the log in these places, each measured (2026-12-05, a 99 MB log) and left on purpose. Look for
  a new full read before adding to the list:

  | Where | Reads | Why it stays |
  | --- | --- | --- |
  | `logArchive/capture.ts`, hash of the captured bytes | the whole log once per archive, 136 to 226 ms | the only witness that the moved file is the captured one; a running hash in the engine would cost about 42 ms at every attach |
  | `switchNudge.ts`, other characters' logs | 64 KB of each once per run, then 0 bytes per poll | the engine would read the same bytes and add a round trip |
  | `logArchive/history.ts logWasPutBack` | 64 KB, 0.7 ms per archive status | a cache cannot prove the same answer |
  | `tooLargeLog.ts` | 64 KB once per log per run, only after a "too large" refusal | rare |
  | `log/characterLogs.ts` | no log bytes, a folder listing, 0.4 ms | its callers run before the engine is up |

- To measure what main reads: on scratch copies of the Logs folder, wrap `fs.openSync`/`open` and
  `fs.readSync`/`read` and call `syncBuiltinESMExports()`, so every byte is counted by path.

### Faction lines (`factionLog` module)

- It serves a raw tail of the last 25 hours, the totals at the newest eight dump receipts older than that, and the
  whole-log total. Reading after new lines costs 0 bytes and 1 to 3 ms; the old way read 33 to 100 MB.
- A dump with no receipt near it that is older than the tail has no exact total. The answer is then said to be
  incomplete ("at least").
- A receipt is older than the tail by its time, not by its place among the lines. The last thing done in a session
  is often a dump, with no faction line until play resumes a day later.
- After an archive in the same session the engine still holds the archived lines, so a capped faction's `hits`
  counts each cap line, where the ledger counts a run of them as one. After a restart the ledger answers.
- The faction alias table exists twice, in TypeScript (`ACHIEVEMENT_FACTION_ALIASES`) and Rust (`FACTION_ALIASES`);
  `tests/factionLogEngine.test.mts` holds them equal. `tests/factionLogFixture.mts` is a hand copy of the Rust module:
  change both.
- Known difference: the engine reads a faction message only at the start of a line, so a chat line quoting one does
  not count. An archive read from the log itself matches it anywhere in the line.
- When what the module serves changes, make the expected answers again from the TypeScript model; the Rust test must then pass unchanged.
- `faction_of` reads any capped word but "better" as the bottom; TypeScript wants "worse". The log prints only those two.

### What left between two exports, and the `/who` before one (`exportWitness` module)

- It serves the copies destroyed, offered and sold, each with its time, the character's own `/who` rows with their race
  (the last 100,000 lines only), and how far back it covers. It uses the parser's events; `combo` keeps no race and the
  Auction House and crafting modules keep only sums.
- An inventory read never waits for it. At a launch or a character switch the export is read before the engine knows the
  new log, so the read stores what waits (`inventoryStorages.unjudged`, a pending loadout's `whoUnread`) and
  `main/inventory/exportWitness.ts` asks once the engine is live and has read the log as far as it was written.
- An answer is used only if the engine still serves the same character. What waits is saved, so a closed app, a switch or a
  dead engine loses nothing. Until the answer the Inventory tab shows no card for that export and no new "probably moved".
- No evidence is not evidence of none. When the two exports reach back past the engine's first line, past a line it let go
  for room, or into an archived log it did not read, the rule is not applied and the earlier guess stays.
- `tests/exportWitnessFixture.mts` keeps the old TypeScript reads as the reference for `tests/fixtures/export-witness.expected.json`,
  which the Rust test reads too. Change a line's pattern in both. One known difference: the engine reads `You offered 1,000 …`.

## The tail

- A log that got shorter is not taken as new at once (`eqlog/src/tail_resync.rs`). The tail waits until its last
  bytes turn up, the size has been still for 1 s, or 10 s have passed, so a new log's first lines can come that much
  late. When the file's first line is older than the last line read, it is the old log being rewritten, and the 10 s
  do not apply: it ends on stillness, its last bytes, or a minute in all.
- The first line after a quiet spell waits up to 400 ms; while lines flow the tail polls every 40 ms.

## Parsing

- EQLogParser reads live EverQuest. It is a reference to check against, never a spec: only what the owner's own logs
  prove is changed (owner). The counts are in MEASURED.md, "EQLogParser review".
- `(Riposte Strikethrough)` is not a riposte: `parse_modifiers` drops the Riposte token, so no reader checks again. A
  defensive line with its own `(Strikethrough)` is still booked as the avoidance it names.
- `Wild Rampage` is left out of `taxonomy::PHRASES` on purpose: split in two, its `Rampage` keeps it out of the
  rounds.
- `X regains concentration and continues casting.` is not read, so a recovered cast is not put back.
- `Kind` and `Key` in `eqlog/src/event.rs` are at their complexity ceilings. Plan a table-driven version before adding
  a kind.
- Another player's `/who` rows reach main only as live fires of an app-owned alert (`whoWatch.ts`), so a replayed log
  never fills the friends list.

## A character is a server, not a name

- EQ Legends allows one character per server, and since Rulers of Kunark a character can have alias names. Every
  name on one server is one character. Owner: "all characters on the same server should share the same items etc,
  and we just need to stitch the logs togther".
- Never key anything on the log's own name. `characterId` (log/config.ts) gives the primary's `name_server`. In a
  window use `characterKey` or `primaryName` (shared/characterAliases.ts), and put a key built from the engine's
  `character` snapshot through `useAliasAware`. `${c.name}_${c.server}` in new code is the bug.
- What the game writes: an alias has its own log (`eqlog_<Alias>_<server>.txt`, no rename line) and its own
  `/outputfile` exports. The settings files stay under the original name (`<Name>_<server>_LO*.ini`,
  `UI_<Name>_<server>_LO1.ini`, `userdata/LF_<Name>_<server>.ini`). So an export may carry any name of the group and
  the newest wins; an ini file is looked up under the primary's name.
- `<Account>_characters.ini` splits one server's names by account. A name no account lists (a deleted character's log)
  stands alone. The same name on another server is another character: match name and server.
- The primary is the name with the game's settings files, then with stored progress, then seen first, then by name.
  Never by listing order.
- The engine reads every log of the group as one history, merged by time, and tails only the live one
  (`engined/src/ingest/stitch.rs`). Its state then holds several logs, so nothing may capture it as one log's archive.
- State kept per character goes through `useAliasAware` and the group's main name. Data saved under another name is read as a fallback
  and never moved or deleted.
- Trap: an automatic write must wait for `activeGroupKnown`. Before main sends the group, `useAliasAware` answers the alias's own name.

## The game's other files

- The owner asked for one shared way to build a character's file name and one way to read ini files: "we shouldn't be
  rolling our own reader code every new file".
- Names: `shared/characterFileName.ts`. A part with a dot or separator gives null: read nothing. Two spellings give
  'ambiguous': never guess.
- Reading: `main/gameTextFile.ts` (`findGameFile`, `readGameText`, `sameStamp`). It caps the size at 4 MB and reads
  Latin-1, or UTF-8 when the file has a byte order mark.
- Not moved to them yet: `ipc/macros.ts` and `ipc/spellSetFiles.ts` (they need the raw bytes for their hashes and
  backups, and each has its own copy of `gameFolder()`); `spellIds.ts` and `gapSpellFacts.ts` (their files may pass
  4 MB, measure first); `pickCharacterFiles` and `parseLogName` (own name patterns); and one ini section reader for
  `parseMapShown`, `parseSocials`, `parseSpellSets` and `parseHotbarSlots`.

## Cursors: how a window learns something moved

- Every watched module is fetched again on each cursor move, in every window. `loot`, `kills`, `consider` and
  `progression` move on nearly every kill, so nothing mounted on every tab may watch them. Serve the small fact from the
  engine instead, as `met` does.
- `met` must be registered after `kills`, which fills the slot they share. Its boss list is read from `bosses.json`
  when the engine is compiled, so a roster edit needs an engine build. `met.bosses` covers the live log only.
- `progression`'s cursor does not move when only the time does. The `logClock` module announces the time, and
  `withLogClock` puts it back. The main window does that for every reader; an overlay must use
  `useOverlayProgression`. Reading `progression` directly gives the time of the last kill, exp, loot, zone or level,
  not now.
- A module that publishes a field its own cursor ignores must be listed in `CLOCKED` (`ingest/kept.rs`), or the engine
  serves an old answer. A per-window list of modules must include `logClock` wherever `progression` is read.
- The meters wake on one cursor, `combat`. It is announced like a module and is not one: `module.snapshot` refuses it.
  A meter that must wake on something else needs its own signal; never go back to "any cursor wakes the meters".
- An overlay is sent only the modules it names in `eqOverlay.onModuleChanged(cb, moduleId)`. A listener that names none
  makes its window take every cursor. Ask for the first snapshot after registering the listener.
- A new overlay that reads a module must be in `MODULE_READING_OVERLAYS` (worldRebuilt.ts), or it loads once and never
  moves again.
- `useHeldModule(id, holdMs)` re-reads at most once per hold, but only while no plain `useModule` reader watches the
  same module.
- Two readers can be handed the same reply object. Never change a reply.
- Loot windows get only the new rows. The rows live on, so no reader may change a row or sort the list in place.
- App alerts that fired are kept in main and joined in `useAlertsStore`, not in the engine's module. Open: the event feed has no row for
  them; it needs an engine command.

## Saved engine state: `resist-ledger.json` and `message-overlay.json`

- The owner: reduce CPU, GPU and disk use "as long as it doesn't corrupt the data or cause performance or functionality
  loss". So the engine appends what changed to `<file>.journal` and rewrites the whole file only when the journal
  passes half the file (between 1 and 4 MB) or something does not fit.
- A new way to change a ledger row or a message must move that store's revision (`ledger_revision`,
  `overlay_revision`), or the change is never written.
- The journal names the exact file it amends by fingerprint. One that does not match its file is ignored, and a
  damaged line ends the replay with everything before it standing.
- Read the journal before the file; the writer replaces the file and then removes the journal. The other order gets an
  old file and no journal (seen in 32 of 54 whole writes; 0 of 80 in the right order). In main use
  `stateJournal.ts readEngineState`, never the file alone.
- The compiler asks for a new field of `ResistRow`, `RowSpec`, `ResistRowFile` or `OverlayMessageCounts` to be added to
  the digests. It does not catch a new way to change a message's text, role or spell name inside a bucket, or to remove
  a row: make those a whole write.
- `OnDisk` is taken after the journal replay and before the seed. Anywhere else, changes land on the wrong rows. A
  restore that replaces the resist or buffs state must call `StateDir::seeded` again.
- The archive's wait needs the first write beat to write at least one file. The message overlay's first record always
  lands; keep that.
- The files are not written at quit. A file that could not be read at attach is not written for that whole session.
- A missing ledger is written afresh with the played character alone. So the app's salvage of a torn one copies it aside
  (`.corrupt`, with its journal) and puts the whole buckets back at the path; it never leaves the path empty when
  something was salvaged.
- An older build reads the file alone and misses what is in the journal; it learns it again from its own log.
- Do not change the line format without the app's reader and `tests/fixtures/engine-state-journal/`. The fixture is
  written by `EQC_WRITE_JOURNAL_FIXTURE=1 cargo test -p engined --bin engined the_shared_journal_fixture`.
- The 4 MB limit is a read cost: replaying a journal costs an attach about 6 ms a MB and the resist card about 15 ms a
  MB.

## Resists while playing: `resist.changes`

- The owner, 2027-01-01: "con information should update if we get new information". The app reads `resist-ledger.json` once a
  launch (`resist/store.ts`) and then takes the changed rows from the engine (`liveLedger.ts` what, `liveSync.ts` when,
  `live.ts` the wiring). Never follow the file or its journal for this: they are up to a minute behind.
- A row always arrives as its whole value and replaces the one under its key. Never send or add a difference: that is what
  keeps a second read of a log from counting twice. A new attach has a new cursor, and its first answer is the whole bucket.
- A page is about the played character's bucket only. The other characters' buckets and the baseline are the file's and the
  app's.
- The engine refuses the question until the log is read to its end, so a half-read bucket never replaces a whole one.
- A new way to change a row in `ledger.rs` must stamp `moved_at` (`row_at` does), or the app never hears of it.
- A log moved to the archive in this run keeps the bucket the app holds until the next launch. Its old lines get a bucket of
  their own only then; that character's new resists wait for that launch too.
- Asked before a card is drawn, then at most every 2 s while lines come in and once 4 s after the last. No timer when quiet.
- Cost on the owner's ledger (75,000 rows): 5 changed rows 0.1 ms, the two verdicts over all rows 15 to 35 ms and only when a
  card is drawn after a change, a whole bucket of 890 rows 7 ms and of 32,000 rows 225 ms, once an attach.

## Saved Gaps state: `gaps-characters/<id>.json`

- It uses the same journal format. The first save after an attach is whole; later ones append. The owner turned down
  saving every 30 minutes: it would delay a rare con reaching the Zone & loot overlay.
- Read it with `readSavedGapsFile`, never `<id>.json` alone.
- `savedText` must stay `JSON.stringify(saved)` byte for byte, keys in the order `gapsCharacterSave.ts` writes them: the
  journal's fingerprint is of that text. A new field on `SavedGaps` goes in `headOf` or in the record.

## The fold checkpoint: a launch resumes instead of reading the whole log

Design, every rule and the owner's answers: [the plan](../../plans/2026-12-05-engine-checkpoint.md). Speed:
[performance.md](performance.md).

- It is saved once, at the end of the launch read, never at quit (owner). Any doubt means a full read. Every change to
  the engine program is one full read too.
- Anything a fold reads besides the log's bytes goes into the `Key` (`checkpoint.rs`). A new `*.define` family is
  covered; a new attach parameter is not until it is added.
- A new store with one bucket per character must be saved through `persist::sources` and put back in
  `restore_checkpoint_over_seeds`, or other characters' data comes back old. A counter that seeding moves must be
  rebased as `OverlayMining::adopt_seeds` does.
- What is sent before an attach must not depend on how fast something loaded, or two equal launches get different keys.
  Late data goes in the second push, once the read begins (`foldingBegan`).
- A define that arrives during the read is applied at the landing, after the save. Do not move it before the save.
- Only another process's `<file>.resuming` marker means a resume died. Refusing on our own would throw the checkpoint
  away at every re-attach.
- A failure deletes the file through `checkpoint::fail`, never `forget`: the write may still be in flight.
- Dev builds check every resume against a full read in the background; the performance panel's "resume check" says
  "equal" or "differs".

## To see what the engine makes of a real log

Replay it with `parity`: MEASURED.md, "Analysis methods".

## Testing a fold

- Fold the same bytes twice, in two ways (whole and resumed, or one piece and many), and compare the outputs. That found both product
  bugs of the first checkpoint, which no test of one fold did.
- A replay never reads the wall clock: only the time in the lines.
- Never seed a fold with its own earlier output if it will read those lines again. The message overlay doubled at every launch that
  way (22, 44, 88).

## Settings and files on this PC

- The attached character is saved again on attach. The saved log must lie under the chosen EverQuest folder only when the player chose
  one. With no choice it is kept whenever it exists, because it rescues a launch where the search finds nothing.
- The switch offer hears a log from the engine's cursors and from the file's size. Only a sample taken at or after the last heard line is
  evidence. `tests/quietSwitch.test.mts bindingPoll` copies `poll()`: keep them in step.
- During fast character switches a character picked in passing can go live: a read that resumes from its checkpoint takes about 0.1 s. Its
  updates then reach the page, and are right. What must never happen is an update before that character's "world changed" word, or an answer
  about another character: e2e `character-switch-storm`.
- Dump discovery keeps the folder's file names for 2 s. A name nobody watches for can wait that long.

## The protocol

- A property on a module definition must be named in its schema type, or the engine drops it: `ops.rs` passes the typed params on,
  so `additionalProperties: true` does not carry an unnamed one. A switch did nothing in the app this way while every fold test
  passed. A new property needs its schema line, `npm run gen:protocol`, and a test at the wire
  (`engined/tests/live_surfaces.rs`).
