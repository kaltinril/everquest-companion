// spells/spellSetsViewPicks.ts - WHAT THE SPELL SETS SCREEN REMEMBERS ACROSS TABS AND RESTARTS (fork #13).
//
// Owner, 2026-12-01: "also when i swtch tabs i'm losing my selections on the Suggested set". The app unmounts the
// view when another tab is opened (AGENTS.md: a view unmounts on every tab switch, so `useState` in one is a promise
// you cannot keep). So the picks live here, one value for the window, read from localStorage on first use and written
// on every change, the way the group is (spellSetParty.ts): what is open (a suggested kind, or a saved set by name),
// the options (Simulate upgrade; "Mote up higher spells", owner 2026-12-08; "Hide missing", owner 2026-12-27), what
// each side is compared with, which folds are open, the character file, and what the spell panel lists: its source,
// whose spells (fork #44), and its two chips. The staged edits and a changed suggestion are in memory
// (spellSetStageStore.ts, suggestedDraftStore.ts), as are the typed level and the Undead box (spellLinesPicks.ts).
//
// THE THREE TABS' PICKS STILL LOAD. Until 2026-12-31 the tab had three panes (`pane`: lines, sets, ref) and the
// workbench a `palette`. A stored `sets` opens the saved set, the other two the suggested one, and a palette the
// player had moved off its first value is the panel's source.
//
// A stored value degrades, never errors (JOS-105): anything unreadable reads as the default.
// Relative imports and no MUI: node-tested in tests/spellSetsViewPicks.test.mts.

import { useSyncExternalStore } from 'react'
import { spellMaxRankNow } from '../../../../shared/eraScope'
import type { SuggestPaneKind } from '../../../../shared/spellSetSuggest'
import { readKey, writeKey } from './spellSetParty'

export const SPELL_SETS_VIEW_KEY = 'eq.spells.setsView'

/** What the middle shows: a suggested kind, or a saved set. */
const OPEN = ['suggested', 'saved'] as const
export type OpenSide = (typeof OPEN)[number]

const KINDS = ['buff', 'permanent', 'heal', 'damage', 'pet'] as const satisfies readonly SuggestPaneKind[]

/** What the spell panel lists: every spell line, or a suggested kind. */
const SOURCES = [...KINDS, 'all'] as const
export type PanelSource = (typeof SOURCES)[number]

/** Whose spells it lists (fork #44): yours, the saved set's own classes where it has any, or every class's. */
const SCOPES = ['set', 'mine', 'all'] as const
export type PanelScope = (typeof SCOPES)[number]

export interface SpellSetsViewPicks {
  open: OpenSide
  /** the saved set open last, by name: its key is not the same after a send or a restart */
  set: string
  /** the suggested kind open last; null before the first pick (Buffs is shown) */
  kind: SuggestPaneKind | null
  /** Simulate upgrade, 0 = the ranks the log saw */
  tier: number
  /** "Mote up higher spells": offer spells above the level an upgrade makes usable now (spellMoteDown.ts) */
  moteDown: boolean
  /** "Hide missing" (owner, 2026-12-27): suggest only spells the exported spellbook shows the player has */
  hideMissing: boolean
  /** Compare a saved set: the choice's key (`<file>|<slot>`), '' for none */
  compare: string
  /** "Left out, and why" open */
  leftOut: boolean
  /** a saved set's comparison: the suggested kind it is laid against, null for the closest */
  against: SuggestPaneKind | null
  /** the comparison open */
  changes: boolean
  /** the missing spells open */
  missing: boolean
  /** "Next motes" open (stored as `advice` since it was the "To do" line, fork #57) */
  advice: boolean
  /** a buff set's totals open */
  totals: boolean
  /** the comparison's "K spells already match" line open */
  sameOpen: boolean
  /** the character file shown and saved into; null = the player's own */
  file: string | null
  /** the spell panel's "Only spells in a line" chip */
  linesOnly: boolean
  /** its "Older spells too" chip */
  older: boolean
  source: PanelSource
  scope: PanelScope
}

export const DEFAULT_SPELL_SETS_VIEW: SpellSetsViewPicks = {
  open: 'suggested',
  set: '',
  kind: null,
  tier: 0,
  moteDown: false,
  hideMissing: false,
  compare: '',
  leftOut: false,
  against: null,
  changes: false,
  missing: false,
  advice: false,
  totals: true,
  sameOpen: false,
  file: null,
  linesOnly: false,
  older: false,
  source: 'all',
  scope: 'set'
}

function oneOf<T extends string>(list: readonly T[], v: unknown): v is T {
  return typeof v === 'string' && (list as readonly string[]).includes(v)
}

/** Simulate upgrade's top rank is today's cap (`spellMaxRankNow`); a stored tier past it reads as 0. */
function isTier(v: unknown): v is number {
  return typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= spellMaxRankNow()
}

function isFile(v: unknown): v is string {
  return typeof v === 'string' && v !== ''
}

function readObject(raw: string | null): Record<string, unknown> | null {
  try {
    const o: unknown = raw === null ? null : JSON.parse(raw)
    return typeof o === 'object' && o !== null && !Array.isArray(o) ? (o as Record<string, unknown>) : null
  } catch {
    return null
  }
}

/** What was open: the field, else what the old three panes' `pane` comes to. */
function readOpen(r: Record<string, unknown>): OpenSide {
  if (oneOf(OPEN, r.open)) return r.open
  return r.pane === 'sets' ? 'saved' : 'suggested'
}

/**
 * The panel's source: the field, else the old workbench's `palette` unless it is the value that was stored with every
 * other pick ('buff'). Whoever left on the Spell Lines pane gets the lines.
 */
function readSource(r: Record<string, unknown>): PanelSource {
  if (oneOf(SOURCES, r.source)) return r.source
  return r.pane !== 'ref' && oneOf(SOURCES, r.palette) && r.palette !== 'buff' ? r.palette : DEFAULT_SPELL_SETS_VIEW.source
}

const flag = (v: unknown, d: boolean): boolean => (typeof v === 'boolean' ? v : d)

/** The stored text read back; any field that is missing or wrong is the default. */
export function parseSpellSetsView(raw: string | null): SpellSetsViewPicks {
  const r = readObject(raw)
  if (r === null) return DEFAULT_SPELL_SETS_VIEW
  const d = DEFAULT_SPELL_SETS_VIEW
  return {
    open: readOpen(r),
    set: typeof r.set === 'string' ? r.set : d.set,
    kind: oneOf(KINDS, r.kind) ? r.kind : d.kind,
    tier: isTier(r.tier) ? r.tier : d.tier,
    moteDown: flag(r.moteDown, d.moteDown),
    hideMissing: flag(r.hideMissing, d.hideMissing),
    compare: typeof r.compare === 'string' ? r.compare : d.compare,
    leftOut: flag(r.leftOut, d.leftOut),
    against: oneOf(KINDS, r.against) ? r.against : d.against,
    changes: flag(r.changes, d.changes),
    missing: flag(r.missing, d.missing),
    advice: flag(r.advice, d.advice),
    totals: flag(r.totals, d.totals),
    sameOpen: flag(r.sameOpen, d.sameOpen),
    file: isFile(r.file) ? r.file : d.file,
    linesOnly: flag(r.linesOnly, d.linesOnly),
    older: flag(r.older, d.older),
    source: readSource(r),
    scope: oneOf(SCOPES, r.scope) ? r.scope : d.scope
  }
}

let stored: SpellSetsViewPicks | null = null
const listeners = new Set<() => void>()

function picksNow(): SpellSetsViewPicks {
  stored ??= parseSpellSetsView(readKey(SPELL_SETS_VIEW_KEY))
  return stored
}

function subscribe(l: () => void): () => void {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

/** Change some picks, store them, and tell every reader in this window. */
export function setSpellSetsView(change: Partial<SpellSetsViewPicks>): void {
  const now = picksNow()
  const next = { ...now, ...change }
  if ((Object.keys(next) as (keyof SpellSetsViewPicks)[]).every((k) => Object.is(next[k], now[k]))) return
  stored = next
  writeKey(SPELL_SETS_VIEW_KEY, JSON.stringify(next))
  for (const l of listeners) l()
}

/** The picks now, outside React (tests, handlers). */
export function spellSetsViewNow(): SpellSetsViewPicks {
  return picksNow()
}

/** Forget the held value so the next read goes to storage again (tests). */
export function resetSpellSetsViewForTest(): void {
  stored = null
}

/** The screen's remembered picks: the same value wherever they are read in this window. */
export function useSpellSetsView(): SpellSetsViewPicks {
  return useSyncExternalStore(subscribe, picksNow)
}
