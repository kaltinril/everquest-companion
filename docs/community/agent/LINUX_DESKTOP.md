# The Linux desktop container

`scripts/community/linux-desktop/` is a real KWin on Wayland with XWayland in a container, driven by a mouse that goes into KWin
itself. Read this before testing anything about overlays, the mouse or window sizes on Linux, or before changing those files. How to
build and start it: [its README](../../../scripts/community/linux-desktop/README.md).

## Why not WSL or Xvfb

WSL's own window system and Xvfb know where the mouse is everywhere. On a Wayland desktop the X server knows it only over X11 windows.
Everything in issue #62 follows from that, so only a Wayland compositor shows it.

## Rules for a test here

- Rest on an edge for a quarter second before pressing it, and move the pointer off a spot before looking at it in a picture.
- Press at a place that was measured, not at one that was worked out. A locked lock button stands 22 px right of an unlocked one.
- Each result needs a control: the stand-in window counts the presses that reach it, and `desk`'s `shapeof` reads the window's input shape.
- The way to a spot must not cross an X11 window (the companion's own main window is one): crossing it tells the X server where the mouse is.
- `session.sh` sets `XDG_CURRENT_DESKTOP=KDE` itself: Plasma's own session start does not run here.
- `test` runs have no network. The log is made up. Nothing of the player's or the owner's is mounted.

## How it differs from the reporter's PC

| | Here | Reporter (issue #62) |
| --- | --- | --- |
| System | Fedora 44 container | Bazzite |
| Plasma, KWin | 6.8.4 | 6.8.4 |
| Drawing | software (`gpu_compositing: disabled_software`) | the PC's GPU |
| Screen | in memory, 1920x1080, scale 100% | a real monitor, scale 100% |
| Mouse | KWin's fake input | a real one |
| Companion | the AppImage, taken out of its file | the AppImage |
| Log | made up, small | 969 MB |
| Game | a stand-in window | EverQuest Legends under Wine |

**So it cannot show** anything that comes from a real GPU: Chromium handing GPU buffers to XWayland, a frame that waits for the screen,
several screens, a real refresh rate. "Did not happen here" is never "fixed".

## What it found (2026-12-30)

- **A locked overlay does not unlock over the desktop or a Wayland window.** The X server's pointer stands still there, so the presence watcher
  never sees it reach the lock. Not a delay: the position never comes. 0.1.91: 0 of 24 over each, always over an X11 window.
- **A window that holds the mouse may never hear that it left.** The page gets no `mouseleave` and `QueryPointer` keeps naming our own window.
  So a locked overlay must not take more than its lock's box on the page's word alone, and every hold needs a clock.
- **An edge that stops in a drag** is KWin's `_NET_WM_SYNC_REQUEST`: it sends one size, then waits until the window has drawn it. A fast drag
  ends short and catches up at the next mouse move. With the drawing process stopped, the edge is dead for KWin's 10 s limit. The reporter's
  stop of about 5 s has not happened here by itself.
- **Without the window's `_NET_WM_SYNC_REQUEST_COUNTER`** both are gone (15 of 15 fast drags per edge, against 3 or 4 of 15). KWin reads it when
  the window is shown, so it must go before that. The app does that on KDE (`main/resizeSync.ts`). The price: during a fast drag the picture
  trails the edge, with a black strip (at most 50 px in 12 pictures). It is right again after letting go.
