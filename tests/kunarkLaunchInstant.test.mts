// THE KUNARK FLAG IS ONE INSTANT (owner, 2026-12-07: "make the flag change from midnight to the START time
// of the upgrade/outage"): 2026-12-08 06:00 PST = 14:00 UTC, the moment the official notice says the
// servers come down. The same for every player whatever the PC's zone. Run under several TZ values
// (America/Los_Angeles, America/New_York, UTC) to prove it: nothing here may depend on the zone.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { KUNARK_LAUNCH, kunarkLiveAt, maxCharacterLevel, maxItemTier } from '../src/shared/planner/statCaps'
import { parseEqTimestamp } from '../src/shared/spellKey'

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const two = (n: number): string => String(n).padStart(2, '0')

/** The stamp EverQuest would write at `ms` on this PC: its own wall clock, no zone. */
function stampAt(ms: number): string {
  const d = new Date(ms)
  const time = `${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}`
  return `${WEEKDAYS[d.getDay()]} ${MONTHS[d.getMonth()]} ${two(d.getDate())} ${time} ${String(d.getFullYear())}`
}

test('the flag is 2026-12-08 14:00:00 UTC (06:00 PST, 09:00 EST), whatever zone the test runs in', () => {
  assert.equal(KUNARK_LAUNCH.toISOString(), '2026-12-08T14:00:00.000Z')
  assert.equal(KUNARK_LAUNCH.getTime(), 1_796_738_400_000, 'the engine copy, epoch.rs KUNARK_LAUNCH_MS')
  assert.equal(kunarkLiveAt(KUNARK_LAUNCH.getTime() - 1), false)
  assert.equal(kunarkLiveAt(KUNARK_LAUNCH), true)
  assert.equal(kunarkLiveAt(Date.parse('2026-12-08T05:59:59-08:00')), false, '05:59:59 PST')
  assert.equal(kunarkLiveAt(Date.parse('2026-12-08T06:00:00-08:00')), true, '06:00 PST')
  assert.equal(kunarkLiveAt(Date.parse('2026-12-08T08:59:59-05:00')), false, '08:59:59 EST')
  assert.equal(kunarkLiveAt(Date.parse('2026-12-08T09:00:00-05:00')), true, '09:00 EST')
  assert.equal(kunarkLiveAt(new Date(2026, 11, 8, 0, 0, 0)), false, 'local midnight of Dec 8 is no longer the switch')
})

test('the level and item tier caps move at the instant', () => {
  const eve = new Date(KUNARK_LAUNCH.getTime() - 1000)
  assert.equal(maxCharacterLevel(eve), 50)
  assert.equal(maxCharacterLevel(KUNARK_LAUNCH), 55)
  assert.equal(maxItemTier(eve), 10)
  assert.equal(maxItemTier(KUNARK_LAUNCH), 11)
})

test("a log line's local stamp reads into the same instant on this PC: its last pre-launch second is pre-Kunark", () => {
  const at = stampAt(KUNARK_LAUNCH.getTime())
  const before = stampAt(KUNARK_LAUNCH.getTime() - 1000)
  assert.equal(parseEqTimestamp(at), KUNARK_LAUNCH.getTime(), `${at} on this PC`)
  assert.equal(kunarkLiveAt(parseEqTimestamp(before)), false, before)
  assert.equal(kunarkLiveAt(parseEqTimestamp(at)), true, at)
})
