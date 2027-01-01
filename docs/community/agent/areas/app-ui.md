# The app's shell and shared screen parts

Read this before changing the left menu, What's new, popups, colours for good and bad, Back and Forward, how tabs load,
shared tables, item icons, the Loot item page or the Overview. How things look and which control to use is in
[STYLE_GUIDE.md](../STYLE_GUIDE.md); it is not repeated here.

## Left menu

Asks: [sidebar-groups.md](../../requirements/sidebar-groups.md).

- A new tab goes in a group of `GROUPS` (`NavDrawer.tsx`) in the same change, with an icon no other row wears
  (`tests/navRail.test.mts`). Maps sits under Research by an agent's choice; the owner never placed it.
- The menu may scroll, but only when it does not fit (owner: "always allow a scrollbar but only if it needs it"). The
  scrollbar narrows the text column, so a long label can wrap. When `stepNavReach` (`tests/e2e/text-size.e2e.mts`) fails on
  a wrapped row, shorten the label; do not delete the check.
- Rows use `minHeight`, never `height`. The shortest row must hold the largest text and icon
  (`tests/navMenu.test.mts`): a new step on either size ladder keeps that.
- A row's height was once worked out on paper and the menu ran over. Measure it.
- Mark a tab beta through `BETA_VIEWS` (`appViews.ts`), never with a chip (owner, of the badges: "everything's beta lol").
  `VIEW_LABELS` stays plain: Back buttons and What's new say the name without the mark.
- The size, rail and hidden-tab choices are this PC's: not in the settings export.
- A hidden tab that is on screen keeps its row until the player leaves it. Preferences can never be hidden. When Overview
  is hidden the app opens on the last open tab, else the first visible one.
- The Preferences card for the menu is a factory call because `tests/uiScale.test.mts` counts the inline items of that
  section.

## What's new page and notices

Asks: [whats-new.md](../../requirements/whats-new.md).

- The unread dot reads `eq.whatsnew`, not only the store's `lastSeenNotesVersion`: that key counts the original app's
  versions, which stopped at 1.16.0, so no community release is ever above it. Open: the strip along the bottom edge and the
  NEW chips still read that key only.
- A new notice is one entry in `STANDING_NOTICES` with an id never used before. The notices are drawn on the page, so only
  the page marks them read; Preferences clears the release part only.
- The dot's test id must not start with `nav-`: `nav-rail.e2e.mts` reads every `nav-*` as a row with an icon.
- The release list is generated from the release commits and never edited by hand. Its parser reads capital section names, plain group
  headings and `- ` bullets.

## Counting what a filter hides

The rule is in STYLE_GUIDE.md, "Nothing is hidden without a way back"; every list is in
[the audit](../../audits/2026-12-15-silent-hides.md).

- The count is what this rule alone keeps off: the rows every other filter would list. A row two rules refuse counts under
  neither, because switching one off would not bring it back.
- A filter whose control is not drawn must not narrow the list (Gear's deity chip ignores the Controls picker for this).
- A deity, class or era that arrives after the first paint must be part of the filter's cache key, or the list is never
  filtered again.
- Replaced items are removed data, not a filter (owner: "we don't need a filter and we never want to see replaced items").
- The Exaltations browser and Plan share one Current era key; the Pet Den's three lists share another
  (`eq.pets.bisEra`). Clearing it on one changes the others.

## Popups stay inside the window

Owner: "popup's should not be allowed to go off the screen, they should go up or at least be bound by the screen".
Rules and options: `lib/popupBounds.ts`; `tests/popupBounds.test.mts` finds a call site without them.

- Trap: a call site that passes its own `modifiers` replaces the theme's. It spreads `POPUP_MODIFIERS` first.
- The height cap must run before the popper is measured (phase `beforeRead`), and only on a card taller than the window:
  `overflow: auto` cuts off a card's shadow and arrow.
- A card that opens on a spinner and then grows must be placed again; MUI does not do it by itself, so a resize
  observer does.
- Word tooltips draw above hover cards (1501 over 1500), or a slow card covers a quick tip. A tooltip counts as a word one
  when its `title` is a string, so a JSX tip is not lifted. Best in slot's swap menu is at 1501 too.
- The click-through mode (Quests and Sky item cards, Gear's compare) takes no pointer and closes on the first press; that is
  what keeps the toolbar usable under a card that opened upward.
- Width is not covered: a card wider than the window keeps its left edge on screen. None is that wide today.
- A chart's card is drawn on `document.body` (`lib/ChartTooltip.tsx`). Inside the chart a scrolling box cut it off. Do not
  move it back.
- Do not load MUI's Tooltip on first hover: it wraps the anchor, so swapping it in remounts the anchor. Focus and a field's
  text are lost and the first hover needs a second mouse move.
- A hover card used by the overlays stays free of MUI; the main window hands its icons in as a callback.

## Colours for good and bad

Owner: "lets stick to red/green and they can click colorblind mode instead".
Asks: [colorblind-mode.md](../../requirements/colorblind-mode.md). Code: `shared/goodBad.ts`.

- A good or bad colour (gain, worse, ready, late, failed) comes only from the theme's `success`, `error` and `warning`, or
  from `goodBadVar` / `goodBadTint` where the theme does not reach. No new literal red or green for a verdict.
- The colorblind palette is Okabe-Ito: good sky blue, bad orange, caution yellow. Good is never green there: green beside
  orange is not safe for deuteranopia. Caution moved to yellow because the usual amber sits on the new orange.
- Trap: `goodBadVar` is CSS only. Not in a canvas or an SVG attribute, and never with an alpha suffix (`${c}66`): use
  `withAlphaHex` or `goodBadTint`. The World map takes plain hex from `worldTheme(style, colorblind)`.
- Trap: a theme token used as an identity colour (map pins, item tags) changes with the switch too. Where two would then
  look alike, fix the hue, as `questColors.ts` does.
- Not good or bad, so left alone: class, role, damage and resist colours, con colours, tiers, zone bands, buff kinds,
  the player's own picked colours, quest marks.
- Also left alone: heal colours, the damage chart's series, the spell card's beneficial / detrimental header, the faction ladder, item-name
  green, the alert banner's named colours, Wiki Gaps' copy lead tints, map terrain and routes, confetti, collection stripes, the crash page.
- Everything else that means good or bad was moved to the theme's colours, the overlays' due, ready and live marks included.
- Known and accepted: in the colorblind look success sits near the info and secondary blues.

## Back, Forward and what a tab remembers

Asks: [back-navigation.md](../../requirements/back-navigation.md). Mechanism: the headers of `lib/viewHistory.ts` and
`lib/searchReset.ts`. What each tab keeps: `EXPECTED` in `tests/viewHistoryTabs.test.mts`.

- A tab is unmounted on every tab switch, so its state is gone unless it is one of these:
  - `useHistoryState` and `useHistoryScroll`: an open page or row, a sub-tab, a scroll place. Only Back and Forward bring
    it back. A tab's own sub-tabs also open where they were left, by any door, until a restart: the start value is a
    module variable that holds the last one (`levelingSection.ts`; Loot, Maps, Alt. Adv., Plane of Sky, Macros > Reference).
  - `useFilterState`: a search, switch or pick. Kept on every arrival, unless the link brings its own.
  - A stored field, for a lasting choice.
- A restart starts every search fresh (owner: "on a restart of the app, it should NOT be retaining search criteria").
  Search criteria is what a tab's Clear filters clears. Layers, sort, columns, widths and class pins stay. One exception by
  the owner: Gear's "Current era" and "Owned or looted" stay ("no keep those as they were").
- So a new search goes in memory with `useFilterState`. One stored beside lasting choices needs a row in
  `STORED_SEARCHES` and a test.
- The reset runs once per launch, from `main.tsx`'s first import, and is marked in sessionStorage. The overlays' page never
  imports it, or an overlay opened later would clear a search in use.
- Clear filters clears filters only. A sort is a display choice, and so are opened groups.
- A part is read while the tab is on screen, as the link fires, never on unmount.
- `exhaustive-deps` does not know these setters are React's: list them. An effect that resets something "on change" must
  skip the mount, or it undoes the restore.
- Alt+Left and Alt+Right, and the mouse's side buttons, are Back and Forward everywhere, in a text box too. There is no
  Forward button on screen (owner: "no buttons and ALT+LEFT and ALT+RIGHT sure"). The key and the mouse command of one press
  can both arrive, so the second within 300 ms is dropped.
- Nothing to restore, on purpose: Overview, Void motes, Best in slot, Skills, Spell upgrades, the Mote calculator and the Overlays page. Their
  choices are stored.

## How tabs load and redraw

- A tab loaded on first use goes through `lazyView` or `lazyTab` (`lazyTab.tsx`), never a bare `lazy`. React 19 keeps a
  Suspense fallback up for at least 300 ms once it shows, and a bare `lazy` always suspends on its first render. That was
  300 ms on every first visit. `lazyTab(view, load)` is for a tab that draws nothing off its own view: a bare `lazy` of it
  loads at launch. Overlays and always-mounted watchers keep a plain `lazy`.
- Baseline: [the version benchmark](../../audits/2026-12-06-version-benchmark.md). A first visit near 300 ms means a bare
  `lazy` is back.
- Read the CPU counters, not only the long tasks: a stall made of many tasks under 50 ms does not show as a long task (68 ms
  in the benchmark's builds before and after the fix).
- An effect that writes to main and hears its own push must skip what is still in flight, or N writes run the effect
  N + (N-1) + ... times (the launch's turn-ins did).
- `useWindowedRows().scrollTop` moves a row at a time. Code that needs the pixel reads the element.
- `createFeed` with a hold skips an answer equal to the one on screen. A surface that draws a time worked out at render
  ("4 minutes ago") needs a finite `holdSameMs`, or it freezes; an Overview card that shows a clock runs its own.
- An Overview card that reads the combat snapshot must be in `SNAP_CARDS`, or it gets null for good.
- Leveling: a per-second read takes `live`; anything heavy takes `prog`, held to 5 seconds.
- A row with no id takes its key from `lib/rowKeys.ts`, never from its index in a sliding window.
- The Combat Timeline stays SVG. One path per style fills overlapping ticks once, so the dense view would look lighter, and
  a canvas needs the drawing cut in two to keep the guides behind the ticks.
- `ResizeObserver` heights must be filed under the rows of the last commit, or a delivery in the frame a scroll redrew
  files them under the old rows.

## Shared look: what the code does not say

Asks: [ui-consistency.md](../../requirements/ui-consistency.md).

- Tab bars are drawn in capitals by CSS: a spec that finds a tab by name or `textContent` reads the label as written,
  `innerText` reads capitals.
- In a row with other controls a tab bar also takes `flexShrink: 1, minWidth: 0`.
- `data-stable-gutter` is per page, not app-wide: an always reserved gutter slowed Gear's table after a search enough to
  turn `gear.e2e` red.
- The time strip (All / Zone / Custom) keeps its 11 px buttons: it also sits inside cards.
- The Combat log is the live tail only, so "No new combat lines yet" under a finished fight is right.
- A stored instant shown as a day goes through `localDayOfIso`. `iso.slice(0, 10)` is the UTC day, a day ahead every evening
  in the Americas. File names keep the UTC slice.
- One rule for a header click is `nextSort` (`shared/tableSort.ts`). Stored sort keys are never renamed, and the
  `sanitize` passed to it is at module level.
- The no-broken-words guard cuts punctuation first: Chromium may break a line between `"` and `(`, and no word is broken
  there.

## Tables fit their content

The rule is in STYLE_GUIDE.md, "Tables and long lists". Code: `lib/columnFit.ts`, `lib/useColumnFit.ts`,
`lib/FitColGroup.tsx`, `lib/useColumnResize.tsx`.

- Why: columns were squeezed until "ADD" read "ADI". Owner: "just allow things to increase to maximums if they need to
  (set some max)".
- A column is as wide as its header or its widest cell over every row, not the drawn ones, up to its kind's maximum, and
  never under its header's longest word. One flex column, the name, takes the rest. Only the 40 longest texts are measured,
  so 7,000 rows fit in a few milliseconds.
- **The player's width wins, up to a little less than the panel's visible width**, the same in every table (owner: "Limit to width of
  the inner panel"; "Slightly less then the panel because they need to be able to find the edge to shrunk it"). The automatic fit
  keeps its own maxima. The limit is 32 px less than the visible panel (`dragMaxPx`). A table with draggable columns must put
  `tableRef` from `useColumnWidths` on its `<Table>`, or it has no limit. The stored width is kept when the panel shrinks.
- A width target only decides which columns a fresh install shows. It never takes a column out of the picker, limits how many
  are on, or stops a table growing past the window.
- The metrics handed to the fit are the padding that is drawn. A cell with padding of its own carries `data-own-pad`.
- The flex column has no width of its own, so its edge sizes the column to its right. Storing a width on it was tried on
  paper and leaves blank room on a wide window.
- Gear keeps a model of its own (every column stored, pixel mode) because its specs and Fit columns lean on it; it shares
  only the drag grip. In pixel mode a set of widths narrower than the pane is stretched, so a drag must start from the
  stated widths: starting from the drawn ones made each double-click fit drift.
- Gear at 1280 px has 9 px to spare (its floor is 993 in a pane of 1,002): its word columns fit 70% of their cells whole,
  numbers 95% (`gearFit.ts`). A wider Own or one more column scrolls sideways again. `table-fit.e2e` `expectGearFits`
  checks it.
- The Spellbook's 11 columns need about 1,450 px and scroll in their own box at 1100. Fitting them means choosing
  columns: the owner's call.
- Not on the fit: Leveling's zone table, the Pet facts and exaltation tables, Buff timing stats. They keep the browser's
  layout.
- Maps' zone pane stops at `PANE_MAX_WIDTH` (402 px): at 480 it squeezed the map until a label covered the zone size card.
- A card that must sit beside another asks its table's fitted sum for its width (`planCardPx`), so it wraps when it does not
  fit.
- Guards: `expectNoCutText` (`clipGuards.mts`), `expectNoSidewaysScroll` (`pageGuards.mts`), `expectAlignedCards` for card
  grids.

## Item icons

Asks: [item-icons-pack.md](../../requirements/item-icons-pack.md). Component: `lib/ItemIcon.tsx`.

- In a windowed row the icon must be smaller than the row: check its `ROW_HEIGHT` first.
- Pass `hold={false}` in a comma list, where the empty box of an item with no icon reads as a stray space.
- Left without icons on purpose: Wiki Gaps (its rows are the wiki's gaps, often the icon itself), item names inside a
  sentence (quest text, graph nodes measured from text, chat), the Event log and the Zone loot overlay (the overlay
  bridge serves no item marks), and the item card, whose window draws the icon.

## The Loot item page

Asks: [item-page.md](../../requirements/item-page.md). Lists are worked out in `shared/itemPage.ts`, never in a panel.

- Widths are container queries, not window sizes: the menu and the Mobs dialog leave it narrower.
- Where the wiki has several mobs of one name, a log mob joins the one of the zone it was looted in; a mob of another zone
  stays its own row. When the zone names no map (`Various`, `Commonlands`), its kills are not stated.
- "Not killed yet" needs a kill record that was read. With no record yet, say nothing.
- Cut to a time or zone, a mob that dropped the item outside the cut says so, never "none in N kills".
- "You have" is the Loot table's In inventory number. Motes, fragments and runes are in no export.
- Keep the arrays' identity: `lootOf` returns the same array until one more is looted, and players' wiki reports merge once
  per item, then join on each rebuild. A fresh `filter` per render undoes every memo on the page.

## Overview

Asks: [overview.md](../../requirements/overview.md). Plan:
[2026-11-27-overview-widgets.md](../../plans/2026-11-27-overview-widgets.md), which also holds the quick wins not built.

- Reading a stored layout never changes a page by itself. A card added in a later version is appended turned off; only a
  fresh install gets new defaults. An added widget of a type this build does not know is dropped, so a downgrade loses it.
- The layout lives in the settings store, one per install (owner: "always the same for every character on that computer"),
  never in localStorage: the dev app and the built one read different origins.
- A card that is off subscribes to nothing: each widget calls its own hook.
- Rows flow in the stored order, never `dense`. A card too wide for the rest of a row starts the next one and leaves a hole.
- Measure the width on the view's root, not the grid: the grid's scrollbar makes the column count flip at a threshold.
- Widget settings are written on Save only; a search typed letter by letter must not write the store each time.
- Reset turns added widgets off and keeps them. Only Remove deletes one.
- An empty pick means different things: no respawn ticked is every watched mob, no faction ticked is none. So Pin to Overview
  on Timers is disabled when nothing here is running.
- The Loot toolbar mounts no tooltip component, so its pin uses the native `title`.
- "Session" starts at the last login the log states. A log with no logout is one session, so its rates divide by the whole
  record.
- e2e trap: a drag handle below the fold has its centre off screen; drag cards of the first row.
