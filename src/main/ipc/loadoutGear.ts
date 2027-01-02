// IPC: what each class loadout has equipped (fork #43; shared/loadoutGear.ts, main/loadoutGear.ts). Read the active
// character's memory; file a pending export (the player's click, never a guess); add, rename or forget a loadout; set
// the character's stale days;
// dismiss a pending export. Every payload is the renderer's, so it is checked here; a refused one changes nothing
// and answers the state as it is, as does one from a page still showing another character (shownCharacter.ts).
// Nothing here touches the game's files.

import { ipcMain } from 'electron'
import { IPC } from '../../shared/ipc'
import { addLoadout, fileExport, forgetGear, gearForWindow, renameLoadout, setStaleDays, type FileTarget, type LoadoutGearState } from '../../shared/loadoutGear'
import { getLoadoutGear, updateLoadoutGear } from '../loadoutGear'
import { activeCharId } from '../session'
import { handleShownWrite } from './shownCharacter'

/** `{ id }` or `{ name }` from the renderer, or null. */
function target(raw: unknown): FileTarget | null {
  if (raw === null || typeof raw !== 'object') return null
  const { id, name } = raw as { id?: unknown; name?: unknown }
  if (typeof id === 'string' && id !== '') return { id }
  return typeof name === 'string' ? { name } : null
}

const current = (): LoadoutGearState => gearForWindow(getLoadoutGear(activeCharId()))

/** One of the player's moves on the active character's loadouts, and the state after it as the window draws it. */
const move = (by: (s: LoadoutGearState) => LoadoutGearState): LoadoutGearState => gearForWindow(updateLoadoutGear(activeCharId(), by))

export function registerLoadoutGearIpc(): void {
  ipcMain.handle(IPC.loadoutGearGet, () => current())
  handleShownWrite(IPC.loadoutGearFile, (payload: unknown) => {
    const { at, to } = (payload ?? {}) as { at?: unknown; to?: unknown }
    const where = target(to)
    if (typeof at !== 'number' || where === null) return current()
    return move((s) => fileExport(s, at, where))
  }, current)
  handleShownWrite(IPC.loadoutGearEdit, (payload: unknown) => {
    const { add, rename, name, staleDays } = (payload ?? {}) as { add?: unknown; rename?: unknown; name?: unknown; staleDays?: unknown }
    if (staleDays !== undefined) return move((s) => setStaleDays(s, staleDays))
    if (add === true) return move((s) => addLoadout(s, name, Date.now()))
    if (typeof rename === 'string') return move((s) => renameLoadout(s, rename, name))
    return current()
  }, current)
  handleShownWrite(IPC.loadoutGearForget, (payload: unknown) => {
    const { loadout, pending } = (payload ?? {}) as { loadout?: unknown; pending?: unknown }
    const what = { ...(typeof loadout === 'string' ? { loadout } : {}), ...(typeof pending === 'number' ? { pending } : {}) }
    return move((s) => forgetGear(s, what))
  }, current)
}
