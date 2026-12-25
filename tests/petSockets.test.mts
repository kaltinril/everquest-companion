// What sits in the pet's item sockets (src/shared/pets/petSockets.ts; owner, 2026-12-05: "Let the
// app note them, or ask them to put them in the same bag, and do the output before/after they are
// in the bag?"). The bag readout is driven through the real dump parser and carryAll over an
// export written the way the game writes one (tabs, an Empty row per empty socket, an exaltation under its
// host as `<bag>-Slot<n>-Slot7..10`), holding the owner's Fangol +10 with Earthen Blade in its Proc
// socket and Razing Sword of Skarlon in Worn, beside an item that is not the pet's.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseInventoryDump } from '../src/main/outputs/inventoryParse'
import { carryAll, type CarryRow } from '../src/shared/carryAll'
import type { GearRow } from '../src/shared/planner/gear'
import type { PetGearRead } from '../src/shared/characterTypes'
import { ownedPetExaltations, petExaltItems, socketEffect, socketText, socketVerdict, type PetExaltItem, type PetSocketKind } from '../src/shared/pets/petExalt'
import { procLine, petWornRows, type PetPick } from '../src/shared/pets/petPlan'
import { refusedProcIds } from '../src/shared/pets/petProcs'
import { autoReadoutDue, bagReadout, bagWords, exaltNamesFor, forgetSocket, keepExport, noBagText, noteSocket, notedProc, notedSocketsFor, procEmptied, readoutFrom, recordOfReadout, sanitizePetSockets, withoutPetCopies, type ExportRead, type PetSocketRecord } from '../src/shared/pets/petSockets'

interface Eff {
  name: string
  kind: string
  reqLevel?: number
}
function row(name: string, slots: string[], classes: string[], effects: Eff[] = []): GearRow {
  return { key: name.toLowerCase(), name, searchKey: name.toLowerCase(), slots, classes, races: ['ALL'], flags: [], quest: false, playerCrafted: false, stats: {}, effects } as unknown as GearRow
}

// items.json, 2026-12-03 scrape (the effects that matter here).
const FANGOL = row('Fangol', ['PRIMARY'], ['WAR'], [{ name: "Fangol's Breath", kind: 'combat', reqLevel: 50 }])
const EARTHEN = row('Earthen Blade', ['PRIMARY'], ['WAR', 'BER'], [{ name: 'Haste', kind: 'combat', reqLevel: 25 }])
const RAZING = row('Razing Sword of Skarlon', ['PRIMARY'], ['WAR', 'PAL', 'SHD', 'BER'], [{ name: 'Serpent Sight', kind: 'worn' }])
const CLOAK = row("Brewer's Mesh Cloak", ['BACK'], ['WAR', 'MNK', 'SHM'])
const RING = row('Signet Ring of the Lost Crusader', ['FINGER'], ['WAR', 'PAL'])
const RUSTY = row('Rusty Short Sword', ['PRIMARY', 'SECONDARY'], ['WAR'])
const BY_KEY = new Map([FANGOL, EARTHEN, RAZING, CLOAK, RING, RUSTY].map((r) => [r.key, r]))

const HEAD = 'Location\tName\tID\tCount\tSlots'
const empty = (loc: string): string => `${loc}\tEmpty\t0\t0\t0`
const item = (loc: string, name: string, id: number, slots = 10): string => `${loc}\t${name}\t${String(id)}\t1\t${String(slots)}`

/** The export after step 2: the pet's Fangol +10 in General 9 beside a Rusty Short Sword. */
const BAG_EXPORT = [
  HEAD,
  item('Primary', 'Earthshaker +8', 11630),
  empty('Primary-Slot10'),
  item('General 1', 'Backpack', 17005, 8),
  item('General 1-Slot1', 'Rusty Short Sword', 5013),
  empty('General 1-Slot2'),
  item('General 9', 'Large Bag', 17003, 8),
  item('General 9-Slot1', 'Fangol +10', 11621),
  empty('General 9-Slot1-Slot2'),
  empty('General 9-Slot1-Slot7'),
  empty('General 9-Slot1-Slot8'),
  item('General 9-Slot1-Slot9', 'Razing Sword of Skarlon (Exaltation)', 11634),
  item('General 9-Slot1-Slot10', 'Earthen Blade (Exaltation)', 11602),
  item('General 9-Slot2', 'Rusty Short Sword', 5013),
  empty('General 9-Slot3'),
  empty('Bank1')
].join('\r\n')

const rowsOf = (text: string): CarryRow[] => carryAll(parseInventoryDump(text)).rows
const CARRY = rowsOf(BAG_EXPORT)
const EXPORT_AT = Date.parse('2026-12-05T10:02:03')
const CHECK: PetGearRead = { ts: EXPORT_AT + 60_000, items: [{ slot: 'Primary', name: 'Fangol +10' }, { slot: 'Back', name: "Brewer's Mesh Cloak +7" }] }

const pick = (r: ReturnType<typeof petWornRows>[number]): PetPick => ({ cand: r.candidate!, slot: r.slot! })
const sock = (it: PetExaltItem, k: PetSocketKind) => it.sockets.find((s) => s.kind === k)!
const itemsFor = (rec: PetSocketRecord | null, check: PetGearRead = CHECK): PetExaltItem[] =>
  petExaltItems(petWornRows(check, BY_KEY, rec).map(pick), CARRY, ownedPetExaltations(CARRY, BY_KEY))

test('THE BAG READOUT: the bag holding the pet\'s Fangol +10 gives its four sockets; the other item is ignored; the cloak not in the bag stays unread', () => {
  const r = bagReadout(CHECK, CARRY, EXPORT_AT)
  assert.equal(r.bag, 'General 9')
  assert.equal(bagWords(r.bag!), 'Bag 9')
  assert.deepEqual(r.found, ['Fangol +10'])
  assert.deepEqual(r.missing, ["Brewer's Mesh Cloak +7"])
  assert.deepEqual(
    r.entries.map((e) => [e.item, e.nth, e.kind, e.gem, e.by, e.at]),
    [
      ['Fangol +10', 0, 'Focus', null, 'bag', EXPORT_AT],
      ['Fangol +10', 0, 'Click', null, 'bag', EXPORT_AT],
      ['Fangol +10', 0, 'Worn', 'Razing Sword of Skarlon', 'bag', EXPORT_AT],
      ['Fangol +10', 0, 'Proc', 'Earthen Blade', 'bag', EXPORT_AT]
    ]
  )
  assert.ok(!r.entries.some((e) => e.item.startsWith('Rusty')), 'an item the pet does not wear is never recorded')
})

test("the readout reaches the pet's copy: Exaltations reads Earthen Blade in Proc and Razing Sword in Worn instead of unknown; the cloak stays unknown", () => {
  const rec = recordOfReadout(bagReadout(CHECK, CARRY, EXPORT_AT), EXPORT_AT)
  const [fangol, cloak] = itemsFor(rec)
  assert.deepEqual(fangol.sockets.map((s) => s.content.state), ['noted', 'noted', 'noted', 'noted'])
  assert.equal(socketText(sock(fangol, 'Proc')), 'Earthen Blade: Haste')
  assert.equal(socketText(sock(fangol, 'Worn')), 'Razing Sword of Skarlon: Serpent Sight')
  assert.equal(socketText(sock(fangol, 'Focus')), 'empty')
  assert.deepEqual(socketEffect(sock(fangol, 'Proc')), { effect: EARTHEN.effects[0], sure: true })
  assert.equal(socketVerdict('Proc', socketEffect(sock(fangol, 'Proc')).effect, 46)?.text, 'fires (needs 25, pet 46)')
  assert.deepEqual(cloak.sockets.map((s) => s.content.state), ['unknown', 'unknown', 'unknown', 'unknown'])
  const c = sock(fangol, 'Proc').content
  assert.ok(c.state === 'noted' && c.by === 'bag' && c.at === EXPORT_AT, 'stamped with the export time')
})

test("Best gear's proc line uses the readout: Earthen Blade's Haste at 25, not Fangol's Breath at 50 with 'a swapped proc may differ'", () => {
  const before = petWornRows(CHECK, BY_KEY, null)[0].candidate!
  assert.equal(procLine(before.proc, 46)?.text, "Proc: Fangol's Breath (base) needs 50, pet 46; a swapped proc may differ")
  const rec = recordOfReadout(bagReadout(CHECK, CARRY, EXPORT_AT), EXPORT_AT)
  const after = petWornRows(CHECK, BY_KEY, rec)[0].candidate!
  assert.deepEqual(after.proc, { exaltation: 'Earthen Blade', effect: 'Haste', reqLevel: 25, socketed: true })
  assert.deepEqual(procLine(after.proc, 46), { text: 'Proc: Haste (Earthen Blade) needs 25', tooHigh: false })
  assert.equal(after.sockets?.noted.Proc?.by, 'bag')
})

test('A NOTE BY HAND is marked as yours, takes a name our data lacks, and a later bag readout replaces it', () => {
  const read = recordOfReadout(bagReadout(CHECK, CARRY, EXPORT_AT), EXPORT_AT)
  const cloakWorn = { item: "Brewer's Mesh Cloak +7", nth: 0, kind: 'Worn' as const }
  const noted = noteSocket(read, cloakWorn, 'Razing Sword of Skarlon (Exaltation)', EXPORT_AT + 5_000)
  const [fangol, cloak] = itemsFor(noted)
  const c = sock(cloak, 'Worn').content
  assert.ok(c.state === 'noted' && c.by === 'you' && c.exaltation === 'Razing Sword of Skarlon', 'the (Exaltation) suffix is dropped')
  assert.equal(socketText(sock(cloak, 'Worn')), 'Razing Sword of Skarlon: Serpent Sight')
  assert.equal(socketText(sock(fangol, 'Proc')), 'Earthen Blade: Haste', 'the readout of the other item stays')
  // Free text our data lacks: something is there, what it does is not known.
  const free = noteSocket(noted, { item: "Brewer's Mesh Cloak +7", nth: 0, kind: 'Focus' }, 'Some Gem Nobody Scraped', EXPORT_AT + 6_000)
  const f = sock(itemsFor(free)[1], 'Focus')
  assert.equal(socketText(f), 'Some Gem Nobody Scraped')
  assert.deepEqual(socketEffect(f), { effect: null, sure: false })
  // A note on a socket the readout read replaces that socket only.
  const over = noteSocket(read, { item: 'Fangol +10', nth: 0, kind: 'Proc' }, 'Fangol', EXPORT_AT + 7_000)
  assert.equal(over.entries.filter((e) => e.item === 'Fangol +10' && e.kind === 'Proc').length, 1)
  assert.equal(socketText(sock(itemsFor(over)[0], 'Proc')), 'Fangol: Fangol\'s Breath')
  // Forget: the socket reads unknown again.
  assert.equal(sock(itemsFor(forgetSocket(noted, cloakWorn))[1], 'Worn').content.state, 'unknown')
  // A later readout replaces the whole record, the note included.
  const again = recordOfReadout(bagReadout(CHECK, CARRY, EXPORT_AT + 600_000), EXPORT_AT + 600_000)
  assert.equal(sock(itemsFor(again)[1], 'Worn').content.state, 'unknown')
  assert.ok(again.entries.every((e) => e.by === 'bag' && e.at === EXPORT_AT + 600_000))
})

test('RE-READING replaces the old record: Fangol (Exaltation) put back in the Proc socket reads as Fangol, too high for a 46 pet', () => {
  const first = recordOfReadout(bagReadout(CHECK, CARRY, EXPORT_AT), EXPORT_AT)
  const later = rowsOf(BAG_EXPORT.replace('Earthen Blade (Exaltation)\t11602', 'Fangol (Exaltation)\t11621'))
  const at2 = EXPORT_AT + 3_600_000
  const second = recordOfReadout(bagReadout(CHECK, later, at2), at2)
  assert.notDeepEqual(second, first)
  const cand = petWornRows(CHECK, BY_KEY, second)[0].candidate!
  assert.deepEqual(procLine(cand.proc, 46), { text: "Proc: Fangol's Breath (Fangol) needs 50, pet 46", tooHigh: true })
  assert.equal(second.readAt, at2)
})

test('the bag chosen: the one holding most of the pet\'s items, then the emptier one; no bag holding any: nothing read', () => {
  const twoBags = [
    HEAD,
    item('General 2', 'Backpack', 17005, 8),
    item('General 2-Slot1', 'Fangol +10', 11621),
    item('General 2-Slot2', 'Rusty Short Sword', 5013),
    item('General 2-Slot3', 'Rusty Short Sword', 5013),
    item('General 3', 'Backpack', 17005, 8),
    item('General 3-Slot1', 'Fangol +10', 11621),
    item('General 3-Slot1-Slot10', 'Earthen Blade (Exaltation)', 11602)
  ].join('\n')
  assert.equal(bagReadout(CHECK, rowsOf(twoBags), 1).bag, 'General 3', 'a tie goes to the bag with fewer other items')
  const withCloak = twoBags + '\n' + item('General 2-Slot4', "Brewer's Mesh Cloak +7", 3001)
  assert.equal(bagReadout(CHECK, rowsOf(withCloak), 1).bag, 'General 2', 'two of the pet\'s items beat one')
  const none = bagReadout(CHECK, rowsOf([HEAD, item('General 1', 'Backpack', 17005, 8), item('General 1-Slot1', 'Rusty Short Sword', 5013)].join('\n')), 1)
  assert.deepEqual(none, { bag: null, found: [], missing: ['Fangol +10', "Brewer's Mesh Cloak +7"], took: [], entries: [], others: 0 })
  assert.equal(bagReadout(null, CARRY, 1).bag, null, 'no check: nothing to match')
  // A loose exaltation in the bag is no pet item, and an item at +2 has only its Focus and Click sockets open.
  const low = rowsOf([HEAD, item('Bank4', 'Large Bag', 17003, 8), item('Bank4-Slot1', 'Fangol +2', 11621), item('Bank4-Slot2', 'Fangol (Exaltation)', 11621)].join('\n'))
  const r = bagReadout({ ts: 1, items: [{ slot: 'Primary', name: 'Fangol +2' }] }, low, 1)
  assert.equal(r.bag, 'Bank4')
  assert.deepEqual(r.entries.map((e) => [e.kind, e.gem]), [['Focus', null], ['Click', null]])
})

test('two copies of one name on the pet: the first in the check takes the first in the bag', () => {
  const check: PetGearRead = { ts: 1, items: [{ slot: 'Fingers', name: 'Signet Ring of the Lost Crusader +5' }, { slot: 'Fingers', name: 'Signet Ring of the Lost Crusader +5' }] }
  const text = [
    HEAD,
    item('General 4', 'Backpack', 17005, 8),
    item('General 4-Slot1', 'Signet Ring of the Lost Crusader +5', 3002),
    item('General 4-Slot1-Slot9', 'Razing Sword of Skarlon (Exaltation)', 11634),
    item('General 4-Slot2', 'Signet Ring of the Lost Crusader +5', 3002)
  ].join('\n')
  const rec = recordOfReadout(bagReadout(check, rowsOf(text), 9), 9)
  const [a, b] = petWornRows(check, BY_KEY, rec)
  assert.deepEqual([a.candidate?.sockets?.nth, b.candidate?.sockets?.nth], [0, 1])
  assert.equal(a.candidate?.sockets?.noted.Worn?.exaltation, 'Razing Sword of Skarlon')
  assert.equal(b.candidate?.sockets?.noted.Worn?.exaltation, null)
})

test('the proc a note gives: an empty Proc socket is no proc; a name our data lacks is said so; no note leaves the base proc', () => {
  const rec = noteSocket(null, { item: 'Fangol +10', nth: 0, kind: 'Proc' }, null, 5)
  assert.equal(notedProc(FANGOL, notedSocketsFor(rec, 'Fangol +10', 0, BY_KEY), BY_KEY), null)
  assert.equal(petWornRows(CHECK, BY_KEY, rec)[0].candidate?.proc, null)
  assert.equal(procEmptied(petWornRows(CHECK, BY_KEY, rec)[0].candidate!), true, "Fangol's own proc is gone: say so")
  const cloakEmpty = noteSocket(null, { item: "Brewer's Mesh Cloak +7", nth: 0, kind: 'Proc' }, null, 5)
  assert.equal(procEmptied(petWornRows(CHECK, BY_KEY, cloakEmpty)[1].candidate!), false, 'a cloak never had a proc: no news')
  const free = noteSocket(null, { item: 'Fangol +10', nth: 0, kind: 'Proc' }, 'Mystery Blade', 5)
  assert.deepEqual(notedProc(FANGOL, notedSocketsFor(free, 'Fangol +10', 0, BY_KEY), BY_KEY), { exaltation: 'Mystery Blade', effect: 'not in the item data', reqLevel: undefined, socketed: true })
  assert.equal(notedProc(FANGOL, notedSocketsFor(null, 'Fangol +10', 0, BY_KEY), BY_KEY), undefined)
  assert.deepEqual(notedSocketsFor(rec, 'Fangol +10', 1, BY_KEY), {}, 'another copy of the name is another socket set')
})

test('the stored record: a kept one reads back, anything else is no record, bad entries are dropped', () => {
  const rec = recordOfReadout(bagReadout(CHECK, CARRY, EXPORT_AT), EXPORT_AT)
  assert.deepEqual(sanitizePetSockets(JSON.parse(JSON.stringify(rec)) as unknown), rec)
  assert.equal(sanitizePetSockets(null), null)
  assert.equal(sanitizePetSockets('x'), null)
  assert.equal(sanitizePetSockets({ readAt: 1 }), null)
  const mixed = sanitizePetSockets({ readAt: 'x', bag: 3, entries: [{ item: 'A', nth: 0, kind: 'Proc', gem: 'B', by: 'you', at: 1 }, { item: 'A', nth: 0, kind: 'Ornament', gem: 'B', by: 'you', at: 1 }, 7] })
  assert.deepEqual(mixed, { readAt: null, bag: null, missing: [], took: [], entries: [{ item: 'A', nth: 0, kind: 'Proc', gem: 'B', by: 'you', at: 1 }] })
})

test("the note's pick list: the donors our data has for that socket kind, by name", () => {
  assert.deepEqual(exaltNamesFor([...BY_KEY.values()], 'Proc'), ['Earthen Blade', 'Fangol'])
  assert.deepEqual(exaltNamesFor([...BY_KEY.values()], 'Worn'), ['Razing Sword of Skarlon'])
  assert.deepEqual(exaltNamesFor([...BY_KEY.values()], 'Focus'), [])
})

test("UNTIL THE NEXT EXPORT the readout's bag copies are the pet's: out of storage and the exaltations you own, so the pet's own exaltation is never offered to itself", () => {
  const r = bagReadout(CHECK, CARRY, EXPORT_AT)
  assert.deepEqual(r.took, [{ location: 'General 9-Slot1', item: 'Fangol +10' }])
  const rec = recordOfReadout(r, EXPORT_AT)
  const kept = withoutPetCopies(CARRY, rec, EXPORT_AT, CHECK)
  assert.ok(!kept.some((c) => c.location.startsWith('General 9-Slot1')), 'the Fangol +10 and its two exaltations go')
  assert.ok(kept.some((c) => c.location === 'General 9-Slot2' && c.name === 'Rusty Short Sword'), "the item that is not the pet's stays")
  assert.equal(kept.length, CARRY.length - 3)
  assert.ok(!ownedPetExaltations(kept, BY_KEY).some((g) => g.name === 'Earthen Blade'), "the pet's Earthen Blade is not an exaltation you own")
  // A newer export (the items given back), no readout, or a check that no longer names the item: rows as they are.
  assert.equal(withoutPetCopies(CARRY, rec, EXPORT_AT + 1, CHECK), CARRY)
  assert.equal(withoutPetCopies(CARRY, null, EXPORT_AT, CHECK), CARRY)
  assert.equal(withoutPetCopies(CARRY, rec, EXPORT_AT, { ts: 1, items: [{ slot: 'Back', name: "Brewer's Mesh Cloak +7" }] }), CARRY)
  assert.deepEqual(sanitizePetSockets(JSON.parse(JSON.stringify(rec)) as unknown)?.took, r.took)
})

/** The owner's trick of 2026-12-06 as the game wrote it: the pet's two items alone in General 10, a Darkwood Trunk. */
const TRICK_EXPORT = [
  HEAD,
  item('General 1', 'Backpack', 17005, 8),
  item('General 1-Slot1', 'Fangol +10', 11621),
  item('General 10', 'Darkwood Trunk', 17703, 10),
  item('General 10-Slot1', 'Fangol +10', 11621),
  empty('General 10-Slot1-Slot2'),
  empty('General 10-Slot1-Slot7'),
  empty('General 10-Slot1-Slot8'),
  item('General 10-Slot1-Slot9', 'Razing Sword of Skarlon (Exaltation)', 11634),
  item('General 10-Slot1-Slot10', 'Earthen Blade (Exaltation)', 11602),
  item('General 10-Slot2', "Brewer's Mesh Cloak +7", 1535),
  empty('General 10-Slot2-Slot7'),
  empty('General 10-Slot3')
].join('\r\n')

test('THE TRICK IS READ BY ITSELF (owner, 2026-12-06: "If the user does the trick ... use it"): one bag holding every pet item and nothing else', () => {
  const rows = rowsOf(TRICK_EXPORT)
  const r = bagReadout(CHECK, rows, EXPORT_AT)
  assert.equal(r.bag, 'General 10', 'the bag with both items, not the backpack with a spare Fangol')
  assert.equal(r.others, 0)
  assert.equal(autoReadoutDue(null, r, EXPORT_AT), true, 'no record yet: keep it')
  const kept = recordOfReadout(r, EXPORT_AT, true)
  assert.equal(kept.auto, true)
  assert.equal(sanitizePetSockets(JSON.parse(JSON.stringify(kept)) as unknown)?.auto, true)
  assert.equal(autoReadoutDue(kept, r, EXPORT_AT), false, 'already read')
  assert.equal(petWornRows(CHECK, BY_KEY, kept)[0].candidate?.proc?.exaltation, 'Earthen Blade', "his Fangol's proc is the exaltation in it")
  assert.equal(autoReadoutDue(kept, r, EXPORT_AT + 60_000), true, 'a newer export is read again')
  const note = noteSocket(kept, { item: 'Fangol +10', nth: 0, kind: 'Proc' }, 'Fangol', EXPORT_AT + 90_000)
  assert.equal(autoReadoutDue(note, r, EXPORT_AT + 60_000), false, 'a note made after the export is never overwritten')
})

test('NOT THE TRICK: a bag missing a pet item, or holding other things too, is left for the button', () => {
  const r = bagReadout(CHECK, CARRY, EXPORT_AT)
  assert.deepEqual([r.missing.length, r.others], [1, 1], 'the cloak is missing and a Rusty Short Sword sits beside Fangol')
  assert.equal(autoReadoutDue(null, r, EXPORT_AT), false)
  assert.equal(autoReadoutDue(null, bagReadout({ ts: 1, items: [] }, CARRY, EXPORT_AT), EXPORT_AT), false, 'an empty check reads nothing')
  assert.equal(autoReadoutDue(null, bagReadout(CHECK, rowsOf(TRICK_EXPORT), EXPORT_AT), null), false, 'no export time')
})

test('THE GAME REFUSED THE PROC: the line under the weapon is definite, without a count', () => {
  const worn = petWornRows(CHECK, BY_KEY, null)
  const fangol = worn[0].candidate!
  assert.deepEqual([...refusedProcIds(worn, 46, CHECK.ts + 5_000, CHECK.ts)], [fangol.id], "Fangol's Breath needs 50 on a 46 pet")
  assert.equal(refusedProcIds(worn, 46, CHECK.ts - 5_000, CHECK.ts).size, 0, 'said before the newest check: not about this gear')
  assert.equal(refusedProcIds(worn, 46, undefined, CHECK.ts).size, 0)
  assert.deepEqual(procLine(fangol.proc, 46, true), { text: "Proc: Fangol's Breath (base) needs 50, pet 46. Your pet cannot fire it: the game says so.", tooHigh: true })
  // Our data says the swapped Earthen Blade fires at 25, yet the game refuses: the weapon is still the one it means.
  const read = petWornRows(CHECK, BY_KEY, recordOfReadout(bagReadout(CHECK, rowsOf(TRICK_EXPORT), EXPORT_AT), EXPORT_AT))
  assert.deepEqual([...refusedProcIds(read, 20, CHECK.ts, CHECK.ts)], [read[0].candidate!.id], 'needs 25 on a 20 pet')
  assert.deepEqual([...refusedProcIds(read, 46, CHECK.ts, CHECK.ts)], [read[0].candidate!.id], 'no weapon too high by our data: every pet weapon with a proc')
  assert.equal(procLine(read[0].candidate!.proc, 46, true)?.text, 'Proc: Haste (Earthen Blade) needs 25, pet 46. Your pet cannot fire it: the game says so.')
})

// ---- fork #51: "The newest export has no bag holding your pet's items: do steps 1 and 2", after doing them ----

/** The export once the items are back on the pet: the bag is there, empty. */
const GIVEN_BACK = [HEAD, item('General 1', 'Backpack', 17005, 8), item('General 1-Slot1', 'Rusty Short Sword', 5013), item('General 10', 'Large Bag', 17003, 8), empty('General 10-Slot1')].join('\r\n')
const at = (min: number): number => EXPORT_AT + min * 60_000
const exp = (min: number, text: string): ExportRead => ({ at: at(min), rows: rowsOf(text) })
const checkOf = (min: number, ...names: string[]): PetGearRead => ({ ts: at(min), items: names.map((name) => ({ slot: 'Primary', name })) })
const WORN_NOW = CHECK.items.map((i) => i.name)

test('THE FOUR STEPS, the export typed again after the items went back: the one with the bag is still read', () => {
  // An old export and an old check of other gear; then steps 1 to 3, the command once more, and step 4.
  let seen = keepExport([], exp(-1_000, GIVEN_BACK))
  assert.equal(readoutFrom(checkOf(-2_000, 'Cap of Mending +4'), seen), null)
  seen = keepExport(seen, exp(0, TRICK_EXPORT))
  assert.equal(readoutFrom(checkOf(-2_000, 'Cap of Mending +4'), seen), null, 'the old check names other gear: nothing yet')
  seen = keepExport(seen, exp(2, GIVEN_BACK))
  const got = readoutFrom(checkOf(3, ...WORN_NOW), seen)
  assert.ok(got !== null, 'step 4 gives the bag of step 2')
  assert.deepEqual([got.at, got.r.bag, got.r.missing], [at(0), 'General 10', []])
  assert.equal(autoReadoutDue(null, got.r, got.at), true, 'and it is kept without a click')
  assert.equal(petWornRows(CHECK, BY_KEY, recordOfReadout(got.r, got.at, true))[0].candidate?.proc?.exaltation, 'Earthen Blade')
})

test('an earlier export counts only when its bag held EVERY item of the check; the newest wins when it has a bag', () => {
  const check = checkOf(3, ...WORN_NOW)
  assert.equal(readoutFrom(check, [exp(2, GIVEN_BACK), exp(0, BAG_EXPORT)]), null, 'a bag with one of the two, from before, is no readout')
  assert.equal(readoutFrom(check, [exp(2, BAG_EXPORT), exp(0, TRICK_EXPORT)])?.at, at(2))
  assert.equal(readoutFrom(null, [exp(0, TRICK_EXPORT)]), null)
})

test('the exports kept: newest first, the same one once, three at most', () => {
  const one = keepExport([], exp(0, TRICK_EXPORT))
  assert.equal(keepExport(one, exp(0, TRICK_EXPORT)), one, 'the same list, so nothing draws again')
  const many = [1, 2, 3].reduce((s2, m) => keepExport(s2, exp(m, GIVEN_BACK)), one)
  assert.deepEqual(many.map((e) => e.at), [at(3), at(2), at(1)])
})

test('WHY NO BAG COUNTS is said as it is, never "do steps 1 and 2" to a player whose pet check is the trouble', () => {
  const rows = rowsOf(TRICK_EXPORT)
  // Inventory clicked in the pet window while the pet was bare: the check is empty, the export is fine.
  assert.equal(noBagText(checkOf(1), rows, 'Dec 23, 07:30 PM'), 'Your last pet check (Dec 23, 07:30 PM) lists no items. Give them back to the pet, then do step 4.')
  // A check from before the items were upgraded.
  assert.equal(
    noBagText(checkOf(-60, "Brewer's Mesh Cloak +6", 'Fangol +9'), rows, 'Dec 20, 08:00 PM'),
    "Bag 10 holds Brewer's Mesh Cloak +7, but your last pet check (Dec 20, 08:00 PM) lists Brewer's Mesh Cloak +6. Do step 4 again."
  )
  // The items lie in the inventory's own slots.
  assert.equal(noBagText(CHECK, rowsOf([HEAD, item('General 3', 'Fangol +10', 11621)].join('\n')), 'x'), "Fangol +10 is in General 3, not inside a bag. Put your pet's items in one bag, then do step 2.")
  // Worn by the player is no pet item gone astray.
  assert.equal(noBagText(CHECK, rowsOf([HEAD, item('Primary', 'Fangol +10', 11621)].join('\n')), 'x'), "No bag in this export holds any of your pet's 2 items. Do steps 1 and 2 before you give them back.")
  // A spare at another +N is named as the closest, not taken for the pet's.
  assert.equal(
    noBagText(CHECK, rowsOf([HEAD, item('General 2', 'Backpack', 17005, 8), item('General 2-Slot1', 'Fangol +3', 11621)].join('\n')), 'Dec 5'),
    "No bag in this export holds any of your pet's 2 items. Do steps 1 and 2 before you give them back. Bag 2 holds Fangol +3, but your last pet check (Dec 5) lists Fangol +10."
  )
})

test("a bag in the Dragon's Hoard is a bag, as one in the bank is", () => {
  const r = bagReadout(CHECK, rowsOf(TRICK_EXPORT.replaceAll('General 10', 'Hoard 4')), EXPORT_AT)
  assert.deepEqual([r.bag, bagWords(r.bag ?? ''), r.missing], ['Hoard 4', "Dragon's Hoard 4", []])
  assert.deepEqual([bagWords('General 9'), bagWords('Bank3'), bagWords('SharedBank1')], ['Bag 9', 'Bank 3', 'Shared bank 1'])
})
