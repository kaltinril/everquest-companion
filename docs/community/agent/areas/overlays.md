# Overlays

Read this before adding or changing an overlay window, its size, place, mouse or keyboard behaviour, a hotkey, or one of the
overlays below. The general window rules (click-through, the minimum size, hiding, transparency, Wine) are in
[AGENTS.md](../../../../AGENTS.md), "Overlay windows". Asked for in:
[overlay-reset](../../requirements/overlay-reset.md), [xp-overlay](../../requirements/xp-overlay.md),
[zone-loot-overlay](../../requirements/zone-loot-overlay.md), [mote-calculator](../../requirements/mote-calculator.md),
[cursor-ring](../../requirements/cursor-ring.md), [con-card-standing](../../requirements/con-card-standing.md),
[buff-tracking](../../requirements/buff-tracking.md). Meters: [combat.md](combat.md). Respawns: [timers.md](timers.md).

## Adding an overlay

- Give it a group in `OVERLAY_KIND_CATEGORY`, or it does not compile. List it in `MODULE_READING_OVERLAYS` when it reads a
  module ([engine-and-log.md](engine-and-log.md), "Cursors").
- Do not add it to the meters' grid. A thirteenth place there made every meter's first size smaller at 1080p and overlapped two
  on a 1366x768 laptop. The swing timer, the stat line and Zone & loot each have a place of their own.
- An overlay never imports the mob catalog (about 75 ms at every open), directly or through `features/mobs/mobSearch`,
  `lib/itemSources` or `features/slayer/`: it lands in a chunk every overlay loads. Main or the main window works the answer
  out and sends it. After a build, `grep -c 'Sandgiant Husam' out*/renderer/assets/conCard-*.js` must be 0.
- Overlays have no tooltips. What a hover would say goes on the face.
- Text uses `OVERLAY_FONT`, and the page must name it, or its cards draw in Times New Roman; a fixed font stack fails a test.
  With no font picked nothing is set, so the con card keeps the face it was measured with: `CHIP_MIN_PX` was measured in that
  serif, so measure again if a chip wraps.
- Take `DRAG` and `NO_DRAG` from `dragRegion.ts`. A bare `WebkitAppRegion` does nothing on a Linux window opened locked.
- A switch row is built from `OverlaySegments.tsx` and shown only while the overlay is unlocked. Use `useToolsRowRoom` with it,
  so it goes away when the window is too small to hold it. The XP footer's row, tier and basis buttons follow the same rule.
- A window that draws lines beside its list (a note, a status) puts everything between its title bar and its footer in
  `OverlayBody`: those lines follow the text size, do not shrink, and pushed A− / A+ off the bottom.
- A− / A+ are measured at 140 x 90 for every kind with a footer in e2e `overlay-footer-fit`; add a new kind there. Click by the mouse
  in such a check: a locator's click scrolls a cut-off button into view first, and passes.
- Nothing may lie on Lock, Close or the button between them, at any size (the same spec measures it). In `OverlayHeader` the title
  gives its width first, then the tail is cut with an ellipsis. The Map pins footer wraps upward: it stands in a box that ends at the
  header, and its chips go when they do not fit in that.
- Every overlay page has the same title, "DPS Overlay". Tell them apart by address.

## The on/off list

- One list, `OverlayToggleList.tsx`, drawn in three places: the title bar's menu, Preferences > Overlays, and the sidebar's
  Overlays page. The owner wants it in the sidebar as well as the menu, with rows indented under their headers.
- The page embeds the Preferences cards instead of linking to them: size and transparency are one card for all overlays, so a
  link per row would always lead to the same place. It is drawn even with no character.
- Each row has the overlay's own lock (`LockButton`, words in `overlayLockView`), with its pictures: the picture is what a press
  does, so a locked row shows the open padlock and the word "Locked". Closed overlay: disabled, says to turn it on. Con card: no
  button, it rests locked and is moved from Preferences. The list follows main's push (`IPC.onOverlayLocks`), so every change of
  a lock must go through `setOverlayLocked`.
- Left and right arrows walk a row's buttons (`walkRow`). Tab closes a menu, so before 2026-12-30 star and reset had no keyboard.
- One star list for the menu and the page. "Favorites only" and the folds are kept per place; Preferences shares the page's.

## Moving, sizing and saving

- Only the height of a card that fits itself (con card, stat line) is ours. A card redrawn during a drag must not be marked as
  our own move, or the drag is never saved (`holdsUnsavedDrag`).
- Windows: Electron keeps the last `setBounds` made during a drag and applies it again when the mouse is let go. The end of a
  drag therefore sets the final rectangle last.
- Windows keeps a resizable window at least 39 px tall, so a minimum below that asks for a height it cannot have (the stat
  line's is 40).
- Recover puts back the stored rectangle. An overlay on a monitor that is switched off but still listed is not moved by it; the
  reset per row does move it.
- A window we closed because its page kept dying keeps `open: true`. Any new way of closing one that is not the player's
  choice needs the same (`closedForDying`).
- Placing an open overlay again has one door, `replaceOverlay`. `overlayAppliedBounds` returns a placeholder height for a card that fits
  itself; never give it to a live window.
- Showing a hidden overlay asks `opaqueStripResting` first, or an empty card built opaque is a solid rectangle over the game. E2E's own
  check stays at each call.

## Linux

- `moved`, `resized` and `will-resize` exist on Windows and Mac only. Linux listens to `move` and `resize` and saves after 600 ms
  of stillness. Closing the window or changing its text size saves at once; a monitor change and the Recover key do not, because
  the desktop itself moves windows off a lost screen.
- An overlay is a `utility` window. As a `toolbar` KWin refuses to resize it; with no type it shows in Alt-Tab.
- `skipTaskbar` does nothing on Linux (Electron 45.5.0: `SetSkipTaskbar` has Windows code only), so an overlay opened unlocked
  stood in KDE's taskbar as "DPS Overlay". `overlayTaskbar.ts` asks the window manager itself (`_NET_WM_STATE` add, skip
  taskbar and pager) at every `show`, because hiding a window drops the state. An overlay opened locked is in no taskbar.
  Seen under KWin 5.27 on X11 with the smoke; not tried on a Plasma 6 Wayland desktop. On native Wayland nothing is asked.
- Electron keeps the outer 5 px of a frameless window for the window manager. The page's own edges are the fallback. 10 px was
  asked for and does not fit.
- An overlay opened locked is a window nobody manages, for life. That is on purpose: KWin puts every window it manages under an
  active full-screen game, whatever its type. So such a window moves and resizes itself, and a click in a text box has to ask the
  X server for the keyboard (`overlayKeyboard.ts`).
- An overlay opened unlocked is managed and goes under a full-screen game, also when it is locked later.
- A locked overlay takes clicks on its right edge only while its list overflows. With a list that does scroll, a click there
  still takes the keyboard from the game; why is not known.
- On native Wayland (`EQ_OZONE_PLATFORM=wayland`, or a start that was not relaunched) a window cannot place itself and
  `getBounds()` holds no real position. So no overlay place or size is saved there, the main window saves its size only, and no
  overlay moves itself (`windowsKnowTheirPlace`, `runningOzonePlatform`). Ask what the process runs on, never what is wanted.
- On native Wayland the page's edges take only the right and the bottom (`gripMovesOrigin`): `setBounds` changes the size
  there and never the place, so a drag by the top or left grew the window on the other side. Not tried on a Wayland desktop.
- The X11 relaunch marker (`EQ_X11_RELAUNCH_AT`, a time) is deleted as soon as it is read. An environment variable set for
  good is inherited by everything the app starts, the updater's start of the new build included: that start has no
  arguments, and with the old marker it ran on Wayland, centred every overlay and saved their places as 0,0 (issue #62).
- The updater's start of the new build (`AppImageUpdater.doInstall`) has NO arguments and the old build's environment, whoever
  started the old build. A menu entry's own `--ozone-platform=x11` is lost there, so that start always relaunches once. Under
  0.1.90 it went to Wayland only when the old build was itself an update's start (it carried the marker): two updates by the
  button with no start from the menu between them. The reporter of issue #62 gave the switch and still lost the places; whether that happened there is not known.
- Gear Lever copies the AppImage to `~/AppImages/<desktop entry name, lower case, _ for spaces>.appimage` and writes its own
  menu entry with the arguments of the entry inside our file (`--ozone-platform=x11 %U`). That name has no version, so an
  update replaces the file in place and nothing is renamed. Gear Lever keeps showing the version it first added
  (`X-AppImage-Version` in its entry). Read from its source, `src/providers/AppImageProvider.py`, 2026-12-29; not tried.
- Issue #62's resize trouble (edges that stop answering) has no proven cause. What is known: an overlay's lock AT OPEN picks
  one of two resize paths for its whole life (managed: the window manager takes the outer 5 px and the page 1 px; opened
  locked: the page takes all 6), so two starts can differ; Reset reopens every overlay unlocked. The smoke drags each edge
  once, under KWin on X11 with no XWayland, scale 1, never after a lock and unlock of a managed window.
  2026-12-30, 0.1.91 under KWin on X11: 111 of 112 drags were right in every lock state, after an unlock too. The edges die and
  drags stop part-way when the main process is held 700 ms of every second (17 of 48), not at 300 ms (1 of 40). The reporter
  then ran 0.1.91 with `--ozone-platform=x11`: the lock no longer answered, and the main window's edges stop part-way too, fast
  drags sooner, and answer again after about 5 seconds.
  2026-12-30, main window under KWin 5.27 on Wayland with Xwayland 26.1: slow drags went the whole way 10 of 10, fast and back and
  forth ones often stopped short, and a bare Electron 45.5.0 window with none of our code did the same (right edge fast 7 of 10,
  left fast 4 of 10). So it is not our code or the log's size. The dead seconds were not seen. Likely, not proven: Chromium 156
  keeps only the first size after a resize sync request, and KWin 6 waits up to 10 seconds for the answer; Electron 46's Chromium
  changed that. The run that would compare Electron 46 was not finished, and KWin 6 was not tried.
  2026-12-30, KWin 6.8.4 with Xwayland 24.1.15: that is it for the short stops. KWin sends `_NET_WM_SYNC_REQUEST` at each step and drops
  the pointer's moves until the answer comes, for up to 10 s. Fast drags that followed the pointer all the way: 3 to 7 of 15; with
  `_NET_WM_SYNC_REQUEST_COUNTER` deleted before the window was first shown, 15 of 15, and the 10 s dead time behind a frozen
  page was gone. The reporter's own 5 seconds are not proven to be this.
- So on KDE with XWayland we delete that counter from every window the desktop resizes, the main window and an overlay opened unlocked
  (`resizeSync.ts`). KWin reads it only when it starts to manage a window, at the map: later is too late, and Electron never puts it
  back. KWin does not look at WM_PROTOCOLS for it, so that stays whole.
  - Any new call that can be a window's first `show` goes through `beforeFirstShow` (`resizeSync.ts`). It runs at once
    everywhere else, waits at most 300 ms there, and then shows the window as before. Guard: `tests/resizeSync.test.mts`.
  - The price: during a fast drag the picture trails the window (black strips), and is right again after letting go.
  - `EQ_KEEP_RESIZE_SYNC=1` turns it off. The console output says `fast resize: on (XWayland)` when it worked. `KWIN_X11_NO_SYNC_REQUEST=1` is
    KWin's own switch for all its windows. A plain X11 desktop (no XWAYLAND extension) and native Wayland are unchanged.
  - KDE only: `XDG_CURRENT_DESKTOP` lists KDE, or `KDE_FULL_SESSION` is true. Nobody showed the trouble on GNOME or another desktop,
    and there a player would get only the trailing picture. The console output then says `fast resize: off` and why.
  - Our build 39a8ad321 passed in a KWin 6.8.4 container (2026-12-31): fast right and bottom drags 5 of 5 each on the main window and on an
    unlocked overlay (15 of 15 each a commit earlier); with it off, 10 of 40 and 3 of 10. Not tried: a real GPU, a scale other than 100%.
  - OPEN, 2027-01-01, KWin 6.8.4 container (software drawing), no cause known: on 0.1.92, so with the counter gone, the main window's
    edge still ran behind in quick back-and-forth drags: right edge 10 of 10 (0.8 to 4.7 s), left edge 8 of 10. A single fast drag was
    whole 9 of 10 on each edge. The window went on getting new sizes (ConfigureNotify) while it was behind, so it looks like a queue
    and not KWin's wait. Six containers ran at once, so load is not ruled out; no run alone was made. Start there: the same test alone.
    In those runs the app with `EQ_KEEP_RESIZE_SYNC=1` was worse: no single fast drag to the right moved the edge within 14 s (0 of 10).
  - Ruled out: that a start with a busy main process leaves the counter in place. 0.1.92 with main held 350 of every 360 ms, 700 of
    750 and 2500 of 2600: the counter was gone in 15 of 15 starts, and the shapes connected in each.
    Nor did a 1000 MB log with a fresh profile (10 of 10 starts on a second PC had both fixes on). Never run: that log with an existing
    profile (the reporter's likely case), and any edge drag or lock click with it.
  - An overlay opened locked keeps its counter (8 of 8 starts): the desktop does not manage it. Dragging one was not tested there.
  - With Docker 29.10 the app starts in the container only with `--no-sandbox`: the test starts the program and not the AppImage's launcher.
- A screen that changes size leaves the stored place alone and the overlay goes back when the screen does, managed or not
  (0.1.91 under KWin 5.27 on Xvfb, `xrandr --fb`, 2026-12-30). Known and left: a monitor change in the 600 ms before a drag is
  saved puts the overlay back where it was stored. The app cannot tell a player's drag from the desktop moving the window.
- On XWayland the X server knows the pointer only while it is over an X11 window. A locked overlay lets the pointer through,
  so over the bare desktop or a native Wayland window `QueryPointer` is stale and the watcher's hover never comes (issue #62). Seen 2026-12-30 in WSL, KWin 5.27 as a Wayland desktop with Xwayland 26.1, both 0.1.90 and 0.1.91: dead over the desktop
  and over a Wayland window, right over a full-screen X11 window (the game under Wine) and over the app's own main window.
  With Xwayland 23.2 (Ubuntu 24.04) it works over the desktop, because that one does not pass the X input shape on to the
  desktop (`xwl_window_set_input_region`, there from 24.1): test with a new Xwayland or the bug is not there.
  0.1.91 did not change it. Which window is under the reporter's overlays, and why it is new to them, is not known.
- So on X11 a locked overlay takes the mouse over its lock by itself: main sets the window's input shape to that spot
  (`overlayInputShape.ts`, SHAPE through `x11Client.ts`), and the page gets real mouse events there (`useLockedMouse.ts`, capture reason
  `lock`). WHILE LOCKED THE LOCK NEVER OPENS MORE THAN ITSELF. The watcher's hover opens the rest over X11 windows (title bar, lists,
  scroll grip, the map's pins), and its zones leave the lock's spot out.
  - NOTHING SAYS FOR SURE THAT THE POINTER LEFT. Measured 2026-12-30 on KWin 6.8.4 with Xwayland 24.1.15, with an earlier build that
    opened the whole window from the lock: leaving for the desktop slowly was seen 0 of 5 times, fast 3 of 5 (Wayland window 2 of 5),
    and after 30 fast crossings the overlay took every click. `QueryPointer` keeps the last place inside, and its child stays OUR
    window (when it goes well it is another one, 0x200001 there, not 0). The page got `mousemove` and `mouseout` at the edge but no
    `mouseleave`; or main said "outside", and the page, still holding a reason from a DOM enter, never let go. So do not ask
    `QueryPointer` whether the pointer left, and do not wait for the page. Over X11 windows leaving was always seen.
  - So every whole-window hold ends by itself (`overlayMouseHold.ts`, times in `src/shared/overlayMouseHold.ts`): 2 s without a new place
    of the pointer or a mouse event in the page; 5 s for an open menu or Zone & loot's interact mode. A menu is not closed by
    the pointer leaving the title bar, its list lies below it. Only the watcher (a pointer that MOVED in a zone) or interact mode opens;
    the page can only keep open or let go. A movement after the end opens it again.
  - While shapes work, opening and closing is the shape alone, and `setIgnoreMouseEvents` stays at "ignore". With no SHAPE or no
    connection the same holds drive `setIgnoreMouseEvents`. A locked overlay that has the mouse with no hold is put back.
  - The page has the same clock (`lockedMouse.ts`): what it shows for the pointer goes after 2 s at rest. The browser sends moves of its
    own at the old place, so only a changed place counts. A press on the lock's place unlocks though no lock is drawn there.
  - Unlocking passed there (desktop and Wayland window 20 of 20, X11 14 of 14). Leaving, as it is now, passed too: 80 of 80, 79 of 80, 80 of 80.
  - The spot is one box, `overlayLockBox` (`src/shared/`), read by main and the page. Move a lock, or add a control beside it, and
    it must follow; e2e `overlay-footer-fit` measures every kind's lock against it.
  - Electron sets its own shape at every `setIgnoreMouseEvents(true)` (1 x 1), `setBounds` (the same bounds too) and
    `setOpacity`, and once within 5 s for no known reason; hiding and showing a window left ALL of it taking the mouse. So
    ours is set again after every such call, at `show` and `resize`, and whenever ShapeNotify tells of a shape that is not ours.
    That compare is also what stops it answering its own change. More than 20 answers in a second on one window is a fight: the
    lock is given up for 5 s, the window made click-through every 250 ms meanwhile, and then the lock is tried again.
  - An overlay not seen (parked, hidden by the key, Map pins hidden with the game map) has an empty input shape: no click at all.
    With no SHAPE or no connection Electron's 1 x 1 stays: the lock is dead over a Wayland window, the game keeps its clicks.
  - The alert banner has the same, without a lock (`overlayOwnZone`): while a line is up it takes the mouse over the column of its move
    button and ×, and nowhere when it is empty. It never opens past that column and has no hold. Its page runs only the quiet clock of
    `lockedMouse.ts`, so a line held under a pointer that left unseen goes on its way after 2 s.
    A line that comes up under a resting pointer gets `mouseover` and `mouseenter` but no `mousemove`, so `mouseover` starts that clock too. With no shapes the watcher's hover
    gives it the mouse as before. KWin 6.8.4, 2027-01-01: × and move handle over the desktop and over a Wayland window each 5 of 5 (0.1.92: 0 of 5), over an X11 window 5 of 5 on both.
  - The toast and the con card are left out: they rest locked by design and have nothing to press from afar.
- WITH THE GAME IN FRONT NO OVERLAY GETS A PRESS, locked or not (issue #62, 0.1.93; the reporter, asked whether an unlocked one can be
  dragged then: "Good catch, i cannot. I'm also unable to pin it without alt-tabbing."). Likely cause: Wine holds the X pointer grab.
  Reproduced 2027-01-01 with a real Wine program, not with EverQuest: Fedora's Wine 11.23, KWin 6.8.4, Xwayland 24.1.15, our 0.1.93. The
  lock and its input shape are not at fault; no window of ours can get a press that the X server gives to the grab.
  - Wine's rule (`win32u/input.c` `clip_fullscreen_window`, `winex11.drv/mouse.c` `grab_clipping_window`; Proton 10 the same): it grabs with
    owner_events off and confine_to while the active window fills the only screen, or while the game's `ClipCursor` is smaller than
    the screen. With several screens a full-screen window alone is not enough, unless `GrabFullscreen` is Y.
  - Measured, lock / pin / header drag of an overlay opened locked: full-screen Wine window holding the grab: lock 0 of 9, the window got every press.
    Window with `ClipCursor`: 0 of 3 each. Window without it: 3 of 3 each. A plain X11 window with the grab, owner_events and
    confine_to each on and off: 0 of 3 each, all four ways.
  - A full-screen window does not grab at its first start here, only once it was left and came back. So test after a switch away and back.
  - What a bystander still sees during the grab: `QueryPointer` has the place and the button mask, XI2 raw button events on the root
    arrive, and our global hotkeys fire (2 of 2 in each setup). So a press could be noticed, but the game gets the same press.
  - Taking the grab away: `SetInputFocus` on an overlay opened locked does NOT do it, Wine goes by `_NET_ACTIVE_WINDOW`. Making a managed
    window of ours the active one does: an invisible 1 x 1 `utility` window, asked for with `_NET_ACTIVE_WINDOW`, and the lock answered
    5 of 5 with no press to the game; the game made active again had the grab back 5 of 5. Meanwhile the keyboard is not the game's.
  - The player's own switch: `GrabPointer`=`N` under `HKCU\Software\Wine\AppDefaults\eqgame.exe\X11 Driver` (or `...\Wine\X11 Driver` for the whole
    prefix). Lock 20 of 20 with the game in front, 10 for each key, with no press to the game, switches included; with `ClipCursor` too. Read from source in Wine 8
    to 11, Proton 8 to 10 and GE. Not tried with EverQuest, Proton, Lutris or Bottles. Steps: `docs/INSTALL-LINUX.md`.
  - The reporter (#62) runs the game through Steam with Proton Experimental, two screens with one turned off (2027-01-02).
  - Not known: whether EverQuest calls `ClipCursor`, and the reporter's window mode.
  - Taking a picture through KWin's screenshot call with a full-screen window up ended KWin in that container.
- The way out on every system is a row's lock, or "Unlock all overlays", in the Overlay menu and on the Overlays page
  (`overlayLock.ts`): they ask nothing of the pointer. An overlay opened locked could be dragged after such an unlock over the
  bare XWayland desktop (0.1.91 in WSL, by the same IPC message); its resize and a second lock were not tried there.
- The Linux watcher says what it can see in the app's console output, never in errors.log: `presence watcher: ...`
  (`presenceLinuxLog.ts`). X server connected, no connection or lost, with the reason; while a locked overlay waits, whether
  the pointer can be read and that it has not moved for 30 s; whether the cursor is drawn; a look that failed. Each is said
  when it changes, a pointer or cursor reading only after it lasted 5 s, and at most 6 lines per topic in 10 minutes. No
  window title, name, path or position goes into it.
- With no X server the watcher asks every 30 s. A connection that was live is asked for again after 1 s, then 2, 4, up to 30
  (`serverLink`, `presenceLinux.ts`); one that lasted 30 s starts from 1 s again. A throw in one look is caught and logged:
  uncaught it ended the thread, and main had to start a new one. Not run on a real KDE desktop.
- Test with `linux-smoke.mts --kwin`, which drags the packaged app under KWin. The e2e step sends the page's messages itself and
  never sees the window manager.

## Hotkeys

- `main/hotkeys.ts` is the only user of `globalShortcut`, and every key is off until the player sets it. A key another action
  holds is refused, also when that one is saved and off.
- Owner: "everything should be where it is, but also in hotkeys". A key's row stays in its own section and is listed again under
  Hotkeys, as one control.
- No key is set in e2e: a set takes a real key of the whole PC.
- A saved key the system refuses at launch stays saved and off, and its reason is shown until the player sets or forgets it.

## Cards that come and go (alert banner, con card, toast)

- A queue timeout is never under 1 ms (`cardWakeMs`). With 0.2 ms left Chromium fired at once, its clock showed no time passed, nothing
  changed, no new timeout was set, and the line stayed until its × was pressed. Every system had it. Under load on KWin 5 of 40 lines
  stayed; since then 0 of 63 (2027-01-01).
- Every action goes through the dispatch `useCardClock` returns, never the reducer's own, or the hold times are not brought up to
  date first. A card that shows a running time keeps its own clock.
- A locked banner takes the mouse on its move button and × only (on Linux under X11 by its input shape, see Linux above). The width is counted in three places:
  `BANNER_CLOSE_SCALED_PX`, the buttons in `BannerLine.tsx` and the invisible twin on the left. Change all three.
- The banner's lock has four doors (the line's button, Done, the Alerts tab, Preferences) and one state. A change of lock forgets
  the hover on both sides; otherwise the mouse stays held after Done.
- The move frame stands under the lines, so what is dragged is where the next alert lands. Clocks stop while it is open.
- The banner opens where it was left, also over the taskbar or across two screens. The toast and the con card are still pushed into
  the work area.
- A con card sent with `update: true` changes the card on screen in place. It leaves the hide clock alone and never brings back a
  card that went or was closed.
- Why a con showed no card: `conCardMiss` is the one order of the reasons, and Preferences' "Last con" line reads it. A con refused
  as a player never reaches main.
- Known: a card sent in the instant between `did-finish-load` and `did-stop-loading` would wait for ever. Never seen.

## XP overlay

- A session starts at the later of the last login and the newest New session press (`sessionStartOf`). Everything that can land on
  Session or Zone + Session must pass that mark, or the surfaces disagree. Marks are for the whole app and are not stored.
- A log line has whole seconds and a press has milliseconds: a level in the same second as the press counts as before it.
- Instance: the engine's `crawlKills` run is the one tracker; never add a second. XP and time outside the instance never count,
  whatever the tier choice.
- The end of an instance is `<You> has been removed from <Zone>.`, your own name only. About a quarter of instances never print
  one and stay paused until the next. A run that was removed never resumes.
- An instance's zone line can be the open world's own (`The Plane of Fear`). Going back into the open zone before a removal reads
  as being back in; the log cannot tell.
- The finished instance stays on screen until the next one starts. That is our default; the owner has not ruled.
- Run: `useGuideRun.ts` is the one answer to which run, shared with the Leveling guide, and `levelClimb.ts` the one rule for its
  end. Owner, 2026-12-27: a run found by itself starts at its reincarnation, at level 1.
- Class detection cuts at the first level after a reincarnation, so until then the open stretch is the old loadout and says nothing
  against the reincarnation. Known limit: reincarnate, swap back to an old loadout before any level, and the new run shows until
  class detection catches up.
- A run cut at the engine's 20,000 loot times loses its active time and every rate, not its mote counts.
- The Total column (`xpTotalRow.tsx`) holds totals only, never a rate: levels of progress, ability points, drops, item points,
  coin. What is next has none, so under the heading its words stay beside its time; at the right edge they would read as a total.
  In a narrow window the unit goes first, then the name is cut, then the figures move under the name, last the total under the rate.
  Under 110 px high the heading goes, so the one line in view is a figure.
- Both | Hourly | Total, the row under the title bar, changes every row (owner, 2027-01-01: "total was meant to be just total, not
  hourly, and hourly is meant to be just hourly"). `xpFigureRows` is the one place that decides what a choice leaves out, details
  included. Total has no what is next (a forecast from the rate) and no "too short to rate"; Hourly has no run time.
- The choice is saved per window as `xpFigures`; absent means Both. The switch is drawn while unlocked and while any row is on, so
  Total with only next on can be left. In a short window it gives way first, then the footer's buttons, never the slider and A- / A+.
- A total is never withheld for a short stretch. It reads `partial` only when its own column was trimmed inside the stretch
  (`cutsOf`, each column's own floor; a zone stretch also needs the zone visits). Motes never do. AA does only on a zone stretch, or
  on a run whose dings the snapshot lacks.

## Stat line

- A stat shows the number its home screen already shows; it never works out its own. Frags are never added to Motes.
- Each source is read only while a picked stat needs it.
- The window grows down. When locked, only the pin's corner takes the mouse.
- Later, maybe (owner): the picker outside the game.

## Zone & loot

- Nothing jumps. A con, a hail or a kill never scrolls the list, opens a row or unfolds a section, and there is no setting for it
  (owner, after trying it). A con lights its row; a kill lights it for 3 s.
- Raid, Rare and Trash are inclusive. Owner: "enabled means show raid or show rare".
- Rare also holds every mob a con called "a rare creature" in this zone. Placeholder means a common mob at the same catalog spot as
  a rare or raid mob.
- `zoneCatalogMobs` repeats the Mobs tab's `mobsInZone`, because main cannot import window code. Change both.
- The first snapshot is the baseline, so opening the overlay or switching character replays nothing.
- Stored settings are read through `migrateZoneLootBlob`. Keep its reading of the old `hideTrash`: a store not written since then
  still has it.
- Interact mode: main drops every reason for holding the mouse once the pointer is outside, so the mode takes it again on a timer.
- Hails: a known player is never filed, and a row goes when its name turns out to be a player. An unknown one-word name is filed; it
  may be an NPC.
- Merchants count completed buys and sells only, not quotes or appraisals.
- No drop rates are in the data, so "rare" for an item means magic gear. Some catalog drops name a group `dropGroups.json` lacks; it
  shows as one "missing" item.
- A tier chip counts the mana stat the picked classes cast from. For classes that use both it is the one the Best in slot sheet found
  higher, or both while that is not known.
- Saved hidden and pinned lists are matched with quotes folded; the inline pattern in `zoneLoot.ts` must stay in step with `mobKey.ts`.
- Hailing one voidling again and again is one row: the window runs from the last hail.

## Mote calculator

- The Loot section and the overlay are one calculator over two stored keys: the choices, written by either, and the counts, written
  only by the main window.
- Extra points carry over to the next level (MEASURED.md, "Motes"). So a row may say "With yours it takes 6" beside a 5.
- Counts come from reading the Currencies window on screen, never from the log. With none the row says "not read", never enough or
  short.
- A linked item's window has no Tier bar.
- Best use is the Void motes tab's own component and choices; never copy it.
- +10 to +11 is two rows, half the bar and the crossing. No mote works on the first half, so the first Potential goes there. A +10
  piece is ranked by its gain alone: every one costs the same hours.
- `motesToReach` and its friends count points, whatever their names say.
- Both (motes and fragments together) is an exact plan, not greedy: a piece must start before its grade's last step ends. Owner: the
  default goal is the fewest points left over; the other is the most points spilled into the next level, for items only.
  `tests/moteMix.test.mts` holds both to a search of every order.
- On a step the player's own pieces go in first and what to get comes after, or an overshoot ends the level before their last piece is
  in. "Spill" is points carried on; "short" is what is missing.

## Cursor overlay

- It is called "Cursor overlay" on screen (owner) and `cursorRing` in code, settings and test ids. Renaming those would lose every
  player's settings.
- The performance rules are in the headers of `cursorRing.ts` and `cursorRingFollow.ts`, with the measured cost. With the shape alone
  the window is small and follows the pointer; the crosshair or a trail needs it to cover the game.
- Moves per second is 60 by default, with 15, 30, 45 or the screen's rate to pick. Never limit it to exactly the poll's own rate:
  jitter then loses up to half the moves.
- A changed display rate is picked up at the next focus or move of the game window, not by itself.
- An uploaded picture is checked by `normalizePictureDataUrl` (PNG only, 64 KB, 128 px a side), and that check is the security
  boundary. The page's policy allows `data:` pictures only.
- Clear the last sent point and park the page before changing between the two window shapes, or it draws at the wrong place once.
- Never tried: screens at 125% or 150%, or two of different scale.

## Missing buffs

- The overlay remembers where your own last cast of a checked line landed: you, your pet, or somebody else. A pet is stored as "pet",
  not by name, so the next one inherits it. Group buffs and Quick Buff bursts are not remembered.
- A cast that landed and faded while the overlay was closed is not seen.
- Whether a row is on a pet of yours is asked of its target (`yourPets`), never of the row's own `disposition`: a buff that landed
  before the pet's first claim stays "hostile" for its whole life. A new pet that has not answered once is not yet yours.

## Friends online

- `/who` rows are the only source; the game announces no logins. The list is as old as the last `/who`. A `/who all` in a city writes
  hundreds of lines to dev.log.
