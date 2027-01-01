// loadoutGear.ts — the main half of WHAT EACH LOADOUT HAS EQUIPPED (fork #43; the rules are shared/loadoutGear.ts).
//
// Every inventory read (startup, the watch, the manual Reload) keeps the export's worn slots as a PENDING snapshot for
// the active character, at the file's own time. The character's own `/who` row nearest before it comes from the engine
// (inventory/exportWitness.ts), and the export waits unseen until it does. Nothing is filed here: the player files each
// export on the Inventory tab (`loadoutGear:file`, ipc/loadoutGear.ts). The app writes nothing to game files.
//
// Kept in the settings store under `loadoutGear`, by main's `characterId` (the `buffCastOn` precedent): additive
// and optional, absent reads as nothing remembered, no schema bump. The renderer's payloads are checked in the IPC.

import { IPC } from '../shared/ipc'
import { gearForWindow, normalizeLoadoutGearStore, noteExport, withCharacter, EMPTY_LOADOUT_GEAR, type GearSnapshot, type LoadoutGearState } from '../shared/loadoutGear'
import { settingsStore } from './store'
import { sendToMain } from './windows'

export function getLoadoutGear(charId: string): LoadoutGearState {
  if (charId === '') return EMPTY_LOADOUT_GEAR
  return normalizeLoadoutGearStore(settingsStore.get('loadoutGear'))[charId] ?? EMPTY_LOADOUT_GEAR
}

function keep(charId: string, state: LoadoutGearState): void {
  settingsStore.set('loadoutGear', withCharacter(normalizeLoadoutGearStore(settingsStore.get('loadoutGear')), charId, state))
}

/** Apply one move to a character's state; writes and pushes only when it moved. */
export function updateLoadoutGear(charId: string, move: (s: LoadoutGearState) => LoadoutGearState): LoadoutGearState {
  if (charId === '') return EMPTY_LOADOUT_GEAR
  const prev = getLoadoutGear(charId)
  const next = move(prev)
  if (next === prev) return prev
  keep(charId, next)
  sendToMain(IPC.onLoadoutGear, gearForWindow(next))
  return next
}

/**
 * Keep an inventory read's worn slots (`InventoryLoadResult.worn`) as a pending export for the character, waiting for
 * its `/who`; a no-op when that export is not newer than the newest ever kept, or wears nothing. Never throws into the
 * read. Not pushed: the read inside a character switch runs while the window still shows the OLD character, and no
 * window is shown a waiting export. The answer's own write pushes it.
 */
export function noteInventoryGear(charId: string, worn: GearSnapshot): void {
  try {
    if (charId === '' || !Number.isFinite(worn.at) || worn.slots.length === 0) return
    const s = getLoadoutGear(charId)
    const next = noteExport(s, { ...worn, whoUnread: true })
    if (next !== s) keep(charId, next)
  } catch {
    // a remembered loadout is a convenience: a failure here must never cost the inventory read
  }
}
