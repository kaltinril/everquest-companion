// overlayWindowType.ts: the window type an overlay is created with.
//
// Windows: 'toolbar' is WS_EX_TOOLWINDOW, which keeps an overlay out of Alt-Tab. Linux: the same word becomes
// _NET_WM_WINDOW_TYPE_TOOLBAR, and KDE's window manager never lets a toolbar be resized (KWin `X11Window::isResizable`), so
// no border could be dragged (issue #49). 'utility' is the X11 type for a small floating palette: resizable, and KWin's
// task switcher passes over it too.

export function overlayWindowType(platform: string = process.platform): 'toolbar' | 'utility' {
  return platform === 'linux' ? 'utility' : 'toolbar'
}
