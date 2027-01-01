// spells/useWorkbenchFile.ts - WHICH CHARACTER FILE'S SAVED SETS ARE SHOWN (fork #13).
//
// The file picked in the left list (remembered, spellSetsViewPicks.ts), else the player's own
// character's, else the first with sets. A suggested set is saved into the same file, so it is in
// the left list and on the same unsent bar.

import type { CharacterSnap } from '@shared/characterTypes'
import type { SpellSetFile, SpellSetFiles } from '@shared/spellSetsFile'
import { useModule } from '../../lib/useModule'
import { useSpellSetFileList } from './spellSetFilesStore'
import { useSpellSetsView } from './spellSetsViewPicks'
import { primaryName } from '../../../../shared/characterAliases'
import { useAliasAware } from '../../lib/activeAliases'

/** The player's own character first, until another file is picked; a picked file no longer there falls back. */
export function shownFile(files: readonly SpellSetFile[], picked: string | null, me: string | undefined, server?: string): SpellSetFile | undefined {
  const mine = (f: SpellSetFile): boolean => f.character.toLowerCase() === me && (server === undefined || f.server.toLowerCase() === server)
  return files.find((f) => f.file === picked) ?? files.find(mine) ?? files.at(0)
}

export interface WorkbenchFile {
  reply: SpellSetFiles | null
  files: readonly SpellSetFile[]
  file: SpellSetFile | undefined
}

export function useWorkbenchFile(): WorkbenchFile {
  const reply = useSpellSetFileList()
  const picked = useSpellSetsView().file
  // The game keeps an alias's character file under the ORIGINAL name (Rulers of Kunark): the primary's.
  const who = useAliasAware(useModule<CharacterSnap>('character')?.character)
  const files = reply?.files ?? []
  return { reply, files, file: shownFile(files, picked, who === null ? undefined : primaryName(who).toLowerCase(), who?.server.toLowerCase()) }
}
