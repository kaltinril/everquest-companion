// preload/zoneLoot.ts — the Zone & loot overlay's slice of `window.eqOverlay` (owner, 2026-11-28),
// spread into overlay.ts, which is at the line ceiling. The zone's pack, Watch into the Timers tab's
// own watch list, the wish list's hearts, the levels of the zone's spell scrolls, and the interact hotkey's press.

import { ipcRenderer } from 'electron'
import { invokeForShown } from './shownCharacter'
import { signal } from './subscribe'
import { IPC } from '../shared/ipc'
import type { ScrollLevelRow } from '../shared/lootScrolls'
import type { ZoneLootPack } from '../shared/zoneLoot'

export const zoneLootBridge = {
  /** One zone's mobs, sections and drops, from the committed data (main/zoneLootPack.ts). */
  getZoneLoot: (zone: string): Promise<ZoneLootPack> => ipcRenderer.invoke(IPC.zoneLootPack, zone),
  /** Watch one mob on the Timers tab's list: the main window's `watchRespawn`, the same channel. */
  watchRespawn: (key: string, display: string): Promise<boolean> => ipcRenderer.invoke(IPC.respawnWatch, key, display),
  /** The classes and levels of the spells the zone's scrolls teach (`spells:scrollLevels`), for the "Spell scrolls" fold. */
  getScrollLevels: (spells: readonly string[]): Promise<ScrollLevelRow[]> => ipcRenderer.invoke(IPC.spellsScrollLevels, spells),
  /** The active character's wish list, as the item keys a drop row matches. */
  getWishKeys: (): Promise<string[]> => ipcRenderer.invoke(IPC.zoneLootWishKeys),
  /** Put an item on that wish list or take it off; resolves to the keys after. */
  toggleWish: (name: string): Promise<string[]> => invokeForShown(IPC.zoneLootWishToggle, name),
  /** The wish list changed in another window. */
  onWishlistChanged: signal(IPC.onWishlistChanged),
  /** The interact hotkey was pressed (Preferences > Hotkeys). */
  onZoneLootInteract: signal(IPC.onZoneLootInteract)
}
