# Features from the 2026-12-22 scan of other EQL apps

Sources: [competitors](../../research/2026-12-22-competitors.md) and [what players ask for](../../research/2026-12-22-user-asks.md). The owner approved the whole list ("Queue it all and do it all") and
it is built. What each feature must do is in its file under [requirements](../../requirements/). The code cites the numbers used here (W1 to W11, queue items 1 to 10, bug rows, Q25 to Q33).

## The bar for a new feature

Owner: "See if we can make our apps have as many (reasonable) features. We don't want random crap though", and "I want us to be the #1 app, accurate, efficient, fast, and easy to use but with the
option to be as detailed as users want."

- It answers a question a player has while playing, from data we have or may take. No new server, account or network traffic, and no second copy of something the app does.
- Accuracy first. Nothing that slows the log read, the launch or a tab switch.
- A simple first view, with the detail behind a "more" or a hover. Add to the screens there are ("Yeah we should try not to change the interface at all just add on to existing features").
- Ideas only from other apps. No code from GPL, AGPL, FSL or unlicensed projects.

## Left

- "Needed here" on the Zone & loot overlay (the Overview card is built).
- **U10,** a timer for instance charges, once a log line or a command shows the charges.
- Not now: a phone or second screen (owner: "not yet"); a first-run tour that lets you hide tabs; any new upload beyond the drop reports; publishing to the wiki from the app.
- A native Mac build: [2026-12-22-linux-mac.md](../2026-12-22-linux-mac.md).

## Skipped on purpose

An AI assistant inside the app, an MCP server, installing map packs or skins into the game folder, stream-overlay addresses, leaderboards and profiles, spreadsheet exports of builds.

## What the numbers mean

- **W1** the wiki pack's drop counts. **W2** its flag for penalties that grow. **W3** its amplification examples as tests. **W4** cast heals apart from procs. **W5** Fight tips. **W6** the
  Dungeon Crawl timer with a best per zone and tier. **W7** the idle pet warning. **W8** "Needed here". **W9** spell scrolls on a mob's loot. **W10** a fight as text for chat or Discord. **W11** the
  packing list of a quest plan.
- **Queue:** 1 fix-ups, 2 a reuse review, 3 the bugs below, 4 respawn timers (**U3**) and "Needed:" on the con card (**U6**; **U4**, bow damage on the meter, is bug row 1), 5 W8, 6 W9 to W11, 7 mez, calm and debuff alerts (**U1**, **U2**), 8 smaller asks (**U5** buffs you
  expect, **U7** motes per hour, **U8** inventory flags, **U9** overlay grow direction; also reading what was logged while the app was closed), 9 "Where next" on the Maps tab, 10 Linux and Mac.

## Decisions

- **W1:** worded as a share of the loot reported ("Wiki: 30% of 40 reported drops"), because the pack counts reports, not kills.
- **W5:** tips compare with your own last 30 fights, never with a fixed bar. They are not per hand, because the log does not name the hand. One short line each, the reason on the hover (owner: "it's
  very wordy").
- **Q23:** two live pets of one name share a row, "yours or <Owner>'s". The owner thinks it rare; it changes nothing outside that case.
- **Q25:** a `- Group` or `- Solo` zone line is a raid instance, not a Dungeon Crawl. Respawn timers show and learn there.
- **Q26:** the con card's "Needed:" line counts epic drops, with no switch. **Q28:** only those of your own classes.
- **Q27:** "Start over" on a respawn timer does not hide old gaps on the Gaps tab.
- **Q29:** "Needed here" is on for new installs only. An existing Overview was left alone.
- **Q30:** the fold of spell scrolls is on the mob page, its "Reported to the wiki" rows and the Zone & loot overlay. The Loot tab lists your own loot, so not there.
- **Q31:** a way not picked is marked "or" on the quest graph too.
- **Q32:** mez and calm warn 6 seconds early. Charm stays out, because its break is random.
- **Q33:** no switch for a faction bonus week until one has been measured.
- **Q41:** the item page's wiki drops are folded into "who drops it" (owner: "as long as we can get it looking clean").
- **Q42:** Best in slot does not suggest amplification donors (owner: "hmm, sure drop it"). A weapon's own exaltation is its best donor whenever it has the best ratio you can wield. Reversed on 2027-01-01 by Malkil's ask, relayed by the owner (requirements/bis-sheet.md).

## Bugs other apps have, tested in ours

25 were tested on 2026-12-22; those found in our app were fixed, but for these:

| # | Bug | State |
| --- | --- | --- |
| 1 | Bow damage missing from the meter | Not in ours. Other players' shots are counted, and so are your own: the owner's archives hold thousands of `You shoot` lines, and a replay files them under Ranged (2027-01-01) |
| 8 | Breaking one mez clears all mobs of that name | Two single mezzes on mobs of one name, cast at different seconds, are one row, because the log names no instance. Not changed |
| 9 | Mez length with upgrades | Read as 5% a rank, the low end. Dazzle IV ran 136 s where the app says 115 at least, until one clean cycle is learned. A better number needs more measured cycles |
| 11 | An overlay grows while it is dragged at 175% scale | Not tested; needs a hand on such a screen. The app sets no size during a drag |
| 14 | Two live pets of one name | Built (Q23). `engine/crates/fold/tests/pet_twin.rs` |
| 20 | Elixir of Speed, Clarity and other distillates as buffs | No real line seen. By the spell file Elixir of Speed shows; Clarity, Healing and Replenishment do not, because other spells share their text |
| 25 | Antivirus flags on the unsigned program | Waits for [signing](../2026-12-05-code-signing.md) |
