// A resist ledger that will not parse is moved aside, and an earlier kept copy survives it.
//
// The ledger used to move onto one fixed name, and a rename replaces what is there. The ledger
// holds other characters' learned resists, which no log re-derives (main/userDataSeed.ts), so the
// second damaged file destroyed the only copy of the first.

import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fingerprint, loadUserLedgerFile } from '../src/main/resist/ledgerFile'
import { journalPath, LEDGER_SHAPE, readEngineState } from '../src/main/dataServer/stateJournal'
import { quarantinePathFor, quarantineSlots } from '../src/main/tornJson'

const roots: string[] = []
after(() => {
  for (const r of roots) rmSync(r, { recursive: true, force: true })
})

function ledgerPath(): string {
  const root = mkdtempSync(join(tmpdir(), 'resist-quarantine-'))
  roots.push(root)
  return join(root, 'resist-ledger.json')
}

test('a second damaged ledger does not replace the first kept copy', () => {
  const path = ledgerPath()
  writeFileSync(path, '{"version":1,"sources":[{"key":"first"')
  assert.equal(loadUserLedgerFile(path, 1).quarantinedPath, quarantinePathFor(path))

  writeFileSync(path, '{"version":1,"sources":[{"key":"second"')
  const again = loadUserLedgerFile(path, 1)

  assert.equal(readFileSync(quarantinePathFor(path), 'utf8'), '{"version":1,"sources":[{"key":"first"')
  assert.equal(again.quarantinedPath, quarantineSlots(path)[1])
  assert.equal(readFileSync(quarantineSlots(path)[1], 'utf8'), '{"version":1,"sources":[{"key":"second"')
  assert.ok(again.notice?.includes(quarantineSlots(path)[1]), 'the log line names where it went')
})

test('with every slot taken the first copy is still the one kept', () => {
  const path = ledgerPath()
  const slots = quarantineSlots(path)
  for (const slot of slots) writeFileSync(slot, `kept ${slot}`)
  writeFileSync(path, 'not json')

  const load = loadUserLedgerFile(path, 1)

  assert.equal(load.quarantinedPath, slots[slots.length - 1])
  assert.equal(readFileSync(slots[0], 'utf8'), `kept ${slots[0]}`)
  assert.equal(existsSync(path), false)
})

// THE SECOND LAUNCH. The engine does not write over a ledger it cannot read, but a MISSING one it
// starts afresh with the played character only, and deletes the journal. So what this read leaves at
// the path decides whether the other characters' learned resists survive.

const row = (mob: string): Record<string, unknown> => ({ mobKey: mob, spellKey: 'malosi', resist: 1, land: 1 })
const WHOLE = JSON.stringify({
  version: 3,
  sources: [
    { key: 'alt_server', rows: [row('a bat')] },
    { key: 'me_server', rows: [row('a rat')] },
    { key: 'zed_server', rows: [row('a wolf')] }
  ]
})
const keysAt = (path: string): string[] => readEngineState(path, LEDGER_SHAPE)?.doc.sources.map((s) => s.key) ?? []

test('a truncated ledger leaves its whole buckets at the path, and its own bytes kept aside', () => {
  const path = ledgerPath()
  const torn = WHOLE.slice(0, WHOLE.indexOf('a wolf'))
  writeFileSync(path, torn)

  const load = loadUserLedgerFile(path, 3)

  assert.deepEqual(load.sources.map((s) => s.key), ['alt_server', 'me_server'])
  assert.deepEqual(keysAt(path), ['alt_server', 'me_server'])
  assert.ok(readFileSync(path, 'utf8').startsWith('{"version":3,"sources":['), 'in the engine\'s own field order')
  assert.equal(readFileSync(quarantinePathFor(path), 'utf8'), torn)
  assert.equal(existsSync(`${path}.tmp`), false)
  assert.equal(loadUserLedgerFile(path, 3).notice, undefined, 'the next launch reads an ordinary file')
})

test('a padded ledger comes back as the text its journal names, so the journal still applies', () => {
  const path = ledgerPath()
  const frame = (json: string): string => `${fingerprint(json)} ${json}\n`
  const journal = frame(JSON.stringify({ journal: 1, base: fingerprint(WHOLE) })) + frame(JSON.stringify({ seq: 1, sources: [{ key: 'new_server', all: [row('an orc')] }] }))
  writeFileSync(path, WHOLE + '\0'.repeat(64))
  writeFileSync(journalPath(path), journal)

  const load = loadUserLedgerFile(path, 3)

  assert.equal(readFileSync(path, 'utf8'), WHOLE)
  assert.deepEqual(keysAt(path), ['alt_server', 'me_server', 'new_server', 'zed_server'])
  assert.equal(readFileSync(journalPath(load.quarantinedPath ?? ''), 'utf8'), journal, 'the journal is kept beside the torn copy')
})

test('a damaged ledger that cannot be copied aside is left exactly where it is', () => {
  const path = ledgerPath()
  const torn = WHOLE.slice(0, -40)
  writeFileSync(path, torn)
  // A directory on every slot: neither a copy nor a rename can land there.
  for (const slot of quarantineSlots(path)) mkdirSync(slot)

  const load = loadUserLedgerFile(path, 3)

  assert.equal(load.sources.length, 2)
  assert.equal(load.quarantinedPath, undefined)
  assert.equal(readFileSync(path, 'utf8'), torn)
})

test('a salvage that cannot be written leaves the torn file, and no copy to fill the slots', () => {
  const path = ledgerPath()
  const torn = WHOLE.slice(0, -40)
  writeFileSync(path, torn)
  mkdirSync(`${path}.tmp`)
  const load = loadUserLedgerFile(path, 3)
  assert.equal(load.sources.length, 2)
  assert.equal(readFileSync(path, 'utf8'), torn)
  assert.equal(existsSync(quarantinePathFor(path)), false)
})

test('a damaged ledger of a newer build is put back for that build, not emptied', () => {
  const path = ledgerPath()
  const newer = WHOLE.replace('"version":3', '"version":4')
  writeFileSync(path, `${newer}stale tail`)
  assert.deepEqual(loadUserLedgerFile(path, 3).sources, [])
  assert.equal(readFileSync(path, 'utf8'), newer)
})
