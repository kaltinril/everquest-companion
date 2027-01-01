# Open items and candidate work

Read this to pick new work, or to see which older questions wait on the owner. Checked against the code on 2026-12-27. What an
area's own file already lists as open is not repeated here.

## Waiting on the owner

- **Damage-over-time ticks with no fight open** are not counted (173 damage in the case measured). Count them?
- **Damage-over-time ticks on group members from a charmed pet:** the same gap (69,424 of a group mate's pet damage over 21 fights). Extending
  the exception would keep crediting a pet whose charm broke, until its next swing. Extend it?
- **A proc buff's length may be measured down to 0 s in the engine**, a floor the original author chose. Use the measured growth instead?
- **Warrior Pike's:** does the player keep the Forging Hammer handed in at each step?
- **Font reader at 1.5x UI scale:** a paste takes up to 0.5 to 1 s longer than OCR alone. Kept, for accuracy.
- **Upgrade maths:** is one qualifying stat enough for the SV Void of an upgraded item? No window yet (areas/gear.md, "Upgrade maths").
- **Wiki fix:** Enynti's page says a 22 minute respawn; the kills say `| respawn_time = 8:50`.
- **Wiki fix, check in game first:** An emerald drake's page says race `Dragon`; the wiki's other drakes say `Drake` (fork #5). The app already
  reads it as a drake by its name.
- **A "wiki says X, your log says Y" respawn suggestion** on the Gaps tab was offered, not asked for.
- **Merged loot history has no size limit** when it crosses to a window (`2026-11-21-loot-append-frames.md`).

## Small open points

- The spell page's ladder base carries no magnitudes.
- Factions: `Obtain <Item>` lines link nowhere. `loadFactionsNow` has no timing seam.
- The Sky Ready tab's checkbox has no e2e.
- **Backlog: the autumn clock change can run log time backwards** (owner: "backlog, worst case it screws stuff up for an hour").
  `engine/crates/eqlog/src/timestamp.rs` maps both passes through the repeated 01:00 to 01:59 hour to the first instant, so a line
  of the second pass sorts an hour early. A fix needs a parser that remembers the line before, which the one-line-at-a-time design
  does not have. Not seen in the owner's logs.
- The Gray Jr Apprentice Robe near miss ("Fix wiki title: Gray Sr Apprentice Robe") needs the owner's screen.

## Candidate work

- **Armor set tracking: document only, do not build yet** (owner, 2026-11-28: "the game is going to allow people to track armor sets
  for achievements or something ... so we should build out (not now in documents) a section for set tracking so users can go get set
  items to complete their sets"). Wait for the game's own announcement to see its shape.
  - Data on hand: `src/renderer/src/data/eqlegends/lootSets.json`, 279 wiki sets (274 complete). Every piece is in items.json, and 383
    mob drop entries name a set ("Bronze Weapons") rather than a piece.
  - The idea: a Sets section with the pieces held (bags, bank, worn) and missing; where each missing piece drops and whether it is in
    era; a "go get" view by zone; on the Zone & loot overlay a set name opens into its pieces, with the needed ones marked.
- **Phone or tablet second screen** (moderate; EQBuddy has one).
- **Character sheet as a PNG**, to copy or save.
- **Item lookup by hotkey** through the existing screen reader (moderate).
- **More Overview cards:** `2026-11-27-overview-widgets.md`, "Not built".
- From other tools, scanned later: `../research/2026-12-22-competitors.md`; the approved queue is `BASICALLY_DONE/2026-12-22-competitor-features.md`.

## Decided against

- A live "the wiki is missing this" check, and refreshing the wiki data inside the app: we keep wiki traffic down, and the pack is
  compared before each release.
- Leaderboards and shared profiles: they need a server.
- Installer cuts (owner, 2026-11-28): dropping Electron's languages ("i don't want to remove language packs if people were using them")
  and maximum compression ("will slow down extraction").
