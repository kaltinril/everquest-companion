// main/overlayKeyboard.ts - the keyboard for a text box in an overlay that moves itself (overlayWindowType.ts). No desktop
// gives it to that window, and Electron's `focus()` does nothing on one created with `focusable: false`, so the X server
// is asked. A click on the game takes the keyboard back, as from any other window.

import type { BrowserWindow } from 'electron'
import { connectX11 } from './x11Client'

export async function giveKeyboard(w: BrowserWindow | null): Promise<void> {
  if (process.platform !== 'linux' || w === null || w.isDestroyed()) return
  const window = w.getNativeWindowHandle().readUInt32LE(0)
  const x = await connectX11(process.env)
  await x?.focus(window)
  x?.close()
}
