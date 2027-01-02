// keepAside.ts - the two questions a small store asks after a failed read, before it may save again.
// A file that is not there is a normal empty start. One that is there but did not read (another
// program holds it) is left alone: the store saves nothing until a read works. One that read but
// does not parse is moved to the first free `.corrupt.json` slot (tornJson.ts), never saved over.
// Electron-free and silent: the caller logs (errorLog.ts imports Electron; dropObs/state.ts may not).

import { existsSync, renameSync } from 'node:fs'
import { quarantineSlots } from './tornJson'

export const isMissingFile = (err: unknown): boolean => (err as NodeJS.ErrnoException | null)?.code === 'ENOENT'

/** Move a file that does not parse out of the way, keeping it. True when its name is free to save to. */
export function keepAside(path: string): boolean {
  const slots = quarantineSlots(path)
  const to = slots.find((slot) => !existsSync(slot)) ?? slots[slots.length - 1]
  try {
    renameSync(path, to)
    return true
  } catch {
    return false
  }
}
