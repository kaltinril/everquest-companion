# Linux desktop in a container

A KDE Plasma 6.8 desktop on Wayland, with XWayland, in Docker. It runs the companion's AppImage the way a player on Bazzite or
Fedora KDE has it, so Linux overlay bugs can be tried on a Windows PC. Made for issue #62.

What it can and cannot show, and what it has found: [LINUX_DESKTOP.md](../../../docs/community/agent/LINUX_DESKTOP.md).

## What you need

- Docker Desktop, running, with the WSL 2 engine.
- PowerShell 7, and this repo. Nothing else: no Node, no Linux.

## Build it, once

```powershell
./scripts/community/linux-desktop/linux-desktop.ps1 build
```

It takes about 3 GB. If Fedora has a newer Plasma by then, the build stops and says so. Add `-Plasma any` to take the newer one; it is
then no longer the version the reporter had.

## Use the desktop by hand

```powershell
./scripts/community/linux-desktop/linux-desktop.ps1 view -App 0.1.91
```

`-App` takes a released version, which is downloaded and checked, or the path of an AppImage you built. The script prints an address
with a key in it. Open it in a browser on the same PC. The mouse and keys in that page go into the desktop. The buttons under the picture
put a window under the overlays: nothing, a Wayland window, or an X11 window (what the game is under Wine). Ctrl+C stops it.

The app has made-up log lines only. Your own log, settings and home folder are never mounted, and everything in the desktop is gone when it stops.

## Repeat the bugs of issue #62

| Bug | Command | What 0.1.91 says |
| --- | --- | --- |
| A locked overlay cannot be unlocked over the desktop or a Wayland window | `./linux-desktop.ps1 test lock-own -App 0.1.91` | one press unlocks: 0 over desktop and Wayland, all over X11 |
| A fast edge drag stops short | `./linux-desktop.ps1 test resize main -App 0.1.91 -Set SPEEDS=fast` | most drags "behind" |
| The edge is dead for 10 s (only when the drawing process is stopped on purpose) | `./linux-desktop.ps1 test resize main -App 0.1.91 -Set FREEZE=13,SPEEDS=slow,EDGES=right,TRIES=2` | the first is "STUCK", about 10 s |

`./linux-desktop.ps1 test resize-after -App ...` checks the fix for the second one: size and picture after a fast drag, also after hiding, minimising
and maximising. With `-Set EQ_KEEP_RESIZE_SYNC=1` the app runs without its fix.

Add `KWIN_X11_NO_SYNC_REQUEST=1` to `-Set` to see the last two without KWin's wait for the window. Each test's parts and settings are in the
header of its `.mts` file. Results and pictures go to the folder the script prints.

`-Cpus` limits the container (2 by default). Timings taken on a busy PC are not worth much.

## Proved, and not yet (2026-12-31)

- Proved: the tests `lock-corner`, `lock-hold`, `lock-own`, `lock-menu`, `resize` and `resize-after` ran in an image built from an earlier
  state of this `Dockerfile`, on one PC, with their files mounted into it. `lock-own` and `lock-menu` have been tidied for the linter
  since their last run.
- **Not run yet: the image as it is committed here, from a clean checkout with `build -NoCache`, and `linux-desktop.ps1` itself.** So the
  download of a released version, `view` (the desktop in a browser) and the commands above are untried as written.
- Not tried on a second PC. Take this section out when all of it has been done.
