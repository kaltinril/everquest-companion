// overlayWindowType.ts: the window type an overlay is created with.
//
// Windows: 'toolbar' is WS_EX_TOOLWINDOW, which keeps an overlay out of Alt-Tab. Linux: the same word becomes
// _NET_WM_WINDOW_TYPE_TOOLBAR, and KDE's window manager never lets a toolbar be resized (KWin `X11Window::isResizable`), so
// no border could be dragged (issue #49). 'utility' is the X11 type for a small floating palette: resizable, and KWin's
// task switcher passes over it too.

import { ozoneOnCommandLine, wantedOzonePlatform } from '../shared/linuxLaunch'

export function overlayWindowType(platform: string = process.platform): 'toolbar' | 'utility' {
  return platform === 'linux' ? 'utility' : 'toolbar'
}

/**
 * Does the overlay's page move and resize its window, instead of the desktop?
 *
 * On X11 Electron makes a window created with `focusable: false`, as a locked overlay is, one the window manager never
 * manages (override-redirect), for as long as it lives. That is what keeps it above a full-screen game: KWin puts every
 * window it does manage under the full-screen one in use, whatever its type or level. But nobody answers a drag on it, so
 * once unlocked it could be neither moved nor resized. The page does both then (overlay/ResizeEdges.tsx).
 */
export function overlayMovesItself(openedLocked: boolean, platform: string = process.platform, onX11 = runsOnX11()): boolean {
  return platform === 'linux' && onX11 && openedLocked
}

/** A player may keep native Wayland, where every window is the desktop's (shared/linuxLaunch.ts). */
const runsOnX11 = (): boolean => (ozoneOnCommandLine(process.argv) ?? wantedOzonePlatform(process.env)) === 'x11'
