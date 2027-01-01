// FIGHT TIPS (W5, docs/community/plans/BASICALLY_DONE/2026-12-22-competitor-features.md): your own swings and
// casts in one segment, and a few short tips, each with its number.
//
// ONE SHORT LINE A TIP (owner, 2026-12-22: "it's very wordy"): `text` is the number and your usual,
// "Hit 52% · usual 61%", with a few words of what to do where one fits; `detail` is the reason and
// what helps, drawn in the app's Tooltip on the line. Every number the longer wording quoted is still
// in one of the two.
//
// No JSX, no MUI, and a relative type-only borrow of the shared model, like defenseRows.ts, so node
// tests can exercise it.
//
// EVERY COUNT COMES OFF THE ENGINE'S `OwnTally` (owntally.rs). Nothing here walks a list: the rates
// are one division each over a record the engine already summed, and "your usual" is the engine's
// sum over your other recent fights.
//
// NO THRESHOLD IS A GAME FACT. A tip says "high" or "low" only against YOUR usual, and only when
// both this fight and your usual hold enough to say so (the MIN_ constants below). With nothing to
// compare with, the panel states the numbers and says why it has no tip. The one tip that needs no
// comparison is a plain count of casts the log says were interrupted.

import type { OwnTally, OwnUsual } from '../../../../shared/combat'
import { pctText } from './copyTable'

/** red (a fix), gold (a tip), green (good): the theme's error, warning and success colours. */
export type TipTone = 'fix' | 'tip' | 'good'

export interface FightTip {
  key: string
  tone: TipTone
  /** the line: the number, your usual, and at most a few words of what to do */
  text: string
  /** the hover: why, and what helps */
  detail: string
}

/** One swing outcome's row: hits first, then the mob's avoidance by kind. */
export interface SwingRow {
  key: 'hit' | 'miss' | 'dodge' | 'parry' | 'riposte' | 'block'
  label: string
  count: number
  /** share of your swings, as a percentage. */
  pct: number
  hint: string
}

export interface FightReport {
  /** null when you did not swing. */
  melee: {
    swings: number
    hitPct: number
    critPct: number
    rows: SwingRow[]
    /** your own attacking time over the segment's length, capped at 100; null with no length. */
    uptimePct: number | null
  } | null
  /** null when you did not cast. */
  spells: {
    casts: number
    fizzles: number
    interrupts: number
    resists: number
    /** resists over landed spell hits + resists, as the meter counts it; null with neither. */
    resistPct: number | null
  } | null
  tips: FightTip[]
  /** how many of your other fights "your usual" is; 0 with none. */
  usualFights: number
}

/** Below these, one fight or your usual is too small to call anything high or low. */
export const MIN_SWINGS = 20
export const MIN_USUAL_SWINGS = 100
export const MIN_CASTS = 5
export const MIN_USUAL_CASTS = 20
/** How far from your usual, in percentage points, a rate has to be before a tip says so. */
export const MARGIN = 5
/** A hit rate this far below your usual is a red fix rather than a gold tip. */
export const FIX_MARGIN = 10

const pct = (n: number, of: number): number => (of > 0 ? (n / of) * 100 : 0)

const ROWS: { key: SwingRow['key']; label: string; hint: string }[] = [
  { key: 'hit', label: 'Hit', hint: 'Swings that landed (melee and Slay Undead lines).' },
  { key: 'miss', label: 'Missed', hint: 'Plain misses ("but miss!"): what Accuracy works against.' },
  { key: 'dodge', label: 'Dodged', hint: 'The mob dodged ("but <mob> dodges!").' },
  { key: 'parry', label: 'Parried', hint: 'The mob parried ("but <mob> parries!").' },
  { key: 'riposte', label: 'Riposted', hint: 'The mob riposted, and swung back at you.' },
  { key: 'block', label: 'Blocked', hint: 'The mob blocked ("but <mob> blocks!").' }
]

function count(t: OwnTally, key: SwingRow['key']): number {
  return key === 'hit' ? t.hits : t[key]
}

/** Parried, riposted or blocked: the three a mob does to swings from in front of it. */
const front = (t: OwnTally): number => t.parry + t.riposte + t.block

const fizzlePct = (t: OwnTally): number => pct(t.fizzles, t.casts)
const resistPctOf = (t: OwnTally): number => pct(t.resists, t.spellHits + t.resists)

/** The melee tips: hit rate against your usual, and front-side avoidance when you were not tanking. */
function meleeTips(t: OwnTally, u: OwnTally, tanking: boolean): FightTip[] {
  if (t.swings < MIN_SWINGS || u.swings < MIN_USUAL_SWINGS) return []
  const tips: FightTip[] = []
  const hit = pct(t.hits, t.swings)
  const usualHit = pct(u.hits, u.swings)
  if (hit <= usualHit - MARGIN) {
    tips.push({
      key: 'hit-low',
      tone: hit <= usualHit - FIX_MARGIN ? 'fix' : 'tip',
      text: `Hit ${pctText(hit)} · usual ${pctText(usualHit)}`,
      detail: `Plain misses were ${pctText(pct(t.miss, t.swings))} of swings. Higher-level mobs are harder to hit; weapon Accuracy (2.5% a tier, per the wiki) helps.`
    })
  } else if (hit >= usualHit + MARGIN) {
    tips.push({ key: 'hit-high', tone: 'good', text: `Hit ${pctText(hit)} · usual ${pctText(usualHit)}`, detail: 'Your hit rate is above your usual.' })
  }
  const f = pct(front(t), t.swings)
  const usualF = pct(front(u), u.swings)
  if (!tanking && front(t) >= 3 && f >= usualF + MARGIN) {
    tips.push({
      key: 'front',
      tone: 'tip',
      text: `Blocked/parried ${pctText(f)} · usual ${pctText(usualF)} → attack from behind`,
      detail: `Mobs parry, riposte and block swings from the front: ${pctText(f)} of yours. Attack from behind unless you tank.`
    })
  }
  return tips
}

/** The spell tips: fizzles and resists against your usual, and interrupts as a plain count. */
function spellTips(t: OwnTally, u: OwnTally | null): FightTip[] {
  const tips: FightTip[] = []
  if (u && t.casts >= MIN_CASTS && u.casts >= MIN_USUAL_CASTS && t.fizzles >= 2 && fizzlePct(t) >= fizzlePct(u) + MARGIN) {
    tips.push({
      key: 'fizzle',
      tone: 'tip',
      text: `Fizzled ${t.fizzles} of ${t.casts} (${pctText(fizzlePct(t))}) · usual ${pctText(fizzlePct(u))}`,
      detail: 'Spells near your level fizzle more until their casting skill catches up.'
    })
  }
  const landed = t.spellHits + t.resists
  if (u && landed >= MIN_CASTS && u.spellHits + u.resists >= MIN_USUAL_CASTS && t.resists >= 2 && resistPctOf(t) >= resistPctOf(u) + 2 * MARGIN) {
    tips.push({
      key: 'resist',
      tone: 'tip',
      text: `Resisted ${t.resists} (${pctText(resistPctOf(t))}) · usual ${pctText(resistPctOf(u))}`,
      detail: 'This mob resists more than most: a debuff that lowers its resist, or a spell of another resist type, lands more.'
    })
  }
  if (t.interrupts >= 2) {
    tips.push({
      key: 'interrupt',
      tone: 'tip',
      text: `Interrupted ${t.interrupts} casts`,
      detail: "Those casts were lost. Casting out of the mob's reach, or a higher Channeling skill, keeps them."
    })
  }
  return tips
}

const TONE_ORDER: Record<TipTone, number> = { fix: 0, tip: 1, good: 2 }

/**
 * The report for one segment. `durationSec` is the segment's length (uptime's denominator);
 * `tanking` is true when the mobs swung at you about as often as you swung at them, which is when
 * front-side avoidance is the tank's lot rather than a positioning tip.
 */
export function fightReport(
  own: OwnTally,
  usual: OwnUsual | null | undefined,
  ctx: { durationSec: number; tanking: boolean }
): FightReport {
  const u = usual && usual.fights > 0 ? usual.total : null
  const tips = [...(u ? meleeTips(own, u, ctx.tanking) : []), ...spellTips(own, u)]
  // A local list of at most five tips, ordered red, gold, green: not a domain collection.
  tips.sort((a, b) => TONE_ORDER[a.tone] - TONE_ORDER[b.tone])
  return {
    melee:
      own.swings > 0
        ? {
            swings: own.swings,
            hitPct: pct(own.hits, own.swings),
            critPct: pct(own.crits, own.hits),
            rows: ROWS.map((r) => ({ ...r, count: count(own, r.key), pct: pct(count(own, r.key), own.swings) })),
            uptimePct: ctx.durationSec > 0 ? Math.min(100, own.ownMs / 10 / ctx.durationSec) : null
          }
        : null,
    spells:
      own.casts > 0 || own.resists > 0
        ? {
            casts: own.casts,
            fizzles: own.fizzles,
            interrupts: own.interrupts,
            resists: own.resists,
            resistPct: own.spellHits + own.resists > 0 ? resistPctOf(own) : null
          }
        : null,
    tips,
    usualFights: usual?.fights ?? 0
  }
}

/** Why a report has no tip: nothing to compare with, too little in this fight, or nothing stands out. */
export function noTipNote(r: FightReport): string {
  if (r.usualFights === 0) return 'No tips yet: tips compare this fight with your other fights, and there are none to compare with.'
  return `Nothing stands out against your usual (your last ${r.usualFights === 1 ? 'fight' : `${r.usualFights} fights`}).`
}

/** True when the mobs swung at you at least half as often as you swung (and at least 10 times). */
export function wasTanking(swingsAtYou: number, ownSwings: number): boolean {
  return swingsAtYou >= 10 && swingsAtYou * 2 >= ownSwings
}
