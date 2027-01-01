# drop-db-submit: what was asked for

Sending the player's own loot to the wiki's drop database (`Special:DropDatabase`) through
`action=eozobservations` (schema 1). The contract, the pace and what an event may hold: [WIKI.md](../agent/WIKI.md),
"The drop database". Newest row at the bottom. Rules: RULES.md, rule 19.

| Date | Asked by | The ask | Status |
| --- | --- | --- | --- |
| 2026-11-23 | owner, after Maergoth (wiki admin) on Discord | Hook the app up to the wiki's drop database, as the wiki's own tool (Eye of Zomm) does: convert the app's recorded loot to schema 1 and submit it through the API, so wiki loot lists get their percentages automatically and hand-written `[Overall: ~N%]` notes are no longer needed. Maergoth: "massage yours into something the wiki knows what to do with and submit it via some api calls". The wiki counts % per drop, not per kill. | built 2026-11-24: `src/main/dropObs/`, off by default (Preferences > Loot to the wiki). Copy wiki page no longer writes `[Overall: ~N%]` (gaps-tab.md) |
| 2026-11-24 | owner | "Anything that is left for us to do in this connectivity to the WIKI first pass ... make sure it is easy to use, and intuitive and flows well, and the user can use it easily if they enable it." Work in a worktree; do not merge to main_community yet. | built 2026-11-24: two numbered steps that fold into "Signed in as X" once a sign-in has worked; the card says what is left, what went and why the wiki refused a report |
| 2026-11-24 | owner | "I think the sending should be optional even further. They should be able to say trickle my data in the background or only send when I click the button." | built 2026-11-24: Off / Send in the background / Only when I press Send |
| 2026-11-28 | owner | Status box read "Sending... 37,106 left, about 186 minutes to go. / 1,800 reports sent so far · last sent just now": "can you add a progress bar instead of just the numbers here? The end should show count and somewhere it should show time left. This should then be able to be optionally added to the title bar like the CPU usage is." | built, not seen on screen: a bar with the count and the time left on the card, and a switch (off by default) for a small one in the title bar |
| 2026-11-28 | coordinator, from the installed app's wiki-requests.jsonl | Batches went once a minute, not every 30 s: the next attempt was due 30 s after the answer came back and the 30 s timer landed a hair early, so it waited a whole interval more. Make it one batch per 30 s (120 an hour, the wiki's announced limit), never past the announced `hourlyBatches`, keep the rate-limit backoff, and make the time left use the real cadence. | built, not seen on screen: one batch per 30 s, counted from when the last one went out, and slower when the wiki announces fewer batches an hour |
| 2026-11-24 | owner | Asked at the 0.1.56 release whether to ship it (an earlier row said not to merge yet; another session merged it at 15:10): "shit it all, off by default". | shipped in 0.1.56, off by default |
| 2026-11-29 | owner | "lets do 1-3", from the list of what Eye of Zomm sends that we do not (WIKI.md, `action=eozobservations`): (1) kill events (`kind: kill`, the NPC, no item, quantity 1, `sourceKind: kill-line`), players, the player's own pets and anything the engine marks a player left out, the same ID, zone, future-stamp and backlog rules as loot; (2) `zoneTitle` / `npcTitle` / `itemTitle` only when our committed wiki data names one existing page exactly (a known redirect counts, a fuzzy or ambiguous match does not), omitted otherwise; (3) `catalogVersion`, the version of the app's wiki data. No event already sent may change; development sends nothing to the wiki. | built 2026-11-29: (1) only kills the log credits to the player; (2) titles from the committed wiki data; (3) `everquest-companion-wiki/<scrapedAt of items.json>`. IDs of loot already sent did not change. The rules are in the defaults below |
| 2026-11-29 | owner | Asked whether the app should read the wiki's drop database back: "sure we can consume that data, just as long as we don't lose value, sometimes i think it's better to see drop chance from a mob than the weird way he's calculating drop info". Show the database's numbers (GET `action=eqldrops`, read schema 2) next to the app's own per-kill figures, never replacing them, labelled so nobody reads them as a chance per kill. | built 2026-11-29, not seen on screen: the mob page keeps "seen by you" first and adds "Wiki: 12% of 340 reported drops" in grey, plus a "Reported to the wiki" section for items only the database has. Switch "Show the wiki's drop numbers", off by default |
| 2026-12-04 | owner | With a screenshot of `Special:DropDatabase` (42,432 entries, every row's Instance "Unknown", a red `Fine Steel Rapier +2` row): "is our drop loading sending all the correct data?" | audited and fixed 2026-12-04: a raid zone line goes as `raid` (rule of 2026-12-15 below); a tiered item goes as its base name with the tier in `tier`; a title the wiki refuses is left off instead of losing the whole report. Nothing already sent is rebuilt |
| 2026-12-04 | owner | Answers to the audit's questions: (1) "sure as long as we've spot checked" (merge the three fixes after a spot check); (2) "yeah, raid is only when we've created a raid instance to kill one of the raid bosses": `normal` for everything that is not one of those raid instances (open world, ordinary instances such as Dungeon Crawls), `raid` as built; (3) city quarters: "depends on how he wants it reported, do what he wants". | built: `normal` for everything that is not a raid instance; city quarters go as the log names them, which is the wiki's own convention |
| 2026-12-05 | owner | On the contract check's missing tests and `maxlag`: "Not sure but ok, see what Eoz does, I feel like we are uploading ungodly slow". Measure the real upload speed, see how Eye of Zomm batches and paces, send as fast as the contract allows without breaking a rule, add the missing contract tests and `maxlag=5`. | built 2026-12-05: measured at 97 to 99% of the wiki's ceiling already (WIKI.md). `maxlag=5` and the contract tests stay; the burst that Eye of Zomm uses was built and turned down the same day (next row) |
| 2026-12-05 | owner | On the burst above: "I was fine with us trickling them in. I don't want to overwhelm his API, so as long as we are following rules sure but we shouldn't burst a bagillion messages in a short time span and overload him", and "nice, but i was fine with trickling them, batching is fine as long as it doesn't overload and also produce potential duplicates". Go back to a steady trickle (evenly spaced, at most one batch per 30 s, never more than the hour's cap in any rolling hour, no back-to-back sending), keep the other fixes of the row above, and confirm no duplicates. | built 2026-12-05, not seen on screen: one batch every 30 s, never sooner after a restart, a crash or a new sign-in, under the rolling-hour cap. No duplicates, pinned by `tests/dropObsNoDuplicates.test.mts`: a batch whose answer was lost goes again byte for byte and the wiki counts it once |
| 2026-12-05 | owner | On the drop upload: "it's fine, just indicate what we send to the wiki when they turn it on in the preferences so they know all the data that CAN get sent". | built 2026-12-05, not seen on screen: "What can be sent" and a "Never sent" line on the card, shown before any sign-in. `tests/dropObsSent.test.mts` fails when the app sends a field the list does not name |
| 2026-12-05 | owner, with Malkil's logs: "See if you can use this along with my stats to help us ... in all aspects of the app ... loot" | (audit finding) With Keep log history on, a loot row from before a log's first zone line now carries the zone the archive ended in (log-archive.md, same date), so it is sent like any other corpse loot; kill reports already took the carried zone (mergeProgression.ts). Measured on the events the app would build (built locally, nothing sent): Malkil's live log 15,778 rows gave 14,106 loot reports and 13,227 kill reports; left out 1,538 Reward Chest, 73 destroyed, 61 with no zone (now carried with history on). IDs unchanged (the zone is not in an ID). | built 2026-12-05. The owner's word was asked on whether these few rows a cut leaves (about 50 to 100 a cut) should be sent too; to hold them back, revert `mergeLoot` |
| 2026-12-07 | owner ("sure signout and a separate delete stored credentials") | The saved wiki sign-in (the Bot password Loot to the wiki and Publish to wiki share) gets two separate actions where its state is shown (Preferences card and the Publish dialog): **Sign out** ends the wiki sessions and keeps the saved Bot user name and password, so the next sign-in needs no retyping; **Delete stored credentials** (with a short confirm) removes the user name and the encrypted password from disk and signs out, so nothing secret about the wiki stays in the app's files. The state in plain words: "Signed in as <bot>", "Saved, not signed in", "Nothing saved". The password and token are never logged or printed; the main handler must really delete the fields, durably. | built 2026-12-07, not seen on screen: both actions on the Preferences card and in the Publish dialog, one saved sign-in for both. Sign out also turns sending Off (else it would sign back in); Delete rereads the files and shows an error if any still holds the password. What was already sent stays recorded |
| 2026-12-09 | Badgley13 (fork issue #26) | "It looks like the update to treat all aliases on a server as one character is causing the data from the main character to resend while you are on logged into an alias." | fixed in 0.1.70 (`1da6b8a24`): a report's ID is the server and the row, never the name, and the old name-based IDs are checked too, so nothing delivered goes again. Test: `dropObsEvents`. The reporter, on 0.1.70: "this looks fixed thank you." |
| 2026-12-15 | owner (relayed by the coordinator), after the wiki maintainer said the raid / non-raid ambiguity is the main problem in automatic submissions | Kunark raid loot (`Karnor's Castle - Group 2 (Adaptive)`, Veeshan's Peak, Chardok ...) went to the wiki as `normal`: make the upload's `instance` agree with the loot place rule, one shared helper, measured over all the owner's logs. | built: `raid` for any ` - Group` / ` - Solo` zone line, in every zone (`shared/lootPlace.ts isRaidZoneLine`, the loot chips' rule too). About 1,388 reports sent as `normal` from Dec 10 to 15 cannot be recalled and are never resent |
| 2026-12-16 | owner, asked whether loot whose name fits two wiki pages (two Beastlord claws are both "Claw of the Savage Spirit" in game) is skipped or sent without a page | "i'd say just send both, that sucks the decide to makle them the same name" | not built: a report per page would put false drops on the wiki that only its admin can take back. Measured on the owner's 48,829 reports: 5% have such a name, and sent once with no title they land on the right page in all but 6 of the 2,454 that could be settled; "both" would show a Reanimated Berserker's Bone Chips as 43% instead of 76%. Nothing settles `Claw of the Savage Spirit`; the clean fix is a wiki page of that name listing both claws |
| 2026-12-17 | TobyCatVA (fork issue #41, "EQLwiki tie in"); owner's reply on the issue | Reporter: "Is it possible to have all the info about items, drops, NPCs, fights, average hits, spells cast against the player, etc., all collected, stamped with the character name to give credit for the info dump (or not), and then sent off to the wiki either in the background or as an optional 1-click button?" Owner: Wiki Gaps is manual information gathering; the app already ties into the wiki's official API, optionally, under Preferences > Game > Loot to the wiki (an account and a code, as Eye of Zomm needs); item stats read from images (OCR) can't be trusted 100%, so that is unlikely to be automated; "I'll also have the agents look to see if there is more we can do." | partly built, seen in the e2e harness only: the Gaps tab's Drops domain points to Loot to the wiki. Credit by character name followed (row below). Fights, average hits and spells cast on the player have no field in the wiki's API and would be page edits |
| 2026-12-17 | owner ("sure"), on the proposal in the row above (credit by character name, consent only) | An opt-in "credit my character name" switch on the Loot to the wiki card: off by default, one plain sentence of what it does; on, each report carries the character's name as the schema's `characterName` (consent only, and only when the wiki's status advertises it); off, never. The "What can be sent" list names it only as "your character name, if you turn this on". Reports already queued: decided at send time, so turning it off stops it at once. | built 2026-12-17, seen in the e2e harness only: switch "Send your character's name with your reports so the wiki can credit you" (the attached log's character). Turned off, the name is also taken off the batch in flight; a report the wiki already stored with the name stays as it is |
| 2026-12-22 | owner, on the competitor scan's candidates 1-3 (`../research/2026-12-22-competitors.md`): "Sure let's do whatever you think for now and I'll also review later" | Candidate 1: read the drop database's counts the wiki's GitHub data pack carries since 2026-12-14 (`observedDrops`, `meta.observedDropsVersion === 1`) into our data, smallest sensible shape, per NPC and item, and show them where the app shows a mob's loot and an item's droppers, marked as the wiki's observations, next to (never replacing) the wiki page's drop lists. | built 2026-12-22, seen in the e2e harness only: the mob page shows the pack's copy, dated, while live numbers are off or unreachable; the item page shows each dropper's share (now folded into Who drops it, item-page.md). Worded as a share of reported loot: the pack's `totalReports` is the sum of its items' reports, so "dropped in 12 of 40" would read as a chance per kill |
| 2026-12-23 | owner, with a picture ("it says i'm logged in but that the bot passwod isn't saved... How can i be in both situations?") | The card never shows a signed-in name while sending is stopped over the sign-in, and a saved Bot password this computer cannot unlock (the app's folder copied from another PC) says that, with the boxes to paste it again, never "No Bot password is saved". Publish says the same. | built 2026-12-23 (`tests/dropObsSignInStops.test.mts`) |

## Defaults taken (owner may overrule)

- Off until the player turns it on in Settings; nothing is sent before that. This is a new
  network call (RULES.md rule 15).
- Sign-in with a wiki Bot password (Special:BotPasswords) holding only the `eozobservations`
  grant, stored encrypted. Never the account's main password.
- Loot and kills (kills since 2026-11-29). Loot: the player's own loot only, `explicit-corpse` only
  (a line that names the corpse, with or without the word). Not sent: destroyed items, Reward Chest loot, loot with no
  corpse named, player corpses.
- (2026-11-29) Kills: only the kills the log credits to the player, `You have slain X!` and
  `X has been slain by <your bound pet>!`. A kill someone else made, a group member's included, is not sent: the engine
  keeps those with no name. Eye of Zomm sends them; doing so needs a small engine change and the owner's word first. Left out
  as well: a player slain, a name the `kills` module did not count, a kill with no name or before the log's first zone line.
- The loot already in the log is sent too (real recorded observations; the spec allows old
  `observedAt` for offline delivery), newest first. The card shows how many before the switch is turned on.
- No `characterName` (the spec wants explicit consent to publish it). Since 2026-12-17 the credit
  switch is that consent, off by default.
- (2026-11-29) Wiki titles: an item title by the name without its tier, against item page titles,
  `|itemname` and redirects; sent only when the name leads to exactly one page (`dropObs/titles.ts`). `Bone Chips` names
  two, `Chardok` folds onto two, and `a bandit` in a zone none of its pages lists has none, so these go without a title.
- (2026-11-29) `catalogVersion` is `everquest-companion-wiki/` + the `scrapedAt` of items.json, the
  stamp each wiki refresh writes. So an event sent again after its record was lost (a reinstall, a second PC) comes back as
  a conflict, not a duplicate: the wiki keeps the first copy and the card says "already reported with different details".
- Player corpses and players slain: a source or a kill named for any character in the Logs folder
  or a current group member is not sent. Other players are not known to main, so a stranger's corpse is sent as a mob.
- A source the line named is taken as the corpse (`explicit-corpse`), whether or not the line said
  "corpse" (the `You looted X from Y and ...` forms make the word optional); `Reward Chest` is not.
- A wiki assertion failure (`assertuserfailed`) stops sending for this launch only: the next
  launch, or Sign in again, signs in again. The credential stops last until Sign in again.
- (2026-11-24) Remove clears the user name, password and switch, and keeps the record of what the
  wiki took, so signing in again (even as another account) never resends it. (Remove is now Sign out and Delete, row of
  2026-12-07.) The 50 newest refused reports are listed; refused reports are never resent.
- (2026-11-24) The status is asked every 5 s while the card is open; main reads the loot for it at
  most once per 10 s.
- (2026-11-24) Send modes: a player who had the old switch on keeps the background trickle (files
  without the new field read as background). A Send now run carries on with Preferences closed, and ends when nothing is
  left, on a stop, or when the app closes. Only when I press Send never signs in by itself.
- (2026-11-29, the read) The wiki's drop numbers are off until the player turns them on: a new
  network read (RULES.md rule 15; the owner, 2026-11-11: "we do not want to hit the wiki so much"). The mob page offers
  "Show them" where the numbers would be.
- (2026-11-29, the read) Only the mob page shows them (the one screen that lists a mob's drops with
  the player's per-kill rate), one mob a request, never the whole database. The answer is kept a day; a failed read is not
  retried for 10 minutes. The data pack's copy asks nothing and is also on the item page (owner Q41, item-page.md).
- (2026-11-29, the read) Which rows count: the page's zone when the database has reports there,
  else every zone for the name. Normal, raid and unknown are added together, and `+N` variants fold. A share of reported
  loot, never a per-kill rate.
- (2026-11-28) The title-bar switch is this machine's choice (localStorage `eq.dropObs.titleBar`),
  not shared in a settings profile. It costs at most one loot read per 30 s, and none while off.
- (2026-12-04) `instance`: `raid` only for a ` - Group` / ` - Solo` zone line in Permafrost (`The
  Permafrost Caverns`) and five more zones. SUPERSEDED 2026-12-15 (row of that date): any such line is `raid`, in every
  zone. `normal` for the rest (owner: "raid is only when we've created a raid instance to kill one of the raid bosses"). The
  ~42,000 `unknown` reports already there stay apart in the database; the app's own read adds them together.
- (2026-12-04, owner: "depends on how he wants it reported, do what he wants") A city's quarter
  stays itself (`East Freeport`, not `Freeport`), as the wiki's own tool does. Mapping them would split our reports from
  everyone else's.
- (2026-12-04) `item` is the name without its ` +N` / ` +N (Exaltation)` tail, the tier in
  `tier`: the database never strips a tier itself. The ID still hashes the row's own spelling.
- (2026-12-04) A title holding a character the wiki's title check refuses (`[ ] { } < > | # ~ :`,
  or a leading `.`) is left off: the wiki rejects the whole event for it, and a rejected event is never resent.
- (2026-12-05, the trickle; owner: "we shouldn't burst a bagillion messages in a short time span and
  overload him") Pace: one batch every 30 s, never narrower, whatever the wiki announces, and never over `hourlyBatches` in
  a rolling hour. A batch refused whole is followed 30 s later too. A batch counts against the hour when its answer comes, or
  when its submit ends with no definite answer (the wiki may hold it).
- (2026-12-05, the trickle; owner: "batching is fine as long as it doesn't overload and also produce
  potential duplicates") A batch is saved before it is sent and resent exactly until a receipt books it. IDs are hashes of
  the content, so even a resend after a reinstall is never a second report.
- (2026-12-26) A changed PC time zone keeps every ID. The state saves the zone its
  booked IDs were built under (areas/gaps-and-wiki.md). A report from before the move that was not sent yet is off by the
  hours between the zones. The one hour a year that a spring change makes unclear is not sent while away. A zone the
  computer does not know stops sending and says so.
- (2026-12-05) Every request of the sender carries `maxlag=5`, the Test sign-in button's too (one
  client). A `maxlag` answer is no answer about the batch: it is resent as it was.
- (2026-12-05) A per-event `capacity` rejection in a receipt is kept as refused, as Eye of Zomm keeps
  it.
- (2026-12-16, checked, nothing changed; owner: "we should be doing wiki updates too right ?") What a report says of the place:
  `raid` for a raid zone line, `normal` for everything else. The API takes only `normal`, `raid` and `unknown`, so a Dungeon
  Crawl or a private instance cannot be told; a new value is the wiki admin's to add. The Gaps tab writes no raid facts on
  pages: Publish fills empty template fields only.
- (2026-12-05) The card's "What can be sent" list names every key an event, the batch or the
  sign-in carries. The never-sent line says "Corpses and kills of your own characters and your group are left out", not "no
  other players", because a stranger's corpse can still be sent.
- (2026-12-22, the pack's copy) Off or unreachable, the mob page shows the data pack's copy rather than
  nothing: it is committed data, no request. The live answer replaces it when the switch is on and the wiki answers. An older
  pack never replaces a newer file, and a pack without `observedDrops`, or with another version, leaves the file as it is.
