// Fork issue #52: cons that draw no card, and nothing in the app that says why. The gates in one order,
// the line under the setting, and the ways a card was lost for good.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { conCardChipsOr, conCardIsPlayer } from '../src/shared/conCard'
import {
  conCardLastFor,
  conCardLastText,
  conCardMiss,
  conCardWithheld,
  newestCon,
  type ConCardGates,
  type ConCardLast
} from '../src/shared/conCardLast'
import { RESIST_AXES } from '../src/shared/resistTypes'
import { ResistLedgerStore } from '../src/main/resist/ledger'

const code = (path: string): string => readFileSync(new URL(`../src/main/${path}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n')
const OPEN: ConCardGates = { open: true, closed: false, hideKey: false, unseen: false }

test('a con is shown, or the first gate that stopped it is named', () => {
  assert.equal(conCardMiss(OPEN), null)
  assert.equal(conCardMiss({ ...OPEN, open: false, closed: true, unseen: true }), 'off')
  assert.equal(conCardMiss({ ...OPEN, closed: true, unseen: true }), 'closed')
  assert.equal(conCardMiss({ ...OPEN, hideKey: true, unseen: true }), 'hideKey')
  assert.equal(conCardMiss({ ...OPEN, unseen: true }), 'hidden')
})

test('hidden overlays do not cost the card: it is sent, and is there when they come back', () => {
  assert.deepEqual([null, 'off', 'closed', 'hideKey', 'hidden'].map((m) => conCardWithheld(m as ReturnType<typeof conCardMiss>)),
    [false, true, true, false, false])
})

test('a con refused as a player is known by being newer than the last one main decided', () => {
  const last: ConCardLast = { name: 'A bat', ts: 5_000, miss: null }
  const isPlayer = (n: string): boolean => conCardIsPlayer(n, (m) => m === 'Blugurg')
  assert.deepEqual(conCardLastFor(last, { name: 'A bat', ts: 5_000 }, isPlayer), last)
  assert.deepEqual(conCardLastFor(last, { name: 'Zzyrkhal', ts: 6_000 }, isPlayer), { name: 'Zzyrkhal', ts: 6_000, miss: 'player' })
  assert.deepEqual(conCardLastFor(null, { name: 'Zzyrkhal', ts: 6_000 }, isPlayer), { name: 'Zzyrkhal', ts: 6_000, miss: 'player' })
  // The same second: the log's stamps cannot order the two, the list can.
  assert.deepEqual(conCardLastFor(last, { name: 'Zzyrkhal', ts: 5_000 }, isPlayer), { name: 'Zzyrkhal', ts: 5_000, miss: 'player' })
  assert.deepEqual(conCardLastFor(last, { name: 'A rat', ts: 5_000 }, isPlayer), last)
  // A con out of the history: no card was owed, and none is claimed missing.
  assert.equal(conCardLastFor(null, { name: 'A bat', ts: 6_000 }, isPlayer), null)
  assert.equal(conCardLastFor(null, { name: 'Blugurg', ts: 6_000 }, isPlayer), null)
  assert.deepEqual(conCardLastFor(last, null, isPlayer), last)
})

test('the newest con is the latest one, wherever it stands in the list', () => {
  assert.equal(newestCon([]), null)
  assert.deepEqual(newestCon([{ mob: 'A bat', ts: 2 }, { mob: 'Zzyrkhal', ts: 9 }, { mob: 'A rat', ts: 5 }]), { name: 'Zzyrkhal', ts: 9 })
  // Two in one second: the list is in the order they came.
  assert.equal(newestCon([{ mob: 'A bat', ts: 9 }, { mob: 'Zzyrkhal', ts: 9 }])?.name, 'Zzyrkhal')
})

test('the line says which con, and why it drew no card', () => {
  const of = (miss: ConCardLast['miss']): string => conCardLastText({ name: 'A bat', ts: 1, miss })
  assert.equal(of(null), 'Last con: A bat. Its card was shown.')
  assert.match(of('closed'), /^Last con: A bat\. No card: you closed its card/)
  assert.match(of('hideKey'), /hide key/)
  assert.match(of('hidden'), /Hide overlays automatically/)
  assert.match(of('player'), /counts as a player/)
  assert.equal(conCardLastText(null), 'Last con: none since the app read your log.')
})

test('a resist read that throws costs the chips, never the card', () => {
  const errors: unknown[] = []
  const got = conCardChipsOr(() => { throw new RangeError('Maximum call stack size exceeded') }, (e) => errors.push(e))
  assert.deepEqual(got.chips.map((c) => [c.axis, c.tag, c.n]), RESIST_AXES.map((a) => [a, null, 0]))
  assert.equal(got.spellData, false)
  assert.equal(errors.length, 1)
})

test('a character with more resist rows than one call can take still gets every row', () => {
  const ledger = new ResistLedgerStore()
  const bucket = ledger.bucket('big')
  const spec = { mobKey: 'bat', mob: 'a bat', casterLevel: 50, mobLevel: 10 }
  // Rows straight into the bucket's map by distinct spells: what counts is how many there are.
  const rows = Array.from({ length: 200_000 }, (_, i) => ({ ...spec, spell: `s${String(i)}` }))
  assert.throws(() => { const out: unknown[] = []; out.push(...rows) }, RangeError)
  ;(bucket as unknown as { values: () => unknown[] }).values = () => rows
  assert.equal(ledger.allRows().length, 200_000)
  assert.doesNotMatch(code('ipc/resist.ts'), /push\(\.\.\.src\.rows\)/)
})

test('switching the card on, which is also how a reset opens it again, forgets the closes', () => {
  const toggle = code('ipc/windowControls.ts')
  assert.match(toggle, /const open = setOverlayOpen\(kind, !isOverlayOpen\(kind\)\)\n[^}]*if \(open && kind === 'conCard'\) forgetConCardCloses\(\)/)
  assert.match(code('conCard.ts'), /export function forgetConCardCloses\(\): void \{\s*closedAt\.clear\(\)/)
})

test('the first paint keeps what the strip already asked for, and a new window starts with no ask', () => {
  const windows = code('windows.ts')
  const ready = windows.slice(windows.indexOf("\n  w.on('ready-to-show'"), windows.indexOf('installOverlayBounds(kind, w)'))
  assert.equal((ready.match(/replayMouseMode\(kind\)/g) ?? []).length, 2)
  // The lock alone said "nothing to draw", which hid an opaque strip whose first card was already up.
  assert.doesNotMatch(ready, /applyOverlayLocked/)
  assert.match(windows, /overlayDesiredIgnore\[kind\] = undefined\n\s*overlayDesiredIdle\[kind\] = undefined/)
})
