# Combat: meters, pets, procs and crawls

Read this before changing what the damage meters count or show, who owns a pet, proc counts, the death recap, the swing
timer or the Dungeon Crawl count. The fold's general laws are in [AGENTS.md](../../../../AGENTS.md), "World-model laws".
Asked for in: [meter-scope](../../requirements/meter-scope.md), [meter-dps-clock](../../requirements/meter-dps-clock.md),
[meter-pet-split](../../requirements/meter-pet-split.md), [pet-rules](../../requirements/pet-rules.md),
[combat-procs](../../requirements/combat-procs.md), [dungeon-crawl-kills](../../requirements/dungeon-crawl-kills.md).
Counts are in [MEASURED.md](../MEASURED.md).

## Whose damage a meter shows

- Two keys. `eq.combat.meterScope` is the preference; the overlays and the Overview card follow it.
  `eq.combat.tabScope` is the Combat tab's own pick. Owner: a pick in the tab is "only for the combat tab, not the
  overlay". A pick in Preferences clears the tab's key.
- The Group scope hides rows of kind `other`, so an unclaimed pet shows under Everyone until it is tied to a group
  member.

## Damage over time on the meter

- Every bar that holds ticks says how many and their size (`6 ticks · 39dmg each`), in the tab, the mob drill and the overlay, from one
  function (`abilityStats.skillStatParts`). The size alone read as one tick to a player, and the overlay opens no row.
- One spell is one row, its ticks and its direct hit together (`skillGroups`). Only the ticks are counted as ticks, and the direct
  hits follow them: `37 ticks · 540 - 1.9kdmg · 6 hits 67 - 74dmg`. `TickLabel` keeps the count whole in a narrow bar.
- "Damage by mob" has one row per mob name ("a goblin slavedriver x4", `mobLabel.mobKey`), not one per mob. The engine books every
  line on the oldest living mob of a name, so a split between them is made up; the sum is right. Do not split them again.
- The engine's numbers are not a count of mobs, so `mobLabel.MobLabel` counts only what they prove; the header and Copy use the same
  count. It can be low, never high.
  - Misses, resists and strangers' hits before the engine follows a mob carry its bare name, then the same mob gets its number.
  - A mob unseen for 20 s (`PRESENCE_GONE_MS`) is numbered again without a death. A second number after such a lull proves nothing,
    even when there was a death: the fight's view holds no death lines.
  - A one-word name can be a player, so it never gets a number.
- While you are charmed or feared the log prints your ticks with no caster. `feardots.rs` keeps them yours only when your own tick of that
  spell was on that mob name at most 13 s before (counts: MEASURED.md, "Your ticks while you are not in control").

## What DPS divides by

- One key for every damage meter, `eq.combat.dpsMode`: Fight (the default), Active or Both.
- Fight: every row is divided by the fight's clock, the first to the last attack aimed at its mobs, landed or not, by
  anyone the rows count. The owner chose it ("yes like EQL Parser"). A mob hitting the puller before anyone attacks does
  not start it. The Fight rows add up to the headline.
- Active: a row is divided by its own first to last swing in each fight, summed. These rows do not add up to the fight's
  rate, on purpose.
- The fight clock is the union of the rows' own clocks, so no row's Fight DPS is above its Active DPS. Counting landed
  damage alone broke that (a mob absorbed the first 17 s).
- The fight's length (`durationSec`) is a third clock, first to last damage line of anyone. Incoming damage, the healing
  meters, the timeline and the proc view use it. `enc.last_ts` decides when a fight closes; a stranger's line makes a
  fight longer but never holds it open.
- A new way to write a row must go through `Agg::at` and `both()`, or its clock is not stamped. A new meter must pass
  `clock` to `meterPanel`, or it shows Active.
- After any change here run `scripts/community/dps-check.mts` on a real log. Expected tables:
  [the 2026-12-13 audit](../../audits/2026-12-13-dps-mode-check.md). "Rows whose own clock is longer than the fight" must
  be 0.
- Both is shown as three columns (FIGHT, ACTIVE, TOTAL) under one header, not as words. Owner, on words: "BOTH IS UGLY AND
  DUPLICATED?". A skill lane has no clock of its own and leaves ACTIVE blank. The overlay and the tab draw the columns in
  two files that must match (`meterBothCols.tsx`, `BothCols.tsx`). The Overview card has room for Fight only.
- The mode names the rows' rate, never the headline's: under Group and Everyone the headline is the share of the fight's
  rate in every mode. "Active" on screen means only this mode; the older busy-time rate is worded "busy".
- The switch sits where the player looks, in the overlay's tools row, the Combat tab and Preferences (owner: "WHERE do i
  change it"). The Combat tab's line above the meter is full at the 900 px minimum window: find room before adding to it.
- A headline's time is `headlineClock.headlineClockSec`, never `durationSec`. The Combat tab, the Overview card and Copy all use it.
- The Everyone headline of a zone stay divides by your fight time plus the stretches where damage landed with no fight of yours open
  (`LooseClock`), each ended by a fight or 60 s of quiet. `durationSec` stays your fights alone, because per-minute figures read it.
- A pet claim can move a clock into your row, so `OwnClock` keeps finished spans per fight and joins one fight's two clocks once.

## Pets on the meter

- Layouts (`eq.combat.petLayout`): "Inside its owner's bar" (the default), "Its own bar", "With its owner". Inside its
  owner's bar holds for every owner with a row, not only you. A pet whose owner has no row keeps its own.
- "Split pets" is a view of that key, not a second key.
- One pairing of pets and owners, `combatPetGroups.petsByMaster`, and one row sum, `summedFigures`. A new way to show
  pets uses both. Scope is applied before the fold, so an owner and their pets stay together.
- Pets together joins one owner's pets in one bar. Your pets fold into your bar before that, or the pack's empty
  categories spoil the resist rate.
- The overlay's DPS chart line follows the "Its own bar" layout (`dpsAt.outRate` is the one sum). `series.peakOut` still
  includes the pet: quote `chart.peakVis`. The Combat timeline shows you and pet together on purpose.
- Your summoned pet is shown by its bare name (owner: "<Name>`s warder", not "<Name>`s warder (41)"): it comes back with
  the same name at every summon and zone. A charmed pet keeps its number, because its twins share the room.

## Whose pet it is

- The log names a pet by name only, and names come round. The engine credits what the log can tie and labels the rest.
- `ever_struck` refuses a caster's pet claims for good, so only your own real hits may set it: not damage shield ticks,
  and not a riposte against a live group member.
- A leader line that names somebody else is refused only for a pet you have now, not for every name you ever had.
- `is_summoned_pet_name` is the game's own table of 1,204 summoned names. A table name is never put on the roster because
  of a buff burst. A player may really be called Karn or Garn, which the table also holds, so a join, group chat or the
  owner's own add still counts.
- A pet the game names after its owner (`` X`s warder ``, `pet`, `ward`, `familiar`) is tied by its name, with no claim.
  It never overrules an existing tie.
- An unclaimed table name reads `Pet (X) - owner unknown`. A group mate's summon just before it first acts gives
  `Pet (X) - Owner (guessed)`; how the guess is made is in pet-rules.md. A leader line or a claim settles it and moves the
  earlier damage, also in a closed zone stay, but only from the pet's first unowned action: an older stay's row was
  another pet's.
- A pet sentence that names no owner (`Sorry, Master... calming down.`) keeps that row. It used to delete it, and on the
  owner's log to Dec 28 that lost 1.3 million damage in the finished fights.
- A group mate's leader line or guess takes finished fights only from the pet's current stretch (no break of 24 hours,
  `SAME_PET_MS`). Your own claim takes them all. Do not bound yours by your last summon cast: tried on 2026-12-29, it
  took 880,000 damage off your row, most of it by pets that first acted soon after your own summon.
- Only a melee line shows that an ally's pet has a twin. A pet's lifetap prints `X hit X ... by Lifebite`, and read as a
  twin it stopped all credit for good.
- A player's hit on your charmed pet's name is on a hostile twin: nobody can hurt a group mate's pet. Outside the group
  only a proven player counts, because a named mob fighting your pet prints the same line. A mate's damage-over-time tick
  with no live twin is on your pet, cast before the charm, and books nothing.
- A summoned pet killed by a mob it never hit is dead, when its name is one a summoned pet can have. Being bound as
  summoned does not prove that: a charmed mob whose charm was not seen is bound that way too.
- Two live pets with one name (your pet and a group mate's): their lines cannot be told apart, so they go on one row,
  `yours or <Owner>'s`. A death line leaves your claim standing, because a false pet death would lose every later swing;
  the next first-person line says which one lived. Lines from before the twin was known stay on your row.
- From Rulers of Kunark (2026-12-08) a player can hold several summoned pets, up to 3 (`petcap.rs`). It is a best guess the
  owner asked for ("make your best guess. We'll fix it on go-live day"). Your own
  line `You cannot have more pets: ...` states your number, which then counts until a stance, invocation or Arte line. Past the cap the pet
  seen least lately goes. The
  rule follows the line's own time, never the PC's clock, so a replay and live play agree. A charm is not counted.
- Not read: an ally pet's heals, resists and casts. Not decided: what else should end your own claim on a name (rule 4 in
  pet-rules.md).

## Procs

- An area proc that hits several mobs is one firing. A hit joins the oldest firing of the last second that has not hit
  that target yet, so a second hit on one target is a new firing.
- The area list exists twice, in `spellfacts.rs` and `shared/aoeSpells.ts`. Change both.
- Limits, since the log has no cast id: mobs with one name count too many; firings on different targets within a second
  count too few.
- Open: a hand-cast area spell whose lines cross a second is partly filed as procs. A group heal proc counts once per
  member healed.

## Which verbs get their own lane

A class skill's verb gets a lane (`melee_skill`); a weapon verb does not. The proofs, from the original author's counts of the
owner's log (1.4 million lines), so nobody has to earn them again:

- Cleave: 71,104 `You slash`, 0 `You cleave`, and 20,334 cleaves coming in. A verb that never prints for a player without the skill
  is gated on the skill.
- Smite: skill-ups tick under its own name (280, beside Kick 296, Bash 222, Backstab 200, Frenzy 196). A weapon verb never does:
  slash ticks `1H Slashing`.
- Ranged: `You shoot` ticks under Archery, and the bow is in another slot than the hands. `You throw`: 0 lines.
- Strike: the verb of every monk special. The line that names the special prints once, at the level-up, so a log that starts later
  never has it. The row then says "Strike"; never guess the first special of the class.

## Death recap and swing timer

- The recap keeps every hit and heal on you in the last 15 s, whoever the meter credits. A death with no fight open shows
  only on the zone stay.
- The log prints a mob's name with either capital (`A tree snake bites YOU`, `a tree snake hit you`), so the recap groups
  without case.
- The swing timer is measured, never worked out from weapon delay. Log times are whole seconds, so no single gap is the
  delay; the average of the last 16 is. A two-hander's gaps run 2, 3 and 4 s and read 2.875 s. At about one swing a second
  the bar is noise. Both hands share a verb, so dual wield reads as one combined pace.
- The engine writes `death-recap.json` and `swing-rounds.json` in `tests/fixtures`, and the TypeScript tests read them. After
  a deliberate change, regenerate them from the Rust test's failure output.

## Dungeon Crawl kills (`crawlKills`)

- The game prints no progress, so the number needed is learned: the count a zone's finished runs most often ended at, the
  lower on a tie. `MEASURED_CRAWLS` starts it off. A zone with neither says "? (learning)".
- The Kunark patch changed the count of the Plane of Hate, so there a run since launch rests only on runs since launch. Another zone whose
  count is seen to move joins `CRAWLS_RECOUNTED_AT_KUNARK`.
- Which kills count, and the order of the finishing lines: MEASURED.md, "Dungeon Crawl kill counts". The guards are matched as
  `Trooper <Name>` and `Crusader <Name>`. Also not counted: a slain friend, and an NPC the game stopped counting, from the
  minute it stopped (`NO_CRAWL_CREDIT`; only names the game gave).
- `warder` alone is a mob word (`a decrepit warder`); only `'s warder` is a pet. The looser rule lost 3 kills a run in Fear.
- The hub and the instance share a base name, so a run resumes only on the exact zone line, within an hour. A plain
  instance line is also the open world's: only a creation notice, an invite or a `- Group` / `- Solo` line starts a run.
- The rares list shows only mobs a con called rare, or placeholders on the mob's own page, never a mob the wiki merely
  calls named (guards, hub NPCs). It matches on `planner/itemSupply.ts mobKey`, which drops the article.
- The 100% mark is for three named characters only (`CRAWL_MARK_DEVS`: Malkil, Drywrought, Kaltinril), to gather data. Owner: "We want to accurately
  calculate the number of mobs in a DC that are required to complete it". A crawl needs its count and its named, so the
  count at completion is too high when the named came last. Nobody else sees it, and it has no setting.
- What a run gave (`crawl_gains.rs`, measured in MEASURED.md "What a Dungeon Crawl gives"): counted from the zone line to the
  completion, only while `PlaceTrack` says you stand in that instance. After it, only the Reward Chest and corpses of mobs slain
  before the end. Coin is corpse coin plus auto-sold loot, never a vendor's.
- When the log cannot say whether a stretch was in the instance, the run has no `gains` and every screen says unknown. Never 0.
- The overlay shows motes and fragments by kind from the start of a run (`potentialLines`), on the face because a locked overlay takes
  no click. Both lines are always there and the kinds stand by grade, so a drop moves nothing below, unless a new kind needs a
  second line in a narrow window.
- Item names are kept for the newest finished run and the live one only. All other runs keep numbers.
- Best for motes (`shared/crawlMotes.ts`) ranks places with 3 or more runs and leaves out runs from before the chest patch.
- Open: the total of rares is not in the log, and a con-rare mob the catalog does not place in the zone is not listed.

## Copy

- Copy lists what the screen lists: give it the panel's own rows and headline, never the bare segment. The drilled copy does the same.
- The first line always carries the fight's length. The rate gets " over m:ss" only for outgoing damage and only when its clock differs
  from that length. Incoming uses the fight's length as its clock; without that guard it prints a wrong time.
- The healing headline follows the scope and the healer picked (`healRows.healHeadline`). The overlay's stays the whole segment, on
  purpose. When nothing was removed the engine's own figures come back, and copying the healer array loses that.

## What opens, holds and closes a fight

- Closing is checked on every event, before the line is filed (`eval_closure`). Never check it per kind of line: a replay has no meter
  reads and would then disagree with the live meter. `fold/tests/replay_matches_live.rs` compares the two; add a case for any new kind of
  line that books into a fight.
- A stranger's line or an unclaimed pet's never holds a fight open: 20 s after your last line it closes. The rule stays, because mob pets
  vanish with no death line.
- Your own mez on a mob holds the fight open until it wears off, the mob dies, or 180 s pass. Roots do not.
- A mob's swing at you, your pet or a group member brings it into the open fight. It never opens one or moves a clock.
- A zone stay is dropped only when nothing in it is ours. Never test for "no start time": a stay with only a fall or a miss has none and
  holds the death recap.
- At a zone line a summoned bind crosses. So does a bind known only from a leader line, when the pet's name could be a player's.
- The rule "record everything" asks `friendly_person`, not `ally_friendly`: named mobs cast too, and the wider test dropped every group
  mate's hit on them.
- A special attack's name (Round Kick) holds only while the last own `/who` row has a class with that skill. A class swap with no `/who`
  is not seen. To measure: `cargo test -p fold --test special_lanes_loadout -- --ignored --nocapture`.
- A hold's landing and its end can reach different modules: a root lands as a buff and ends as crowd control, a snare the other way round.
  Do not widen the `ensnar` stem: Snare would then fire "Mez / root broke".
- Not counted, by the owner's rule that a line counts only when damage passed between us and them: misses on an invulnerable mob, and
  damage shield hits a mob absorbed.
- Open: in the repeated hour of the autumn clock change `Fold::last_ts()` is the largest stamp, not the newest.
- `You were hit by non-melee for N damage.` (lava, a trap, a fall) is damage you took from nobody: it goes in one Environment row
  and opens, extends and names no fight (owner: "if we didn't do damage to them, or they didn't do damage to us it doesn't count").
