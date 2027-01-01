// main/ipc/shownCharacter.ts - the one door for a write to the active character's own state. The page
// sends the character it shows first (preload/shownCharacter.ts); a write from a page that still
// shows another character is refused, so an edit made during a switch never lands on the new one.

import { ipcMain } from 'electron'
import { characterId } from '../log/config'
import { activeCharId, getActiveCharacter } from '../session'

/** Is `shown` the active character? Another name of it counts; a page not told yet (undefined) has no other to show. */
function showsActive(shown: unknown): boolean {
  if (shown === undefined) return true
  const active = getActiveCharacter()
  if (shown === null || active === null) return shown === active
  const { name, server } = shown as { name?: unknown; server?: unknown }
  if (typeof name !== 'string' || typeof server !== 'string') return false
  return (name === active.name && server === active.server) || characterId({ name, server }) === activeCharId()
}

/** Handle a write; `refused` answers one that came from a page showing another character. */
export function handleShownWrite<R>(channel: string, write: (...args: never[]) => R, refused: () => R): void {
  ipcMain.handle(channel, (_e, shown: unknown, ...args: unknown[]) => (showsActive(shown) ? write(...(args as never[])) : refused()))
}
