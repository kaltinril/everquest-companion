# Speed, memory and size

Read this before a change that could make the app slower or bigger, and to check that one did not. The figures are for
the owner's PC (16 cores, 64 GB) and are the last ones measured. Compare on the same PC, over three or more runs.

## Baselines

| What | Figure | A worse one means | How to measure |
| --- | --- | --- | --- |
| Launch to live, 80 MB log, checkpoint used | 1.3 s; 2.3 s with 7 MB new | the checkpoint was refused or restores slowly; the refusal names the reason in the engine's lines | the checkpoint bench below |
| The same log read in full | 9.3 to 9.6 s | the fold got slower | same bench |
| Line written to line folded, while lines flow | median 22 ms, 9 of 10 within 37 ms, worst 47 ms | the tail went back to its 400 ms poll | appends at uneven times to a copy of a 97 MB log |
| Engine memory after a 97 MB log | 354 MB (491 MB before old fights gave their timelines back) | something keeps per-event data for finished fights | private bytes at idle |
| Engine program size | 34.5 MB on 2027-01-01, each embedded file in it once; 26.5 MB on 2026-12-03 (29.2 MB with embedded files held twice) | an embedded file is in it twice | size of `engined.exe`; search it for a piece of each embedded file |
| Engine state files, disk writes | about 0.5 MB an hour of play, 1 to 24 ms a minute; under 5 KB at a relaunch | whole files are being rewritten (that was 354 MB an hour, 25 MB a launch) | `state_replay`, below |
| Archive joined with live | `progression` about 4.5 ms, `kills` 2.4, `gaps` 5.3 | the archived side is joined again on every move (14 to 52, 9.6, 11.9) | time the merge functions in Node on scratch copies ([the efficiency review](../../audits/2026-12-03-efficiency-review.md), item 3) |
| Main window script at launch | 0.9 MB (6.8 MB with every tab loaded) | a tab or a big data file is imported at launch | a build: `index.html`'s script and its static imports |
| Main's own script | 5.3 MB (21.7 MB) | a big data file is inlined again | size of `out/main/index.js` |
| Window created | about 420 ms (840 ms) | main parses big files before the window | startup profile in the performance panel |
| Cursor overlay while the mouse moves | see the table in `shared/cursorRingFollow.ts` | | `tests/e2e/cursorRingProbe.mts` |
| Whole app while the owner plays | 17 to 25% of one core, 0.24% of the GPU (before the cursor overlay's fix) | | [the 2026-12-05 audit](../../audits/2026-12-05-resource-diet.md) |

- Reading large logs (time, memory and reply sizes from 99 MB to 2 GB): MEASURED.md, "The engine against a large log".
- What each tab takes to open, and how to compare two versions: [the version benchmark](../../audits/2026-12-06-version-benchmark.md).
- Checkpoint bench: `EQ_BENCH_LOG=<copy> EQ_BENCH_PROFILE=<copy of the two state files> EQ_BENCH_TAIL_MB=7 cargo test
  --release -p engined --test checkpoint -- --ignored --nocapture`. It cuts and appends to the copy.
- State files: the ignored tests `state_replay`, `state_two_launches`, `state_read_breakdown` and `state_write_cost` in
  `engined`. A new one plays the log through `play` in `state_replay_tests.rs`.
- Cursor moves per kill and a small ask behind a big one: `engined/tests/read_path_bench.rs`.

## Reading the numbers

- The panel's CPU percent is of the whole PC: 1.8% on 16 cores is most of a second of one core. A low figure never clears
  the app. The rows "main CPU in worst stretch" and "memory clean-up (GC)" say who held it.
- A stall in play marked `starved` is the PC being full, not our code. The app runs below normal priority so the game wins,
  and when every core is busy Windows gives it no time: main was held 1.4 to 2.9 s on 0 to 63 ms of CPU. An engine
  "drain" stretch in the same second is the same thing. To check, run one 100 ms timer at below-normal priority beside
  one at normal, with `typeperf "\Processor(_Total)\% Processor Time" -si 1`: only the first is late.
- `slow-reads.log` names the slow module, splits the wait between the engine and main's join, and gives each engine stretch
  of 1 s or more a line of its own.
- In `resourceProbe.mts` the GPU process's CPU is not real: the test build has no frame limit. Compare style recalculations
  and paints. A process's "I/O write bytes" counts its pipes, which for main are mostly replies to windows, not disk.
- In `cursorRingProbe.mts` main's CPU is noisy (1 to 7% standing still): take medians of three or more rounds. The window is
  off screen, so it cannot see the desktop's own drawing or smoothness.
- **A made-up log must be dated after the 2026-07-28 launch** (`fold/src/epoch.rs`). On an earlier one every character's module resets
  partway, so its answers come out 2 to 3 times too small (loot 1.27 MB, where a log dated right gave 3.7 MB).
- What grows with the log in the engine: the fight history, the loot ledger, leveling, met names, the kills map and merchant sales. Capped: the event
  feed (100), considers (50), proc windows (4,000), state spans (2,000), zone history (24), chat (200,000), other coin (about 20,000 rows, the oldest merged: leveling.md, "Rates"), and fight timelines (8,000
  events, the newest 60 fights).

## Rules that keep it fast

- Every tab is loaded on first use, through `lazyTab` or `lazyView`: app-ui.md, "How tabs load and redraw".
- Nothing the launch reaches may import `mobSearch.ts`, `lib/itemSources.ts` or `mobs.json`. A new surface that shows
  droppers outside the Sky tab awaits `loadMobCatalog()`.
- Main reads the big data files with `readCorpus(name)` inside a function, on first use. Never `import` one of those JSON
  files, and never read one at module level. A new one needs a name in `CorpusName` and `SOURCE`, a line in
  `corpusAssets.ts` and a row in `tests/corpusFiles.test.mts`.
- `resistBaseline.json` is packed: read it with `unpackBaseline`, write it with `packBaseline`.
- In the engine an embedded file is one `pub static`. A `const` with `include_str!` is copied into every crate that names
  it.
- Spinners only turn (`disableShrink` in the theme). MUI's growing arc repaints every frame: one was 164 of a page's 179
  paints a second. The Buffs tab's unknown-duration rows still use a moving `LinearProgress`, which lays out every frame;
  changing it needs the owner's word.
- A combat reader that does not draw the processing log asks `recent: false`. One that reads `snap.recent` must not.
- A finished fight gives its timeline back with a new `VecDeque`; `clear()` keeps the memory.
- Strip overlays run one timer to the next deadline, not a tick (`useCardClock`).

## Looked at and left

- Shrinking the embedded JSON at engine build: it moves the files where the binary-reuse stamp cannot see them, for disk
  space the installer already compresses away.
- Trimming `items.json`: the engine hands its records out word for word, and the gain is about 0.9 MB and 10 ms.
- `mobs.json` as tuples (about 28% smaller): the engine's resist catalog and 13 screens read it.
- Moving the cursor overlay's window off main: the window messages still land on main's thread.
- Still open: combat answers are sent whole each time, main parses and then copies every reply, and a window's own engine
  connection gets every broadcast. Checkpoint phases P3 and P4 are in
  [its plan](../../plans/2026-12-05-engine-checkpoint.md).
- Not built: `startTransition` around the left menu's switch, which would keep the old tab up while a new one loads. A click in the first
  seconds after launch can still meet a short blank.
