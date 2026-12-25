// pets/usePetSockets.ts: what sits in the pet's item sockets, kept per character
// (`eq.pets.sockets.<server>.<name>`): a bag readout replaces the record, a note by hand replaces
// one socket. The derivations are shared/pets/petSockets.ts.

import { useCallback, useEffect, useMemo, useState } from 'react'
import type { CharacterSnap } from '@shared/types'
import type { PetGearRead } from '@shared/characterTypes'
import type { CarryRow } from '@shared/carryAll'
import { autoReadoutDue, forgetSocket, keepExport, noteSocket, petSocketsKey, readoutFrom, recordOfReadout, sanitizePetSockets, type BagReadout, type ExportRead, type PetSocketRecord, type SocketRef } from '@shared/pets/petSockets'
import { activeGroupKnown, aliasKeys } from '@shared/characterAliases'
import { useActiveCharacter, useAliasAware } from '../../lib/activeAliases'
import { useRawPref } from '../combat/useCombatPrefs'

export interface PetSocketsApi {
  record: PetSocketRecord | null
  /** keep a bag readout (`at`: the export's time), in place of the whole record; `auto`: read without a click */
  keepReadout: (r: BagReadout, at: number, auto?: boolean) => void
  /** note one socket by hand (`exaltation` null: empty) */
  note: (ref: SocketRef, exaltation: string | null) => void
  /** forget one socket: it reads unknown again */
  forget: (ref: SocketRef) => void
}

const NO_SOCKETS_KEY = 'eq.pets.sockets.none'

function parse(raw: string | null): PetSocketRecord | null {
  if (raw === null) return null
  try {
    return sanitizePetSockets(JSON.parse(raw) as unknown)
  } catch {
    return null
  }
}

/**
 * Kept under the alias group's primary (`petSocketsKey`); a record an alias kept under its own name still reads,
 * and the next save files it under the primary. The bag readout done by itself (`auto`) waits for main to name
 * the group, so a first render never files it under the alias's own name.
 */
export function usePetSockets(who: CharacterSnap | null): PetSocketsApi {
  const c = useAliasAware(who?.character ?? null)
  const keys = c === null ? null : aliasKeys(c, (n) => petSocketsKey(c.server, n))
  const [raw, setRaw] = useRawPref(keys?.key ?? NO_SOCKETS_KEY)
  const [aliasRaw] = useRawPref(keys?.fallback ?? NO_SOCKETS_KEY)
  const active = useActiveCharacter()
  const known = c !== null && activeGroupKnown(c, active)
  const record = useMemo(() => parse(raw ?? aliasRaw), [raw, aliasRaw])
  const save = useCallback((r: PetSocketRecord | null) => setRaw(r === null ? null : JSON.stringify(r)), [setRaw])
  const keepReadout = useCallback(
    (r: BagReadout, at: number, auto = false) => {
      if (!auto || known) save(recordOfReadout(r, at, auto))
    },
    [save, known]
  )
  const note = useCallback((ref: SocketRef, exaltation: string | null) => save(noteSocket(record, ref, exaltation, Date.now())), [save, record])
  const forget = useCallback((ref: SocketRef) => save(forgetSocket(record, ref)), [save, record])
  return useMemo(() => ({ record, keepReadout, note, forget }), [record, keepReadout, note, forget])
}

const NO_EXPORTS: readonly ExportRead[] = []

/**
 * The exports of one file seen while the Pet Den is open, the newest first (petSockets `keepExport`). Another
 * character writes another file, so its exports never mix in.
 */
export function useSeenExports(path: string | null, rows: readonly CarryRow[], exportAt: number | null): readonly ExportRead[] {
  const [kept, setKept] = useState<{ path: string | null; seen: readonly ExportRead[] }>({ path: null, seen: NO_EXPORTS })
  if (path === null || exportAt === null) return NO_EXPORTS
  const seen = keepExport(kept.path === path ? kept.seen : NO_EXPORTS, { at: exportAt, rows })
  if (kept.path !== path || seen !== kept.seen) setKept({ path, seen })
  return seen
}

/**
 * The bag readout done by itself (owner, 2026-12-06): when an export seen here is the guided trick
 * beyond doubt (petSockets `autoReadoutDue`), it is kept without a click on "Read the bag". The rows
 * are the exports' own, the pet's copies still in them.
 */
export function useAutoReadout(api: PetSocketsApi, check: PetGearRead | null, seen: readonly ExportRead[]): void {
  const got = useMemo(() => readoutFrom(check, seen), [check, seen])
  const { record, keepReadout } = api
  useEffect(() => {
    if (got !== null && autoReadoutDue(record, got.r, got.at)) keepReadout(got.r, got.at, true)
  }, [got, record, keepReadout])
}
