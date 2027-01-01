// preload/shownCharacter.ts - the character this page shows, sent first with every write to a
// character's own state. Main switches character before the page hears of it, so an edit made in
// between would land on the new one; main refuses it instead (main/ipc/shownCharacter.ts). The page
// drops its copies on the same `onCharacter` push this listens to, so the two always agree.

import { ipcRenderer } from 'electron'
import { signal } from './subscribe'
import { IPC } from '../shared/ipc'
import type { CharacterRef } from '../shared/types'

/** Undefined until main has said. */
let shown: Pick<CharacterRef, 'name' | 'server'> | null | undefined

const show = (c: CharacterRef | null): void => {
  shown = c === null ? null : { name: c.name, server: c.server }
}

ipcRenderer.on(IPC.onCharacter, (_e, c: CharacterRef | null) => show(c))
// A page opened after the push: ask. A push that lands first wins.
void (ipcRenderer.invoke(IPC.getCharacter) as Promise<CharacterRef | null>).then(
  (c) => {
    if (shown === undefined) show(c)
  },
  () => undefined
)

/** `ipcRenderer.invoke` for a write that belongs to the character on screen. */
export function invokeForShown<T>(channel: string, ...args: unknown[]): Promise<T> {
  return ipcRenderer.invoke(channel, shown, ...args) as Promise<T>
}

export const shownCharacterBridge = {
  /** A change the player made was not saved: main had already switched to another character. */
  onEditRefused: signal(IPC.onEditRefused)
}
