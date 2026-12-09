// Zones that need a key to enter (owner, 2026-12-08): the key page parse (src/shared/zoneKeysParse.ts) on the
// wiki's own wording, and the committed table (src/shared/zoneKeys.json) the app reads through zoneKeyFor.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { followRedirect, itemPageField, keyPageFacts, wikiLinks } from '../src/shared/zoneKeysParse'
import { zoneKeyFor } from '../src/shared/zoneKeys'

// Trimmed from the cached item pages (scripts/sources/cache/items), the fields kept word for word.
const TRAKANON_IDOL = `{{Kunark Era}}

<onlyinclude>{{Itempage
|notes       = This key allows (self-only) access to [[Old Sebilis]]. For more information see the [[Key Compendium]].

Not soulbound until ~July 2000, 1 month into {{Era | Hole}} Era
|itemname    = Trakanon Idol
|lucy_img_ID = 894
|statsblock  =
NO DROP<br>
|relatedquests =

* [[Rune of Scale Quest]]

}}</onlyinclude>


[[Category:Keys]]

[[Category:Quest Items]]`

const KEY_OF_VEESHAN = `{{Kunark Era}}
<onlyinclude>{{Itempage
|notes       = This is the key to access [[Veeshan's Peak]]. For more information see the [[Key Compendium]].

|itemname    = Key of Veeshan
|relatedquests =

* [[Rune of Scale Quest]]

}}</onlyinclude>
[[Category:Keys]]`

const HOLE_KEY = `{{Classic Era}}

<onlyinclude>{{Itempage
|notes       = {{ Item Lore | 'Hole Key' }}

This key grants access to [[The Hole]] zone (see [[Key Compendium]] for more information).

== Faction Requirements ==
''' You will need Apprehensivly or higher with [[Heretics]] to buy the Hole Key from the merchant.'''
|itemname    = Hole Key
|soldby =
''Cost is around 105pp''
{{ItemWhereTable|
{{ItemWhereRow   | [[Paineel]]                       | [[Rallia Hapera]]             |               | (941, 770) }}
}}

}}</onlyinclude>


[[Category:Vendor Sold]]
[[Category:Keys]]`

const CRYSTAL_KEY = `<onlyinclude>{{Itempage
|notes       = {{Item Lore|2nd floor key}} Gives access to the 2nd floor of the [[Tower of Frozen Shadow]] from the 1st floor. See [[Key Compendium]].
|itemname    = Crystal Key
}}</onlyinclude>
[[Category:Keys]]`

const SHRINE_KEY = `<onlyinclude>{{Itempage
|notes       = Allows entrance to [[Cobalt Scar]] from [[Skyshrine]]. It is soulbound (appears in your inventory after death).
|itemname    = Shrine Key
}}</onlyinclude>
[[Category:Keys]]`

test('A KEY PAGE THAT SAYS IT ALLOWS ACCESS TO A ZONE names the zone and its related quests', () => {
  assert.deepEqual(keyPageFacts('Trakanon Idol', TRAKANON_IDOL), { key: 'Trakanon Idol', zone: 'Old Sebilis', quests: ['Rune of Scale Quest'], soldBy: [] })
  assert.deepEqual(keyPageFacts('Key of Veeshan', KEY_OF_VEESHAN), { key: 'Key of Veeshan', zone: "Veeshan's Peak", quests: ['Rune of Scale Quest'], soldBy: [] })
})

test('A SOLD KEY names its merchant and the merchant\'s zone', () => {
  assert.deepEqual(keyPageFacts('Hole Key', HOLE_KEY), { key: 'Hole Key', zone: 'The Hole', quests: [], soldBy: [{ merchant: 'Rallia Hapera', zone: 'Paineel' }] })
})

test('A KEY TO A FLOOR OR A DOOR, or a page outside Category:Keys, is not a zone key', () => {
  assert.equal(keyPageFacts('Crystal Key', CRYSTAL_KEY), null)
  assert.equal(keyPageFacts('Shrine Key', SHRINE_KEY), null)
  assert.equal(keyPageFacts('Trakanon Idol', TRAKANON_IDOL.replace('[[Category:Keys]]', '')), null)
})

test('itemPageField stops at the next field; wikiLinks keeps each page once, anchors and labels dropped', () => {
  assert.match(itemPageField(TRAKANON_IDOL, 'notes'), /access to \[\[Old Sebilis\]\]/)
  assert.doesNotMatch(itemPageField(TRAKANON_IDOL, 'notes'), /itemname/)
  assert.deepEqual(wikiLinks('[[Key_to_Sebilis#Key_to_Old_Sebilis|Key to Sebilis]] and [[Key to Sebilis]], [[Category:Keys]]'), ['Key to Sebilis'])
})

test('followRedirect follows the wiki\'s redirects and stops on a loop', () => {
  const r = new Map([
    ['Rune of Scale Quest', "Sebilis and Veeshan's Peak Key Quest"],
    ['A', 'B'],
    ['B', 'A']
  ])
  assert.equal(followRedirect('Rune of Scale Quest', r), "Sebilis and Veeshan's Peak Key Quest")
  assert.equal(followRedirect('Key to Charasis Quest', r), 'Key to Charasis Quest')
  assert.ok(['A', 'B'].includes(followRedirect('A', r)))
})

test('THE COMMITTED TABLE: Old Sebilis, Howling Stones, Veeshan\'s Peak and The Hole, each quest on the Quests tab; no Velious zone', () => {
  const seb = zoneKeyFor('sebilis')
  assert.equal(seb?.key, 'Trakanon Idol')
  assert.deepEqual(seb?.quests, [{ page: "Sebilis and Veeshan's Peak Key Quest", catalog: true }])
  const chs = zoneKeyFor('charasis')
  assert.equal(chs?.key, 'Key to Charasis')
  assert.deepEqual(chs?.quests, [{ page: 'Key to Charasis Quest', catalog: true }])
  assert.equal(zoneKeyFor('veeshan')?.key, 'Key of Veeshan')
  assert.deepEqual(zoneKeyFor('hole')?.soldBy, [{ merchant: 'Rallia Hapera', zone: 'Paineel' }])
  assert.equal(zoneKeyFor('sleeper'), null)
  assert.equal(zoneKeyFor('qeynos'), null)
  assert.equal(zoneKeyFor(null), null)
})
