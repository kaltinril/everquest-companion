// A CARD KNOWS WHAT THE LOG HAS SAID SINCE THE LAUNCH (review finding CQ-1; owner, 2027-01-01: "con
// information should update if we get new information").
//
// The engine files every resist and hands out the rows that moved (`resist.changes`; its own half is
// engine/crates/engined/src/resist_changes_tests.rs and tests/state.rs). These drive the app's half
// the way the app does: pages in, the one profile builder out.

import test from 'node:test'
import assert from 'node:assert/strict'
import { ResistLedgerStore } from '../src/main/resist/ledger'
import { LiveResistLedger, isResistRow, withSpellings, type ResistPage } from '../src/main/resist/liveLedger'
import { EVERY_MS, SETTLE_MS, createLiveSync } from '../src/main/resist/liveSync'
import { mobResistProfile } from '../src/main/resist/profile'
import { conCardChips } from '../src/shared/conCard'
import { fullDamageRefs } from '../src/shared/resistDamage'
import { unobservableSpells } from '../src/shared/resistModel'
import type { ResistRow } from '../src/shared/resistTypes'
import { cardReduce, type CardState } from '../src/renderer/src/overlay/cardQueue'
import { SPELLS, blank } from './resistFixtures.mts'

const ME = 'primitive_freeport'
const OTHER = 'second_bertox'
const MOB = 'a test mob'

const row = (over: Partial<ResistRow> = {}): ResistRow =>
  blank({ mobKey: MOB, spellKey: 'test hold', family: 'cast', week: '2026-W50', ...over })

const page = (source: string, rows: ResistRow[], over: Partial<ResistPage> = {}): ResistPage => ({
  source,
  cursor: `${source}:${String(rows.length)}`,
  reset: false,
  more: false,
  rows,
  ...over
})

/** A ledger as the launch reads it off the file. */
function launched(buckets: Record<string, ResistRow[]>, keepHeld?: (source: string) => boolean): LiveResistLedger {
  const store = new ResistLedgerStore()
  for (const [key, rows] of Object.entries(buckets)) store.bucket(key).seed(rows)
  return new LiveResistLedger(store, keepHeld)
}

/** The magic chip of this mob's con card: [observations, resisted], which is what the card counts. */
function chip(ledger: LiveResistLedger, mob = MOB): { n: number; tag: string | null } {
  const profile = mobResistProfile(mob, {
    rowsFor: (display) => ledger.store.rowsFor(display, 'baseline'),
    spells: () => SPELLS,
    levelOf: () => ({ level: 50, lo: 50, hi: 50, from: 'con' }),
    viewerLevel: () => 50,
    unobservable: () => ledger.unobservable(),
    damageModes: () => ledger.damageRefs(),
    frozenAt: () => null,
    includeNpcCasters: () => true,
    spellStatus: () => ({ state: 'ok', path: '' }),
    newestWeek: () => ledger.store.newestWeek()
  })
  const magic = conCardChips(profile).find((c) => c.axis === 'magic')
  assert.ok(magic)
  return { n: magic.n, tag: magic.tag }
}

test('a resist cast while playing is on the card without a restart', () => {
  const ledger = launched({ [ME]: [row({ land: 3 })] })
  assert.equal(chip(ledger).n, 3)
  ledger.take(page(ME, [row({ land: 3 })], { reset: true }))
  const moved = ledger.take(page(ME, [row({ land: 3, resist: 40 })]))
  assert.deepEqual([...moved], [MOB])
  assert.equal(chip(ledger).n, 43)
  assert.equal(chip(ledger).tag, 'very resistant')
  // A mob never met before, too.
  ledger.take(page(ME, [row({ mobKey: 'a new mob', land: 2 })]))
  assert.equal(chip(ledger, 'a new mob').n, 2)
})

test('the same log read again counts once, however often and in whatever pages it comes', () => {
  const rows = [row({ land: 3 }), row({ spellKey: 'test hold b', resist: 2 })]
  const ledger = launched({ [ME]: rows })
  for (let launch = 0; launch < 3; launch++) {
    const first = ledger.take(page(ME, rows.slice(0, 1), { reset: true, more: true }))
    assert.equal(first.size, 0)
    assert.equal(chip(ledger).n, 5, 'half a bucket is never shown')
    assert.equal(ledger.take(page(ME, rows.slice(1))).size, 0, 'and nothing moved')
  }
  // The same page taken twice, and one row in two pages.
  ledger.take(page(ME, [row({ land: 4 })]))
  ledger.take(page(ME, [row({ land: 4 })]))
  assert.equal(chip(ledger).n, 6)
})

test('a switch replaces the new character only, and every other bucket is still counted', () => {
  const archived = `archive:${ME}-1`
  const ledger = launched({ [ME]: [row({ land: 3 })], [OTHER]: [row({ land: 10 })], [archived]: [row({ land: 100 })] })
  ledger.take(page(ME, [row({ land: 5 })], { reset: true }))
  assert.equal(chip(ledger).n, 115)
  // The other character's log, read again with one more cast in it.
  ledger.take(page(OTHER, [row({ land: 11 })], { reset: true }))
  assert.equal(chip(ledger).n, 116, 'mine keep what this session taught')
  ledger.take(page(OTHER, [row({ land: 12 })]))
  assert.equal(chip(ledger).n, 117)
  // And back.
  ledger.take(page(ME, [row({ land: 5 })], { reset: true }))
  assert.equal(chip(ledger).n, 117)
})

test('a log archived in this run does not cost the card what the archived lines taught', () => {
  let moved = false
  const ledger = launched({ [ME]: [row({ land: 50 })] }, () => moved)
  ledger.take(page(ME, [row({ land: 50 })], { reset: true }))
  moved = true
  // Still the same attach: the engine holds the archived lines and the new ones.
  ledger.take(page(ME, [row({ land: 51 })]))
  assert.equal(chip(ledger).n, 51)
  // A switch away and back reads the short new log.
  ledger.take(page(ME, [row({ land: 1 })], { reset: true }))
  ledger.take(page(ME, [row({ land: 2 })]))
  assert.equal(chip(ledger).n, 51)
})

test('the verdicts taken over the whole ledger follow the rows, and agree with a full pass', () => {
  const nuke = (level: number, dmg: Record<string, number>, mobKey = MOB): ResistRow =>
    row({ mobKey, spellKey: 'test nuke', casterLevel: level, dmg })
  const unseen = ['mob a', 'mob b', 'mob c'].map((mobKey) => row({ mobKey, spellKey: 'test hold b', resist: 5 }))
  const ledger = launched({ [ME]: [...unseen, nuke(50, { 150: 9 }), nuke(51, { 160: 9 })], [OTHER]: [row({ land: 1 })] })
  const agree = (): void => {
    const all = ledger.store.allRows()
    assert.deepEqual([...ledger.unobservable()].sort(), [...unobservableSpells(all)].sort())
    assert.deepEqual(new Map([...ledger.damageRefs()].sort()), new Map([...fullDamageRefs(all)].sort()))
  }
  agree()
  assert.ok(ledger.unobservable().has('test hold b'))
  // It lands once: no longer a spell whose landings cannot be seen.
  ledger.take(page(ME, [row({ mobKey: 'mob a', spellKey: 'test hold b', resist: 5, land: 1 })]))
  assert.ok(!ledger.unobservable().has('test hold b'))
  agree()
  ledger.take(page(ME, [nuke(50, { 150: 9, 200: 40 })]))
  agree()
  // A bucket read again without one of its rows.
  ledger.take(page(ME, [...unseen, nuke(50, { 150: 9 })], { reset: true }))
  agree()
})

test('a row the app cannot file is not one, and a card hears under every spelling of its mob', () => {
  assert.ok(isResistRow(row()))
  for (const bad of [null, {}, { ...row(), dmg: null }, { ...row(), mobKey: 4 }]) assert.ok(!isResistRow(bad))
  assert.deepEqual(withSpellings(new Set(['cazic-thule']), () => ['cazic thule', 'cazic-thule']).sort(), ['cazic thule', 'cazic-thule'])
})

/** A sync over a scripted engine, with the timers in the test's hands. */
function rig(ledger: LiveResistLedger | null, pages: (ResistPage | null)[]) {
  const asked: (string | undefined)[] = []
  const moved: string[][] = []
  const timers: { fn: () => void; ms: number }[] = []
  const sync = createLiveSync({
    ledger: () => ledger,
    ask: (since) => {
      asked.push(since)
      return Promise.resolve(pages.shift() ?? null)
    },
    moved: (keys) => moved.push([...keys]),
    later: (fn, ms) => timers.push({ fn, ms })
  })
  const fire = async (): Promise<void> => {
    timers.shift()?.fn()
    await sync.pull()
    await new Promise((r) => setImmediate(r))
  }
  return { sync, asked, moved, timers, fire }
}

test('a pull takes every page, and callers that overlap share it', async () => {
  const ledger = launched({})
  const r = rig(ledger, [page(ME, [row({ land: 1 })], { reset: true, more: true, cursor: 'a' }), page(ME, [row({ mobKey: 'b', land: 1 })], { cursor: 'b' })])
  await Promise.all([r.sync.pull(), r.sync.pull()])
  assert.deepEqual(r.asked, [undefined, 'a'])
  assert.deepEqual(r.moved, [[MOB, 'b']])
  await r.sync.pull()
  assert.deepEqual(r.asked.slice(2), ['b'], 'the engine could not answer, and the next pull asks from the same place')
  assert.equal(r.moved.length, 1)
})

test('lines bring at most one look per beat, one more after they stop, and none when quiet', async () => {
  const r = rig(launched({}), [])
  for (let i = 0; i < 50; i++) r.sync.noteMoved()
  assert.deepEqual(r.timers.map((t) => t.ms), [EVERY_MS])
  await r.fire()
  assert.deepEqual(r.timers.map((t) => t.ms), [SETTLE_MS])
  // A line in the meantime: the next beat, not the long wait.
  r.sync.noteMoved()
  assert.deepEqual(r.timers.map((t) => t.ms), [SETTLE_MS, EVERY_MS])
  const before = r.asked.length
  r.timers.shift()?.fn()
  assert.equal(r.asked.length, before, 'the wait it replaced does nothing')
  await r.fire()
  await r.fire()
  assert.equal(r.timers.length, 0)
})

test('nothing is asked before the file has been read', async () => {
  const r = rig(null, [page(ME, [])])
  await r.sync.pull()
  assert.equal(r.asked.length, 0)
})

test('new numbers change the card on screen, leave its clock alone, and never bring one back', () => {
  interface Card { id: string; text: string }
  const up: CardState<Card>[] = cardReduce<Card>([], { type: 'show', payload: { id: MOB, text: 'old' }, holdMs: 8_000, cap: 1 })
  const later = cardReduce<Card>(up, { type: 'tick', dtMs: 5_000 })
  const updated = cardReduce<Card>(later, { type: 'update', payload: { id: MOB, text: 'new' } })
  assert.deepEqual(updated, [{ ...later[0], payload: { id: MOB, text: 'new' } }])
  assert.equal(updated[0]?.remainingMs, 3_000)
  assert.deepEqual(cardReduce<Card>([], { type: 'update', payload: { id: MOB, text: 'new' } }), [])
})
