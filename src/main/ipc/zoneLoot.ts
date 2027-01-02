// main/ipc/zoneLoot.ts — the Zone & loot overlay's three asks (owner, 2026-11-28): one zone's pack (its rare spawns marked),
// and the active character's wish list read and toggled from the overlay's heart. The wish list is
// the Gear area's own document (storePlans.ts); a change made here is announced to every window,
// so the main window's list and the overlay's hearts never disagree.

import { ipcMain } from 'electron'
import { IPC } from '../../shared/ipc'
import { sourceItemKey } from '../../shared/itemSources'
import { addWish, hasWish, removeWish, wishKeysOf } from '../../shared/planner/wishlist'
import { itemDb } from '../itemLookup'
import { itemBaseName } from '../../shared/itemStats'
import { wornKey } from '../itemsDb'
import { activeCharId } from '../session'
import { getWishlist, setWishlist } from '../storePlans'
import { sendToMain, sendToOverlay } from '../windows'
import { handleShownWrite } from './shownCharacter'
import { zoneLootPack } from '../zoneLootPack'
import { savedDir } from '../gapsCharacters'
import { savedRareCons } from '../rareSpawnCons'
import { withRareSpawns } from '../../shared/zoneLootRare'

/** Tell the windows that did not make the change: the main window's list and the overlay's hearts. */
export function announceWishlistChanged(): void {
  sendToMain(IPC.onWishlistChanged)
  sendToOverlay('zoneLoot', IPC.onWishlistChanged)
}

function toggleWish(name: string): string[] {
  const id = activeCharId()
  const list = getWishlist(id)
  const key = wornKey(name, itemDb())
  const on = hasWish(list, key) || list.entries.some((e) => sourceItemKey(e.name) === sourceItemKey(name))
  const next = on
    ? list.entries
        .filter((e) => e.itemKey === key || sourceItemKey(e.name) === sourceItemKey(name))
        .reduce((l, e) => removeWish(l, e.itemKey), list)
    : addWish(list, { itemKey: key, name: itemBaseName(name), kind: 'gear', addedAt: Date.now(), source: 'user' })
  if (next !== list) {
    setWishlist(id, next)
    announceWishlistChanged()
  }
  return wishKeysOf(next)
}

export function registerZoneLootIpc(): void {
  // The pack is the committed data's; every character's saved "rare creature" cons mark its rare spawns (shared/zoneLootRare.ts).
  ipcMain.handle(IPC.zoneLootPack, async (_e, zone: unknown) => withRareSpawns(zoneLootPack(typeof zone === 'string' ? zone.slice(0, 200) : ''), await savedRareCons(savedDir())))
  ipcMain.handle(IPC.zoneLootWishKeys, () => wishKeysOf(getWishlist(activeCharId())))
  handleShownWrite(IPC.zoneLootWishToggle, (name: unknown) => {
    if (typeof name !== 'string' || name.trim() === '' || name.length > 200) return wishKeysOf(getWishlist(activeCharId()))
    return toggleWish(name)
  }, () => wishKeysOf(getWishlist(activeCharId())))
}
