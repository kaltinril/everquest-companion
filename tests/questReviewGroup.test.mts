// An override may carry a step's any-order `group` (QuestStep.group: steps sharing a number can be done in any order;
// questStepTree.ts `nextInPart` never chains a step to another of its group). Call for Aid's page says "The next three
// steps can be done in any order you choose", and the graph chained Mollin -> Pishtian -> Lyfyx: the review schema
// refused `group`, `rulesView` stripped it and the compare never saw it, so no override could state it.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { checkOwnerInput, checkReadingFields } from '../scripts/sources/questReviewSchema'
import { compareReading } from '../scripts/sources/questReviewCompare'
import { toOverrideSteps } from '../scripts/sources/questReviewStore'
import { rulesView } from '../scripts/sources/questReviewWork'
import type { QuestDetail, QuestStep } from '../src/shared/quests/types'

const RULES: QuestStep[] = [
  { id: 'm', order: 0, kind: 'give', text: 'Give the Plea to Freeport to Sir Mollin', npc: 'Sir Mollin', gives: [{ item: 'Plea to Freeport' }] },
  { id: 'p', order: 1, kind: 'give', text: 'Give the Appeal of Neriak to Pishtian', npc: "Pishtian F`Lok", gives: [{ item: 'Appeal of Neriak' }] }
]
const READ = RULES.map(({ id: _i, order: _o, ...s }) => ({ ...s, group: 1 }))

test('the schema takes a step group, a positive whole number', () => {
  assert.equal(checkReadingFields({ steps: READ }).ok, true)
  assert.equal(checkOwnerInput({ override: { steps: READ }, reason: 'prose', note: 'any order' }).ok, true)
  assert.equal(checkReadingFields({ steps: [{ ...READ[0], group: 'a' }] }).ok, false)
})

test('the rules view keeps a group; the compare counts a group the rules lack, and the override steps keep it', () => {
  const rules: QuestDetail = { pageRev: 1, steps: RULES.map((s) => ({ ...s, group: 2 })) }
  assert.deepEqual(
    (rulesView(rules).steps as QuestStep[]).map((s) => s.group),
    [2, 2]
  )
  const cmp = compareReading({ steps: READ }, { pageRev: 1, steps: RULES })
  assert.ok(cmp.differences.some((d) => d.field === 'steps' && /group/.test(d.what)), cmp.differences.map((d) => d.what).join('\n'))
  // the bar: a group alone is no reason for an AI override
  assert.ok(cmp.differences.every((d) => d.severity === 'minor'))
  assert.deepEqual(compareReading({ steps: READ }, { pageRev: 1, steps: RULES.map((s) => ({ ...s, group: 1 })) }).differences, [])
  const steps = toOverrideSteps(READ, RULES, cmp.pairs)
  assert.deepEqual(
    steps.map((s) => [s.id, s.group]),
    [
      ['m', 1],
      ['p', 1]
    ]
  )
})

test('an override step worded as another way keeps its "Or ..." words over the paired rule step text; its id stays', () => {
  const rules: QuestStep[] = [
    { id: 'h', order: 0, kind: 'give', text: 'Give Field Supplies to Human Mercenary', npc: 'Human Mercenary', gives: [{ item: 'Field Supplies' }] },
    { id: 't', order: 1, kind: 'give', text: 'Give Field Supplies to Troll Mercenary', npc: 'Troll Mercenary', gives: [{ item: 'Field Supplies' }] }
  ]
  const read = [
    { kind: 'give' as const, text: 'Or give the Field Supplies to the Human Mercenary', npc: 'Human Mercenary', gives: [{ item: 'Field Supplies' }] },
    { kind: 'give' as const, text: 'Give the Field Supplies to the Troll Mercenary', npc: 'Troll Mercenary', gives: [{ item: 'Field Supplies' }] }
  ]
  const cmp = compareReading({ steps: read }, { pageRev: 1, steps: rules })
  assert.deepEqual(
    toOverrideSteps(read, rules, cmp.pairs).map((s) => [s.id, s.text]),
    [
      ['h', 'Or give the Field Supplies to the Human Mercenary'],
      ['t', 'Give Field Supplies to Troll Mercenary']
    ]
  )
})
