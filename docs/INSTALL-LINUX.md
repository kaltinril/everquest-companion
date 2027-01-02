# Installing EQ Legends Companion CE on Linux (beta)

The Linux build is new and has been tried on few real desktops. It is the same app as on Windows.
Please [tell us how it goes](https://github.com/kaltinril/everquest-companion/issues/new?template=linux-report.yml),
also when it simply works.

**You need** a 64-bit Intel or AMD PC (a Steam Deck is one) and EverQuest Legends running through
Wine, Proton (Steam), Lutris, Bottles or Heroic. The build is made on Ubuntu 22.04, so a distribution older than that
may not start it.

## Install

1. Open the [releases](https://github.com/kaltinril/everquest-companion/releases) and find the newest
   one with a **Linux (beta)** section. Under **Assets**, download
   `everquest-companion-ce-x86_64.AppImage`. Not every release has one. (Up to 0.1.90 the file had the version in
   its name.)
2. Make it executable: right-click the file, **Properties**, allow running it as a program. Or in a
   terminal: `chmod +x everquest-companion-ce-*.AppImage`
3. Put it in a folder you own, such as `~/Applications`, and open it. There is nothing to install.
4. In EverQuest, type `/log on`.

To check the file first: `sha256sum -c SHA256SUMS-linux.txt` in the folder that holds both downloads.

**If it says FUSE is missing,** install your distribution's `libfuse2` package (`libfuse2t64` on
Ubuntu 24.04), or start the file with `--appimage-extract-and-run`.

**If it does not find the game,** use Preferences to pick the folder that holds `eqgame.exe`. It is inside the
Wine prefix, often under a hidden folder such as `~/.local/share/Steam/steamapps/compatdata`; press
**Ctrl+H** in the folder window to show hidden folders.

**Updates** come by themselves when a release has a Linux file, and are applied when you close the app. The file
keeps its name and its place, so a shortcut or menu entry you made keeps working. One exception: a file that still has
a version in its name (0.1.90 or older) is replaced once by `everquest-companion-ce-x86_64.AppImage` in the same
folder, and a shortcut to the old name must be made again.

**With Gear Lever** (or another AppImage manager that gives the file a name of its own, with no version in it) nothing
is renamed: the update replaces the file where the manager keeps it, and its menu entry and arguments stay as they
are. The manager goes on showing the version it first added. Preferences in the app shows the version that runs.

## Overlays

- Run the game **windowed or borderless**. An overlay cannot sit on top of a game that has the whole
  screen to itself.
- On a **Steam Deck**, overlays need Desktop Mode. Game Mode shows one program at a time.
- On a Wayland desktop the app starts itself through XWayland, which overlays need.
- **Black boxes instead of see-through overlays** mean the desktop's effects (its compositor) are off. Turn
  them on, or switch on "Give floating overlays a solid background" in Preferences and open the
  overlay again.
- **Overlays ignore clicks while the game is in front, and answer after Alt-Tab:** Wine is holding the mouse
  for the game. It does that for a full-screen game on a single screen, and when the game asks for it. Alt-Tab to the
  app first, or turn it off for the game:
  1. Close the game and its launcher.
  2. Open the registry editor of the Wine prefix the game is in. Lutris: the menu beside the Wine button, "Wine registry".
     Bottles: "Registry Editor". Steam (Proton): open Protontricks, pick EverQuest Legends, "Select the default wineprefix",
     then "Run regedit"; start the game once from Steam first, so its prefix exists. Plain Wine: `WINEPREFIX=<the prefix> wine regedit`.
  3. Go to `HKEY_CURRENT_USER\Software\Wine`. Make the keys `AppDefaults`, in it `eqgame.exe`, in that `X11 Driver`,
     where they are missing.
  4. In `X11 Driver` make a new String Value named `GrabPointer` and set it to `N`.
  5. Start the game again.

  The mouse can then leave the game's window, which matters with more than one screen. To undo it, delete `GrabPointer`.

## Not the same as on Windows yet

- Reading numbers from a screenshot can get digits wrong (11 read as 1). Check what it filled in.
- The natural voice is not available. Spoken alerts use the system voice, through `speech-dispatcher`.
- Giving the game priority over the app is not available.
- A wiki key or Bot password can only be saved when the desktop has a keyring (GNOME Keyring or
  KWallet). Without one Linux cannot protect it, so the app does not save it.
