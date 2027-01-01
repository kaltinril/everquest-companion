# Leveling

Read this before you change the Leveling tab, the Leveling guide, the reincarnation penalty, or before you regenerate the
Developer's route. Asks: [leveling-zones.md](../../requirements/leveling-zones.md),
[reincarnation-leveling.md](../../requirements/reincarnation-leveling.md),
[zone-history.md](../../requirements/zone-history.md). Measured facts: [MEASURED.md](../MEASURED.md), "XP per kill",
"The reincarnation penalty", "Zone experience modifiers", "Progression and world".

- [The developer's route is GENERATED](#the-developers-route-is-generated)
- [What the log gives](#what-the-log-gives)
- [Reading levels](#reading-levels)
- [Which level was being played](#which-level-was-being-played)
- [Loadout swaps the log does not state](#loadout-swaps-the-log-does-not-state)
- [Rates](#rates)
- [Reincarnation penalty](#reincarnation-penalty)
- [Current trio and journey](#current-trio-and-journey)
- [Speed](#speed)

## The developer's route is GENERATED

`src/renderer/src/data/levelingDevRoute.json` holds final rates only: no character names, no dates per row, no log lines. Never edit
a row by hand; run the script and commit the whole file. It counts by the same code as the developer's "My log" (owner: "lower level
stuff should match exactly"). A recount equals My log; play added later is priced and leveled by what the log said by then, so
a row can differ from My log by minutes or a sale.

```
node --max-old-space-size=8192 --import tsx scripts/community/dev-route.mts --parity engine/target/release/parity.exe --scratch <dir> <archives oldest first> <live log>
```

- **Logs:** one character, the owner's main, never an alt. The archives `eqlog_<Char>_<server>_<from>_to_<to>.log.gz` oldest first, then the
  live log. Read only.
- **Archive to skip:** two archives cover Aug 12 to Oct 6. Pass the longer one, whose name ends in `_2` (the app's sealed segment
  reads it, and it holds 18 more minutes). Leave out the short one.
- **Parity build:** build it from the same tree first, `cargo build --release -p parity` in `engine/`. The script refuses a parity
  older than the engine files that turn a log line into the numbers.
- **Forward only** (owner, 2026-12-28: "We should only be doing forward / delta. We should not be calculating again and again my old
  paths"). The counted total is kept in `route.json`, in `%LOCALAPPDATA%/everquest-companion-dev-route/<Char>_<server>` (`--cache` moves
  it). A run adds the play since `countedTo` and never works out an older hour again. A row may grow; it never shrinks, moves or goes.
  - **It counts up to the last settled moment**: a ding, a reincarnation or the owner's own `/who`, with a minute of log after it. Both ends
    of every stretch before it are known. Play after it is pending, and is counted once, when the next such moment comes. The run prints the
    pending hours; a `/who` in game settles them.
  - **It refuses to write** when a row of the committed file would shrink or go, and names the rows. Only `--full` may do that.
  - **A recount** happens with `--full`, or when `ROUTE_RULES` (`devRouteCount.mts`) was raised: the run says so first. Raise it only when a
    rule change makes the counted play wrong; it is the owner's call.
  - **An engine change is not a recount.** The kept folds are the starting state of new play (level, reincarnations, prices), so the logs
    are read again for them, and the run says so. Counted rows stay.
  - With no `route.json` the script stops and asks for `--full`. On a new PC copy the folder over instead.
  - A run that dies halfway loses nothing: each file is renamed into place, the total before the committed file.
- **TRAP: the kept count belongs to one clock.** `countedTo` is an instant, and the log's stamps are wall time read in the PC's own zone. The engine
  takes the zone from Windows and ignores `TZ`, so `TZ=UTC` does not help. The laptop is on UTC and the main PC on Alaska time: on 2027-01-01 a
  run on the main PC against the laptop's count counted the evening of Dec 28 twice (0.7 hours) and raised no error, since rows only grew. Run on the PC that made the
  count, or try it first with `--cache` and `--out` on scratch copies and compare the hours with a `--full` into another scratch folder.
  - The main PC's live log changes clock once: Alaska time up to Dec 18 23:27, UTC from `Sun Dec 20 18:05:46` on (the laptop's log was appended).
  - Not in the count: Dec 18 22:17 to 23:27 (0.33 level hours, 0.58 gold hours), which only the main PC's log holds. Adding it takes a `--full`, the owner's word.
- **Every run deletes the files in `pieces/` that its new cursor does not name.** They are only folds, made again from the logs.
- Time on the owner's logs (6 files, 9 pieces, 2026-12-28): `--full` 54 s; no new log 13 s; each ding or `/who` in the new log adds about half a second.
- **Check before committing:** the span in `about` ends at the last ding or `/who`, the pending hours are small, and the script warned of no
  dropped lines. Tests: `tests/devRouteCount.test.mts` (forward only, the refusal), `tests/devRouteLib.test.mts` (the joined pieces).
- **Why rows used to move (fixed 2026-12-28).** Play after the last ding was filed at that ding's level until a later ding disproved it: a
  ding to 49 on Dec 14, then 11.3 hours on the level-55 loadout filed at 49, all gone at the ding to 13 on Dec 23. The same guess
  between two dings one level apart never corrected itself (Dec 24's Kunark groups at 19). See "Which level was being played".
- Why the pieces are joined before they are read: each piece read alone split a silent loadout swap too early when the login that dates it
  was in a later piece. The `window` option is never a way to read a log in parts; `count` is the running total's.
- **Another player's data never ships** (owner: "use the data from malkil's for help during DEVELOPMENT"). No second route, and
  the button stays "Developer's route". It may be used as a reference while measuring.

## What the log gives

- **Party experience arrives from other zones.** A group fighting elsewhere pays the player wherever they stand (71 party lines
  in two minutes at a bank). Only a kill seen in the player's own zone within 30 seconds places experience there. The rest counts in
  the level's total and in no zone.
- **Only stated percents split a level** (owner: "if it doesn't show, it's so small it doesn't even matter basically"). Lines with no
  percent and the Dungeon Crawl reward count as zero. A level with no stated percent credits no zone.
- **The cap can state a percent**: at 50 a kill printed 0.6% to 2.2%. So "no percent" does not prove the cap, and a stated percent does
  not prove being below it.
- A zone stay does not end at a logout.
- Active time is the gaps of 10 minutes or less between experience lines and credited kills in one zone stay.
- Solo or group comes from the latest experience line's party word (owner: solo means nobody but a pet helps kill), never from a
  zone name that ends in "- Group".
- A group-mate often lands the killing blow, so a witnessed kill counts as the player's own experience.
- Archives folded before the engine kept a column (crawl completions, experience per kill, the `/con` level) do not have it until they are
  refolded. Without completions a crawl is timed by its first Reward Chest: 58 of 59 were right.
- The five crawls for a reincarnation token must be five different zones. The list of zones is `KUNARK_TOKEN_CRAWL_ZONES`.

## Reading levels

- **Ranges are labeled by the ding.** "a-b" holds dings a+1 to b, and the cap's own column is time at the cap. Never use the stated-level
  series of the zone history: it files a climb restarted at 11 under the loadout's highest level, which is how Befallen was
  recommended at 44.
- A ding is measured only when it is one above the last one, or a ding to 2 after a reincarnation.
- Time at a level nobody can know is left out, never guessed. The guide's note says how many hours (`unknownHours`).
- A reincarnation's reset is not a class swap; the charts, the feed and the range readout name them apart.
- Every period at the cap counts toward the cap, not only the last (owner: "i've been 50 MULTIPLE times").

## Which level was being played

`levelingGuideSpans.ts` files gold, motes and a ding's hours only at a level the log proves. The evidence, strongest first:

1. A ding, a reincarnation, and the player's own `/who` row (`selfWhoTs`/`selfWhoLevel`, engine since 2026-12-28). A `/who` within 30 s after a ding can
   still state the level before it (3 times on the owner's log): the ding stands.
2. **One level of percents.** Between a ding to N and the ding to N+1 the stated percents of one loadout add up to about 100. On the owner's log 449 of
   450 such pairs are under 107, and one is 143. Up to 110, every stated line is at N, whatever logins lie between.
3. **An experience line with no percent is the cap's**: 50 before Rulers of Kunark, then 55 once a ding or `/who` has shown the character
   at 55, else unknown. Not the crawl's reward line, nor up to 5 odd lines close among the other kind.
4. The swap rules in the next section.

- A stretch is cut at each login and at each change between the two kinds of line (`levelingGuideStretch.ts`). A part with no evidence is left out.
- **After the last known moment** play stays at its level across logins while the log shows no second loadout: most players have one. From the
  first sign on, only the moment's own session is at its level, since a login may follow a swap. The signs (`swapSeen`, `tailSwap`):
  - a ding or `/who` that does not follow from the level before it, or a reincarnation from below 50;
  - more than 5 lines with no percent on a loadout below the cap;
  - after the last moment only: over 110 percent with no ding, or percents per kill that change 8 times over, logins between or not. The change
    alone is false in 5 of the owner's 433 one-loadout ding pairs, so it never counts against play before a known moment.
  - A sign after the last moment leaves the evenings before it alone. A hole in the log over a ding looks like a swap too.
  - The developer's route counts none of this play: it stops at the last settled moment.
- A session whose percents per kill change 8 times over at one line is two loadouts, so an end's level does not hold through it.
- Checked on the owner's 517 `/who` rows, each judged with the rows within 30 minutes of it taken away: 441 right, 38 wrong, 38 at no level.
  The old rule: 205 right, 43 wrong, 269 at no level. The wrong ones are mostly the minutes around a swap.
- A ding's own hours leave out the time on another loadout. It had inflated few: 10 of 325 level rows moved, 1.2 hours taken out.

## Loadout swaps the log does not state

The game prints nothing on a loadout swap, so `levelingGuideSpans.ts` works out where one happened. The rules came from real nights that were
filed wrong. Replay these before changing them (owner's log):

- **Down from the cap:** split at the latest of the first stated percent, the last login, one level back from the lower ding, and the last line with no
  percent. On Nov 22, the
  first percent alone filed 3.6 hours and 45 motes of Plane of Hate at level 28.
- **Up before a reincarnation** (it needs a loadout at the cap): only that stretch is split. "No experience" is not the cap's shape: on Nov 11 a
  kill at 50 paid 2.2%.
- **Between two levels below the cap** (`swapBetween`): only when the sums from both sides, the longest pause and the change in percent per kill all agree.
  - Dec 5: ding 35, a swap, ding 26; 40 kills at 25 belong there.
  - Lines with no percent in between mean a third loadout at the cap: they are filed there, and only the ends' own sessions at the ends' levels
    (Nov 29 to Dec 1: one swap would have filed 9.6 hours of cap play at 9, 46 and 48).
  - Aug 16 to 17: the longest pause is a night's logout, but the percents changed 1.5 hours before it. The pause alone is wrong.

## Rates

- **Solo and group are never pooled** (owner: "that's not fair"). "Either" shows the better side with its badge. Old Major Potential rows with
  no side are the one exception.
- **Gold and Potential divide by active time**, never by the length of the stay (owner: "that same 20 mins should apply towards the other gold and
  potentials tabs, not 4 hours"). A visit that looted nothing is a rate of 0, not missing. Lake Nerius had 26 empty visits of 30: leaving them
  out said 7.2 an hour where the truth is 1.1.
- Typical drops outliers by 1.5 x the quartile range from four visits on, and drops nothing when both quartiles are equal. Known limit:
  among mostly empty visits it can still drop the one that looted.
- The best visit is the default (owner). At low levels a ding takes minutes, so no visit reaches the time minimum and the route keeps the
  zone before it.
- Rates are at base: the reincarnation penalty and experience events are divided out. An event line says so in its text; a plain line is
  divided only in an event's window of an old fold.
- Gold: a loot the player sold counts at that sale's price, oldest copy first; else at the player's own auto-sale prices; else nothing.
  Merchant sales are never counted a second time as coin.
- **Coin is never cut, only merged** (`progression_coin.rs`, 2027-01-01). Until then the oldest lines past 20,000 were deleted and every total read low:
  on the owner's whole history in one read, 147,664 of 305,147 pp.
  - Past the cap the oldest lines become one row a minute, then 2, 5, 15 and 60 minutes, only as far back and as coarse as the room needs. The owner's
    124 days (59,544 lines) fit at one and two minutes; the newest 4,096 lines are never merged.
  - A row never spans a zone line, level, login, own `/who`, ability purchase or change of experience kind. So zones, days, sessions and runs are exact. A new
    way to cut coin by time needs its instant in `coin_stops` (`progression_window.rs`).
  - A range drawn by hand over merged months can be off by one row at each edge, and a zone's best 15 minutes by some percent.
  - A merged row stands 1 ms after its first line, so no reader matches it to a loot of that second. What the merged auto-sales paid is in `mergedSale*`.
  - Merchant sales keep a row each, with no cap: each pairs with one row of the loot history, which has none either.
  - Other columns are still cut: experience and kills at 40,000, loot times and kills seen at 20,000, zones, logouts and deaths at 4,000.
  - Known: an item sold for free in the same second as a corpse's coin is priced at that coin (`instantSales`). Merged lines leave it out.
- A hidden base zone name hides every difficulty of it. Filters run on the rows, before any view is built, so the views agree.
- `MapZoneHistory.tsx` is not shown anywhere and is kept (the owner has not ruled).
- Zone history rates are per active hour. The zone table's columns follow its own rate switch, but every sort uses the active hour.
- "Session" means since the last login the log states. A log with no logout is one session.
- The tab reads two copies of the progression: `live` for the stated level and the AA clock, and `prog`, throttled to 5 s, for the slice,
  the charts and the ledger. A new heavy read takes `prog`.
- In the two zone rate tables a row with no figure is last in both sort directions.

## Reincarnation penalty

The rule, the owner's words and the open point are at the top of `shared/reincarnationPenalty.ts`: 10% for each reincarnation of the loadout's most
reincarnated race or class, only for levels up to the cap it was made at.

- Never count per character. That read right on the owner's log only because the same three classes were reincarnated each time.
- The rank the log states also counts reincarnations from before the log began. Counting only those in the record gave x1.1 where x1.3 was right.
- The log states a loadout's race only when it reincarnates.
- Detected is the default; the player can override it. Measuring it from kills:
  - Compare one mob, level and zone with itself. Kills with a `/con` level pair only with each other.
  - **Count on the 10% steps, never take the clearest ratio** (the extra x8/7 in Refined zones: MEASURED.md, "The reincarnation
    penalty"). A kill is corrected for it only when its own key also paid the plain amount: 1.3 x 8/7 is nearly 1.5.
  - Mobs of one `/con` level do not pay alike (a Rosch Mas Gnoll about half a Tesch Mas Gnoll), so keep the zone in the key.
  - One percent paid by two different mobs at one level is the per-kill cap, not a pair.
  - Another player's kills are never a reference in the app (owner).

## Current trio and journey

- One checkbox, under My log only. With it off, the guide is exactly as without the feature; ticking it changes no other setting.
- **One counting rule:** a window (Since, or a run) trims the gaps at its edges and gives each gap's time to the level at its end, as with no
  window. It never splits again at dings. A level whose start is unknown never counts inside a window.
- The note's active hours cover every band, a column head only its own. On `e2e-leveling.log`: 6.22 h = 2.88 h in 40 to 50 plus 3.34 h at the cap.
- `shared/progressionAt.ts` is the one place that answers "which zone, mode and level at this moment".

## Speed

Owner's complaint: 700 to 1,200 ms for each view switch. The shared math takes 1 to 4 ms. The cost was reading the whole log's rows again on every pick
(about 85 ms), and drawing 600 to 3,600 table cells (48 to 266 ms, now 11 to 66). What keeps it fast:

- `useGuidePrefs` keeps unchanged parts of the settings as the same objects, or the log is read again on each pick.
- Heavy parts draw from the deferred settings and are `memo`; give them no inline functions.
- A heatmap cell is a plain `td` with a class. Never put an `sx` object on each cell.
- `guideFromLog` alone: 34 ms for 5,300 experience lines.
