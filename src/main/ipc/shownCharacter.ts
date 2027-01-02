// main/ipc/shownCharacter.ts - the one door for a write to the active character's own state. The page
// sends the character it shows first (preload/shownCharacter.ts); a write from a page that still
// shows another character is refused, so an edit made during a switch never lands on the new one.
// The page that sent it is told (components/EditRefusedNotice.tsx).

import { ipcMain } from 'electron'
import { IPC } from '../../shared/ipc'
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

/** What a write answers a caller that reads `ok`. */
export type WriteReply = { ok: true } | { ok: false; error: string } | { ok: false; refused: true }

/** The answer to a refused write whose caller reads `ok` (the page has been told already). */
export const REFUSED = { ok: false as const, refused: true as const }

/**
 * Handle a write; `refused` answers one that came from a page showing another character. `own` says
 * which writes the app makes by itself: the player is not told about one of those.
 */
export function handleShownWrite<R>(channel: string, write: (...args: never[]) => R, refused: () => R, own: (...args: never[]) => boolean = () => false): void {
  ipcMain.handle(channel, (e, shown: unknown, ...args: unknown[]) => {
    if (showsActive(shown)) return write(...(args as never[]))
    if (!own(...(args as never[]))) e.sender.send(IPC.onEditRefused)
    return refused()
  })
}
