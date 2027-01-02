// resist/liveLedger.ts — the app's copy of the resist ledger, kept level with the engine's.
//
// The engine folds the log and is the one writer of `resist-ledger.json`. This app reads that file
// once per launch (store.ts) and then takes what the engine has filed since, a page of rows at a
// time (`resist.changes`, engined/src/resist_changes.rs). Without the second half a card knew only
// what the last launch knew.
//
// WHY NOTHING COUNTS TWICE. Every row arrives as its whole value and replaces the row under its key,
// and a bucket the engine has read again from the log arrives whole and replaces the bucket. Nothing
// here adds.
//
// WHY NO OTHER CHARACTER LOSES ANYTHING. A page names the one bucket it is about, the character being
// played. Every other bucket stays as the file, or that character's own last page, left it.
//
// Pure: no Electron, no engine, no clock. `live.ts` does the asking.

import { fullDamageRefs, type DamageRef } from '../../shared/resistDamage'
import { unobservableSpells } from '../../shared/resistModel'
import type { ResistRow } from '../../shared/resistTypes'
import { refoldRowKeys, rowKey, type ResistBucket, type ResistLedgerStore } from './ledger'

/** One page of `resist.changes`. */
export interface ResistPage {
  readonly source: string
  readonly cursor: string
  readonly reset: boolean
  readonly more: boolean
  readonly rows: readonly ResistRow[]
}

/** A row off the wire that this build can file. The rest of a row is optional or counted as zero. */
export function isResistRow(row: unknown): row is ResistRow {
  const r = row as Partial<ResistRow> | null
  return (
    typeof r?.mobKey === 'string' &&
    typeof r.spellKey === 'string' &&
    typeof r.debuffs === 'string' &&
    typeof r.resist === 'number' &&
    typeof r.land === 'number' &&
    typeof r.dmg === 'object' &&
    r.dmg !== null
  )
}

/** Do two rows say the same about the creature? Their times may differ; no number reads those. */
function sameCounts(a: ResistRow | undefined, b: ResistRow): boolean {
  if (a?.resist !== b.resist || a.land !== b.land || a.immune !== b.immune || a.variable !== b.variable) return false
  const values = Object.entries(b.dmg)
  return Object.keys(a.dmg).length === values.length && values.every(([value, count]) => a.dmg[value] === count)
}

export class LiveResistLedger {
  /** What to send as `since`; undefined asks for the whole bucket. */
  cursor: string | undefined
  /** A whole bucket on its way in, not shown until its last page is here. */
  private arriving: ResistRow[] | null = null
  /** Sources taken whole from the engine in this run. */
  private readonly taken = new Set<string>()
  /** Pages for this source are let go: see `keepHeld`. */
  private passedOver: string | null = null

  /**
   * The two verdicts that need every row of the ledger, kept between draws. Both are decided spell
   * by spell, so only the spells whose rows moved are worked out again (a full pass is about 200 ms
   * on 75,000 rows). `stale` is null when nothing has been worked out yet.
   */
  private unseen: ReadonlySet<string> = new Set()
  private refs: ReadonlyMap<string, DamageRef> = new Map()
  private stale: Set<string> | null = null

  /**
   * `keepHeld(source)`: the log behind this bucket was moved to the archive during this run. Its old
   * lines are filed under a key of their own only at the next launch (logArchive/engineBuckets.ts),
   * so when the engine reads the short new log, its bucket is missing them. The bucket held here has
   * them, and stays as it is until that launch: nothing is lost, and nothing new is added.
   */
  constructor(
    readonly store: ResistLedgerStore,
    private readonly keepHeld: (source: string) => boolean = () => false
  ) {}

  /** Take one page. The creatures whose numbers moved. */
  take(page: ResistPage): Set<string> {
    const moved = new Set<string>()
    this.cursor = page.cursor
    if (page.reset) {
      this.arriving = []
      this.passedOver = this.taken.has(page.source) && this.keepHeld(page.source) ? page.source : null
    }
    if (this.passedOver === page.source) return moved
    const rows = page.rows.map((r) => refoldRowKeys(r))
    if (this.arriving === null) {
      const bucket = this.store.bucket(page.source)
      for (const row of rows) {
        if (!sameCounts(bucket.held(rowKey(row)), row)) this.note(row, moved)
        bucket.take(row)
      }
      return moved
    }
    for (const row of rows) this.arriving.push(row)
    if (page.more) return moved
    this.replace(page.source, this.arriving, moved)
    this.arriving = null
    return moved
  }

  private replace(source: string, rows: readonly ResistRow[], moved: Set<string>): void {
    const before = this.store.bucket(source)
    const after: ResistBucket = this.store.beginSource(source)
    for (const row of rows) {
      if (!sameCounts(before.held(rowKey(row)), row)) this.note(row, moved)
      after.take(row)
    }
    for (const row of before.values()) if (after.held(rowKey(row)) === undefined) this.note(row, moved)
    this.taken.add(source)
  }

  private note(row: ResistRow, moved: Set<string>): void {
    moved.add(row.mobKey)
    this.stale?.add(row.spellKey)
  }

  /** Spells whose landings are not observable, over the whole ledger (`ProfileDeps.unobservable`). */
  unobservable(): ReadonlySet<string> {
    this.refresh()
    return this.unseen
  }

  /** The full-damage reference per (spell, caster level), likewise (`ProfileDeps.damageModes`). */
  damageRefs(): ReadonlyMap<string, DamageRef> {
    this.refresh()
    return this.refs
  }

  private refresh(): void {
    const stale = this.stale
    if (stale !== null && stale.size === 0) return
    this.stale = new Set()
    const all = this.store.allRows()
    if (stale === null) {
      this.unseen = unobservableSpells(all)
      this.refs = fullDamageRefs(all)
      return
    }
    const rows = all.filter((r) => stale.has(r.spellKey))
    this.unseen = new Set([...this.unseen].filter((spell) => !stale.has(spell)).concat([...unobservableSpells(rows)]))
    const refs = new Map(this.refs)
    // A key is `<spell>|<caster level>` (resistDamage.ts damageRefKey).
    for (const key of this.refs.keys()) if (stale.has(key.slice(0, key.lastIndexOf('|')))) refs.delete(key)
    for (const [key, ref] of fullDamageRefs(rows)) refs.set(key, ref)
    this.refs = refs
  }
}

/** The moved keys with every other spelling of the same creature, so a card titled with any of them
 *  hears about it. `keysOf` is `mobAliases.ts resolveMobIdentity(key).keys`. */
export function withSpellings(moved: ReadonlySet<string>, keysOf: (key: string) => readonly string[]): string[] {
  const out = new Set<string>()
  for (const key of moved) {
    out.add(key)
    for (const other of keysOf(key)) out.add(other)
  }
  return [...out]
}
