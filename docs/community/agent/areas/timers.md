# Respawn timers (the Timers tab, its overlay and the pre-alert)

Read this before changing a respawn time, which clocks a surface lists, or the alert before a respawn. The base rules (a
gap between deaths is an upper bound, watching is opt-in) are in [AGENTS.md](../../../../AGENTS.md), law 13. Asked for in
[respawn-first-sight.md](../../requirements/respawn-first-sight.md) and
[respawn-alert.md](../../requirements/respawn-alert.md). Game facts: [MEASURED.md](../MEASURED.md), "Instance lines".

## The time

- Three or more of the player's gaps within 50 s of each other lower the wiki's time to the shortest of them. They never
  raise it and never make one where the wiki has none. A typed time is always taken as it is.
- "Start over" in the edit dialog leaves out every gap whose death came before it (`RespawnWatchPref.since`); a typed time and the
  shared-name switch stay, and the Gaps tab keeps every gap.
- Only the shortest agreeing group is looked at. Under two minutes it is two spawns sharing a name, and the answer is
  none, not the next group.
- The engine is stricter at two minutes than the Gaps tab's `constantRespawn` on purpose. Do not align them.
- The rule exists twice: the engine, and `shared/respawn.ts resolveRespawn` for rows joined from archives.
  `tests/respawnAgreed.test.mts` and `respawn_places_tests.rs` hold the same cases.
- A wiki page titled for a zone (`A Skeleton (Najena)`) gives its time in that zone only, never in another: `zones` on the
  `respawns.json` row, read by `respawn_wiki.rs wiki_row` and `shared/respawnWiki.ts respawnLookup`. Never join that file by name
  alone. A page with a plain title speaks for the mob everywhere.
- `RESPAWN_SHAPE_VERSION` must not change for an added optional field: archives of another version are refused.
- A clock's base and estimate never move for time spent out of its zone. A zone nobody is in runs slower (measured), so the
  row carries the time away and the screen shows a range. Anything that prints a clock also reads `respawnLatestMs`. The
  order and the alert use the earliest time.
- A new field that a kill or a sighting writes on a clock must also be moved by `respawn_places.rs join_open`, or a
  corrected stay leaves it behind.
- Joining archives with the live log: a row of a shared name is read over the 10 minute floor on both sides before the join, because older
  archives were never floored. The sample count is the larger, never the sum.
- In the edit dialog, Save writes only what was typed. An untouched field follows the row, because the shared-name switch moves the
  estimate while the dialog is open. Typing the shown number another way (`525` for `8m 45s`) is saved on purpose: that pins it.
- The cap of 60 rows counts only zones you are not in; every clock of your own zone is kept. At the cap
  the counts read `60+` and the All zones list ends with a line saying so. Open: the exact number left out, which the engine would
  have to publish as row ids, so the archive join can count each clock once.
- Pins on the map say seen, then stale, then due, in the Timers tab's words. A seen pin never pulses.

## Which clocks a surface lists

- The zone side holds every tier. Owner: "don't restrict by difficulty, show all +0 through +4". The one test is
  `respawnTiers.ts respawnInZoneAllTiers`; the Timers tab, the overlay, Overview's "Respawns here" and the stat line all read
  it. Never give one of them its own filter.
- A clock shows its D0 to D4 chip only in a zone where some line names a tier, an instance or a crawl
  (`respawnTieredZones`, one set for every surface).
- Maps pins stay on the tier you stand in, on purpose.
- Clear all on the zone side clears every tier. That was our default; the owner may change it.

## The pre-alert

- The Timers tab sets only when. How it sounds is the seeded alert `respawn-soon` in the Alerts tab. Never speak or show a
  banner from here.
- It alerts for exactly what the Respawn overlay lists in your zone.
- The seed sets a cooldown of 0, so two mobs due together are both heard. A clock with a new base is a new alert; an
  estimate that moved is not.
- Ask `listensFor` who listens, never `trigger.type === 'app'`: the signal may sit inside an `any` alert.
- A captured value is cut at 48 characters, and an empty token is spoken as written. So the sentence is `{mob} {when}`, never
  one token, and every token always has text.
- It counts on a 1 s tick from main (`respawnAlertTick.ts`). A window's own timer may be slowed while it is minimised.
- Open: the Test button on this alert has nothing to fill its tokens with. A setting per mob needs an engine change: the
  engine publishes its own copy of a watch.

## Learning the respawn

- A learned gap is filed under the zone without its `[instance N]` tag (`learned_place`), because the respawn is the same in
  every instance and the wiki's three-gap rule needs them in one series. Clocks stay per place.
- The estimate pools the learned store, not only the history: opening the next private instance drops the last one's history,
  and an estimate read from history alone forgot every gap it taught.
- Open: a learned series still keeps the difficulty tier in its key, so the wiki's three-gap rule can split across tiers. The
  estimate pools by base zone and is not affected.
- A mob marked "several mobs share this name" estimates only from gaps of 10 minutes or more, the lowest of them
  (owner: same-named mobs made the clock read a minute or two). With none, it falls back to the wiki.
- The switch for that mark writes on the click, not on Save: Save is disabled while the row has no number.
