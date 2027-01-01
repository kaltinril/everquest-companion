// procBuffs.ts - WHAT A WEAPON PROC BUFF'S PROC DOES, and which of a Rogue's poisons share a slot.
//
// A proc buff's page says at most the proc's name ("Add Melee Proc: Spirit of Lightning Strike"), and often not even that
// (Scream of Death: "Add Melee Proc:"), so the suggested set called every one of them "Weapon proc". LeBigNasty (fork #64)
// looked at a set that held two lifetap procs and saw none.
//
// Read 2027-01-01 off the client's spells_us.txt: effect 85 of each buff names the proc's spell, and that spell's own slots
// say what it does. Target type 13 and effect 457 (damage returned as health) are a lifetap. Poisons are not listed here:
// poisons.ts already says what each of their Strikes does.
//
// A POISON TAKES NO SPELL GEM (fork #64, LeBigNasty, 2027-01-01: "They are abilities, not spells. They have hotkeys and do go
// on spell effects, but not spell gems."). `noGemReason` is that rule, and the words for it; every place that fills a gem
// asks it.
//
// Pure. Tests: tests/procBuffs.test.mts.

import { POISONS, POISON_PROCS, type PoisonEffect } from './poisons'
import { spellCanonKey } from './spellKey'

const PROC_DOES: Readonly<Record<string, string>> = {
  'Boon of the Garou': 'lifetap',
  'Scream of Death': 'lifetap',
  'Shroud of Death': 'lifetap',
  'Shroud of Undeath': 'lifetap',
  'Vampiric Embrace': 'lifetap',
  'Divine Might': 'damage',
  'Instrument of Nife': 'undead damage',
  'Spirit of the Puma': 'damage',
  'Spirit of Inferno': 'damage',
  'Spirit of Lightning': 'damage',
  'Spirit of the Blizzard': 'damage',
  'Spirit of the Scorpion': 'damage',
  'Spirit of Vermin': 'damage',
  'Call of Fire': 'damage, stun',
  'Call of Sky': 'damage, stun',
  "Katta's Song of Sword Dancing": 'DEX debuff'
}

const POISON_DOES: Readonly<Record<PoisonEffect, string>> = {
  slow: 'attack slow',
  spellSlow: 'cast slow',
  manaDrain: 'mana drain',
  dispel: 'dispel',
  stun: 'stun',
  interrupt: 'interrupt',
  root: 'root',
  snare: 'snare',
  // Both blood venoms return what they drain as health (effect 457, and "Return 100% of damage as HP" on the page).
  dot: 'lifetap over time',
  damage: 'damage'
}

const POISON_BY_KEY = new Map(POISONS.map((p) => [spellCanonKey(p.name), p] as const))
const poisonOf = (name: string): (typeof POISONS)[number] | undefined => POISON_BY_KEY.get(spellCanonKey(name))

/** Is this one of a Rogue's poisons? */
export const isPoison = (name: string): boolean => poisonOf(name) !== undefined

/** Why this can never sit in a spell gem, in a few words; undefined for a spell. */
export const noGemReason = (name: string): string | undefined => (isPoison(name) ? 'a poison goes on your weapon, not in a gem' : undefined)

/** What the buff's weapon proc does, in a word or two, or undefined when it is not known. */
export function procDoes(name: string): string | undefined {
  const strikes = poisonOf(name)?.strikes
  if (strikes === undefined) return PROC_DOES[name]
  return strikes.flatMap((s) => POISON_PROCS.filter((p) => p.strikes.includes(s)).map((p) => POISON_DOES[p.effect])).join(', ')
}

/**
 * The slot a poison takes, or undefined for anything else. One utility poison is on at a time; the combat venoms stack
 * except within a line (poisons.ts). The spell lines say neither: they file the utility poisons in two lines.
 */
export function poisonSlot(name: string): string | undefined {
  const p = poisonOf(name)
  return p && `poison ${p.group === 'utility' ? 'utility' : (p.line ?? p.name)}`
}
