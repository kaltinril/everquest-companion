# The 2026-12-24 rewrite of the epic quest pages (waiting)

Status: not merged. 0.1.85 shipped the 16 epic pages as they read on 2026-12-23. This branch (`epics-rewrite-1224`) holds the
rest: the pages of 2026-12-24, their AI review, and the owner-format overrides that put back what the first reading lost.

- Why it waits: with this data about 70 unit tests fail. They pin the epics' graphs, warnings and talks as the owner and Malkil
  approved them (Magician, Monk, Shaman, Warrior, Wizard, Beastlord and more). Each needs a decision: the page changed, or our
  reading lost something.
- What is done: every LOST line of `quest-review.sh loss` was judged against the new page text (110 still print: renamed, or no
  longer on the page). The overrides say `by: "owner"` only because the format has no other hand-written value; the owner has
  not read them.
- What is left: the failing tests (`node --import tsx --test tests/quest*.test.mts`), `scripts/sources/quest-talks.json`
  (verdicts whose step is gone), and a look at the drawn graphs of the six epics above.
- The pages, by id: 15164 15165 15166 15167 15168 15171 15194 15195 15200 15202 15208 15214 15741 56658 56876 73708.

## Failing tests with this data

- Bring: the hand-ins and the combine container, by zone in the travel plan order
- Magician Epic Quest with the sub-quests' Vira hand-ins in the log, as the game names the items: both read done
- Magician Epic Quest: "Quest for Broom of Trilon / Shovel of Ponz" are the sub-quests, Akksstaff takes only the torn pages, Talk to Vira is optional
- Magician Epic Quest: Talk to Vira (sub-quests) gets no chain
- Magician Epic Quest: Talk to Vira ticks from her "construct" (broom) and "create" (shovel) answers, not from one alone
- Magician Epic Quest: every one of its Checklist lines tied; the torn-page line stands for its four pages
- Magician Epic, combined: one node titled with the four pages, as before
- Magician Epic, split (the default): Kill A Magician is four nodes, one per Torn Page, each fed to Akksstaff
- Magician Epic: Talk to Rykas (Token of Mastery) is listed under Give to Jahsohn Aksot, the step it feeds
- Malkil: "Kill A Magician" for the four Torn Pages, one page held: to do, naming the three still missing
- Monk Epic Quest: what not to hand the sane Kaiaren too early is on his hand-in, not on the mad one's
- Monk Epic: the mad hand-in is at the ruins, the sane ones at the lake hut, and the cards say which Kaiaren
- Monk Shackle Quests: the slave with a shovel is warned of where the shackles are handed in, beside what stood there
- Rogue Epic Quest: what not to say to Vilnius is on his robes hand-in, a line the parser took for a chat line
- SAFETY: an item held for the way not shown is never one to sell; nothing is asked for that way either
- Shaman Epic Quest (combined): "Talk to Abe the Abandoned" waits under the greater spirit's talk only
- Shaman Epic Quest (combined): every step is needed once, the chain under the final hand-in not run three times
- Shaman Epic Quest (combined): the completed booklet is handed in after its combine, one booklet
- Shaman Epic Quest (shipped data): Bondl's follow-up waits on the Tiny Gem hand-in with its own Done; the greater spirit keeps its chain
- Shaman Epic Quest (shipped data): after the Opaque Gem, the talk with Srafen the Soaked with the swim and the wait as its lead-in and the warnings on it
- Shaman Epic Quest (shipped data): each NOTE on the step it is about, none on "Give Sparkling Gem"
- Shaman Epic Quest (shipped data): the Test of Patience is one step per talk, in page order, each after the one before
- Shaman Epic Quest (shipped data): the first step says how long the run takes, the owner's measured hour over the page's 46 minutes
- Shaman Epic Quest (shipped data): with Optional steps off, the run is the wait at the spot, Abe's arrow and the greater spirit
- Shaman Epic Quest (split): "Talk to Abe the Abandoned" waits under the greater spirit's talk only
- Shaman Epic Quest (split): every step is needed once, the chain under the final hand-in not run three times
- Shaman Epic Quest (split): the completed booklet is handed in after its combine, one booklet
- Shaman Epic Quest: no turn-in in bear form is said over the steps, for it is about every one
- THE KEEP LINE and every reader of a plan's needs: 4 scalps for one headband, 4 of 4 when they are all there, a fifth says nothing
- Torn Page of Mastery Earth: the item data names more droppers than the page; the node says one and "+N more", the panel at most five
- Warrior Epic Quest: "Hail Kargek Redblade and Wenden Blackhammer" ticks from the owner's two hails
- Warrior Epic Quest: one NPC hailed is "1 of 2 hailed", still todo
- Warrior Epic Quest: the hail step stays a hail step, the "what favor" step keeps its own words
- Wizard Epic Quest: both checklists' Solomen step show the long walkthrough's talk, its Hail first
- a box with ways is taller by a line each, over nothing, its lines still level with its neighbours
- a hail step: another zone, the Start over or the player's untick leave it open
- a no-record name leading with an article answers to the game spelling without it; a name with a record keeps its own
- a press shows the quest instead, the same press on its box goes back, and a pick is kept by page id
- a quest's box is here where a mob drops its reward
- a thing the page says to collect and then lists for the combine is one thing: the Beastlord Epic's two gems
- a trigger kill on the shipped data: Cleric Epic Quest, "Kill Shmendrik Lavawalker to spawn A Spirit of Flame", the crown held
- a way of steps is named by its hand-in, and a done step keeps its other way while finished steps are shown (Warrior Epic)
- an item node always says its zone, the source name cut before the zone, never the zone
- cause 1: the page writes A Small Gem / A Broken Arrow, the game Small Gem / Broken Arrow, and the counting key keeps the article
- epics planned together keep their own chains: the two journals, the two scribbled parchments
- every detail belongs to a quest; step ids are unique in it, orders run 0..n, kinds and standings are closed sets
- every step's own note and danger in the shipped pack is said on a node (the ones that are not are printed)
- every warning of the shipped walkthroughs lands on a step (the ones that do not are printed)
- his plan (combined): the merchant's offers for the Small Gem and the Broken Arrow each raise the offer warning
- his plan (combined): the step boxes count the export's Small Gem and Broken Arrow, as the warning does
- his plan (combined): the ticked arrow node is done, and the arrow still warns while the step that takes it is open
- his plan (combined): ticking the step that takes the arrow done ends its protection; the gem it yields stays protected
- his plan (split): the merchant's offers for the Small Gem and the Broken Arrow each raise the offer warning
- his plan (split): the step boxes count the export's Small Gem and Broken Arrow, as the warning does
- his plan (split): the ticked arrow node is done, and the arrow still warns while the step that takes it is open
- his plan (split): ticking the step that takes the arrow done ends its protection; the gem it yields stays protected
- in our data: the Necromancer epic's Head is the game's Head of Sir Edwin Motte, and the epics keep their finished weapons
- progress on the quest is said on the kill, never switched to; a robe made is a robe had; ticks off the graph are kept
- the Done box and the overlay row follow the switch: one row per page split, one for the step combined
- the Monk Epic Quest with its boxes open, and the plan of the whole chain: one set of everything
- the Monk Epic Quest: each of its four quests once, where it is used, and the last box is the Celestial Fists
- the Monk Epic Quest: the robe in the bags (looted from Brother Zephyl) leaves nothing of its sub-quest to do
- the Monk Epic: the kill stands alone for the robe, and no step, count or table asks for the long way
- the Monk epic (owner 2026-12-08, "conform to the formats of the mage one"): its "Short Walkthrough/Checklist" is the checklist, read through its group headings; most of its steps tied
- the epic alone in the plan still keeps the headband and the sash, from their quests
- the line and the quote of every verdict are on its page, and only an unclear one may have no quote
- the owner's view: the Charred Scale hand-in stands directly left of Kill Gwan, in one Plane of Sky bubble
- the pack: every kill for its loot is done once its drops are held; a trigger kill only by its spawned NPC drops
- the quest data names the Small Gem's giver under the game's name: a greater spirit in Erud's Crossing, Shaman Epic Quest
- the real Monk Epic Quest: Brother Balatin takes both pipes and Robe of the Lost Circle; the pawbuster waits on nothing
- the real Warrior Epic Quest: the Tenal Redblade chain is one East Karana bubble, done steps hidden or not
- the same graph gives the same picture, and opening a quest box leaves the steps after it where they were
- the steps a page calls optional wait behind the switch; what passes through one is taken from the step before
- ticks never move: a combined tick ticks every page in split mode, and back
- ticks never move: one page ticked in split mode does not finish the combined step, stays its own, is no Old step

## Late files (2026-12-25), not stored yet

In `2026-12-24-epic-pages/`: a second round of overrides for Monk (15741, new), Enchanter (15167, new), Necromancer (15171),
Paladin (15195) and Ranger (15200), each to be stored with `quest-review.sh owner --page="<title>" --file=<json>` in place of
the one on this branch. `pins/` holds seven edited test files (as `.txt`; diff them against `tests/`): every Monk test in them
passed on a rebuilt pack.

- Talks: in `scripts/sources/quest-talks.json` Monk `8b3a1360`, Paladin `4e6eadfc` and `b5d2231e` need the page's
  new wording as their quote; Necromancer `a40f0af3`, Ranger `569e65c4` and `3d7e6fec` have no line any more; 21 more on the
  other epics are stale.
- End-to-end specs that pin the old Monk graph: `questKaiarenSteps.mts`, `quest-earlier.e2e.mts`, `questWaysSteps.mts`.
- The new pages write "X appears" where the old ones wrote "to spawn X"; `src/shared/quests/questSpawn.ts` reads only "spawn".
  Teaching it "appears" may put the spawn order back on every epic at once.
- Monk: the page no longer writes the robe's long way out, so with only the epic planned the Idol, Purple Headband and Red Sash
  of Order are no longer protected from selling. The owner should say whether that is fine.
