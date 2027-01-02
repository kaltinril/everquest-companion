// gapSpellFacts.ts reads the spell files without holding main, and keeps each answer until a file
// changes (a game patch). Every case is a real temp folder.

import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spellFactsFrom, spellFactsInFolder } from '../src/main/gapSpellFacts'

const row = (id: number, name: string): string => [String(id), name, ...Array.from({ length: 90 }, () => '0')].join('^')

// Enough rows that the scan takes several turns, with the asked spell last.
const FILLER = Array.from({ length: 12_000 }, (_, i) => row(i + 1, `Filler ${String(i)}`))
const TABLE = [...FILLER, row(20_000, 'Odium')].join('\r\n') + '\r\n'
const strings = (word: string): string => `20000^^^${word}^ staggers.^Gone.^\r\n`

test('the read gives up the turn, answers as the whole-text reader does, and is kept until a file changes', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'eqc-spellfacts-'))
  const str = join(dir, 'spells_us_str.txt')
  try {
    writeFileSync(join(dir, 'spells_us.txt'), TABLE)
    writeFileSync(str, strings('One.'))
    const when = new Date(2026, 9, 1)
    utimesSync(str, when, when)

    let turns = 0
    let reading = true
    const count = (): void => {
      turns += 1
      if (reading) setImmediate(count)
    }
    setImmediate(count)
    const pending = spellFactsInFolder(dir, ['Odium', 'Missing', 'constructor'])
    const first = await pending
    reading = false
    assert.ok(turns >= 5, `other work ran ${String(turns)} times during the read`)
    assert.deepEqual(first, spellFactsFrom(TABLE, strings('One.'), ['Odium', 'Missing', 'constructor']))
    assert.equal(first.Odium?.msgOnYou, 'One.')

    // Same size and time: the kept answer, under the name as this ask spells it.
    const size = statSync(str).size
    writeFileSync(str, strings('Two.'))
    utimesSync(str, when, when)
    assert.equal(statSync(str).size, size)
    assert.equal((await spellFactsInFolder(dir, [' ODIUM']))[' ODIUM']?.msgOnYou, 'One.')

    // A new time: read again.
    const later = new Date(2026, 9, 2)
    utimesSync(str, later, later)
    assert.equal((await spellFactsInFolder(dir, ['Odium'])).Odium?.msgOnYou, 'Two.')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
