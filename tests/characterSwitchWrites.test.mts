// An edit made while main is switching character stays with the character the page shows. The switch
// is synchronous in main (session.ts `tailCharacter`), so an edit the page sent before the switch's
// `onCharacter` push reached it is handled with the NEW character active. Driven through the real
// preload bridge, handlers, session and store; only Electron's two ends are stubbed, and the push is
// delivered by hand so the window between the two can be stood in.

import { after, test } from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { CharacterRef } from '../src/shared/types'

const base = mkdtempSync(join(tmpdir(), 'eqc-switchwrites-'))
const root = join(base, 'EverQuest Legends')
const userData = join(base, 'user')
mkdirSync(join(root, 'Logs'), { recursive: true })
mkdirSync(userData)
// Two characters, on two servers: two names on one server are one character (shared/characterAliases.ts).
const SERVER: Record<string, string> = { Aaa: 'oggok', Aab: 'oggok', Bbb: 'tunare' }
const log = (name: string): string => join(root, 'Logs', `eqlog_${name}_${SERVER[name]}.txt`)
for (const name of Object.keys(SERVER)) writeFileSync(log(name), '[Wed Dec 23 19:00:00 2026] Welcome to EverQuest Legends!\r\n')
const saved = { EQ_INSTALL_DIR: process.env.EQ_INSTALL_DIR, EQ_LOG_PATH: process.env.EQ_LOG_PATH }
process.env.EQ_INSTALL_DIR = root
delete process.env.EQ_LOG_PATH
after(() => {
  for (const [k, v] of Object.entries(saved)) {
    if (v === undefined) Reflect.deleteProperty(process.env, k)
    else process.env[k] = v
  }
  rmSync(base, { recursive: true, force: true })
})

interface Wire {
  handlers: Map<string, (...args: unknown[]) => unknown>
  listeners: Map<string, ((...args: unknown[]) => void)[]>
  window: Record<string, unknown>
  /** The page a request came from, as main answers it. */
  page: { send: (channel: string, ...args: unknown[]) => void }
}
const wire: Wire = {
  handlers: new Map(),
  listeners: new Map(),
  window: {},
  page: {
    send: (channel, ...args) => {
      for (const fn of wire.listeners.get(channel) ?? []) fn({}, ...args)
    }
  }
}
;(globalThis as { eqcWire?: Wire }).eqcWire = wire
const STUBS: Record<string, string> = {
  electron: `const w = globalThis.eqcWire
    const fixed = { getPath: () => ${JSON.stringify(userData)}, getAppPath: () => ${JSON.stringify(base)}, isPackaged: false, getVersion: () => '0.0.0', getName: () => 'eqc-test' }
    module.exports = {
      app: new Proxy(fixed, { get: (t, k) => (k in t ? t[k] : () => undefined) }),
      BrowserWindow: { getAllWindows: () => [] },
      ipcMain: { handle: (ch, fn) => void w.handlers.set(ch, fn), on() {} },
      ipcRenderer: {
        // A structured clone each way, as the real bridge makes.
        invoke: async (ch, ...args) => structuredClone(await w.handlers.get(ch)({ sender: w.page }, ...structuredClone(args))),
        on: (ch, fn) => void w.listeners.set(ch, [...(w.listeners.get(ch) ?? []), fn]),
        removeListener() {}, send() {}
      },
      contextBridge: { exposeInMainWorld: (name, api) => { w.window[name] = api } },
      webUtils: {}, webFrame: {}
    }`,
  chokidar: `module.exports = { watch: () => { const w = { on: () => w, close: () => Promise.resolve() }; return w } }`,
  asset: `module.exports = ''`
}
const stubOf = (spec: string): string | null => (spec.endsWith('?asset') ? 'asset' : spec === 'electron' || spec === 'chokidar' ? spec : null)
registerHooks({
  resolve: (spec, ctx, next) => {
    const stub = stubOf(spec)
    return stub === null ? next(spec, ctx) : { url: `eqc-stub:${stub}`, format: 'commonjs', shortCircuit: true }
  },
  load: (url, ctx, next) => (url.startsWith('eqc-stub:') ? { format: 'commonjs', shortCircuit: true, source: STUBS[url.slice('eqc-stub:'.length)] } : next(url, ctx))
})

const { IPC } = await import('../src/shared/ipc')
const { addWish, EMPTY_WISHLIST, wishKeysOf } = await import('../src/shared/planner/wishlist')
const { activeCharId, tailCharacter, getActiveCharacter } = await import('../src/main/session')
const { getComboCorrections, getProgress, getRosterEdits } = await import('../src/main/store')
const { getBuffCastOn } = await import('../src/main/storeBuffAllow')
const { getWishlist } = await import('../src/main/storePlans')
const { getQuestProgress } = await import('../src/main/questProgress')
const { getLoadoutGear, noteInventoryGear } = await import('../src/main/loadoutGear')
;(await import('../src/main/ipc/planner')).registerPlannerIpc()
;(await import('../src/main/ipc/character')).registerCharacterIpc()
;(await import('../src/main/ipc/questProgress')).registerQuestProgressIpc()
;(await import('../src/main/ipc/zoneLoot')).registerZoneLootIpc()
;(await import('../src/main/ipc/combo')).registerComboIpc()
;(await import('../src/main/ipc/roster')).registerRosterIpc()
;(await import('../src/main/ipc/buffAllow')).registerBuffAllowIpc()
;(await import('../src/main/ipc/loadoutGear')).registerLoadoutGearIpc()

const ref = (name: string): CharacterRef => ({ name, server: SERVER[name], logPath: log(name) })
/** What `sendToMain(IPC.onCharacter, …)` delivers, when the page gets to it. */
const pushArrives = (): void => {
  for (const fn of wire.listeners.get(IPC.onCharacter) ?? []) fn({}, getActiveCharacter())
}
const wish = (key: string): Parameters<typeof addWish>[1] => ({ itemKey: key, name: key, kind: 'gear', addedAt: 1, source: 'user' })

await tailCharacter(ref('Aaa'))
await import('../src/preload/index')
const eq = wire.window.eq as typeof window.eq
pushArrives()

test('an edit sent before the page hears of the switch never lands on the new character', async () => {
  const listA = addWish(EMPTY_WISHLIST, wish('a sword'))
  await eq.setWishlist(listA)
  await tailCharacter(ref('Bbb'))
  pushArrives()
  await eq.setWishlist(addWish(EMPTY_WISHLIST, wish('b shield')))
  await tailCharacter(ref('Aaa'))
  pushArrives()

  await tailCharacter(ref('Bbb'))
  // Main has Bbb; the page still shows Aaa.
  await eq.setWishlist(addWish(listA, wish('a ring')))
  await eq.setQuestTurnIns('Cleric::Test of Faith', [1_700_000_000_000])
  await eq.setItemOverride('sphinx claw', 'Sphinx Claw', 3)
  await eq.setQuestTick('a step', true)
  await eq.addQuestToPlan('A Quest')
  const progress = getProgress('bbb_tunare')
  const quests = getQuestProgress('bbb_tunare')
  assert.deepEqual(wishKeysOf(getWishlist('bbb_tunare')), ['b shield'])
  assert.deepEqual(progress.questTurnIns ?? {}, {})
  assert.deepEqual(progress.itemOverrides ?? [], [])
  assert.deepEqual(quests, getQuestProgress('nobody_oggok'), 'no tick and no plan')
  assert.deepEqual(wishKeysOf(getWishlist('aaa_oggok')), ['a sword'], 'and the old character keeps its list')

  pushArrives()
  await eq.setWishlist(addWish(getWishlist('bbb_tunare'), wish('b ring')))
  await eq.setQuestTick('b step', true)
  assert.deepEqual(wishKeysOf(getWishlist('bbb_tunare')).sort(), ['b ring', 'b shield'], 'once the page shows the new character its edits save')
  assert.notDeepEqual(getQuestProgress('bbb_tunare'), getQuestProgress('nobody_oggok'))
})

test('the page is told when a click of the player\'s was not saved, and only then', async () => {
  await tailCharacter(ref('Aaa'))
  pushArrives()
  let told = 0
  eq.onEditRefused(() => void (told += 1))
  await eq.setQuestTick('a step', true)
  assert.equal(told, 0, 'a saved edit says nothing')
  await tailCharacter(ref('Bbb'))
  await eq.setQuestTick('a step', false)
  assert.equal(told, 1)
  await eq.setQuestTurnIns('Cleric::Test of Faith', [1_700_000_000_000], undefined, true)
  await eq.rekeyQuestProgress({ 'A Quest': 'page:1' })
  assert.equal(told, 1, 'the app\'s own writes are not the player\'s')
  pushArrives()
})

test('the Zone & loot overlay\'s heart clicked before the switch reaches it does not land on the new character', async () => {
  const { zoneLootBridge } = await import('../src/preload/zoneLoot')
  await tailCharacter(ref('Aaa'))
  pushArrives()
  await tailCharacter(ref('Bbb'))
  const before = wishKeysOf(getWishlist('bbb_tunare'))
  assert.deepEqual(await zoneLootBridge.toggleWish('Cloth Cap'), before)
  assert.deepEqual(wishKeysOf(getWishlist('bbb_tunare')), before)
  pushArrives()
  assert.equal((await zoneLootBridge.toggleWish('Cloth Cap')).length, before.length + 1)
})

/** Main on Bbb while the page still shows Aaa, after `first` saved something for Bbb. */
async function behindTheSwitch(first: () => Promise<unknown>): Promise<{ told: () => number }> {
  await tailCharacter(ref('Bbb'))
  pushArrives()
  await first()
  await tailCharacter(ref('Aaa'))
  pushArrives()
  let told = 0
  eq.onEditRefused(() => void (told += 1))
  await tailCharacter(ref('Bbb'))
  return { told: () => told }
}

test('CLASSES: a correction set or cleared for the old character does not change the new one', async () => {
  const at = (day: number): number => new Date(2026, 10, day).getTime()
  const page = await behindTheSwitch(() => eq.setComboCorrection({ startTs: at(1), endTs: at(2), classes: ['CLR'] }))
  const before = getComboCorrections('bbb_tunare')
  assert.equal(before.length, 1)
  const set = await eq.setComboCorrection({ startTs: at(3), endTs: at(4), classes: ['WAR'] })
  const cleared = await eq.clearComboCorrection({ startTs: at(1), endTs: at(2) })
  assert.deepEqual(getComboCorrections('bbb_tunare'), before)
  assert.deepEqual([set, cleared], [{ ok: false, refused: true }, { ok: false, refused: true }])
  assert.equal(page.told(), 2)
  pushArrives()
  assert.deepEqual(await eq.clearComboCorrection({ startTs: at(1), endTs: at(2) }), { ok: true })
  assert.deepEqual(getComboCorrections('bbb_tunare'), [])
})

test('GROUP: a member added, removed or cleared for the old character does not change the new one', async () => {
  const page = await behindTheSwitch(() => eq.setRosterEdit({ name: 'Friend', action: 'add' }))
  const before = getRosterEdits('bbb_tunare')
  assert.equal(before.length, 1)
  await eq.setRosterEdit({ name: 'Other', action: 'add' })
  await eq.setRosterEdit({ name: 'Friend', action: 'remove' })
  await eq.clearRosterEdit('Friend')
  assert.deepEqual(getRosterEdits('bbb_tunare'), before)
  assert.equal(page.told(), 3)
  pushArrives()
  await eq.clearRosterEdit('Friend')
  assert.deepEqual(getRosterEdits('bbb_tunare'), [])
})

test('LOADOUTS: a loadout added, filed or forgotten for the old character does not change the new one', async () => {
  const at = 1_790_000_000_000
  const page = await behindTheSwitch(() => eq.editLoadoutGear({ add: true, name: 'Tank' }))
  noteInventoryGear('bbb_tunare', { at, slots: [{ slot: 'Head', name: 'Cloth Cap' }] } as unknown as Parameters<typeof noteInventoryGear>[1])
  const before = getLoadoutGear('bbb_tunare')
  const [tank] = before.loadouts
  assert.ok(tank)
  assert.equal(before.pending.length, 1)
  await eq.editLoadoutGear({ add: true, name: 'Healer' })
  await eq.editLoadoutGear({ staleDays: 3 })
  await eq.fileLoadoutGear(at, { name: 'Other' })
  await eq.forgetLoadoutGear({ loadout: tank.id })
  assert.deepEqual(getLoadoutGear('bbb_tunare'), before)
  assert.equal(page.told(), 4)
  pushArrives()
  await eq.forgetLoadoutGear({ loadout: tank.id })
  assert.deepEqual(getLoadoutGear('bbb_tunare').loadouts, [])
})

test('BUFFS: a cast the overlay noted for the old character is dropped without a word', async () => {
  const g = globalThis as { window?: unknown }
  g.window = { location: { search: '?kind=buffs' } }
  await import('../src/preload/overlay')
  Reflect.deleteProperty(g, 'window')
  const overlay = wire.window.eqOverlay as typeof window.eqOverlay
  const note = { aegolism: { on: 'self' as const, ts: 1_790_000_000_000 } }
  const page = await behindTheSwitch(() => Promise.resolve())
  await overlay.noteBuffCastOn(note)
  assert.deepEqual(getBuffCastOn('bbb_tunare'), {})
  assert.equal(page.told(), 0)
  pushArrives()
  await overlay.noteBuffCastOn(note)
  assert.equal(Object.keys(getBuffCastOn('bbb_tunare')).length, 1, 'and kept once the overlay shows the new character')
})

test('a switch to another name of the same character keeps the edit', async () => {
  await tailCharacter(ref('Aaa'))
  pushArrives()
  await tailCharacter(ref('Aab'))
  await eq.setWishlist(addWish(EMPTY_WISHLIST, wish('a helm')))
  assert.deepEqual(wishKeysOf(getWishlist(activeCharId())), ['a helm'])
})
