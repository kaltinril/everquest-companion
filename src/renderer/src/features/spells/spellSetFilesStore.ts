// spells/spellSetFilesStore.ts - THE GAME FOLDER'S SAVED SPELL SETS, ONE READ FOR THE WINDOW (fork #13).
//
// The Spell sets screen's saved half, its save and compare, and the overlay feed all read the character files
// (`spells:setFiles`, read only). Each tab read them itself until 2026-12-01; a send from one then left the other
// drawing the file as it was before. Now one reply is held for the window: a reader that mounts asks for a fresh read,
// a write asks again so every reader sees the file as sent, and the screen asks again when it turns from a suggested
// set to a saved one and when the player comes back to the app, perhaps from saving a set in the game (fork #64: with
// one screen there is no tab to open again).

import { useEffect, useSyncExternalStore } from 'react'
import type { SpellSetFiles } from '../../../../shared/spellSetsFile'

let reply: SpellSetFiles | null = null
let reading = false
let again = false
const listeners = new Set<() => void>()

function subscribe(l: () => void): () => void {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

function read(): void {
  reading = true
  window.eq
    .spellSetFiles()
    .then((r) => {
      reply = r
      for (const l of listeners) l()
    })
    .catch(() => undefined)
    .finally(() => {
      reading = false
      if (again) {
        again = false
        read()
      }
    })
}

/** Read the files again (after a write): a read under way is followed by one more. */
export function reloadSpellSetFiles(): void {
  if (reading) again = true
  else read()
}

/** A fresh read unless one is under way (several readers mount at once). */
function refreshSpellSetFiles(): void {
  if (!reading) read()
}

/** The character files' saved sets: the last reply (null before the first), read again on mount. */
export function useSpellSetFileList(): SpellSetFiles | null {
  useEffect(() => {
    refreshSpellSetFiles()
  }, [])
  return useSyncExternalStore(subscribe, () => reply)
}

/** Read again when `turn` changes and when the window gets the focus. */
export function useFilesReadAgain(turn: string): void {
  useEffect(() => {
    refreshSpellSetFiles()
  }, [turn])
  useEffect(() => {
    window.addEventListener('focus', refreshSpellSetFiles)
    return () => window.removeEventListener('focus', refreshSpellSetFiles)
  }, [])
}
