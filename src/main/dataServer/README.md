# `src/main/dataServer`: main's half of the data server

Everything Electron's main process does with the Rust engine: start it, watch it, connect to it, tell it
what the player set, read from it, and give each window its own connection. The engine's side is
[engine/crates/engined/README.md](../../../engine/crates/engined/README.md). What the player sees while the
log is read, and how a read is tried again, is in
[reading-log.md](../../../docs/community/agent/areas/reading-log.md).

Each file's header argues its own decisions. This page is the map and the rules that cross files.

## The rules

- **There is one world: the engine's.** No flag turns it off and nothing in TypeScript folds the log. An
  app without an engine is **an app that cannot answer**, and it says so.
- **A read that cannot be served says so and never invents.** The caller gets the empty shape (`null` for a
  module, an empty meter, no search hits), and `readShim.ts` counts and names it in the dev log ("the
  engine is still folding x12"). The shim never rewrites a served field: that would hide the fault.
- **Code that decides who does a job asks `engineServeReadiness()`,** or a launch edge such as `onReady`:
  is there a client, is it connected, is the engine on this log, is it live. **Never a flag or a setting.**
  A flag once answered yes on a checkout with no engine, and that silenced every alert and the con card.
- **`engineConnectedReadiness()` asks only the first two.** It is for `logs.list`, which is about a folder
  and matters most when nothing is attached. The character list is also the one read with a local way to
  answer, because the first choice of a launch comes before any engine. `serveLogs.ts` names the callers
  that stay local.
- **A checkout with no engine binary is an ordinary state.** The app boots, says where it looked, and does
  not crash (`tests/e2e/engine-absent.e2e.mts`). A packaged build always has one.
- **When comparing two processes, use what the other one says** (the engine's own mark in
  `session.health`), not what you assume it has.

## The files

Starting and watching the engine:

| File | What it owns |
| --- | --- |
| `supervisor.ts` | The lifecycle: spawn, watch, respawn, kill. No Electron, everything injected, so each failure path is a unit test. |
| `supervisorChild.ts`, `supervisorHealth.ts` | The shape of a child process; the watchdog over one launch. |
| `engineProtocol.ts` | Pure facts: the announce line, where the binary may be, backoff, the exit trail, `redactToken`. |
| `engineHost.ts` | Which binary, spawn, socket, clock and log sink. The file to change to run the engine another way. |
| `engineHealth.ts` | One health probe, and which failures deserve a second ask. |
| `engineLaunchState.ts` | What the windows are told about a launch. |
| `token.ts`, `socketChannel.ts` | The secret of one launch; the only file that knows a socket exists. |

Main as a client:

| File | What it owns |
| --- | --- |
| `engineClientHost.ts`, `engineClientWiring.ts` | The client itself, `engineRequest`, the readiness questions; what main listens to. |
| `engineLink.ts`, `linkKeeper.ts` | Main's one connection, and opening it again when it drops. |
| `attachTurn.ts`, `foldWait.ts`, `afterLive.ts` | One turn of defines, attach and wait; waiting for live; noticing a reader that died later. |
| `readRetry.ts`, `readEdges.ts`, `logReadState.ts` | Reading again by itself, with caps; who hears of it; what is remembered for the status. |
| `hostClock.ts`, `artifactOwner.ts`, `stateJournal.ts` | The PC's time zone for the attach; who writes the state files; reading them with their journal. |

Reads, pushes and events:

| File | What it owns |
| --- | --- |
| `readShim.ts`, `serveShim.ts` | A read through the engine: the pure decision, and its wiring for `src/main/ipc/`. |
| `inFlight.ts`, `replySizes.ts`, `slowReads.ts`, `liveZoneAsk.ts` | One request however many windows ask; replies too large; the slow-read file a tester can send; when the kills merge stops asking. |
| `serveMirrors.ts`, `serveDeltas.ts` | A pushed copy for main's synchronous readers; telling windows that a module moved. |
| `serveLogs.ts`, `logsRows.ts` | The character list. |
| `appKnowledge.ts`, `definePush.ts`, `serveCommands.ts` | The five `*.define` sets; the slot a settings write speaks through; user commands such as the session mark. |
| `alertsAudio.ts`, `alertsAudioRules.ts`, `ownFires.ts` | A fire becomes a sound; alerts the app adds for its own use. |
| `conCardServe.ts`, `knowledgeMissFetch.ts` | The con card; looking up on the wiki what the engine does not know. |

Windows: `rendererBroker.ts` and `byteRelay.ts`, below. The protocol client itself is in
`src/shared/dataServer/`. The engine's part of the performance panel is `src/main/enginePerfWatch.ts`; it
polls only while the panel is open (engined README, "The polling discipline"). Its accessors answer `null`
on failure and never open a connection, where `engineRequest` rejects.

## The connect flow

1. `startEngineSupervisor()` spawns the engine, writes the token to stdin and reads the announce line.
2. A probe does `hello` and `session.health`. Only that round trip makes the launch READY; a child in the
   process list proves nothing.
3. `engineClientHost` makes **a new client for each launch**, since a respawn has a new token and port, and
   connects.
4. It pushes `logs.setDir` first, before anything can decide there is no character: a fresh install needs
   the list most.
5. It pushes the five defines, then `session.attach` with the log this app is on, the state folder and the
   PC's time zone. Defines come first because they change what the fold produces.
6. `foldWait.ts` asks `session.health` until the engine is live. Then `engineServeReadiness()` says yes and
   the windows are told to read.

An attach reads the log again, so it is sent only when the file changes. Any step can be overtaken by a
character switch or a respawn: a generation counter is asked again after every wait, and a turn that lost
changes nothing and writes no line.

## The renderer brokerage

Owner: "one connection per renderer, brokered by main". A window calls `engine:connect`; main opens a
socket, makes a MessagePort pair and joins the two.

- **Main relays bytes and never parses them.** A window runs the real client and is a full peer of the
  engine. Parsing and writing every frame once per window is the cost the engine was built to remove.
- **Do not post one message per `postMessage`.** That is a second framing, and it would disagree with the
  first one day. The line decoder puts the pieces together once.
- **The token travels in the same message as the port,** and lives only in the preload's closure and the
  client: never in the store, a URL, the page or localStorage. Loopback is not a permission boundary; the
  token is.
- **The port never crosses into the page.** `src/preload/engine.ts` hands out four functions (`write`,
  `onData`, `onClose`, `close`), so the preload can end it.
- **One connection per window is enforced:** a second connect from a window closes its first.
- When the window lets go, is destroyed or loses its port, the socket closes. When the engine dies, the
  port closes. When it respawns, every relay closes, and windows ask again: nothing is carried over. The
  window's retry has a cap (`src/shared/dataServer/retryPlan.ts`).

## Views in a window

`EngineLootLedger.tsx` is the example to copy (`useViewFrom`). Two traps from it:

- **Name the whole order.** `[["at","desc"]]` alone turns the items of one corpse around, because the
  source's own tiebreak goes up. Ask for `["at","desc"], ["seq","desc"]`.
- **The ledger virtualizes; it does not page.** It is a fixed newest 50, and its caption says so against the
  view's `total`. To page, change `offset` in the descriptor: a changed descriptor is a new query.

## No bulk frame for the spell table

**The engine never sends the client's whole spell table; do not build it as a step in between.** It was
48,252 entries and 6.13 MiB against a frame limit of 8 MiB, and grows with every patch. Ask about one spell
(`knowledge.spell`, `resist.spell`) or search (`spells.search`).

The limits today: one message up to 64 MiB on an engine connection (`ndjson.ts`, `MAX_MESSAGE_CHARS`), 8 MiB
a line on the child's output (`MAX_LINE_CHARS`), and 32 MiB for a reply main hands to a window
(`replySizes.ts`, `MAX_FORWARD_CHARS`). A longer one fails that one request by name and leaves the
connection up. That is a safety net, not room for a bulk frame.

Open: the app still parses the table too (`src/main/resist/spellTable.ts`), because `estimate()`,
`buildLevelUnlocks` and other synchronous builders take it whole. So the app fills the con card's resist
chips. Retiring that parser means turning those callers into queries, all at once, or the app holds two
tables.

## The state files have one writer

`resist-ledger.json` and `message-overlay.json` belong to the engine when it is given `stateDir`. **Two
processes must never write them.** `artifactOwner.ts` decides, before the attach is built. Read them with
`stateJournal.ts`, never the file alone.

The app reads the ledger once a launch. What the engine learns after that comes over the socket
(`resist.changes`), not from the file, which is up to a minute behind.

## The launch, as a window sees it

One object on one channel (`engine:launch`), drawn by `EngineLaunchBanner.tsx`: the progress of a read, or
why the engine will not start.

- **Main pushes both halves.** Only the supervisor can tell "failed" from "not yet"; a window sees an
  absence either way.
- **A live progress frame is refused by its flag and by the phase** (`foldFrameCounts` in
  `src/shared/engineLaunch.ts`). The tail sends the same shape as the scan, and it once held a bar at 100%
  for a whole session.
- **The wait for a read has no deadline** (owner: "if its already parsing, why are we having a timeout?").
  It ends on live, on a newer turn, or on three refused polls in a row. Each request has its own limit of
  15 s (`src/shared/dataServer/deadline.ts`), above the engine's own 5 s. The old limit of 120 s left every
  panel empty for the session.
- A percent cannot be turned back into megabytes, so progress carries `offset` and `logSize`. The schema
  refuses the name `bytes` (`tests/protocolSchema.test.mts`), so that the wire can change.
- The paths where the engine was looked for are on the card, because that is how someone finds what their
  antivirus took. They are not in the text of a report: they hold the player's home folder.

## Health

- **Two strikes.** A failure that a working engine can cause (`timeout`, `connect`, `closed`, `transport`)
  gets one more ask at once, on a new connection. A version mismatch, a refusal or an unexpected frame ends
  the launch at once. A false kill costs the player a full read. The probe runs every 30 s with 5 s to
  answer.
- **Sleep is not a symptom.** Windows freezes timers, so a probe armed before sleep fails on waking. The
  watchdog stands down on suspend and asks afresh 5 s after resume.
- **`EADDRINUSE` on a connect is our own end, never the engine's port:** Windows had no local port to give.
  Such an error (`localSocket`) never ends a launch: three asks 2 s apart, one report, then the 30 s beat.
  Rejected: `SO_REUSEADDR` on the engine's listener, which fixes nothing and would let another program take
  the port.
- **An engine that serves and dies again and again** never shows in the exit trail, which every READY
  clears. A second counter for the session reports it once, at three (`EngineServedCycling`). It is relaunched
  for as long as it keeps coming back.

## Which engine binary

The dev app takes `engine/target/release` and runs a copy of it. **`target/debug` is used only when a launch
asks for it:** `EQC_ENGINE_PROFILE=debug npm run dev`. `cargo test` leaves a debug binary behind, and it once
took over the owner's dev app: ten times slower, with one log line to say so. The choice is stored nowhere, so
the next launch is on release again (owner). Any engine that is not a release build prints a warning. A
packaged app takes `resources/engine/engined.exe`; the e2e override outranks everything under `EQ_E2E=1`.

## Tests

Unit tests are `tests/dataServer*.test.mts` and `tests/engine*.test.mts`, each named after the file it
covers. They use fake children, sockets and clocks. The broker test delivers a real conversation one
character at a time.

| End to end | Proves |
| --- | --- |
| `engine-boots` | The real binary under the real app: spawn, ready, respawn, wrong token, quit. |
| `engine-absent` | No binary: the app boots, says so on screen with Retry and where it looked, invents nothing. |
| `engine-loot-view` | The app's ledger and the served one, compared as drawn. Also the performance panel (`enginePerfSteps.mts`). |
| `engine-alert-fires` | One live line, one sound. |

Speed: `npm run budget:ci` (engined README, "Tests").
