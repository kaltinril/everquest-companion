# Where the app breaks the style guide (2026-12-24)

Status: a list; only item 5's red and amber buttons and item 10's longest hovers are fixed. Read on `main_community` at `e208dbedb`
with a script over the TypeScript source, plus a look at the lines named. Not checked in the running app, except where an item
says so. The rules: [../agent/STYLE_GUIDE.md](../agent/STYLE_GUIDE.md).

- Restyling an old screen needs the owner's word (RULES.md rule 23). Take a whole item in one pass, not drop by drop.
- Remove an item here when it is fixed. Add what you find.
- Paths are under `src/renderer/src/features/` unless they start with `components/`, `lib/`, `overlay/`, `shared/` or `tests/`.
- Size: S is a few places, M is one small change over many files, L touches most screens.

## Controls

1. **L. Joined toggles drawn by hand instead of `ViewToggle`:** 41 in 32 files (44 with the time strip, which is right as it
   is). Same MUI control, but text case, size and padding drift. aa/AaSummary:95, aa/AaView:161, achievements/AchievementList:67,
   bosses/BossView:202, 218, 265, chat/ChatPeople:206, 221, chat/ChatSourcePicker:33, chat/ChatView:113,
   collections/CollectionsView:100, factions/FactionRaisePanel:76, gaps/GapEraPick:30, gaps/GapsView:160, gear/BisAims:21,
   gear/TierBoard:219, leveling/guide/GuideControls:42, 121, 137, leveling/guide/GuideJourneyControls:39,
   leveling/guide/LevelingGuide:247, loot/LootChrome:191, maps/MapLootHere:206, maps/MapToolbar:366, maps/MapZoneHistory:204,
   218, maps/world/WorldControls:70, 103, maps/zonePlace:109, overview/OverviewEditBar:110, planner/EffectFilterBar:261,
   preferences/CombatSection:109, 146, preferences/MeterScopeSetting:36, quests/QuestGrabButton:94, quests/QuestStepsParts:114,
   126, slayer/ZoneList:235, timers/TimersView:348, tradeskills/RoutePanel:80, components/ChipTermSearch:65.
2. **S. Combat's pill track used outside Combat:** gear/VoidMotePanel:250.
3. **M. Search boxes drawn by hand instead of `SearchField`,** nearly all with no X to empty them (aa/AaView:187 and
   maps/world/WorldFilters:177 draw their own X): achievements/AchievementList:37, alerts/SoundPacksDialog:390,
   alerts/SuggestAlertsDialog:109, bosses/BossView:279, buffs/BuffStats:351, character/CarryAll:136,
   collections/CollectionsParts:79, combat/FightPicker:172, factions/FactionControls:393, gaps/GapsView:292,
   gear/GearFilterBar:173, macros/ButtonSearch:78, maps/MapMobPane:430, maps/MapZoneAdviceBar:66, maps/MapZoneHistory:233,
   mobs/MobsView:535, planner/EffectFilterBar:279, posky/QuestFilterBar:247, preferences/PreferencesView:432,
   spells/SpellbookToolbar:146, timers/TimersView:260, wishlist/WishAdd:173, wishlist/WishlistView:250. Some say it with a
   `label`, some with a `placeholder`.
4. **S. Chips not looked at yet** (listed as follow-ups in `tests/filterChip.test.mts`): aa/AaCards, aa/AaSpecial,
   buffs/BuffsView.
5. **S. A delete or reset in the wrong colour.** The owner's word (2026-12-24): red when something of the player's is lost,
   amber when nothing is. Done for the ones that were listed here (branches `red-reset-1224`, `red-or-amber-1224`). Found
   since, plain today, nobody asked yet (the "not ruled yet" list in `tests/goodBad.test.mts`); by the rule they would be:
   - Red: bosses/BossIcons:98 (Clear, the player's raid note), gaps/GapRowButtons:367 (Remove capture),
     gaps/UnsortedPictures:42 (Remove), timers/RespawnEditDialog:115 (Start over: the mob's kills are forgotten).
   - Amber: gear/BisView:407 (Reset arrangement), maps/world/WorldLineSettings:70 (Reset to style defaults),
     profiles/ClassComboEditor:66 (Reset to detected), preferences/HotkeyField:100, 105 (Clear hotkey, Forget),
     preferences/CursorDrawingGrid:107 (Clear; Cancel keeps the old drawing), preferences/CursorIconSetting:86 (Remove
     picture; a drawing stays), macros/ButtonSelection:257 (Remove tag; Undo), chat/ChatPeople:234 (Remove a marker),
     quests/QuestStepsParts:193 (Clear a tick on a step that is gone).
   - Left amber, and not quite a delete: gaps/NpcGiftNote:29 ("Remove", with "Put back"), gaps/GapsTable:204 ("Mark as
     player" and "Mark as pet": hides the name for good).

## Page pieces

6. **M. Page titles not on `AreaTitle`:** aa/AaView:106, buffs/BuffsView:265, skills/SkillsView:173, timers/TimersView:532,
   tradeskills/TradeskillsView:222, preferences/PreferencesView:492. The quest pages use a bigger one (`h5`):
   quests/QuestPage:86, quests/QuestPlanPage:69, 118, 130.
7. **M. Small tags with a height and font of their own instead of `TagChip`:** achievements/AchievementLines:31,
   alerts/SoundPackRow:256, bazaar/BazaarItemRow:93, buffs/ActiveBuffRow:120, buffs/BuffStats:108, buffs/BuffsView:107,
   buffs/OverlayDiagnostics:123, character/GearStats:77, gaps/SpellVendorUpdates:40, 47, leveling/BestSpellsCatalogue:147.
   Their size is not the gap: any size is fine while it follows the player's text size (owner, 2026-12-24; items 21 to 24).
8. **M. Tables not on the column fit:** the Leveling zone stats, the Pet Den facts and exaltations, the Buff timing stats.

## Hovers and links

9. **M. MUI's own `Tooltip` imported, so no hand cursor:** 20 files. components/EraWarning, ExportsMenu, HeldExportNotice,
   PerfEngineSection, PerfRenderSection; achievements/AchievementRow; factions/RaceUnlocksPanel; gaps/ForcedQuests,
   SuggestedQuests; gear/BisExcluded, BisParts, BisStartFrom; leveling/guide/GuideControls; overview/CrawlStrip, FriendsOnline;
   preferences/CursorRingSetting, VoiceSetting; slayer/ZoneList; unlocks/UnlockChips, UnlockRow. The fix is one import line each.
10. **M. Long hovers.** The 31 longest written straight into the page (over 25 words) are one short sentence now (branch
    `short-hovers-1224`). The owner saw before and after pictures and the full list, 2026-12-24: "The shoerter hover text is
    good though". Left:
    - 170 of the 865 the guard reads (in the page or in a constant) are over 15 words, 3 over 25 (`tests/hoverLength.test.mts`).
    - Kept in a constant or built in code (branch `short-hovers-2-1224`; owner, 2026-12-24: "If it makes sense"). A script
      that follows constants and functions found 182 places over 25 words. 90 have 25 words or fewer now, 17 are partly
      shorter, 75 are kept: a number's breakdown, a list, a wiki's or an NPC's own words, an AA's description, a credit,
      Wiki Gaps' "what to do". Two of the ones named here before are no hovers: gear/bisText:68 (a line in the stat chip's
      menu) and preferences/CombatSection:64 (the caption under the setting).
    - The guard reads constants too now, with three exempt (a dev-only panel, the class guides' credit, the route to +11).
      It still cannot read words a function builds, or passed on through a prop.
11. **S. Four `ZoneLink` components:** factions/FactionWorkPanel:119 (mouse only, no keyboard), maps/TravelRoutes:55,
    timers/timerLinks:23, tradeskills/tradeskillLinks:173. One in `lib/` would do.

## Keyboard and names

12. **S. Icon buttons with no name:** combat/MeterRows:140 (back), loot/ItemDetailDialog:413 (close), planner/EffectRows:423
    (open and close). Two get theirs only from a `title` on the box around them: posky/TurnInControls:154, 165.
13. **L. Boxes and rows the mouse can press and the keyboard cannot:** 51 places with `onClick` on a plain element (no role, no
    tab stop). Many are whole rows: bazaar/BazaarItemRow:86, bosses/BossListRow:330, factions/FactionRow:330,
    gaps/GapsTable:131, 362, inventory/CarryTable:145, loot/lootRows:181, 306, 353, tradeskills/HistoryPanel:122,
    tradeskills/RecipeTable:207. Some also hold a real button that does the same; not checked one by one.

## Words, numbers, colour

14. **S. Three dots instead of …** in words on screen: bosses/BossIcons:86, loot/EngineLootLedger:163,
    macros/BuiltIns:133, macros/ButtonPanel:254, 264, macros/ButtonSelection:329 to 332, macros/LayoutsMenu:360 to 365,
    macros/MacroEditor:82, macros/TagGroups:67, maps/TravelRoutes:370, overview/BazaarSearchCard:96, spells/SavedSpellSets:140.
15. **S. Title case:** spells/SpellLinesView:243, 244 ("Saved Set Workbench", "Spell Lines").
16. **S. Dates written by hand, not with `lib/formatDate`:** factions/FactionLogSeen:15 (always US English),
    factions/FactionRow:133, gaps/GiftCopyDialog:42, gaps/MobCopyDialog:62, overview/FriendsOnline:57,
    preferences/dropObsView:119, 125, preferences/ExpansionsSetting:58, slayer/ZoneList:79, spells/LoadoutParty:131.
17. **S. "/s" on screen:** components/PerfRenderSection:75, `shared/travelRoute.ts`:259 (a run speed, not a damage rate).
18. **M. Theme colours written as hex codes:** gold `#d9b25f` 47 times, blue `#6fb3d2` 24, green `#5fbf72` 19. Part of them are
    in overlays, which cannot reach the theme and would need shared constants.

## Notes in code and tests

19. **S. A deleted guard still named:** `tests/tooltipCursor.test.mts` is gone, but six source files (alerts/BannerBlock,
    loot/LootChrome, loot/LootView, posky/CleanupList, posky/SkyItemCard, lib/KnownItemTooltip) and four tests
    (`tests/overlayTooltipPolicy.test.mts`, `tests/e2e/loot-sort`, `sky-cleanup`, `sky-dropdowns`) still name it. So nothing
    guards the hand cursor, and "no tooltip component on the Loot and Plane of Sky toolbars" is held only by the last three.
20. **S. Comments that name AGENTS.md "UI conventions"** for a rule that moved to the guide. AGENTS.md keeps an index of the
    names, so they still lead there. Change them when the file is touched.

## Text that does not follow the player's text size

The owner's word (2026-12-24): no smallest size, "as long as it's all relative to the font size the user choses". In the main
window all other text follows, small print, charts and the zone maps too: the size is a zoom of the whole window.

21. **M. Overlay text outside the part that scales.**
    - Map pins, the whole overlay: it has no text size at all. overlay/MapPinsField:85 (names, 9 and 10 px),
      overlay/MapPinsOverlay:165 (notes, 10.5 px).
    - Quests: overlay/QuestOverlay:386 (the log note), 391 (what was copied), overlay/questOverlayStatus:47 (the Status lines).
    - Zone & loot: overlay/ZoneLootOverlay:89 (the last /con or kill), 268 (the INTERACT line), 360 (what was copied).
    - Damage meter: overlay/petNudgeCard:68 (the "Pet summoned" hint). Both meters: overlay/scopeFloor:85 (the "Group" word at
      the foot), kept small on purpose.
    - Every overlay's header, on purpose (AGENTS.md, "TWO TEXT SIZES": it must fit the real window): the fight or zone name and
      the number beside it (overlay/OverlayHeader:505), and the list it opens (overlay/OverlaySelect:90, 112). These are words
      to read, not only controls.
22. **S. World map names drawn on the picture:** maps/world/WorldSheet:26 (seas), 31 (lakes), 36 (continents). The picture is
    fitted to its pane, so they keep about one size on the screen; the map's own zoom makes them bigger. Measured in the app,
    text size 100% to 150%: a sea or lake name stays 7 px and a continent goes from 25 to 27 px, while a zone's name goes from
    15 to 23 px. The number in a zone's bubble (maps/world/WorldZones:64) follows only in part (read, not measured).
23. **S. The "Still running in the tray" card:** a window of its own at a fixed 380 x 170 with 12 and 14 px text
    (`src/renderer/src/tray/trayNotice.tsx`:44, 78, 79, `shared/closeToTray.ts`:158). It is not zoomed.
24. **L. Hovers written as a plain `title`:** at least 587 in the main window. Windows draws them, at the size set in Windows
    (known Chromium behaviour, not measured here). `lib/Tooltip` hovers follow. The same goes for the tray icon's menu and the
    file pickers.

## Rules most worth a guard test

1. No import of MUI's `Tooltip` outside `lib/Tooltip.tsx` (item 9).
2. No `ToggleButtonGroup` outside `ViewToggle`, the Combat track and the time strip, with the list above as an allowlist that
   only shrinks (item 1).
3. Every icon-only button has a name (item 12).
4. A hover written in the page has at most 15 words, with an allowlist that only shrinks (item 10). Built for 25 words:
   `tests/hoverLength.test.mts`.
5. No `@mui` import under `overlay/`. It holds today, and only comments say so.

## Questions for the owner

1, 2 and 4 were answered on 2026-12-24 (items 5, 7 and 10).

3. Item 1, the 41 old toggles: one pass, noted in What's new, or each one when its screen is worked on? Recommended: one pass, with
   `ViewToggle small`. It changes the look of 27 groups on 12 tabs (12 more already look the same, 2 are on no screen), so it
   needs a yes. The owner saw the full-size one beside the old ones (2026-12-24): "Those things are too tall now"; the small
   size was built for that and is on the Buffs options only.
