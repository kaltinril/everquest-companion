// spellPanel.ts - THE SPELLS A SET IS PICKED FROM: THE RIGHT SIDE OF THE SPELL SETS SCREEN (fork #64, fork #44).
//
// One list for what were two: the Spell Lines pane (the newest spell of each line, by job, with the next one and
// when) and the workbench's palette (a suggested set, or every spell by name). The rows come from
// `spellLineReference`, from a suggested set, from the player's spell file, or, for "All classes", from the whole
// catalog by name; this lays them out and ranks nothing.
//
// WHOSE SPELLS (fork #44, typical-usual-chaos): your classes, the classes kept with the saved set
// (spellSetClasses.ts), or every class with its levels shown. The last one is long, so it asks for a search first.
//
// Pure: no React, no Electron. Tests: tests/spellPanel.test.mts.

import type { UnlockSpell } from './levelUnlocks'
import type { SpellIdRow } from './macros/spellIds'
import { foldName, spellUpgrade } from './spellKey'
import type { LineRef, LineRefNext, LineRefPick, LineRole } from './spellLineRef'
import { castersText } from './spellSetRows'
import type { SuggestedGem } from './spellSetSuggest'

/** One spell in the panel. */
export interface PanelRow {
  name: string
  iconId?: number
  gainedAt?: number
  loweredAt?: number
  /** "CLR / SHM", or "CLR 39, SHM 44" when every class is listed */
  casters?: string
  /** its line, or that it has none; absent where the source does not say */
  line?: string
  next?: LineRefNext
}

export interface PanelGroup {
  key: string
  label: string
  rows: PanelRow[]
}

export interface PanelList {
  groups: PanelGroup[]
  /** the spells listed */
  count: number
  /** found past the ones listed */
  more: number
}

/** A search asks the spell file, and the whole catalog, from two letters on. */
export const PANEL_SEARCH_MIN = 2
/** The most rows a search of every class lists. */
export const PANEL_ALL_MAX = 80

/** Whether the name holds every word of the text, quote marks and case folded. */
function holds(name: string, text: string): boolean {
  const folded = foldName(name)
  return foldName(text)
    .split(/\s+/)
    .every((w) => folded.includes(w))
}

const listOf = (groups: PanelGroup[], more = 0): PanelList => {
  const full = groups.filter((g) => g.rows.length > 0)
  return { groups: full, count: full.reduce((n, g) => n + g.rows.length, 0), more }
}

/** Every spell listed, by name. */
export function panelNames(list: PanelList): string[] {
  return list.groups.flatMap((g) => g.rows.map((r) => r.name))
}

function lineRow(p: LineRefPick, casters: number): PanelRow {
  return {
    name: p.name,
    ...(p.iconId === undefined ? {} : { iconId: p.iconId }),
    gainedAt: p.gainedAt,
    ...(p.loweredAt === undefined ? {} : { loweredAt: p.loweredAt }),
    ...(casters > 1 ? { casters: p.classes.join(' / ') } : {}),
    line: p.line ?? 'not part of a line',
    ...(p.next === undefined ? {} : { next: p.next })
  }
}

const fileRow = (r: SpellIdRow, iconOf: (name: string) => number | undefined): PanelRow => {
  const iconId = iconOf(r.name)
  return { name: r.name, ...(iconId === undefined ? {} : { iconId }), casters: r.classes }
}

/** One spell, whatever its upgrade: Yaulp and Yaulp III are two spells, Strength and Strength V are one. */
export const panelKey = (name: string): string => spellUpgrade(name).key

/** The spell file's hits that are not listed yet. */
function unlisted(groups: readonly PanelGroup[], file: readonly SpellIdRow[]): SpellIdRow[] {
  const seen = new Set(groups.flatMap((g) => g.rows.map((r) => panelKey(r.name))))
  return file.filter((r) => {
    const key = panelKey(r.name)
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

/**
 * The lines by job, narrowed by the search; the job of the gem being filled comes first. With a search, the spell
 * file's other hits follow: an older spell, or one above the level.
 */
export function linesPanel(ref: LineRef, text: string, more: { lead: LineRole | null; file: readonly SpellIdRow[]; iconOf: (name: string) => number | undefined }): PanelList {
  const groups = ref.groups.map((g): PanelGroup => ({ key: g.role, label: g.label, rows: g.picks.filter((p) => holds(p.name, text)).map((p) => lineRow(p, ref.casters)) }))
  const ordered = [...groups.filter((g) => g.key === more.lead), ...groups.filter((g) => g.key !== more.lead)]
  const rest = unlisted(groups, more.file).map((r) => fileRow(r, more.iconOf))
  return listOf([...ordered, { key: 'file', label: 'Also in your spell file', rows: rest }])
}

/** A suggested set's spells, in its order. */
export function suggestedPanel(label: string, gems: readonly SuggestedGem[], text: string): PanelList {
  const rows = gems
    .filter((g) => holds(g.name, text))
    .map((g): PanelRow => ({ name: g.name, ...(g.iconId === undefined ? {} : { iconId: g.iconId }), gainedAt: g.level, ...(g.loweredAt === undefined ? {} : { loweredAt: g.loweredAt }), ...(g.line === undefined ? {} : { line: g.line }) }))
  return listOf([{ key: 'suggested', label: `Suggested ${label}`, rows }])
}

/** Every class's spells whose name holds the text, each with who casts it and when; none before a search. */
export function everyClassPanel(spells: readonly UnlockSpell[], text: string, file: readonly SpellIdRow[], iconOf: (name: string) => number | undefined): PanelList {
  if (text.trim().length < PANEL_SEARCH_MIN) return listOf([])
  const starts = (name: string): number => Number(!foldName(name).startsWith(foldName(text)))
  const hits = spells
    .filter((s) => s.outOfEra !== true && s.at.length > 0 && holds(s.name, text))
    .sort((a, b) => starts(a.name) - starts(b.name) || a.name.localeCompare(b.name))
  const rows = hits.slice(0, PANEL_ALL_MAX).map((s): PanelRow => ({ name: s.name, ...(s.iconId === undefined ? {} : { iconId: s.iconId }), casters: castersText(s.at), ...(s.line === undefined ? {} : { line: s.line }) }))
  const group = { key: 'all', label: 'All classes', rows }
  // Past the limit the file's rows are likely the ones cut off, so they are not added.
  const rest = hits.length > PANEL_ALL_MAX ? [] : unlisted([group], file).map((r) => fileRow(r, iconOf))
  return listOf([group, { key: 'file', label: 'Also in your spell file', rows: rest }], hits.length - rows.length)
}
