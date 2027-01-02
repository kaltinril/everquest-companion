// Copy on a mob row when the wiki has the page (owner, 2026-11-10: "give me the updated full wiki to
// just copy/paste into place"; "I don't want to be doing surgery on the page"): empty fields filled
// from the draft, filled fields and the description left alone and handed back, nothing outside the
// template touched.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fieldSection, mergeMobPage, templateFieldSpans } from '../src/shared/gapPageMerge'

const LIVE = `{{Classic Era}}
{{Namedmobpage

| imagefilename     =

| name              = a burnt zombie
| race              = [[Zombie]]
| class             = [[Warrior]]
| level             = 44 - 46
| agro_radius       =
| run_speed         =

| zone              = [[Befallen]]
| location          =
| respawn_time      =

| description =

A burnt zombie shambles the lower halls.

| known_loot =

<ul><li> {{:Rusty Weapons}}
</li><li> {{:Bone Chips}}
</li></ul>

| common_loot =

| factions =

| opposing_factions =

| related_quests =

}}

[[Category:Befallen]]
`

const DRAFT = `{{Classic Era}}
{{Namedmobpage

| imagefilename     = npc_a_burnt_zombie.png

| name              = a burnt zombie
| race              =
| class             =
| level             = 45
| agro_radius       =
| run_speed         =

| zone              = [[Befallen]]
| location          = (-120, 318), (-96, 351)
| respawn_time      =

| description =

:You say, 'Hail a burnt zombie'

| known_loot =

<ul><li> {{:Festering Cloak}}
</li></ul>

| common_loot =

| factions =

* [[Befallen Inhabitants]] <span class='profac'>(?)</span>

| opposing_factions =

| related_quests =

}}

[[Category:Befallen]]
`

test('every template field is found with its value span, in page order', () => {
  const spans = templateFieldSpans(LIVE)
  assert.deepEqual(
    spans.map((s) => s.field),
    ['imagefilename', 'name', 'race', 'class', 'level', 'agro_radius', 'run_speed', 'zone', 'location', 'respawn_time', 'description', 'known_loot', 'common_loot', 'factions', 'opposing_factions', 'related_quests']
  )
  const level = spans.find((s) => s.field === 'level')
  assert.equal(LIVE.slice(level!.start, level!.end).trim(), '44 - 46')
  const loot = spans.find((s) => s.field === 'known_loot')
  assert.ok(LIVE.slice(loot!.start, loot!.end).includes('{{:Bone Chips}}'), 'a block value runs to the next field, nested templates and all')
})

test('empty fields take the draft, filled fields and the description stay, and the rest of the page is untouched', () => {
  const m = mergeMobPage(LIVE, DRAFT)
  assert.deepEqual(m.filled, ['imagefilename', 'location', 'factions'])
  assert.ok(m.text.includes('| imagefilename     = npc_a_burnt_zombie.png\n'), m.text)
  assert.ok(m.text.includes('| location          = (-120, 318), (-96, 351)\n'), m.text)
  assert.match(m.text, /\| factions = ?\n\n\* \[\[Befallen Inhabitants\]\] <span class='profac'>\(\?\)<\/span>\n\n\| opposing_factions/, 'the factions block lands between its neighbours')
  // Filled fields keep the page's words, whatever the draft says.
  assert.ok(m.text.includes('| level             = 44 - 46\n'))
  assert.ok(m.text.includes('| race              = [[Zombie]]\n'))
  assert.ok(m.text.includes('A burnt zombie shambles the lower halls.'))
  assert.ok(m.text.includes('{{:Bone Chips}}') && !m.text.includes('{{:Festering Cloak}}'))
  assert.ok(m.text.startsWith('{{Classic Era}}\n') && m.text.endsWith('[[Category:Befallen]]\n'))
  // What the page did not take, with why.
  assert.deepEqual(
    m.leftover.map((l) => [l.field, l.why]),
    [
      ['description', 'own words'],
      ['known_loot', 'has content']
    ]
  )
  assert.equal(m.leftover[1].value, '<ul><li> {{:Festering Cloak}}\n</li></ul>')
  assert.deepEqual(m.differs, [], '45 is inside 44 - 46')
})

test("a field that holds only a `?` is empty; one the log contradicts changes only when the player takes theirs", () => {
  const asked = mergeMobPage(LIVE.replace('= 44 - 46', '= ?'), DRAFT)
  assert.ok(asked.filled.includes('level') && asked.text.includes('| level             = 45\n'), asked.text)
  assert.deepEqual(asked.differs, [])
  assert.deepEqual(mergeMobPage(LIVE.replace('= 44 - 46', '= 44?'), DRAFT).leftover[0], { field: 'level', value: '45', why: 'has content' }, 'a hedged number is content')
  const other = DRAFT.replace('= 45', '= 50')
  assert.ok(mergeMobPage(LIVE, other).text.includes('44 - 46'))
  const taken = mergeMobPage(LIVE, other, new Set(['level', 'known_loot', 'description', 'special', 'imagefilename']), 'widen')
  assert.ok(taken.text.includes('| level             = 44-50\n') && !taken.text.includes('44 - 46'), taken.text)
  assert.equal(taken.differs[0].used, true)
  assert.ok(taken.text.includes('{{:Bone Chips}}') && taken.text.includes('shambles the lower halls'), 'a list or the page words are never replaced whole')
  const stated = LIVE.replace(/\| imagefilename .*\n/, '| imagefilename     = Burnt.png\n| special           = Summons, Enrage\n')
  const mine = DRAFT.replace(/\| imagefilename .*\n/, '| imagefilename     = npc_burnt.png\n| special           = Enrage\n')
  const kept = mergeMobPage(stated, mine, new Set(['special', 'imagefilename']), 'replace')
  assert.ok(kept.text.includes('= Summons, Enrage\n') && kept.text.includes('= Burnt.png\n'), kept.text)
  assert.deepEqual(kept.differs, [], 'only a level can be contradicted')
})

test('a draft value the page already has is neither filled nor left over; a field the page lacks is left over', () => {
  const same = mergeMobPage(LIVE, LIVE.replace('| level             = 44 - 46', '| level             = 44 - 46'))
  assert.deepEqual(same.filled, [])
  assert.deepEqual(same.leftover.map((l) => l.field), ['description'])
  const extra = mergeMobPage(LIVE, DRAFT.replace(/\| respawn_time {6}= ?\n/, '| respawn_time      = 8:50\n| special           = Flurries\n'))
  assert.ok(extra.filled.includes('respawn_time'))
  assert.deepEqual(extra.leftover.find((l) => l.field === 'special'), { field: 'special', value: 'Flurries', why: 'no field' })
})

test('a MerchantPage merges the same way, and a page with CRLF line ends keeps them outside the filled fields', () => {
  const live = `{{MerchantPage\r\n\r\n| name              = Scribe Noglleg\r\n| class             = [[Merchant]]\r\n| location          =\r\n\r\n| items_sold =\r\n\r\n}}\r\n\r\n[[Category:Rathe Mountains]]\r\n`
  const draft = `{{MerchantPage\n\n| name              = Scribe Noglleg\n| class             = [[Merchant]]\n| location          = (-2057, 1960)\n\n| items_sold = \n\n<ul><li> [[Animate Dead|Spell: Animate Dead]]\n</li></ul>\n\n}}\n\n[[Category:Rathe Mountains]]\n`
  const m = mergeMobPage(live, draft)
  assert.deepEqual(m.filled, ['location', 'items_sold'])
  assert.ok(m.text.startsWith('{{MerchantPage\r\n\r\n| name              = Scribe Noglleg\r\n'), 'untouched lines keep CRLF')
  assert.match(m.text, /\| location {10}= ?\(-2057, 1960\)\n/)
  assert.ok(m.text.includes('[[Animate Dead|Spell: Animate Dead]]'))
  assert.ok(m.text.endsWith('}}\r\n\r\n[[Category:Rathe Mountains]]\r\n'))
  assert.deepEqual(m.leftover, [])
})

test('a leftover section pastes as the draft wrote it: one line for a value, a block for a list', () => {
  assert.equal(fieldSection('level', '45'), '| level             = 45')
  assert.equal(fieldSection('known_loot', '<ul><li> {{:Festering Cloak}}\n</li></ul>'), '| known_loot = \n\n<ul><li> {{:Festering Cloak}}\n</li></ul>\n')
})

test('a second field on one line is found and filled; a `|` inside a link or a nested template opens none', () => {
  const live = `{{Namedmobpage
| level = 22 | respawn_time =
| zone = [[Befallen|name = x]] {{Loc|area = 3}} | location = ? | special =
}}
`
  assert.deepEqual(templateFieldSpans(live).map((s) => s.field), ['level', 'respawn_time', 'zone', 'location', 'special'])
  const m = mergeMobPage(live, '{{Namedmobpage\n| respawn_time = 8:50\n| location = (1, 2)\n}}\n')
  assert.deepEqual(m.filled, ['respawn_time', 'location'])
  assert.deepEqual(m.leftover, [])
  assert.match(m.text, /^\| level = 22 \| respawn_time = 8:50$/m)
  assert.match(m.text, /\{\{Loc\|area = 3\}\} \| location = \(1, 2\)\s*\| special =/)
})

test('a second field on a line inside a nested template, a comment or nowiki is not the page\'s own', () => {
  const draft = '{{Namedmobpage\n| zone = Befallen\n}}\n'
  const nested = '{{Namedmobpage\n| zone =\n| special = {{Box\n|a = 1 | zone =\n}}\n}}\n'
  assert.equal(mergeMobPage(nested, draft).text, nested.replace('| zone =\n| special', '| zone = Befallen\n| special'))
  for (const live of ['{{Namedmobpage\n| level = 5 <!-- old | zone = | x = 1 -->\n}}\n', '{{Namedmobpage\n| level = <nowiki>5 | zone = | x = 1</nowiki>\n}}\n']) {
    const m = mergeMobPage(live, draft)
    assert.equal(m.text, live)
    assert.deepEqual(m.leftover.map((l) => l.why), ['no field'])
  }
})

test('a field of a box inside the template, or a table after it, never stands for the page\'s own', () => {
  const live = `{{Namedmobpage
| class =
| level = 56
| respawn_time = ?
| special = [[Summon]]
{{Petstatsbox
| level = 29-33
| zone =
| respawn_time = 5
}}
}}
{| class="eoTable2"
|}
`
  const m = mergeMobPage(live, '{{Namedmobpage\n| class = Warrior\n| level = 56\n| zone = Befallen\n| respawn_time = 8:50\n}}\n')
  assert.deepEqual(m.filled, ['class', 'respawn_time'])
  assert.deepEqual(m.leftover.map((l) => [l.field, l.why]), [['zone', 'no field']])
  assert.match(m.text, /\| level = 29-33\n\| zone =\n\| respawn_time = 5\n/, 'the box is as it was')
})
