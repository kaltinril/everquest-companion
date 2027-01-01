// The best Amplification exaltation for each item on the Best in slot sheet (src/shared/planner/bisAmplify.ts), on the
// committed item data. Malkil, 2027-01-01: *"For most items, the Amplification Exaltation that the item creates at +11 will be
// its BiS, but for some items, especially weapons, it might be different. For example, the Windstriker's Amplification
// Exaltation is better than the Wind Saber's Amplification Exaltation in the Wind Saber."* It is, for its HP. Its damage is
// scaled to the host's delay, so in the Wind Saber it adds what the Wind Saber's own does: both read Base Dmg 30 in the game
// (docs/community/screenshots/2026-12-22-amplification-donors/, pictures 08 to 10).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import itemsJson from '../src/main/data/items.json'
import type { ItemDbFile } from '../src/main/itemsDb'
import { buildGearIndex } from '../src/main/planner/gearIndex'
import { eraHides } from '../src/renderer/src/features/planner/plannerData'
import { amplifyDetail, amplifyText } from '../src/renderer/src/features/gear/bisAmplifyText'
import type { ClassAbbr } from '../src/shared/classCombo'
import { donorClassFit, upgradeStateForTier, type ItemUpgradeState } from '../src/shared/itemUpgrade'
import { amplifierFor, type BestAmplification } from '../src/shared/planner/bisAmplify'
import { bisAdmits, cellScore, damageFirst, planBisSheet, readBisSheet, type BisCell, type BisOptions, type BisPlan, type BisSheet } from '../src/shared/planner/bisSheet'
import type { GearRow } from '../src/shared/planner/gear'
import { gearRatio, scaleGearRow } from '../src/shared/planner/gearScale'
import { racesClash, slotFits } from '../src/shared/planner/rules'
import { uniformBoard, type Tier, type TierChip, type TierSetup } from '../src/shared/planner/tierChips'
import { defaultBoard } from '../src/shared/planner/tierDefaults'
import { buildTierModel } from '../src/shared/planner/tierWeights'
import { equipSlotOf, type PlanSlotId } from '../src/shared/planner/types'

const ROWS = buildGearIndex(itemsJson as unknown as ItemDbFile).rows.filter((r) => !eraHides(r, true))
const EMPTY = upgradeStateForTier(11)
const AMP: ItemUpgradeState = { full: 11, fraction: 0, amplified: true }
const AT11 = ROWS.map((r) => scaleGearRow(r, EMPTY))
const base = (name: string): GearRow => {
  const row = ROWS.find((r) => r.name === name)
  assert.ok(row !== undefined, name)
  return row
}
const STRIKER = base('Windstriker')
const SABER = base('Wind Saber')

const only = (lanes: Partial<Record<TierChip, Tier>>): TierSetup => ({ board: { ...uniformBoard('Off'), ...lanes }, step: 4, split: false, caps: {} })

interface Made {
  plan: BisPlan
  sheet: BisSheet
  /** the best exaltation for an item, by name, in a cell of this sheet */
  best: (cell: PlanSlotId, name?: string) => BestAmplification | undefined
}

function make(classes: ClassAbbr[], extra: Partial<BisOptions> = {}): Made {
  const opts: BisOptions = { rows: AT11, setup: { board: defaultBoard('classes', classes), step: 4, split: false, caps: {} }, model: buildTierModel(ROWS, classes, 55), classes, ...extra }
  const plan = planBisSheet(opts)
  const sheet = readBisSheet(plan)
  const amplify = amplifierFor(ROWS, plan, sheet.cells.some((c) => c.swingsFromHands !== undefined))
  const at = (cell: PlanSlotId): BisCell => {
    const c = sheet.cells.find((x) => x.cell === cell)
    assert.ok(c !== undefined)
    return c
  }
  return {
    plan,
    sheet,
    best: (cell, name) => {
      const row = name === undefined ? at(cell).pick?.row : AT11.find((r) => r.name === name)
      assert.ok(row !== undefined, name ?? cell)
      return amplify(at(cell), { row })
    }
  }
}

test('WINDSTRIKER AND WIND SABER: the damage an exaltation adds follows the host\'s delay, so in the Wind Saber both add 3', () => {
  const dmg = (host: GearRow, state: ItemUpgradeState, donor?: GearRow): number | undefined => scaleGearRow(host, state, donor).stats.DMG
  assert.deepEqual([dmg(SABER, EMPTY), dmg(SABER, AMP), dmg(SABER, AMP, STRIKER)], [27, 30, 30], "the game's windows 08, 09 and 10")
  assert.deepEqual([dmg(STRIKER, EMPTY), dmg(STRIKER, AMP), dmg(STRIKER, AMP, SABER)], [94, 103, 101], 'windows 05, 07 and 06')
  assert.equal(gearRatio(scaleGearRow(SABER, AMP, STRIKER).stats)?.toFixed(3), '1.364', 'the ratio both windows draw')
})

test("Malkil's example on the ranger's own board: Windstriker's is the Wind Saber's best, for its HP and STR, and keeps its own best", () => {
  const ranger = make(['RNG'])
  assert.equal(ranger.sheet.cells.find((c) => c.cell === 'RANGE')?.pick?.row.name, 'Wind Saber')
  const saber = ranger.best('RANGE')
  assert.ok(saber !== undefined)
  assert.equal(saber.donor?.name, 'Windstriker')
  assert.ok(saber.gain > 0)
  assert.equal(saber.ratio, undefined, 'not by damage: the ratio is the same with either')
  assert.match(amplifyText(saber), /^\+11 Amplification: Windstriker, \+\d+\.\d over its own \(advice, score unchanged\)$/)
  assert.match(amplifyDetail(saber) ?? '', /^\+11 Amplification: Windstriker, against its own \+1 STR, \+10 HP, −1 WIS, −2 SV Cold\. Windstriker: .+ Advice only: no score or total changes\.$/)
  const striker = ranger.best('RANGE', 'Windstriker')
  assert.ok(striker !== undefined && striker.donor === undefined)
  assert.equal(amplifyText(striker), '+11 Amplification: its own')
})

test('the board decides between the two: with only Mana from Wisdom counted the Wind Saber keeps its own, with only the ratio it is a tie', () => {
  const admit = (row: GearRow): boolean => [STRIKER.key, SABER.key].includes(row.key)
  const donor = (lanes: Partial<Record<TierChip, Tier>>): string | undefined => make(['RNG'], { admit, setup: only(lanes) }).best('RANGE', 'Wind Saber')?.donor?.name
  assert.equal(donor({ HP: 'S' }), 'Windstriker')
  assert.equal(donor({ MANA_WIS: 'S' }), undefined)
  assert.equal(donor({ RATIO_RANGED: 'S' }), undefined, 'a tie keeps its own')
})

test('a weapon of a poor ratio takes the exaltation of the best ratio it can, by damage', () => {
  const ranger = make(['RNG'])
  const oak = ranger.best('RANGE', 'Runed Oak Bow')
  assert.ok(oak?.ratio !== undefined)
  assert.equal(oak.donor?.name, 'Windstriker')
  assert.ok(oak.ratio.best > oak.ratio.own)
  assert.match(amplifyText(oak), /^\+11 Amplification: Windstriker, ratio counts \d\.\d\d, \d\.\d\d with its own \(advice, score unchanged\)$/)
  assert.match(amplifyDetail(oak) ?? '', /against its own \+\d+ DMG, /)
})

/** Every item whose exaltation this sheet may put in `host`, none left out first. */
function allDonors({ plan: { opts } }: Made, cell: BisCell, host: GearRow): GearRow[] {
  const fits = (d: GearRow): boolean => slotFits(d.slots, host.slots, equipSlotOf(cell.cell)) && !racesClash(d.races, host.races) && donorClassFit(host.classes, d.classes, opts.classes).fit !== 'none'
  return ROWS.filter((d) => d.notUpgradeable !== true && bisAdmits(d, opts) && fits(d))
}

/** The same answer the long way: every donor scored. */
function longWay(made: Made, cell: BisCell, row: GearRow): { prio: number; ownPrio: number; gain: number } {
  const host = base(row.name)
  const read = (donor?: GearRow): { prio: number; score: number; dmg: number } => {
    const r = scaleGearRow({ ...row, stats: host.stats }, AMP, donor)
    return { prio: damageFirst(r, cell.cell, made.plan.opts), score: cellScore(r, cell.cell, cell, made.plan.opts).score, dmg: r.stats.DMG ?? 0 }
  }
  const own = read()
  const least = cell.cell === 'HANDS' && made.sheet.cells.some((c) => c.swingsFromHands !== undefined) ? own.dmg : 0
  const [top] = [own, ...allDonors(made, cell, host).map(read).filter((at) => at.dmg >= least)].sort((a, b) => b.prio - a.prio || b.score - a.score)
  return { prio: top.prio, ownPrio: own.prio, gain: top.score - own.score }
}

/** Checks one item's answer against the long way; true when it names another item's exaltation. */
function checkOne(made: Made, cell: BisCell, row: GearRow): boolean {
  const said = made.best(cell.cell, row.name)
  const where = `${made.plan.opts.classes.join('/')} ${cell.cell} ${row.name}`
  if (row.notUpgradeable === true) {
    assert.equal(said, undefined, where)
    return false
  }
  const best = longWay(made, cell, row)
  if (said?.donor === undefined) {
    assert.ok(best.gain < 0.06 && best.prio === best.ownPrio, `${where}: its own, where another gives ${String(best.gain)}`)
    return false
  }
  assert.ok(Math.abs(said.gain - best.gain) < 1e-6, `${where}: ${said.donor.name} ${String(said.gain)}, best ${String(best.gain)}`)
  if (said.ratio !== undefined) assert.equal(said.ratio.best, best.prio, where)
  return true
}

test('on whole sheets every pick and Next best row gets the best there is: the donors left out early never win', () => {
  for (const classes of [['RNG', 'WIZ', 'MAG'], ['WAR', 'MNK', 'SHM'], ['SHD', 'ROG', 'CLR']] as ClassAbbr[][]) {
    const made = make(classes)
    const items = made.sheet.cells.flatMap((cell) => (cell.cell === 'AMMO' || cell.pick === undefined ? [] : [cell.pick, ...cell.runnersUp.slice(0, 2)].map((p) => ({ cell, row: p.row }))))
    const others = items.filter(({ cell, row }) => checkOne(made, cell, row)).length
    assert.ok(others > 5 && others < items.length, `${classes.join('/')}: ${String(others)} of ${String(items.length)}`)
  }
})

test("the sheet's filters hold for the exaltation too: Exclude, the Era menu, Owned only, the era rule and the classes", () => {
  const donor = (extra: Partial<BisOptions>, classes: ClassAbbr[] = ['RNG']): string | undefined => make(classes, extra).best('RANGE', 'Wind Saber')?.donor?.name
  assert.equal(donor({}), 'Windstriker')
  const without = (row: GearRow): boolean => row.key !== STRIKER.key
  assert.notEqual(donor({ excluded: new Set([STRIKER.key]) }), 'Windstriker')
  assert.notEqual(donor({ listed: without }), 'Windstriker')
  assert.notEqual(donor({ admit: without }), 'Windstriker')
  assert.equal(donor({ admit: without, held: new Map([[STRIKER.key, 1]]) }), 'Windstriker', 'held, it can be had')
  assert.equal(donor({ owned: new Map([[SABER.key, 1]]) }), undefined)
  assert.equal(donor({ owned: new Map([[SABER.key, 1], [STRIKER.key, 1]]) }), 'Windstriker')
  // A lock beats Exclude in its own cell alone: the exaltation of an excluded item stays out of the others.
  assert.notEqual(donor({ excluded: new Set([STRIKER.key]), locked: { ANY1: STRIKER.key } }), 'Windstriker')
})

test('nothing is said where no exaltation counts: Ammo, and an item that cannot be upgraded', () => {
  const ranger = make(['RNG'])
  assert.equal(ranger.best('AMMO'), undefined)
  assert.equal(make(['SHD']).best('RANGE', "Juggernaut's Trinket"), undefined)
})

test("Celestial Fists an empty hand swings keep their damage: no gloves' exaltation takes it for stats", () => {
  const monk = make(['WAR', 'MNK', 'SHM'])
  if (monk.sheet.cells.some((c) => c.swingsFromHands !== undefined)) assert.equal(monk.best('HANDS', 'Celestial Fists')?.donor, undefined)
  const { plan, sheet } = monk
  const hands = sheet.cells.find((c) => c.cell === 'HANDS')
  const fists = AT11.find((r) => r.name === 'Celestial Fists')
  assert.ok(hands !== undefined && fists !== undefined)
  assert.equal(amplifierFor(ROWS, plan, true)(hands, { row: fists })?.donor, undefined)
})

test('the card says when the worn copy already holds it', () => {
  const best: BestAmplification = { host: SABER, donor: STRIKER, gain: 3.06 }
  assert.equal(amplifyText(best, { name: 'Wind Saber', tier: 11, amplified: true, amplifiedBy: 'Windstriker' }), '+11 Amplification: Windstriker (in yours), +3.1 over its own (advice, score unchanged)')
  assert.equal(amplifyText(best, { name: 'Wind Saber', tier: 11, amplified: true }), '+11 Amplification: Windstriker, +3.1 over its own (advice, score unchanged)')
  assert.equal(amplifyText({ host: SABER, gain: 0 }, { name: 'Wind Saber', tier: 11, amplified: true }), '+11 Amplification: its own (in yours)')
})
