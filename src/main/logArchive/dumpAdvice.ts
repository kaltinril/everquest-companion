// main/logArchive/dumpAdvice.ts — WHEN WERE THE CHARACTER'S DUMPS LAST WRITTEN (step 2.5).
//
// The archive card advises a fresh `/outputfile inventory` and factions dump before an archive, so the
// archive's kept exports (exportKeep.ts) are recent. This reads the game folder's listing and the
// newest dump of each kind beside the log's last write. Moved out of actions.ts (2026-12-08) as the
// card's one read of the game folder.

import { readdirSync, statSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import type { DumpAdvice } from '../../shared/logArchive/panel'

/** Step 2.5: when were the inventory and faction dumps last written, beside the log's last write. */
export function dumpAdvice(logPath: string, logModified: number): DumpAdvice {
  const stem = basename(logPath).replace(/^eqlog_/i, '').replace(/\.txt$/i, '').toLowerCase()
  const root = dirname(dirname(logPath))
  let files: string[] = []
  try {
    files = readdirSync(root)
  } catch {
    // No folder to read: both dumps read as never written.
  }
  // The newest of this character's dumps of a kind. The factions dump carries a class token
  // (`Drywrought_oggok-WAR-Factions.txt`), so anything between the stem and the suffix is allowed,
  // as shared/outputs/kinds.ts preferredOutputFile allows it.
  const mtime = (kind: string): number | null => {
    const own = files.filter((f) => f.toLowerCase().startsWith(`${stem}-`) && f.toLowerCase().endsWith(`-${kind.toLowerCase()}.txt`))
    // A dump can be replaced between the listing and the stat; a vanished one reads as absent.
    const times = own.map((f) => statSync(join(root, f), { throwIfNoEntry: false })?.mtimeMs ?? 0)
    return times.length > 0 ? Math.max(...times) : null
  }
  const inventoryMs = mtime('Inventory')
  const factionsMs = mtime('Factions') ?? mtime('Faction')
  const stale = [inventoryMs, factionsMs].some((t) => t === null || t < logModified - 24 * 3600_000)
  return { inventoryMs, factionsMs, stale }
}
