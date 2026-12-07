// THE ITEM WINDOW FIX OF THE RULERS OF KUNARK PATCH (2026-12-08 notes, Item Display window: "Fixed ...
// upgraded stats showing one point low"; plans/2026-12-08-patch-check.md). The +0 rules (itemUpgrade.ts)
// were read off the old windows, so from KUNARK_LAUNCH a +N window carries a note, and the page compare
// does not call a worked-back number exactly one above the page's a difference. Before launch nothing
// changes. Unit tests stand on TEST_DAY (2026-11-28) unless they set a day.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { setEraClock } from '../src/shared/eraScope'
import { WINDOW_FIX_NOTE } from '../src/shared/itemDelevel'
import { readItemWindow, type ItemWindowRead } from '../src/shared/itemWindow'
import { itemWindowDiff, type WikiItemSide } from '../src/shared/itemWindowDiff'

const DEC_7_LATE = new Date(2026, 11, 7, 23, 59, 59)
const DEC_9 = new Date(2026, 11, 9, 12, 0, 0)

function on(day: Date, fn: () => void): void {
  setEraClock(() => new Date(day.getTime()))
  try {
    fn()
  } finally {
    setEraClock(null)
  }
}

const WINDSTRIKER = ['Windstriker +10', 'Lore Equipped, No Trade', 'Class: RNG', 'Race: ALL', 'Range', 'Base Dmg: 90 Delay: 60', 'Strength: 15 Agility: 15']

test('a +N window read before launch is as it was: no fix note, no flag', () => {
  on(DEC_7_LATE, () => {
    const r = readItemWindow(WINDSTRIKER)
    assert.equal(r.tier, 10)
    assert.ok(r.baseStatsblock?.includes('DMG: 45<br>'))
    assert.equal(r.windowFixed, undefined)
    assert.ok(!(r.checks ?? []).includes(WINDOW_FIX_NOTE))
  })
})

test('a +N window read from launch still offers its +0 numbers, with the fix note and the flag', () => {
  on(DEC_9, () => {
    const r = readItemWindow(WINDSTRIKER)
    assert.ok(r.baseStatsblock?.includes('DMG: 45<br>'), 'the +0 offer stays')
    assert.equal(r.windowFixed, true)
    assert.equal(r.checks?.[1], WINDOW_FIX_NOTE)
    const plain = readItemWindow(['Windstriker', 'Lore Equipped, No Trade', 'Class: RNG', 'Race: ALL', 'Range', 'Base Dmg: 45 Delay: 60'])
    assert.equal(plain.windowFixed, undefined, 'a +0 window is not touched')
  })
})

const read = (statsblock: string, extra: Partial<ItemWindowRead> = {}): ItemWindowRead => ({ statsblock, unread: [], ...extra })
const page = (statsBlock: string): WikiItemSide => ({ page: 'Test Item', statsBlock })

test('the compare: a worked-back number one above the page is no difference only on a window read since the fix', () => {
  const wiki = page('\nMagic<br>\nAC: 17<br>\nSTR: +13<br>')
  const base = '\nMagic<br>\nAC: 18<br>\nSTR: +14<br>'
  // pre-Kunark (remove with the flag): the one-point gap is a difference
  assert.deepEqual(
    itemWindowDiff(wiki, read('\nMagic<br>\nAC: 19<br>\nSTR: +15<br>', { tier: 1, baseStatsblock: base })).map((d) => d.field),
    ['STR', 'AC']
  )
  // from launch: not a difference
  assert.deepEqual(itemWindowDiff(wiki, read('\nMagic<br>\nAC: 19<br>\nSTR: +15<br>', { tier: 1, baseStatsblock: base, windowFixed: true })), [])
  // a bigger gap, or one below the page, still is
  const far = '\nMagic<br>\nAC: 19<br>\nSTR: +12<br>'
  assert.deepEqual(
    itemWindowDiff(wiki, read('\nMagic<br>\nAC: 21<br>\nSTR: +13<br>', { tier: 1, baseStatsblock: far, windowFixed: true })).map((d) => [d.field, d.game]),
    [
      ['STR', '+12'],
      ['AC', '19']
    ]
  )
})
