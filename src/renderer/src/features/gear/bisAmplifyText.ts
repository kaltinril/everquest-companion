// gear/bisAmplifyText.ts: THE BEST AMPLIFICATION EXALTATION IN WORDS, on a Best in slot card, its Next best rows and their
// hover (Malkil, 2027-01-01; the choice is `planner/bisAmplify.ts`).
//
// PURE, relative imports, so the node test runner loads it.

import { donorClassFit, type ItemUpgradeState } from '../../../../shared/itemUpgrade'
import type { BestAmplification } from '../../../../shared/planner/bisAmplify'
import { scaleGearRow } from '../../../../shared/planner/gearScale'
import { sourceText } from '../../../../shared/planner/sourceText'
import { donorChanges, signedText } from './donorPick'
import type { WornCell } from './gearCompare'

const AMPLIFIED: ItemUpgradeState = { full: 11, fraction: 0, amplified: true }
const HEAD = '+11 Amplification:'

/** Is that exaltation in the worn copy's slot already (the inventory export)? */
function inWorn(best: BestAmplification, worn: WornCell | undefined): boolean {
  if (worn?.amplified !== true) return false
  return (worn.amplifiedBy ?? worn.name).toLowerCase() === (best.donor ?? best.host).name.toLowerCase()
}

/** `+11 Amplification: its own`, or another item's by name with what it is worth over its own. `worn`: the worn copy, when it is this item. */
export function amplifyText(best: BestAmplification, worn?: WornCell): string {
  const yours = inWorn(best, worn) ? ' (in yours)' : ''
  if (best.donor === undefined) return `${HEAD} its own${yours}`
  const { ratio } = best
  const why = ratio === undefined ? `+${best.gain.toFixed(1)} over its own` : `ratio counts ${ratio.best.toFixed(2)}, ${ratio.own.toFixed(2)} with its own`
  return `${HEAD} ${best.donor.name}${yours}, ${why} (advice, score unchanged)`
}

/** The hover's line for another item's exaltation: what it gives and takes against the item's own, the classes it leaves, where that item comes from. */
export function amplifyDetail({ host, donor }: BestAmplification): string | undefined {
  if (donor === undefined) return undefined
  const dmg = (scaleGearRow(host, AMPLIFIED, donor).stats.DMG ?? 0) - (scaleGearRow(host, AMPLIFIED).stats.DMG ?? 0)
  const moved = [...(dmg === 0 ? [] : [{ label: 'DMG', delta: dmg }]), ...donorChanges(host, donor)].map((c) => `${signedText(c.delta)} ${c.label}`)
  const fit = donorClassFit(host.classes, donor.classes, [])
  const classes = fit.fit === 'narrows' ? ` Leaves only ${fit.left.join(' ')}.` : ''
  return `${HEAD} ${donor.name}, against its own ${moved.join(', ')}.${classes} ${donor.name}: ${sourceText(donor)}. Advice only: no score or total changes.`
}
