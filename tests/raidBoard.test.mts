// RAID TARGETS REDESIGN (owner approved the List / Tile mockup, 2026-12-11): the layout rules (the stored
// view, the zone sections, the zone count in the mode's reading, the overlay's side), what one entry says
// in either view (bossCard.ts), and the detail panel's hover / pin rules (detailStore.ts).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { KillTierRun, RaidTarget } from '../src/shared/types.ts'
import type { TargetStatus } from '../src/renderer/src/features/bosses/bossStatus.ts'
import { BOSS_LAYOUT_KEY, overlaySide, parseBossLayout, zoneCount, zoneSections } from '../src/renderer/src/features/bosses/raidBoard.ts'
import { CHIP_NAME_MAX, bossInitials, chipName, tierWord, chipFacts, entryTitle, killCountText, killDateTitle, mobTargetForStatus } from '../src/renderer/src/features/bosses/bossCard.ts'
import { raidVoidlingFor, voidlingLine, voidlingShort } from '../src/renderer/src/features/bosses/raidEras.ts'
import { LOCKOUT_RESET_HOUR, LOCKOUT_RESET_WEEKDAY, resetSentence } from '../src/renderer/src/features/bosses/lockout.ts'
import { TIER_STYLES, OPEN_WORLD_STYLE } from '../src/renderer/src/lib/tierChip.ts'
import { voidlingSpots } from '../src/shared/voidlings.ts'
import { readFileSync } from 'node:fs'
import type { BossData } from '../src/shared/types.ts'
import { PREVIEW_GRACE_MS, createDetailStore, shownBoss, type DetailTimers } from '../src/renderer/src/features/bosses/detailStore.ts'

const run = (count: number, ts: number): KillTierRun => ({ count, firstTs: ts, lastTs: ts, credited: count, lastCreditedTs: ts }) as KillTierRun

function status(name: string, category: string, tiers: Record<number, KillTierRun> = {}): TargetStatus {
  const runs = Object.entries(tiers)
  const killed = runs.length > 0
  const counts = runs.map(([, r]) => r.count)
  return {
    target: { name, category, match: [name] } as RaidTarget,
    killed,
    bestTier: killed ? Math.max(...runs.map(([t]) => Number(t))) : 0,
    count: counts.reduce((a, b) => a + b, 0),
    firstTs: killed ? Math.min(...runs.map(([, r]) => r.firstTs)) : 0,
    lastTs: killed ? Math.max(...runs.map(([, r]) => r.lastTs)) : 0,
    credited: counts.reduce((a, b) => a + b, 0),
    tiers
  }
}

test('the stored layout: only "list" is List; absent or anything else is Tile (the look the tab had)', () => {
  assert.equal(BOSS_LAYOUT_KEY, 'eq.bossView')
  assert.equal(parseBossLayout('list'), 'list')
  assert.equal(parseBossLayout('tile'), 'tile')
  assert.equal(parseBossLayout(null), 'tile')
  assert.equal(parseBossLayout('grid'), 'tile')
})

test('zone sections follow the era order, an unlisted zone last, rows in roster order', () => {
  const list = [status('Innoruuk', 'Plane of Hate'), status('Mystery', 'Elsewhere'), status('Lord Nagafen', 'Open World'), status('Dread', 'Plane of Fear'), status('Lady Vox', 'Open World')]
  const out = zoneSections('classic', list)
  assert.deepEqual(out.map((z) => z.category), ['Open World', 'Plane of Fear', 'Plane of Hate', 'Elsewhere'])
  assert.deepEqual(out[0].rows.map((s) => s.target.name), ['Lord Nagafen', 'Lady Vox'])
  assert.deepEqual(zoneSections('kunark', [status('Trakanon', 'Sebilis'), status('Faydedar', 'Lake of Ill Omen')]).map((z) => z.category), ['Lake of Ill Omen', 'Sebilis'])
})

test('a zone count follows the mode: defeated on Overall, locked this week on This Week', () => {
  const rows = [status('A', 'Z', { 2: run(1, 100) }), status('B', 'Z', { 4: run(3, 200) }), status('C', 'Z')]
  assert.equal(zoneCount(rows), '2/3')
  // This Week: only B is locked, whatever A's all-time kill says.
  assert.equal(zoneCount(rows, (s) => (s.target.name === 'B' ? [{ tier: 4, ts: 200 }] : [])), '1/3')
  assert.equal(zoneCount([], () => []), '0/0')
})

test('the List overlay docks away from the pointer', () => {
  assert.equal(overlaySide(100, 1280), 'right')
  assert.equal(overlaySide(1000, 1280), 'left')
})

test('the entry chip: Overall = highest tier ever, else "not defeated"; This Week = highest lock, else "open"', () => {
  const killed = status('A', 'Z', { 1: run(1, 100), 3: run(2, 200) })
  assert.deepEqual([chipFacts(killed).on, chipFacts(killed).label], [true, 'D3'])
  const never = status('B', 'Z')
  assert.deepEqual([chipFacts(never).on, chipFacts(never).label], [false, 'not defeated'])
  assert.deepEqual([chipFacts(killed, []).on, chipFacts(killed, []).label], [false, 'open'])
  const week = chipFacts(killed, [{ tier: 0, ts: 1 }, { tier: 1, ts: 2 }])
  assert.deepEqual([week.on, week.label], [true, 'D1'])
  // the off-ladder kills keep their chips (JOS-166)
  assert.equal(chipFacts(status('C', 'Z', { [-1]: run(1, 5) })).label, 'OW')
})

test('what an entry says: the date hover, the count, the title, the initials, the mob page it opens', () => {
  const one = status('A', 'Z', { 2: run(1, Date.UTC(2026, 11, 9, 20)) })
  assert.match(killDateTitle(one), /^Defeated /)
  const many = status('B', 'Z', { 1: run(1, Date.UTC(2026, 7, 1)), 4: run(5, Date.UTC(2026, 11, 9)) })
  assert.match(killDateTitle(many), /^First .+ · Last /)
  assert.equal(killCountText(1), '1 kill')
  assert.equal(killCountText(12), '12 kills')
  // bosses-week.e2e reads the name back as the text before " - "
  assert.equal(entryTitle('Lord Nagafen').split(' - ')[0], 'Lord Nagafen')
  assert.equal(bossInitials('Queen Velazul Di`Zok'), 'QV')
  assert.equal(bossInitials('Lord Nagafen'), 'LN')
  assert.deepEqual(mobTargetForStatus(many), { mob: 'B', kill: { count: 6, bestTier: 4, firstTs: many.firstTs, lastTs: many.lastTs } })
  assert.deepEqual(mobTargetForStatus(status('C', 'Z')), { mob: 'C', kill: undefined })
})

/** Timers the test fires by hand. */
function fakeTimers(): DetailTimers & { fire: () => void; pending: () => number } {
  const live = new Map<number, () => void>()
  let next = 1
  return {
    set: (fn, ms) => {
      assert.equal(ms, PREVIEW_GRACE_MS)
      live.set(next, fn)
      return next++
    },
    clear: (h) => {
      live.delete(h as number)
    },
    fire: () => {
      const fns = [...live.values()]
      live.clear()
      for (const fn of fns) fn()
    },
    pending: () => live.size
  }
}

test('List: hovering an i previews it; leaving closes after the grace unless the pointer reaches the panel', () => {
  const t = fakeTimers()
  const store = createDetailStore(t)
  let changes = 0
  store.subscribe(() => changes++)
  store.enter('Innoruuk', 'left')
  assert.equal(shownBoss(store.get()), 'Innoruuk')
  assert.equal(store.get().side, 'left')
  store.leave(false)
  store.hold() // the pointer reached the panel in time
  t.fire()
  assert.equal(shownBoss(store.get()), 'Innoruuk')
  store.leave(false)
  t.fire()
  assert.equal(shownBoss(store.get()), null)
  assert.ok(changes >= 2)
})

test('a click pins; a second click unpins; the close clears both; a pin keeps the overlay side', () => {
  const t = fakeTimers()
  const store = createDetailStore(t)
  store.togglePin('Trakanon', 'right')
  assert.deepEqual(store.get(), { hover: 'Trakanon', pinned: 'Trakanon', side: 'right' })
  // previewing another boss while pinned shows it, on the pinned side, then falls back to the pin
  store.enter('Faydedar', 'left')
  assert.equal(shownBoss(store.get()), 'Faydedar')
  assert.equal(store.get().side, 'right')
  store.leave(false)
  t.fire()
  assert.equal(shownBoss(store.get()), 'Trakanon')
  store.togglePin('Trakanon')
  assert.equal(store.get().pinned, null)
  store.togglePin('Dread')
  store.close()
  assert.deepEqual([store.get().hover, store.get().pinned], [null, null])
})

test('Tile: the panel is sticky while nothing is pinned, and goes back to the pin when one is', () => {
  const t = fakeTimers()
  const store = createDetailStore(t)
  store.enter('Dread')
  store.leave(true)
  assert.equal(t.pending(), 0)
  assert.equal(shownBoss(store.get()), 'Dread')
  store.togglePin('Terror')
  store.enter('Fright')
  store.leave(true)
  t.fire()
  assert.equal(shownBoss(store.get()), 'Terror')
})

test('a dense row shortens the voidling line only when it stands in the boss zone itself', () => {
  const v = { zone: 'The Ruins of Sebilis', loc: [-1327, 93.08, -176.12] as [number, number, number], source: 'x' }
  assert.equal(voidlingShort(v, 'The Ruins of Sebilis'), 'Voidling /loc -1327, 93')
  assert.equal(voidlingShort({ ...v, zone: 'The Dreadlands' }, "Karnor's Castle"), voidlingLine({ ...v, zone: 'The Dreadlands' }))
  assert.equal(voidlingShort({ zone: 'Paineel', source: 'x' }, 'Paineel'), 'Voidling: Paineel (no /loc yet)')
})

test('pin pins whatever was pinned (the Tile notepad opens the note in the panel)', () => {
  const store = createDetailStore(fakeTimers())
  store.togglePin('Dread')
  store.pin('Terror')
  assert.deepEqual([store.get().hover, store.get().pinned], ['Terror', 'Terror'])
  store.pin('Terror')
  assert.equal(store.get().pinned, 'Terror')
})

test('the kill facts name the tier once: the chip says D1, the words say Awakened', () => {
  assert.equal(tierWord(TIER_STYLES[1]), 'Awakened')
  assert.equal(tierWord(TIER_STYLES[4]), 'Refined')
  assert.equal(tierWord(OPEN_WORLD_STYLE), 'Open world · no lockout')
})

test('the reset sentence is spelled from the lockout constants', () => {
  const s = resetSentence({ start: 0, now: 0, next: (3 * 1440 + 18 * 60) * 60_000 })
  const day = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][LOCKOUT_RESET_WEEKDAY]
  const hour = LOCKOUT_RESET_HOUR % 12 === 0 ? 12 : LOCKOUT_RESET_HOUR % 12
  assert.equal(s, `weekly, resets ${day} ${String(hour)} ${LOCKOUT_RESET_HOUR < 12 ? 'AM' : 'PM'} PT (in 3d 18h)`)
})

test('classic voidlings: a boss shares the voidling a roster target in the SAME ZONE names; Open World never shares', () => {
  const roster = (JSON.parse(readFileSync(new URL('../src/renderer/src/data/eqlegends/bosses.json', import.meta.url), 'utf8')) as BossData).targets
  const spots = voidlingSpots(null)
  const by = (n: string): (typeof roster)[number] => roster.find((t) => t.name === n) as (typeof roster)[number]
  const cazic = raidVoidlingFor(by('Cazic Thule'), spots, roster)
  assert.ok(cazic !== undefined, 'the Fear raid has a voidling (seed)')
  assert.deepEqual(raidVoidlingFor(by('Dread'), spots, roster), cazic)
  assert.equal(raidVoidlingFor(by('Dread'), spots), undefined, 'without the roster, no fallback')
  // the four Open World bosses are four zones: each its own voidling or none, never a neighbour's
  const ow = roster.filter((t) => t.category === 'Open World').map((t) => raidVoidlingFor(t, spots, roster)?.zone)
  assert.equal(new Set(ow.filter(Boolean)).size, ow.filter(Boolean).length)
})

test('a Comfortable drop chip keeps the full name up to the cap, then ends in an ellipsis', () => {
  assert.equal(chipName('Red Dragon Scales'), 'Red Dragon Scales')
  const long = 'Shield of the Ancient Wyrm Lord'
  assert.equal(chipName(long).length <= CHIP_NAME_MAX, true)
  assert.ok(chipName(long).endsWith('…') && long.startsWith(chipName(long).slice(0, -1)))
})
