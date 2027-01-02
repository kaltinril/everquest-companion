# The game's map files, and the Find window

How EverQuest Legends stores a zone's map, how to add to one through our code, and what the game's Find window
and `/waypoint` can and cannot do for us. Read it before touching a map file, the pack writer, or anything that
would "add a waypoint to the game". Opened 2026-12-27 (owner: "a reference doc other agents can find that
describes the map format and all it's details like how to add walls, way points, points of interest").

Every fact carries one of three marks. Do not turn one into another without new evidence.

- **[EQL]** read in the EverQuest Legends install on 2026-12-27 (map files, `eqgame.exe` strings, `uifiles/default`,
  `eqstr_us.txt`) or on the EQL wiki.
- **[live]** known from live EverQuest, with its source in the last section. Likely the same here, not proven.
- **[unknown]** nobody has checked. Section 9 says how to.

## 1. The short version

- A map is up to four plain text files a zone: `<zone>.txt`, `<zone>_1.txt`, `_2`, `_3`.
- Two records exist: `L`, a coloured line, and `P`, a labelled point. **There are no icons, shapes, fills or
  pictures.** A symbol is something drawn from `L` lines (section 6).
- A map set is a subfolder of `<game>\maps`, picked in the list at the top left of the map window.
- We write two folders, `maps\Community-Edition` and, when the player asks for it, `maps\Community-Edition-Dark` (section 6, "Dark maps"), and only
  through `src/main/maps/communityPack.ts`.
- The game's Find list is not in any file we may write. `/waypoint` is the supported way to get a path.

## 2. The records

```
L 559.7800, -265.9100, -307.8800, 545.7800, -265.9100, -307.8800, 0, 0, 255
P 550.9322, -272.0950, -74.7384, 150, 0, 200, 3, to_The_Qeynos_Aqueduct_System
```

| `L` field | Meaning | | `P` field | Meaning |
| --- | --- | --- | --- | --- |
| 1, 2, 3 | start x, y, z | | 1, 2, 3 | x, y, z |
| 4, 5, 6 | end x, y, z | | 4, 5, 6 | red, green, blue, 0 to 255 |
| 7, 8, 9 | red, green, blue, 0 to 255 | | 7 | label size: 1 small, 2 medium, 3 large |
| | | | 8 | the label |

| Detail | Fact |
| --- | --- |
| What the client saves | [EQL] `L %0.4f, %0.4f, %0.4f,  %0.4f, %0.4f, %0.4f,  %d, %d, %d` and `P %0.4f, %0.4f, %0.4f,  %d, %d, %d,  %d,  %s`. `writeMap.ts` writes the same. |
| Precision | [EQL] Four decimals saved; read back as `%f`. |
| Spaces in a label | [EQL] Write `_`. The label is read with `%256s`, which stops at the first space. |
| Label length | [EQL] 256 by that format. Longest in use: 53 (default maps), 101 (a third-party pack). Ours cuts at 80 (`LABEL_MAX`). |
| Comma in a label | [EQL] 4.5% of labels in the installed maps have one, so a reader must join the tail back (`parseMap.ts` does). Ours never writes one. |
| Other characters | [EQL] No installed map has a non-ASCII byte. Ours writes printable ASCII only. How the game shows others: [unknown]. |
| Line endings | [EQL] CRLF in every installed file with more than one record. Five third-party files hold one record and no line ending. Ours writes CRLF. |
| Encoding | We read and write latin1, so every byte survives. No default file has a header, a comment or a BOM. |
| Empty file | [EQL] Packs ship zero-byte files, so an empty layer is normal. |
| Limits | No limit found. [EQL] Biggest default file: 26,383 lines and 144 labels. Biggest third-party: 316 labels. |
| Marker | [EQL, owner's picture 2026-12-27] The words stand centred ABOVE the point; a small arrow under them has its tip on it. All in the record's colour. |

## 3. Coordinates

**Map x is minus the second `/loc` number, map y is minus the first, height is the same.**

`/loc` prints `North/South, West/East, Height`. A `/loc` of `155, -411, 15` is `P 411, -155, 15`. In a file x grows
to the east and y grows to the south, as on a screen. The signs were measured against 7,423 wiki positions
(`src/shared/mapLoc.ts` header). Use `mapFromLoc` and `locFromMap` from that file. Never write the minus signs again.

Height: a position whose height nobody states is written as 0. The game's height filter can then fade it (section 5).
Never estimate a height, and never write a position the app does not know.

**A port's position is the client's own spell text** ("Teleport to 432,-772,35 in nektulos"). Do not judge it by a third-party
pack's labels: those show live's rebuilt zones. In Nektulos and Lavastorm the nearest third-party port label is far away, while the
default map has a structure there: Nektulos has four spires whose middle is within 1 unit of the landing, and Lavastorm has a
ring of stones at the landing's height, 50 units off, as in West Commonlands and South Ro.

## 4. Files, folders, layers

- **Zone names** are the client's short names: `qeynos` is South Qeynos, `qeynos2` is North Qeynos. The names of the
  zone files in the install are the list (`clientZones.ts`); `src/shared/zones.ts` maps the wiki's names.
- **Folder**: each subfolder of `<game>\maps` is one map set, by its folder name. [live, March 2012; EQL has the same
  list, "Map source".] Files directly in `maps` are the default set.
- **Never write into `maps` itself.** The client says so: "saving maps to the default location will likely result in any
  changes being overwritten after a game update." [EQL]
- **A missing file**: [live] the game looks in the chosen folder and, if it cannot find a map there, in the default one.
  Whether EQL does, and whether it does so for one missing layer: [unknown]. So our pack always writes all four files.
- **Whether a new folder is listed, or a changed file is read again, without a relog**: [unknown].

| File | Button in the map window | Default maps hold | Our pack adds |
| --- | --- | --- | --- |
| `<zone>.txt` | Base | walls and ground, and in some zones labels | nothing: the default map as it is |
| `<zone>_1.txt` | 1 | in 105 zones, labels: most of the zone lines, and portals inside a zone | getting around and services: succor, ports, voidlings, bankers, parcel vendors, Constructed Potential, the player's picks |
| `<zone>_2.txt` | 2 | in one zone only | mobs |
| `<zone>_3.txt` | 3 | nothing: no such file | people: merchants, guildmasters, quest NPCs, guards |

**Some zone lines are on Base.** 84 labels in the default files, 33 of them in zones the client has (Plane of Knowledge 22,
West Cabilis 5, Bazaar 4). Base is always the game's own map: the "Zone lines" switch takes labels off buttons 1 to 3 only.
A "portal to" that names no zone (the Plane of Sky's islands, West Freeport's tower) goes nowhere outside its zone and is
never taken off (`isZoneLineLabel` in `zoneTravel.ts`).

The file numbers mean nothing to the game beyond the button. Third-party packs often use `_2` as a colour legend drawn
far outside the zone, so our reader keeps layer 2 out of a map's extent (`LEGEND_LAYER`).

## 5. The map window

[EQL, `uifiles/default/EQUI_MapViewWnd.xml` and `EQUI_MapToolbarWnd.xml`]

- **Layers**: Base, 1, 2 and 3 each have a show button and an "active" button. Active is the layer the game's own
  editing writes to.
- **Labels** turns every label off. Lines stay, so our symbols should too: [unknown].
- **Filter Z** hides lines by height above and below you (Z Min, Z Max, Fade %); **Auto Z** picks the range by zone. Labels
  fade too [EQL, 2026-12-27]: one written at height 0, for want of a stated one, was nearly gone for a player at -20.
- **Search** has a "Matched Labels" list. Our labels should be found by it: [unknown].
- **Edit Map** opens a toolbar: add, edit, move or remove a label, start and end a line, clear a layer, save. A player
  can therefore change our files in game. Such a file is kept, not replaced (section 7).
- The player's settings for this window are in the `[MapViewWnd]` part of the game's UI ini (`LayersVisible`,
  `ActiveLayer`, `HeightFilter`, `HeightLow`, `HeightHigh`, `LabelsActive`, and others). We never write it.

## 6. How to add something

All of it goes through our code. Never edit a file in the game folder by hand or by script.

**Add a labelled place of a kind we have** (a port, a named mob). Fix the source: the wiki, the shipped seed, or the
player's log. The mark follows on the zone map and in the pack.

**Add a new kind of mark.** One list decides everything: `PACK_STYLES` in `src/shared/mapMarkers.ts`.

1. Add the name to `MarkerKind` and a row to `PACK_STYLES`: layer, colour, size, switch name, words. `off: true` starts
   it switched off; `fine: true` puts it under "More choices", only for a kind that is also `off`: nothing may be on out of sight. The switch, its count and its storage key come from the row;
   its one line of description is `DESC` in `PackKinds.tsx`. Decide which starting points hold it (`packPresetList.ts`).
   Which zones show it needs nothing more: All zones, Towns and one zone hold any kind of the list (`packLevels.ts`).
2. Make its marks in `src/renderer/src/features/maps/packMarkers.ts` (`packSources`). A mark with no known position is not made.
3. If the zone map should show it too, draw it there from the same maker function, as `succorMarker` and `portLandings` do.
4. Pick a mid-tone colour. The map's ground is light or dark by UI skin, and a test needs a contrast of 2.5 on both.

**Add a line or a wall.** The writer takes lines as `MapRawLines`: `coords` (six numbers a line), `rgb` (three) and
`count`. `formatMap(lines, points)` in `writeMap.ts` turns them into a file. A wall is one `L` a segment. We draw none
today: walls come from the player's own default maps, read again on every run. Never invent one, and never copy one
from a third-party pack: those maps are their authors' work and are not in this repo.

**Add a symbol.** Give the kind a `shape`: one or more strokes round (0, 0), each a run of points joined in order (`closed()` ends
one where it began), about one unit from the middle to its furthest corner. The writer, the preview and the switch's swatch all draw
that one list. A dozen lines is plenty; 18 is the most today. Druid port ring, wizard port star, succor cross, voidling diamond,
the player's picks a triangle, bankers a coin, parcel vendors an envelope, the Constructed Potential a cube.

- **The coin** is a ring with a dollar sign in it: 12
  lines, 5 for the S, 1 for its bar. Compared at the size of a whole town in a 640 px window (15 px across): a ring in a ring and
  a ring with a bar read as a second port ring; the sign with no ring is small and looks like part of the walls. Only the sign says money.
- **The envelope** (parcel vendors) is half again as wide as tall, with the flap's V: 6 lines. An upright sheet with three lines did not
  read as a letter in game (owner, 2026-12-27).
- **Kinds that stand side by side** (`shares: true`, bankers and parcel vendors): one whose symbol would touch one already drawn gets a small cross
  and its own label instead, so two tellers at one counter are one coin with two names, not a blot. Two kinds never share: a banker by a parcel vendor keeps both.

- Size (`symbolReach`): lines are in map units, so one size has to do for every zoom. At "Range = 90" the window shows about 109 by 120
  units, 3.1 px each. The first rule, 1.2% of the longer side, gave 19 units in New Sebilis Expedition (1,551 long): a 122 px
  rectangle (owner: "way too big"). Now the 1.2% is reached at 4,500 units and shrinks with the length below that: 6.4 there, 40 px at that
  zoom, 3 px with the whole zone in view, where the label does the work. Never more than 0.4 of the usual way to the next mark, never
  under 0.4% of the length or 3 units, never over 200.
- The symbol is centred on the exact position, in the kind's colour, on the kind's layer. Its label starts 1.15 times the size above it,
  so the two do not cover each other.
- "Draw symbols" turns them all off, and then the labels stand on the exact position again.

**Labels that would overlap** (`packRoom.ts`, `makeRoom`). The game prints every label whole, above its point, at any zoom, so two
close points run into each other. With symbols on, ours is set up to six rows above or below, and to one side, when it would hit another or a symbol. This is judged
with the whole zone in a window 640 px long. The game's own labels never move. THE MARK'S PLACE NEVER MOVES: the symbol, or a
small cross for a kind with none, stays on the exact spot, and a thin line leads to the label. No name is left out for want of room. What the game's real
letter widths are is [unknown]; ours are an estimate (0.55 of the height a letter, heights 10, 12 and 14 px), and so is the 640 px.

- **Each label takes the place that costs least** (`COST`), big ones first; then each is asked again when something near it moved, up to eight rounds. Every
  move lowers the zone's whole cost, so it ends and the same marks give the same files.
- **Judge a change by the names that are mostly covered, not only by the pairs.** Counting pairs alone took them from 7,054 to 2,502 but in South Qeynos left
  as many names more than half covered as before (110, then 111 of 143): piles became pairs, one name flat on another. So how much is covered costs more than touching.
- **The line leans** (owner, 2026-12-28: "can we do a slight angle away from the point"): 20 degrees off straight up, or 35 or 50 where that is
  better. The small arrow over every point is the game's own, always upright, and nothing in a file turns it. Our line is an `L` record, so it can lean.
- The side is a rule: away from the marks and labels near the spot, the nearest counting most, and with
  none to either side away from the middle of the map. No point goes past the map's left or right side.
- No line crosses another or ends on one: a place whose line would is never taken. No line is longer than six rows, however it leans.
- The line ends at the label's point (the arrow's tip), under the words. That is the one part of a label that keeps its place at every zoom: words keep
  their pixels, so a line cut short at them would hang loose when zoomed in. A label below its mark so has the line through its own words.
- **The price is paid zoomed in**: a line grows with the zoom, so a name that made room stands farther from its mark on the screen. So length costs (`row`).
- Measured over the 129 zones with the default kinds, 2026-12-28 (4,676 labels; the whole zone in 640 px), before and after `makeRoom`:

| | Before | After |
| --- | --- | --- |
| Overlapping pairs, whole zone in view | 7,054 | 2,480 |
| of them, the game's own labels on each other, which we never move | 793 | 793 |
| Overlapping pairs zoomed in 2 times, 4 times | 3,203, 1,454 | 825, 410 |
| Names more than half covered | 1,533 | 730 |
| Names with a line, and its mean length | 1,584, 28 px | 2,707, 34 px |
| Longest line | 55 px | 83 px |
| Our names within 150 px of their mark, zoomed in 4 times (of 3,972) | 3,554 | 3,010 |
| Lines that cross, lines that lie on each other | 0, 0 | 0, 0 |
| Working out all 129 zones | 0.03 s | 0.6 to 1.2 s, on a busy PC |

- What is left is towns with more names than room: in Ak'Anon the names together are as large as the whole map. So merchants
  start off in the 25 cities (owner, 2026-12-28; `START_LEVELS`). With what the app starts with now: 3,901 labels, 1,670 pairs (600 and 318 zoomed in 2 and 4
  times; 793 are the game's own), 441 names more than half covered. South Qeynos 767, then 185, now 67. The table is with merchants on everywhere.

**Add a layer.** Not possible: the game has Base and three buttons.

**Try it.** This only reads the game folder and writes a full pack into a folder of its own:

```
node --import tsx scripts/community/map-pack.mts --eq-root "<game folder>" --out "<empty folder>" [--kinds succor,druidPort] [--no-symbols] [--dark]
```

**Dark maps** (Malkil, 2026-12-28). The game prints a file's colours as they are, on a light or a near-black ground, so the dark window needs
a set of its own. "Map background in game" on the Cartographer picks which set the page shows and writes.

- **Two folders, not one set recoloured**: every character reads the one maps folder, and one may play with the dark window and another with the
  light. Each run writes one set; the page says when the other is in game too and out of date. The second costs as much disk again (about 85 MB).
- **Colours** come from `darkInk` in `src/shared/mapInk.ts`, on walls, the game's labels and our marks alike; the preview asks the same function.
  It works in OKLab: hue kept, lightness lifted on a slope, never to one floor. Black becomes (158, 158, 158), gray 128 becomes 215, water
  (0, 0, 255) becomes (84, 136, 255); bright yellow, green and cyan stay.
- **Measured** in the [pictures](../screenshots/2026-12-28-map-dark-mode/): the dark ground is (16, 16, 16), the light one (148, 146, 148). Most walls there are
  blended to about 17% of their colour (black is 13 on dark, 123 on light), which looks like Filter Z fading other floors. So black needs far more
  than the usual 4.5 to 1: at 17% it now has a contrast of 1.29 on dark, against 1.02 before and 1.40 for black on the light ground.
- Over the 100 colours of the game's default maps, 69 were under 4.5 to 1 on the dark ground (lowest 1.03) and now none is (lowest 4.68; black 7.1).
  Colours of one file that were clearly apart stay so; near twins, like water 240 and 255, become nearer.
- Change a number in `mapInk.ts` and dark sets made before do not show as out of date, unless `DRAWING` in `packMarkers.ts` is counted up.
  That marks the light sets too.
- The light set is the same to the byte as before this was added.

**Remove it.** Delete `maps\Community-Edition` or `maps\Community-Edition-Dark`. Nothing else was changed.

## 7. Our code, and its safety rules

| File | Job |
| --- | --- |
| `src/main/maps/parseMap.ts` | text to lines and points |
| `src/main/maps/writeMap.ts` | lines and points to text; `mapLabel` cleans a name |
| `src/main/maps/packs.ts` | finds the installed map sets; skips ours, so the app never reads its own marks back |
| `src/main/maps/packFolder.ts` | our folders' names, and the file that proves it is ours |
| `src/main/maps/communityPack.ts` | checks a request, builds and writes the pack, one run at a time |
| `src/main/maps/packStatus.ts` | tells what is on disk, and the stamp of the game's own maps |
| `src/shared/mapMarkers.ts` | the kinds: layer, colour, size, shape, words; one source for the zone map and the pack |
| `src/shared/mapInk.ts` | the dark set's colours: one pure function |
| `src/shared/packLevels.ts` | which kinds a zone shows: its own choice, then Towns, then All zones; one rule for writer, preview and switches |
| `src/shared/packLabels.ts` | what a zone's files say: shared labels, symbols, lines; ONE drawing for the writer and the preview |
| `src/shared/packRoom.ts` | room between the labels: where each name stands |
| `src/shared/parcelVendors.ts` | who takes parcels: the wiki's class, and a short list of names; no positions, those are the catalog's |
| `src/shared/townServices.ts` | who is a banker: the wiki's class, a list of names from a log, the player's own log; and where a Constructed Potential stands |
| `src/shared/mapLoc.ts` | `/loc` to map and back |
| `src/renderer/src/features/maps/Cartographer.tsx`, `Pack*.tsx` | the Cartographer tab: `PackPreview` and `PackMap` the map, `PackKinds` the switches, `PackLevelPanel` which zones the switches are for, `PackPickPanel` the picks, `PackStatusPanel` what is on disk |
| `packMarkers.ts`, `packQuests.ts`, `packPicks.ts`, `packChoices.ts`, `packPresetList.ts`, `packWords.ts` (same folder) | the marks, whose a quest is, single picks, what is stored, the starting points, the words |

Rules, each held by a test in `communityPack.test.mts` or `communityPackChoices.test.mts` (labels: `packLabels.test.mts`; picks and classes:
`packPicks.test.mts`):

- Writes go to the asked set's folder only, `maps\Community-Edition` or `maps\Community-Edition-Dark`; the other is never touched (`mapInk.test.mts`). A zone name must be a bare file name, so none can lead out of it.
- A folder of that name without our mark file, or one that is a link or junction, is refused. A completely empty one is used:
  a run cut short leaves that.
- Each file is written to a scratch file first, made new every time. One left behind may be a hard link to another file, so it is
  removed, never opened (`gameFileSend.ts`, shared with the macro and spell set senders).
- `community-edition-pack.json` lists each file we wrote with its sha256. A file changed since, or added by the player, is
  kept, and named on the tab until it is gone. Only our own unchanged files are replaced or removed.
- The default maps and every other set stay byte for byte the same.
- A default map that is empty at that moment does not remove the zone's files: the game may be writing it.
- The mark file keeps a stamp of the default maps' content, so a patch that changes them shows as "Regenerate".
- **The app never reads our pack back**, or the Zone map would show each mark twice. `isOwnPack`
  says yes to any folder with a file named `community-edition-pack.json`, whatever its state (made, half made, unreadable) and
  whatever the folder is called, so a copy is known too; and to a folder named `Community-Edition` or `Community-Edition-Dark` with labels in that set's exact
  colours and sizes on their buttons, or with files that cannot be read. A folder of that name the player filled themselves is
  still listed: no other map set we have seen uses our exact inks. A copy under another
  name with the mark file taken out is not known.
- A pack is about as big as the default maps: 88 million bytes, 84 MB as Windows and the tab count it.
- A run starts from the default maps each time, so nothing piles up and what is switched off is gone.

**Trap for e2e specs**: `stageFixture({ maps: true })` links the REAL maps folder. A spec that presses Generate must make
its own folder, as `tests/e2e/map-pack.e2e.mts` does, or it writes into the game.

## 8. The Find window and `/waypoint`

Owner, 2026-12-27: "how does the game offer Waypoint find locations in game is that in the map files or an ini file or
core game files we shouldn't touch?"

**Neither the map files nor an ini.** The evidence:

- [EQL] No list of Find places exists as a file in the install. The `[FindLocationWnd]` part of the UI ini holds only the
  window's layout and column widths.
- [EQL] The window has Category and Description columns, filters and no add or save control. The client's strings
  beside it are "Zone Connection" and the tradeskill objects (forge, oven, loom and so on), so those entries appear to be
  built by the client from the zone it is in.
- [live] Whether an NPC is findable is a flag the server sends for each NPC (community server emulator notes).
- [live] The path is asked of the server, and the server answers with its points (packet notes, 2024).

So a player cannot add an entry of their own, and neither can we. The third-party tools that do it change the running
client. **We never do that**: no client files, no memory, no packets.

| Route | State | Verdict |
| --- | --- | --- |
| Copy a `/waypoint` line for the player to paste | [EQL] The command exists: "draw a path to a specific location ... also be marked on your map." The app copies it already (`features/maps/waypoint.ts`, `CopyLoc.tsx`). | Safe. Use this. |
| A macro line with `/waypoint` | The app has a macro sender with its own rules. Whether the command runs in a macro: [unknown]. | Safe through that sender. Not built. |
| Labels in our map set as things to click | Does nothing in EQL (owner, from memory). Live has had a right-click path since 2012; not here. | Closed. Never say in the app that a label can be clicked. |
| Write the UI ini | It holds nothing about places. | No gain. Do not. |
| Add to the Find list | Only by changing the client or its traffic. | Never. |

**Order of the numbers.** [EQL wiki] `/waypoint <y>, <x>, [<z>]`, with commas: the order `/loc` prints. The client's own
usage text says "x, y, z". The app writes `/loc` order (`NS_FIRST` in `waypoint.ts`).

Our marks are therefore map labels, not Find entries. Do not call them waypoints in the app.

## 9. What only a look in the game can settle

1. Whether `Community-Edition` is in the list without a relog.
2. Whether the colours read well on the player's UI skin; and for the dark set, whether black walls on other floors now show enough.
3. Whether the symbols of 2026-12-27 (smaller, the envelope) are a good size, zoomed out and in.
4. Whether Filter Z fades our symbols at height 0 as it does labels (it does: section 5).
5. Whether the search box finds our labels.
6. `/waypoint` order: stand somewhere, type `/loc`, walk away, use the first two numbers in that order, and see where the path ends.
7. Whether one missing layer file falls back to the default map (rename one file in a copy of a map set, never in `maps`).

Write each answer here with its date, and change the mark.

## 10. Sources

- EQL: `eqgame.exe` strings; `uifiles/default/EQUI_MapViewWnd.xml`, `EQUI_MapToolbarWnd.xml`, `EQUI_FindLocationWnd.xml`;
  `eqstr_us.txt` 8326 (the `/waypoint` usage) and 8327; the default maps; the wiki's command page, from the page cache.
- Live, March 16 2012 patch (map folders, fallback, label search, and live's right-click path, which EQL does not have): https://everquest.allakhazam.com/story.html?story=29306
- Live, October 20 2021 patch (`/waypoint`): https://everquest.allakhazam.com/story.html?story=37853
- Live, map window: https://camelot.allakhazam.com/wiki/eq:Map_Window and https://www.eqmaps.info/eq-map-files/
- Path request and answer: https://sourceforge.net/p/seq/mailman/message/58807471/
- Findable NPC flag: https://www.eqemulator.org/forums/archive/index.php/t-39492.html
- `/wp` as a short form is from another game. It is not in EQL's client: do not write it.
