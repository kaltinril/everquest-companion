# Style guide: how the app looks and speaks

Read this before you change anything a player sees: a tab, a list, a control, a hover, a word, an overlay. It is
the one home for look and wording rules. Find your need in a table, use the component it names, then run the
[checklist](#checklist).

- New work follows this guide, even when the control beside it is older and looks different.
- Do not restyle old screens in passing (RULES.md rule 23). Where the app breaks the guide today:
  [the gaps list](../audits/2026-12-24-style-guide-gaps.md).
- How things behave behind the look (Back, remembered state, the startup read, celebrations, the two text sizes,
  colours a player picks) is in [AGENTS.md](../../../AGENTS.md), "UI conventions".
- **Upkeep:** a change that adds or changes a shared control, or a new owner ruling about look or words, updates this
  guide in the same branch. If the guide and the code disagree, the owner's latest word wins.

## Principles

1. **Reuse first** ([RULES.md](../RULES.md) rule 21). Find the app's component and use it. If it lacks something, add an
   option to it. Never draw a second one.
2. **Add, do not move** (rule 23). A new chip, column, section or "more" toggle goes on the screen players know. Moving,
   renaming, removing or restyling needs the owner's word first.
3. **Easy first, detail on request** (rule 22). Detail sits behind a chip, a fold, a hover or a click.
4. **State, never process.** Show what is true ("inferred", "casting", "permanent"), not how the app worked it out. No
   method captions, no script names, no how-it-works panels.
5. **Nothing is hidden without a way back.** See [below](#nothing-is-hidden-without-a-way-back).

## Which control

Owner: "we need to conform, some pages have buttons for filters, some have toggles, etc".

| The player wants to | Use | Seen at |
| --- | --- | --- |
| Turn a list filter, or an extra on the list, on or off | [FilterChip](../../../src/renderer/src/components/FilterChip.tsx), several in `FilterChips`. Filled when on; `count` adds "(12)"; `removable` adds an × for a setting shown on away from its control | Loot, "Hide tradeskill items" |
| Pick one of a few views, groupings or scopes with short names | [ViewToggle](../../../src/renderer/src/components/ViewToggle.tsx): the joined [ A \| B \| C ], in [its one look](#the-one-look-of-a-joined-toggle) | Loot, "By item / Every loot" |
| Pick one of many, or of long names | MUI `TextField select size="small"` with a `label` | Exaltations, "Slot" |
| Pick one from a list too long to scroll | MUI `Autocomplete size="small"` | Maps, [zone picker](../../../src/renderer/src/features/maps/MapZoneSelect.tsx) |
| Pick several from a closed list | [ChipMultiSelect](../../../src/renderer/src/components/ChipMultiSelect.tsx) | Gear, class filter |
| Pick which expansions count | [EraFilterChip](../../../src/renderer/src/components/EraFilterChip.tsx). For another menu behind a chip: [PickerOption](../../../src/renderer/src/components/PickerOption.tsx) rows | Gear, Mobs, Raid Targets |
| Type a number, or a level range | [DraftNumberField](../../../src/renderer/src/components/DraftNumberField.tsx), [LevelRange](../../../src/renderer/src/components/LevelRange.tsx) | Best in slot, Quests |
| Search a list | [SearchField](../../../src/renderer/src/lib/SearchField.tsx): magnifier, and an X while there is text. Words kept as chips: [ChipTermSearch](../../../src/renderer/src/components/ChipTermSearch.tsx) | Inventory; Loot |
| Put every filter back | [ClearFilters](../../../src/renderer/src/lib/ClearFilters.tsx): drawn only while a filter differs from its default | Loot, Gear, Quests, most tabs |
| Do something | `Button size="small" variant="outlined"` | Best in slot, "Save as…" |
| Finish a dialog or an editor | `Button variant="contained"` for the one main step, a text `Button` for Cancel | Alert editor, "Save" |
| Delete or reset something | `Button color="error"` (red) when something of the player's is lost, `color="warning"` (amber) when nothing is ([which](#colour-type-spacing)) | Alerts, "Reset to defaults"; Best in slot, "Reset board" |
| Change a setting that takes effect and stays | `Switch` (small by theme) | Preferences |
| Change a setting that has a few short choices | `ViewToggle`, a short caption before it | Buffs, "Buffs on: You / You + pets / Everyone" |
| Tick rows, or a yes/no field of a form | `Checkbox size="small"` | Wiki Gaps, editing a row |
| Copy something | [CopyButton](../../../src/renderer/src/features/combat/CopyButton.tsx) (a panel as text), [CopyLoc](../../../src/renderer/src/components/CopyLoc.tsx) (a /loc). The icon flashes a check; no toast | Combat cards |

- A chip filters, a toggle picks one of a few, a switch is an on/off setting, an outlined button acts. Do not swap them. Guard:
  `tests/filterChip.test.mts` lists every file that draws a `Switch`, with its reason.
- **Every joined toggle is a `ViewToggle`.** Two compact looks keep their place and are not copied elsewhere: the pill
  track of the Combat tab's header and cards ([segmented.ts](../../../src/renderer/src/features/combat/segmented.ts)), and the time strip All / Zone
  / Custom ([SliceBar](../../../src/renderer/src/features/timeslice/SliceBar.tsx)), which is reused whole for a time range.
- A filter covers everything on the tab that its name says, and sits with the tab's other filters above the list.
- A control that cannot be used now is `disabled` and says why on hover (`title`).

### The one look of a joined toggle

24 px, as tall as a filter chip; 12 px words as written, 8 px at each side. The same everywhere: beside chips, beside a search
box, in a card, for a setting.

- Owner, on the taller one in capitals: "Those things are too tall now"; on this one: "All buttons should look like that yeah".
- **What an option can hold:** a `label` (words, or a picture with an `ariaLabel`), a dimmed `note` after it (a count), a hover
  (`title`, or `tip` for one the app draws), `disabled`. `onNone` lets the picked one go. A row that needs more adds an option to
  `ViewToggle`, never a group of its own.
- **A button that cannot be one** (a group that picks several, like the map layers; a lone on/off button in the same row, like
  "Split resists") wears `TOGGLE_SX` from the same file. Never a height, font or padding of its own.
- The words have a contrast of 10 to 1 or more, picked or not. Guard: `tests/viewToggle.test.mts` lists every file that draws a
  `ToggleButtonGroup`, with its reason. The chip's height beside it: e2e `buffs-overlay`.

## Nothing is hidden without a way back

Owner, standing: "we need to make sure nothing is ever hidden if we don't have a filter to bring it back".
Any rule that takes rows, items or cards off a list (deity, class, era, junk, owned, done, collected, trivial, a removal
flag) needs all three:

1. **A visible control** that shows the rule is on, with its value ("Deity: Cazic Thule"), and turns it off. It is stored
   like the tab's other filters.
2. **A count on the list**, "N hidden: <reason> · Show", through
   [HiddenByFiltersNote](../../../src/renderer/src/components/HiddenByFiltersNote.tsx) (`reason`, `onShow`; nothing at 0). When the rule is why the
   list is empty, the empty sentence names it.
3. **Clear filters** puts it back to its default.

- A default may be on. It is never invisible.
- Items the player hid or locked by hand: a named list with a way back, `MarksList` in
  [BisExcluded](../../../src/renderer/src/features/gear/BisExcluded.tsx).
- Not covered: what the player typed or picked and can see, duplicates, and data the owner ruled out of the game (spells
  "not available to players", removed voidlings, items a newer one replaced: "we never want to see replaced items"). Say so
  in the code where it is removed. A replaced item the player holds still shows where it is worn or held, tagged
  "replaced by X", never as an offer.
- Every list and its rule: [the silent-hides audit](../audits/2026-12-15-silent-hides.md).

## Page pieces

| Piece | Use | Rules |
| --- | --- | --- |
| Tab bar | [SectionTabs](../../../src/renderer/src/components/SectionTabs.tsx); Gear and Spells: [AreaTabs](../../../src/renderer/src/components/AreaTabs.tsx) | Never a bare `<Tabs>`. Beside other controls: `divider={false}`, and `SECTION_ROW_SX` on the row |
| Page title | [AreaTitle](../../../src/renderer/src/components/AreaTitle.tsx): name, `views` (a `ViewToggle` between a page's views, right after the name), one short help line, extras | A page that starts with a tab bar has no title row |
| Toolbar | MUI `small` throughout, one wrapping row | Order: search, Clear filters, pickers, view toggle, filter chips, then the count and actions |
| Panel | `Paper variant="outlined"`, padding 1.5 | Shadows are for popups only |
| Number tile, card grid | [StatTile](../../../src/renderer/src/lib/StatTile.tsx), [AlignedGrid](../../../src/renderer/src/lib/AlignedGrid.tsx) | Cards in a row line up |
| Small tag | [TagChip](../../../src/renderer/src/lib/TagChip.tsx) (18 px, 11 px text) | A tag states a fact; something to press is a control |
| Item picture | [ItemIcon](../../../src/renderer/src/lib/ItemIcon.tsx) | |
| Fold, or a list cut short | [FoldToggle](../../../src/renderer/src/lib/FoldToggle.tsx), [ShowAllButton](../../../src/renderer/src/components/ShowAllButton.tsx) | Say what is inside and how many: "Show all 40 mobs". `strong` where the label is itself the answer ("Compare with WSM: Combat (3 different)") |

- A tab's name is written once, in `VIEW_LABELS` ([appViews.ts](../../../src/renderer/src/appViews.ts)). Links and Back buttons read it there.
- Every tab shows for everyone (owner), until the player hides it from the left menu. None is "coming soon".
- Pages use the window's full width; no cap on it (owner).
- A page whose sub-tabs differ in height puts `data-stable-gutter` on its root, so it does not shift sideways.

**A player is never left guessing what is wrong** (owner). A screen that is empty, stuck or old says why in
plain words and what to try. A silent wait and a wrong reason are both bugs. Recovering by itself is good, and comes second.

| State | Show |
| --- | --- |
| Nothing to list | One `body2` line in `text.secondary`: what is missing and how to get it. "No chat matches. Clear filters to see everything." |
| The log is not read yet | [LogReadInline](../../../src/renderer/src/components/LogReadInline.tsx) where the empty text would go. Never "nothing yet" while the module has no data |
| Loading | `CircularProgress`, 20 px on a page, 14 px in a card, with words: "Loading sounds…" |
| A notice in the page | MUI `Alert` |

## Tables and long lists

- **Every table sorts, on every column** (owner, standing), a grid with a header row too. Use
  `useColumnSort(TABLE_SORT_KEYS.<new key>, SPEC)` ([useTableSort](../../../src/renderer/src/lib/useTableSort.ts)), `SortHeadCell` or `SortLabel`
  ([SortHeadCell](../../../src/renderer/src/lib/SortHeadCell.tsx)) and `sortByColumn` ([tableSort](../../../src/shared/tableSort.ts)). Guard:
  `tests/tableSortPolicy.test.mts`; an exemption there needs its reason.
  - Sort by the value the column shows: numbers by size, dates by time, text without case in natural order. Unknown ("?",
    "-", blank) goes last both ways. Ties go by name, A to Z.
  - First click: names A to Z, numbers biggest first. Rows that arrive in an order of their own start there, and the third
    click goes back to it.
  - Sort the whole list before cutting it to a page or a window. Sort keys are added, never renamed.
  - Not sorted, on purpose: a list with no headers, a tree, a sequence (route steps), and the respawn overlay (a header click
    there hides the column; its own setting sorts).
- **Tables fit their content, up to a max** (owner: "as SMALL and SHORT as possible, without
  sacrificing UI/UX and information"). Size columns with [useColumnFit](../../../src/renderer/src/lib/useColumnFit.ts) and
  [FitColGroup](../../../src/renderer/src/lib/FitColGroup.tsx) (`fitTableSx`); a grid list takes `fitGridTemplate`
  ([columnFit](../../../src/renderer/src/lib/columnFit.ts)). No percentage widths.
  - Players drag columns: wrap the table in `ColumnResizeScope` ([useColumnResize](../../../src/renderer/src/lib/useColumnResize.tsx)) with a new key
    in `TABLE_WIDTH_KEYS`, and give the `<Table>` the hook's `tableRef`.
  - A drag stops a little short of the table's panel (`dragMaxPx`; owner, 2026-12-27: "Slightly less then the panel because they
    need to be able to find the edge to shrunk it"). The fit keeps its own max.
  - The grabbed edge follows the mouse and no other column changes width (owner, 2026-12-27, the Loot tab made like Gear). E2e:
    `expectEdgeFollows` (`tests/e2e/dragLimitSteps.mts`).
  - A wide table scrolls sideways in its own box, never the page. Cut text ends in … and has a `title` or a hover card.
  - The sizes, traps and guards: [areas/app-ui.md](areas/app-ui.md), "Tables fit their content".
- **A growing list lives in a FIXED-height scroll box:** its own height and `overflow: auto`. The panel that must survive gets
  `flexGrow: 1` and `minHeight: 0`. (Why: the content area scrolls, so `height: 100%` holds nothing and a growing panel
  squeezes its neighbours to 0 px.) The Leveling tab is the exception: one tall page the app scrolls (owner); a
  list there is capped only when its measured length asks for it.
- Long lists draw only the rows in view: [useWindowedRows](../../../src/renderer/src/lib/useWindowedRows.ts) for one row height,
  [useMeasuredRows](../../../src/renderer/src/lib/useMeasuredRows.ts) for mixed heights.

## Hovers and links

**Tooltip and caveat diet** (owner) and **screen text is short** (owner: "a single 7-15 word
sentence"; "we just hit them with so much text to read").

- A tooltip names a control or helps the player act: one sentence of 7 to 15 words. When in doubt, delete it and let the
  label do the work. Guard: `tests/hoverLength.test.mts` fails over 25 words, for hovers written straight into the page
  or kept in a constant (it cannot read one a function builds). Longer is only for text the player reads for its content: a
  list, a number's breakdown, a wiki's or an NPC's own words, a credit.
- A caption or status line says the one thing to act on, in a few words. The rest goes behind a hover or an (i).
- No tooltip on a box the player types in. No caveats, no notes on where a number came from. When stated or guessed
  matters, one word says it: "est.", "inferred".
- A tooltip never covers its own control. A picker's tooltip hides while its menu is open.
- Teaching is welcome when it helps someone use a feature: a card they can close, like the one on Exaltations.

| For | Use |
| --- | --- |
| A word tooltip | [lib/Tooltip](../../../src/renderer/src/lib/Tooltip.tsx), never MUI's own: it gives the hand cursor (owner). `cursor="inherit"` on text to select |
| A sentence about a toolbar control | [InfoTip](../../../src/renderer/src/lib/InfoTip.tsx), the small (i), not a caption |
| A hover that is a card | `lib/Tooltip` with `CARD_TIP_SX`. Buttons inside its anchor go in a `QuietSlot` ([quietHover](../../../src/renderer/src/lib/quietHover.tsx)) |
| An item, a spell, a mob | [KnownItemTooltip](../../../src/renderer/src/lib/KnownItemTooltip.tsx), `SpellTooltip` ([SpellCard](../../../src/renderer/src/lib/SpellCard.tsx)), `MobCard` ([hoverCards](../../../src/renderer/src/lib/hoverCards.tsx)) |
| Where a mob or item is found | [PlaceChips](../../../src/renderer/src/lib/PlaceChips.tsx) |
| A name in a row that opens a page | [CellLink](../../../src/renderer/src/lib/CellLink.tsx): dotted underline, works from the keyboard |
| A link to a spell, zone, faction, quest, pet or setting | The openers in `src/renderer/src/lib/` (`useSpellLink`, `useMapZoneOpener`, `FactionLink`, ...; most are wired by [appLinks](../../../src/renderer/src/lib/appLinks.tsx)), never a tab set by hand. Guard for zones: `tests/zoneLinkOpener.test.mts` |
| A game command in a sentence | [GameCommand](../../../src/renderer/src/lib/GameCommand.tsx): a click copies it. Plain words inside a hover, on an overlay, and when only naming a source ("from your last /outputfile inventory") |

- The Loot and Plane of Sky toolbars use the native `title` only, never a tooltip component. Guards:
  `tests/e2e/loot-sort.e2e.mts`, `tests/e2e/sky-dropdowns.e2e.mts`.
- A name the app cannot open is plain text. No dead links.
- A Back button says where it goes: "Back to Loot" ([OriginBack](../../../src/renderer/src/lib/OriginBack.tsx)).
- Popups stay inside the window (owner). The theme does it; a popup with its own `modifiers` spreads
  `POPUP_MODIFIERS` ([popupBounds](../../../src/renderer/src/lib/popupBounds.ts)) first. Guards: `tests/popupBounds.test.mts`,
  `tests/tooltipLayer.test.mts`.

## Dialogs and toasts

- Dialog: `fullWidth` with `maxWidth` `xs` (a question), `sm` (a form) or `md` (a table or a compare). The title is the thing
  or the question: "Reset alerts to defaults?".
- Cancel comes before the main step. The main step says what it does ("Reset", not "OK") and is red or amber when it
  deletes or resets ([which](#colour-type-spacing)). The Macros and Spell sets question, `Confirm`
  ([GameFileSend](../../../src/renderer/src/features/macros/GameFileSend.tsx)), takes it as `color`; without one it is gold.
- Toast: `Snackbar`, bottom centre, 2.5 to 6 seconds, for the answer to a click; bottom right for what the app says by itself.
  Offer Undo where the step can be undone ([macroUi](../../../src/renderer/src/features/macros/macroUi.tsx)).

## Overlays

Overlays are small windows over the game ([src/renderer/src/overlay](../../../src/renderer/src/overlay)) with parts of their own.

- Plain React and inline styles. Never import `@mui` there; the theme does not reach them.
- **No tooltips** (owner): a button's name is its `aria-label`. Item and mob hover cards are fine. Guard:
  `tests/overlayTooltipPolicy.test.mts`.
- Locked, clicks go through to the game, except on the header's selector and, while the list is longer than its window,
  the scroll grip; on the alert banner, except on a
  line's move button and × (owner). Draw tools and the footer only while unlocked. Guards:
  `tests/overlayLockedSelector.test.mts`, `tests/overlayHotZone.test.mts`.
- It works at the smallest size, 140 x 90. `useToolsRowRoom` says when the tools row fits. A− / A+ stay whole there and nothing lies on Lock and Close (e2e `overlay-footer-fit`); lines beside the list go inside `OverlayBody`.

| Need | Use |
| --- | --- |
| Header, drag handle, selector | [OverlayHeader](../../../src/renderer/src/overlay/OverlayHeader.tsx). A strip with no header: [DragFrame](../../../src/renderer/src/overlay/DragFrame.tsx) |
| Switches, or one of several | `ToolsRow`, `SegmentGroup`, `Segment` ([OverlaySegments](../../../src/renderer/src/overlay/OverlaySegments.tsx)) |
| A list to pick from, an icon button | [OverlaySelect](../../../src/renderer/src/overlay/OverlaySelect.tsx), never `<select>`; [IconButton](../../../src/renderer/src/overlay/IconButton.tsx); `words` when the picture alone cannot be guessed |
| Background and text size | [BgFooter](../../../src/renderer/src/overlay/BgFooter.tsx): one row, always |
| The player's text size and font | `ScaledContent` ([overlayScale](../../../src/renderer/src/overlay/overlayScale.tsx)) around all of the content (notes and status lines too) and none of the controls, no `vw` or `vh` inside; `OVERLAY_FONT` ([overlayFont](../../../src/shared/overlayFont.ts)). Guards: `tests/overlayTextInScale.test.mts`, `tests/overlayFont.test.mts` |

## Words

- **No em dashes in copy** (owner), and no en dashes. Use " - ", or better, write two sentences. An empty value
  is "-" or a short label. This covers strings, hovers, overlays and release notes, old ones too; not code comments.
  Guard: `tests/copyNoEmDash.test.mts`.
- **Sentence case:** "Hide tradeskill items". Names keep their capitals: "Plane of Sky", "Open in Combat".
- Never type capitals. Buttons and tabs are drawn in capitals by the theme; a `ViewToggle` and a chip draw the words as
  written, so a label starts with a capital in the code.
- **Say what the log did, not what we did to the number:** "no amount", not "unvalued" (`UNSTATED_AMOUNT`,
  [healRows](../../../src/renderer/src/features/combat/healRows.ts)). Once per row; any longer form goes in the hover.
- Plain, short words a player knows. Never file names, ticket numbers or how a number was worked out.
- Waiting words end in one … character, not three dots: "Reading log…".
- **Words never break mid-word** (owner: "we need to make sure this type of thing NEVER happens again!"). Names wrap
  at spaces. Never `overflowWrap: 'anywhere'`, `wordBreak: 'break-all'` or `'break-word'` on names, least of all with
  `minWidth: 0` in a flex row. Give the text room: small notes on their own line, buttons fixed on the right. Only a path, a
  log line, a URL or a code may break. A short hyphenated label takes `whiteSpace: 'nowrap'`. Guards:
  `tests/noMidWordBreaks.test.mts`, and `expectNoBrokenWords` (`tests/e2e/layoutGuards.mts`) once in each spec that opens a
  screen, at its narrowest too when it has cards or columns.

## Numbers and dates

| Value | Use | Looks like |
| --- | --- | --- |
| Total | `formatNum` ([formatRate](../../../src/renderer/src/lib/formatRate.ts)) | 21.7k, no unit word |
| Damage or healing rate | `formatRate`, `formatHealRate` | 21.7k dps, 2.30M dps. Never "/s" |
| Other rates | The other helpers in that file | kills/hr, AA/hr, pp/hr |
| Date and time | `formatDate`, `formatTime`, `formatDateTime` ([formatDate](../../../src/renderer/src/lib/formatDate.ts)) | The player's local time, never UTC |
| Age | `formatAge`; `{ weeks: true }` when it may be old | 12m ago |
| A date in a narrow place | `unbrokenDays` ([localDay](../../../src/shared/localDay.ts)) | 2026-11-28, never on two lines |
| Difficulty | [DifficultyChip](../../../src/renderer/src/lib/DifficultyChip.tsx), [tierChip](../../../src/renderer/src/lib/tierChip.ts) | D4, dark text on its colour |

## Colour, type, spacing

- Colours come from the theme ([theme.ts](../../../src/renderer/src/theme/theme.ts)), not hex codes: `primary.main` gold (accent, picked),
  `secondary.main` blue (a filter that is on), `text.secondary`, `divider`, `background.paper`.
- Good, bad and caution are `success`, `error` and `warning`. Where the theme does not reach (overlays, a shade of its own),
  `goodBadVar` or `goodBadTint` ([goodBad](../../../src/shared/goodBad.ts)), so the colorblind setting works. Guards:
  `tests/goodBad.test.mts`, `tests/goodBadWiring.test.mts`. Detail: [areas/app-ui.md](areas/app-ui.md), "Colours for good and bad".
- **A button that deletes or resets is red or amber, by what the player loses** (owner: "Red and follow the color
  settings the user choses", then "maybe less dangerous things like resetting should stay amber?"). Read what its handler
  throws away, then pick:

  | Colour | When | Like |
  | --- | --- | --- |
  | Red, `error` | They lose something they made or gave the app, and cannot get it back | Delete an alert, a saved tier list, the wiki key; "Reset alerts to defaults" (their own alerts go) |
  | Amber, `warning` | It goes back to a default, or is redone in a few clicks, or a copy, an Undo or the log it came from stays | Reset an overlay, "Reset board", "Discard" and "Restore" in Macros |
  | Plain | It only opens the question; Clear filters; the x on a chip or a list entry | "Clear all" on Timers, before its question |

  - In doubt, red. `contained` on the step that does it. Never a hex code: with Colorblind-friendly colours red turns orange
    and amber turns yellow.
  - Guard: `tests/goodBad.test.mts` lists every amber and every plain one with its reason. Any other must be red.
- `upgrade.main` (purple, with its own colorblind shade) is one thing only: an item already equipped that can go up in rank.
  Amber on a Best in slot card means a better item, and wins. Guard: `tests/goodBad.test.mts`.
- Colour never says it alone: add a word, a sign or an icon.
- Game colours have one table each: tiers (tierChip), the item window ([itemWindowParts](../../../src/renderer/src/lib/itemWindowParts.tsx)), damage
  kinds ([combatShared](../../../src/renderer/src/features/combat/combatShared.tsx)), resists ([resistColors](../../../src/renderer/src/features/resists/resistColors.ts)), /con
  ([conColor](../../../src/shared/conColor.ts)), quests ([questColors](../../../src/renderer/src/features/quests/questColors.ts)).
- Text sizes are theme variants: `h6` page title, `subtitle2` card title, `body2` text, `caption` small print, `overline` small
  section heading. The font comes from the theme.
- **There is no smallest text size, but every text follows the size the player picked** (owner: "As long as
  it's all relative to the font size the user choses it's fine").
  - Main window: Preferences > Text size zooms the whole window ([uiScale](../../../src/shared/uiScale.ts)), so a size in px
    follows by itself, in charts too. Overlays: only what is inside `ScaledContent` (`OverlayContent` has it) follows.
  - What breaks it: overlay text beside `ScaledContent`; text sized in `vw` or `vh`; text inside a drawing that is fitted to
    its pane, like the World map's continent names; text in a window of its own; a plain `title` hover (Windows draws it).
    Where the app breaks this today: the gaps list, items 21 to 24.
- Spacing is in theme units (8 px): 0.5 to 1 between controls, 1.5 between panels.

## Fit and access

- The window goes down to **900 x 600**, and everything works there: toolbars wrap, tables scroll in their own box, the page
  never scrolls sideways (`expectNoSidewaysScroll`, `tests/e2e/pageGuards.mts`).
- Players can set larger text in Preferences, so do not fix a height around text.
- Text has a contrast of at least 4.5 to 1 with what is behind it (`contrastRatio`,
  [questLegend](../../../src/shared/quests/questLegend.ts)).
- An icon-only button has a name: a word `Tooltip` or an `aria-label`. A field has a `label` or an `aria-label`.
- What the mouse can press, the keyboard can press: a real button or `CellLink`, not `onClick` on a plain box.

## Checklist

1. I looked for the app's own component first, and used it.
2. Nothing players use was moved, renamed or restyled without the owner's word.
3. Each control matches the table: a chip filters, a toggle picks one of a few, a switch is an on/off setting.
4. Whatever is hidden has a control, a count with Show, and Clear filters.
5. Empty, waiting and error states say why, and what to do.
6. Words are short, in sentence case, with no em dash. A tooltip is one short sentence, or gone.
7. Numbers, dates and colours come from the shared helpers and the theme.
8. New tables sort, fit and resize. Long lists scroll in their own box.
9. It works from the keyboard, and icon buttons have names.
10. I looked at a picture of it at 900 px wide and in a wide window, with long names and with an empty list
    (`tests/e2e/windowShot.mts`; WORKFLOW.md, "Screenshots of the hidden app").
11. The guard tests named above pass, and this guide is up to date.
