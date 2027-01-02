# `engined`: the engine process

The app starts this binary, hands it a secret, talks to it over loopback TCP and kills it. It reads
the log, folds it, follows it live, and serves the results. The game logic is in other crates:

| Crate | Owns |
| --- | --- |
| `eqlog` | What a line and an event are: the scanner, the parser, the spell database. |
| `fold` | What the events add up to: the modules and the combat engine ([README](../fold/README.md)). |
| `knowledge` | The committed items, mobs, quests and Plane of Sky data. |
| `protocol`, `protocol-codegen` | The wire: types and codecs made from `protocol/schema/`. |
| `parity` | A command-line fold of one log, for looking at a module's state. |
| `engined` (here) | The process, the connections, the views, the state files, and who is folding. |

The app's half is [src/main/dataServer/README.md](../../../src/main/dataServer/README.md). The rules
of the log, the tail and the checkpoint are in
[engine-and-log.md](../../../docs/community/agent/areas/engine-and-log.md).

Each file's `//!` header argues its own decisions. This page holds the rules that cross files.

## The spawn contract

The supervisor (`src/main/dataServer/supervisor.ts`) is written against this:

1. `engined.exe` starts with **no secret in argv or the environment**. The first line on stdin is the
   token, ended by LF.
2. It binds `127.0.0.1:0` and prints **exactly one line** to stdout, flushed:
   `EQC-ENGINE PORT=<port> PROTOCOL=<protocolVersion>`. Nothing else ever goes to stdout; diagnostics go
   to stderr, tagged `[eqc-engine]`.
3. It **exits 0 at once when stdin ends**, so it dies with the app (owner). No orphan mode, no PID file,
   no heartbeat.
4. Every connection opens with a valid `hello` (token and `protocolVersion`) or is closed. A failed one
   gets one `HelloReply { ok: false }` first.
5. A respawn is a launch: new token, new epoch, new world. A client resumes by asking again.

Exit 1 is only a refusal to start: no token, a first line that cannot be one, or no socket. Any other
failure closes a connection, never the process.

## Ops

| Op | What to know |
| --- | --- |
| `hello` | The token is compared in constant time. A version mismatch is fatal: it is a build error. |
| `echo` | Returns its text. |
| `session.health` | `idle`, `starting`, `attaching`, `folding` or `live`, the epoch and uptime. With a log attached also the mark (`{log, offset}`), the event count, the log's last time and the file's mtime. Those are absent before an attach, never zero. |
| `session.attach` | Raises the epoch, tells every connection, answers `accepted: true` and starts an ingest of `logPath`. It preempts one in flight. The optional `stateDir` names the app's userData; the engine never finds a path by itself. |
| `session.progress` | Subscribes the connection to progress, which arrives as `epoch` messages with `reason: "progress"`, also for an attach made on another connection. |
| `module.snapshot` | One module's `{seq, state}`, or one part of it (`<id>/<part>`). `notFound` for an unknown name; `unavailable` with nothing attached. |
| `view.subscribe`, `view.unsubscribe` | See "Views". Keyed by connection and id, so one client cannot close another's. |
| `combat.snapshot`, `combat.searchFights` | The meter, and a ranked search of the whole fight history (`corpus` says how much was searched; an empty query has no hits; a bad `limit` is clamped, never refused). The combat engine is not a module, so `module.snapshot` refuses `combat`. |
| `alerts.define`, `buffTrust.define`, `respawn.define`, `combo.define`, `roster.define` | What the app knows, pushed in. See "Defines and fires". |
| `respawn.confirmSighting`, `respawn.history` | The player's "start clock here", and the respawn gaps of the mobs named. |
| `sessionMarks.add` | The session mark. The app stamps the clock and hands the number in, so everything splits at one instant. `accepted: false` unless the world is live: that is an answer, not an error, and it carries the status it was decided under. |
| `resist.levels`, `resist.spell` | The resist ledger's levels for up to 32 mobs; the rows for one spell. |
| `resist.changes` | The rows of the attached character's bucket that changed after a cursor, as whole values, 2,000 a page. With no cursor, or one from another attach, the whole bucket (`reset`). `unavailable` until the log is read to its end. |
| `spells.search` | The client's spell table by type or name, 200 rows at most. |
| `knowledge.item`, `.mob`, `.spell`, `.trade`, `.search`, `.define` | See "The knowledge surface". |
| `logs.setDir`, `logs.list` | The app names the Logs folder; the engine lists the characters in it. |
| `perf.snapshot`, `perf.budgets`, `perf.timeline` | What the engine costs, judged against `src/budgets.rs`, and five minutes of history. See "The polling discipline". |

Frames the engine sends on its own, to every connection, with no `id`:

| Frame | Meaning |
| --- | --- |
| `epoch` | A new generation, or progress. On the attaching connection it arrives before the reply. |
| `fire` | An alert matched a live event. |
| `conCard` | A live `/con`, resolved. |
| `moduleChanged` | A module has something newer: its name and a cursor, no state. |
| `knowledgeMiss` | A name no local data has: a request for the app to look it up. |

An unknown op is `unknownOp` and unreadable params are `badParams`; the connection lives on. A frame
that is no message, or has no `id` to answer to, closes the connection.

### The polling discipline (`perf.snapshot`)

**Showing the cost must not become a cost.** Each ask waits for the ingest thread, and the app adds a
native read of the engine's CPU and memory. So **the app asks only while the performance panel is
open**: `useEnginePerf(open)` (`src/renderer/src/lib/enginePerfHud.ts`) arms
`src/main/enginePerfWatch.ts`, which has no timer until then, never overlaps two polls, and pushes one
`null` when it stops so the panel hides instead of freezing on old numbers. Another reader of these ops
keeps the same rule.

The meter is peeked, never drained, so two panels cannot steal from each other. Absent is never zero:
`scanMs` is missing until the scan ends, and a source with only owed resets reports no `foldToFrameUs*`.

## What an attach does

One thread per attach (`src/ingest.rs`): `starting` (accepted), `attaching` (opening the log, the spell
data, the character from the file name `eqlog_<Name>_<server>.txt`), `folding` (the historical scan at
full speed, or what follows a checkpoint), `live` (the tail owns the file from the scan's end offset).

- **The last attach wins; none is queued.** A turn that lost stops at its next slice boundary, and
  every `report_*` asks again inside the world's lock who owns the world, so a loser can write nothing.
- **Progress** goes out about four times a second, never per line, in percent of bytes. The last frame
  of a scan is always sent, or a fast fold would leave the bar unfinished.
- **The mark** is the end of the last complete line folded. Half a line is not an event.
- The spell database is built once per process and shared. No attach builds it again.
- **The file's mtime is read for each answer, outside the lock, and never enters the fold.** A stat can
  hang on a network drive, and it is a fact about the file, not about its events. A failure is absent,
  never 0.

## The live tick

While live, the engine ages its modules once a second with its own clock (`Ticking`, `Fold::tick`).

- **A historical fold never ticks.** The fold of a log stays a function of its bytes, which is what makes
  the checkpoint sound. `fold_bytes` does not call `tick`; keep it so.
- The first beat comes before `status: live` is published. Otherwise a client could see a world with
  buffs that ran out days ago.
- The second is a ceiling: a late turn beats once, because ageing to "now" twice changes nothing.
- An event made by a beat is queued and delivered with the next log event.
- The combat engine has no beat. Its sweeps (charm, ally bindings, pet nudge, closing a fight) run when a
  live combat answer is asked for, so such an answer does change the engine's state.

## The fold seam

The ingest ends in one trait, `EventSink`, and `src/foldsink.rs` is the only file that joins it to
`fold`. The sink is built on the ingest thread and never leaves it: the fold holds `Rc<RefCell<…>>`, so
the type forbids `Send`.

**A snapshot is asked for through a channel, never a lock.** The reader posts an ask and the ingest
answers between two reads of the scan or two naps of the tail. A lock would cost the hot loop on every
event; a copy published after each event would be a cache. So an answer in the middle of a scan is a
true prefix: every event up to `seq` and no part of another. After five seconds the reader gets
`unavailable`. `SnapshotAsk` in `ingest.rs` has the shapes that were rejected.

The construction clock is the instant of the attach.

## Which clock a combat answer is taken by

- **Live: this process's clock. Before that: the log's last event time.** The reply says which instant it
  used. A replay stamped with the PC's clock closes whatever fight was open and gives the rest to a new
  one: measured once as one fight of 53,577 damage split in two.
- "Has this sink ever been ticked" is what live means here (`foldsink.rs`, `live`). The first beat also
  calls `set_live()`, which ends `hydrating` and allows the sweeps. One flag decides both: a world that
  may use the PC's clock is one that may age itself.

## Views

A subscription names a source, a filter, a sort and a window. The engine answers with rows that are
filtered, sorted, cut and ready to draw, then with diffs. The sources, their cells and their default
order are in `src/views/`, one file each: `loot.ledger`, `timers.rows`, `buffs.active`,
`respawn.watches`, `kills.recent`, `progression.recent`, `eventFeed.recent`, `combat.live`. Read
`views/mod.rs` first, then `views/timers.rs`.

- **The renderer never filters, sorts or joins domain data** (owner).
- **A query field is not a cell.** Sorting the drawn text "Aug 19, 04:14 PM" puts August before April. A
  source states the comparable fields beside the cells it draws.
- **Every sort ends in the source's tiebreak.** The log stamps to the second, and three items from one
  corpse share an instant. An order that is not total shuffles the window and sends diffs for nothing.
- **An order no column can express is served as an integer field** (`order`, `flat`), worked out here,
  once per pass. The client names it and never sorts again.
- **A value read against "now" crosses as its instant,** never as text: a countdown as text would be a
  diff per row per beat. Words that a shared function builds for several surfaces (`~4m 30s`, a resist
  chip) cross as numbers, so there is no second copy of the wording. Everything else is drawn here.
- A cell is a scalar. Never put a list into a string for the client to split. An absent value is `null`,
  not `-`.
- Dates use a fixed English pattern, not the PC's locale, and the log's own time zone.
- `respawn.watches` is ordered by the module's clock, never by a new read of the PC's.
- `kills.recent` reads the `progression` module, which joins a kill to its experience line. The `kills`
  module is a tally per mob and has no recent list.
- **Four sources only append; four edit** (`combat.live`, `timers.rows`, `buffs.active`,
  `respawn.watches`). Only the second kind makes `update` diffs, so test diffs on one of those.
- The opening reset is empty, also over a live fold, because the rows are on the ingest thread. The full
  window comes at the next boundary.
- A source is cut again only when its revision moved, at most every 100 ms (`SERVE_EVERY`). Nothing moved
  means nothing sent. Rows are built outside the lock; cutting and sending are inside it, so a reset can
  only name its own generation.
- **`views/diff.rs` is written against the client's `src/shared/dataServer/viewWindow.ts`,** which
  refuses rather than guesses. Drops go first; an anchor is a row the client holds at that moment; an
  update carries changed cells only, with an explicit null for one that went away.

The serve path measures itself (`views/meter.rs`): fold to frame per source, and diff sizes. The history
behind `perf.timeline` is a fixed ring of 30 samples, 10 s apart, each an interval, and a quiet one is
recorded as quiet.

## Defines and fires

**What the player set flows in as `*.define`; the engine never reads a settings file.**

- A define is the **whole set, never a delta**. Order cannot matter, and after a crash the app pushes the
  latest again.
- The world keeps the latest push per family. One made before an attach is applied to the new fold
  before the first byte, because all five change what the fold produces.
- One made during a fold is applied at the next boundary. `applied: true` means the running fold has it.
  On a timeout only this generation misses it; the next attach applies it.
- In `fold` each family is one `as_defines` implementation, claimed by the op's prefix.

**Fires flow out at once, one by one, never merged.** Everything else is state, where the newest is the
whole answer; two charm breaks are two sounds. A fire is fully resolved here, `sound` included, and the
app only plays it (`alertsAudio.ts`). Only live events fire. The matcher is
`fold::modules::alerts_rules`; the early warning is `alerts_early`. A pattern that Rust's regex engine
cannot compile is treated as one that does not compile, and more patterns fall there than in JavaScript.

## The live surfaces

- **The con card** (`src/concard.rs`). Live only: a replay draws nothing. Whether a name is a player is
  decided here (`is_player_shaped_name` and not a known mob); the shape alone would refuse every named
  NPC. The app keeps the rule against showing a card again within a minute of closing it, because that is
  about the person's clock. The five resist chips leave here empty with `spellData: false`; the app
  fills them (`src/main/conCard.ts`).
- **`moduleChanged`** replaces polling: at most one frame per module per beat, and none for a module that
  did not move. The client then asks `module.snapshot`.
- **The announce cursor lies above the `seq` in the module's snapshot; do not make them equal.** Clients
  drop a frame at or below the `seq` they hold, so a cursor that restarts lower freezes every panel after
  its first load. It is `max(cursor, seq) + 1`, raised only where published state changes. When it was
  stamped on every event instead, every panel fetched its whole state ten times a second. The argument is
  in `fold::announce`; the guard is `a_melee_round_leaves_the_modules_it_has_nothing_to_do_with_silent`.

## The knowledge surface

The `knowledge` crate holds the committed data inside the binary and parses each file on first use, so
an attach never pays for one nobody asked about. It needs no log and no attach.

1. The committed data answers nearly everything.
2. Then what the app fetched and pushed with `knowledge.define`. That overlay belongs to the process and
   survives an attach. Unlike the other defines it adds one entry; it is not a full set.
3. Then a **miss**: the answer is `found: false` with everything local data still has (a missing wiki
   page does not undo a quest use), marked `offline`, never `notFound`: the engine cannot claim that the
   wiki has no page. A `knowledgeMiss` goes out.

- **The engine never goes on the network.** The app fetches, because the scraper etiquette lives with the
  socket. **Each name is announced once per process,** since a burst of loot probes one name many times.
- `knowledge.mob` joins what you looted off that mob, from the fold. With no fold that part is empty.
- Era evidence on a drop (`eraTag`, `eraZones`) is joined here, but no verdict is reached: the app has
  one era rule and must not get a second.
- `knowledge.spell` answers the catalogue's fields only: no effect classes, rank lineage or numbers per
  level. A ranked name with no row of its own is `found: false`, not the unranked numbers.
- In a search, `total` is how many matched, not how many came back.
- **Only the production construction gets the lookups** (`foldsink::registry_for` calls
  `install_knowledge`). `fold` cannot name `knowledge`, so `fold::registered()` and the parity tool run
  without them, and there `consider` has no `knowledge` and the event feed is empty. A historical fold is
  the same either way: both probes sit behind the live gate.

## The client's spell table

`src/spells.rs` reads `spells_us.txt` and `dbstr_us.txt` from the player's install (`spell_files.rs`
finds them; the app ships neither). **It is never served whole:** it was 6.13 MiB of JSON against a frame
limit of 8 MiB, and every patch adds to it. Clients ask about one spell, or search.

## The state files

With a `stateDir` the engine owns `resist-ledger.json` and `message-overlay.json`, a journal beside each,
and `fold-checkpoint/`. `state.rs` decides what is read and when, `state_track.rs` what changed,
`state_journal.rs` the format, and `state_writer.rs` is the one thread that writes, so the ingest never
waits for a disk. Which process may write them is `src/main/dataServer/artifactOwner.ts`.

## Running it by hand

```console
$ TOKEN=0f7d2c9a4b1e6538aa03d7c5e9124f86b0d3a7c1e2f4085967ab3cd12e4f7089
$ cd engine
$ { printf '%s\n' "$TOKEN"; sleep 60; } | cargo run -q -p engined
EQC-ENGINE PORT=60869 PROTOCOL=2
```

The `sleep` holds stdin open. Without it the engine sees the end of its input and exits 0. From a second
shell, with that port and the same `TOKEN`:

```console
$ TOKEN=<the same token> node -e "$(cat <<'JS'
const net=require('net');const s=net.connect({host:'127.0.0.1',port:60869});
s.on('data',d=>process.stdout.write('<- '+d));
s.on('connect',()=>{
  s.write(JSON.stringify({op:'hello',token:process.env.TOKEN,protocolVersion:2})+'\n');
  s.write(JSON.stringify({id:1,op:'echo',params:{text:'hello'}})+'\n');
  setTimeout(()=>s.end(),400);
});
JS
)"
```

To watch a fold, send `{"id":2,"op":"session.attach","params":{"logPath":"<absolute path>"}}` and then
`module.snapshot`, `combat.snapshot` or `view.subscribe`. Use a copy under a name of the shape
`eqlog_<Name>_<server>.txt`, never the live log, and append lines to the copy to see it live. A worked
message of every kind is in `protocol/fixtures/`.

## Watching the corpora answer, by hand

No log and no attach are needed. After the `hello` above, send these in order:

```js
{ id: 1, op: 'knowledge.item', params: { name: 'Cloak of Flames' } }   // a hit
{ id: 2, op: 'knowledge.mob', params: { name: 'a sand giant' } }       // joined from several files
{ id: 3, op: 'knowledge.item', params: { name: 'Shard of Nothing' } }  // a miss
{ id: 4, op: 'knowledge.define', params: { domain: 'item', name: 'Shard of Nothing',
  entry: { page: 'Shard of Nothing', lore: true, summary: 'Fetched by the app, not by the engine.' } } }
{ id: 5, op: 'knowledge.item', params: { name: 'Shard of Nothing' } }  // now a hit
{ id: 6, op: 'knowledge.search', params: { query: 'cloak of flames', domain: 'item', limit: 3 } }
```

The `knowledgeMiss` frame arrives before the reply to 3; nothing depends on that order. This session is
where the fixture `protocol/fixtures/08-knowledge.json` came from, which `tests/knowledgeSurface.test.mts` replays.

## Tests

`cargo test -p engined` in `engine/`. The suites in `tests/` start the built binary and use a real
socket (`tests/harness/mod.rs`); the tests in `src/` hold the ingest still at a gate, for claims that a
socket can only time.

- **`cargo test` leaves a debug engine behind, and the app does not take it.** The dev app runs
  `target/release`. `EQC_ENGINE_PROFILE=debug npm run dev` runs the debug one, for that launch only.
- Counts are compared with a scan of the same bytes, never with a number typed into the test.
- `tests/module_snapshot.rs` compares every module with a second fold built in the test. That proves the
  path, not the meaning. It first ticks a second copy and asserts that nothing changes: if that fails,
  the fixture ends with a buff still up.
- A test about live timers writes its log lines from the PC's clock: a fixture from last week is swept
  before anyone can subscribe.
- The harness drops the engine's stderr, because the suite makes many refusals. To see a diagnostic, run
  the binary by hand.
- **Budgets.** `npm run budget:ci` folds a made-up 8 MiB log in a release build and fails under 1 MB/s,
  or over 2 s from fold to frame. Measured on an i9-13900KF: 7.8 MB/s and 56 ms. So it catches a gross
  loss only. **No gate or workflow runs it**; run it after a change to the parser, the fold or the serve
  path. `npm run budget:g3` prints the same for a real log: 199.6 MB took 52.5 s, and the goal of 20 s is
  not met. The limits are written twice, in `src/budgets.rs` and `tests/budget.rs`, and a test keeps them
  equal.

## Reading order

1. `src/main.rs`, `src/spawn.rs`: the spawn contract and the accept loop.
2. `src/world.rs`: **the one door.** Read it before adding state anywhere. It has the rules on caching
   and the critical section that the epoch, the generation and the resets share.
3. `src/ingest.rs` and `src/ingest/`: an attach, the generations, the sink seam, resuming from a
   checkpoint, the tail's naps.
4. `src/foldsink.rs`: how the fold is built, and which clock answers.
5. `src/views/mod.rs`, then `views/timers.rs`, `views/diff.rs`, `views/loot.rs`, `views/combat.rs`.
   `fold::modules::buff_timer_rows` works out the timer rows for the view and the early warning alike.
6. `src/ops.rs`: the op table, and why a message comes in as a plain JSON value.
7. `src/conn.rs`, `src/wire.rs`: one connection, two threads, one outbox.
8. As needed: `clock.rs` (the log's time zone), `concard.rs`, `search.rs` (fight search), `logs.rs`,
   `spells.rs`, `spell_search.rs`, `checkpoint.rs`, the `state*` files, `budgets.rs`, `translate.rs`.
