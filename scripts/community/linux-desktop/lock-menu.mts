// lock-menu.mts <unpacked app> [desktop|wayland|x11 ...] - can an overlay that does not answer the mouse be unlocked from the main window (issue #62)?
// Opened locked, over each ground: unlock from its row, move, resize every edge, lock, unlock again; then "Unlock all".

import { Desk, GROUNDS, makeHome, pause, run, say, shot, Standin, startCompanion, startGame, stopAll, type Ground, type Point } from './lib.mjs'
import { AWAY, isLocked, METER, moveAndResize, onlyMeter, pressInMain, pressLock, setLocked } from './overlay.mjs'

const dir = process.argv[2]
const only = process.argv.slice(3) as Ground[]
/** The first program after Plasma's three pinned ones. */
const TASKBAR_BUTTON: Point = [193, 1049]
const MENU = '[aria-label="Floating DPS overlays"]'
const ROW = '[data-testid="overlay-menu-lock-fight"]'
const ALL = '[data-testid="overlay-menu-unlock-all"]'
const desk = new Desk()
startGame()
let app = await startCompanion(dir, makeHome('menu'))
await onlyMeter(app)

const unmanaged = async (): Promise<string> => (run('xwininfo', ['-id', await app.xid(METER)]).includes('Override Redirect State: yes') ? 'unmanaged' : 'managed')
async function closeMenu(): Promise<void> {
  await desk.click(...AWAY)
  if (await app.page<boolean>('main', "return document.querySelector('[data-testid=\"overlay-menu-fight\"]') !== null")) {
    await app.page('main', "document.querySelector('.MuiBackdrop-root')?.click()")
  }
  await pause(500)
}
/** The game is in front: bring the main window up as a player does, by its button in the taskbar. */
async function raiseMain(): Promise<void> {
  if (await app.main<boolean>("return electron.BrowserWindow.getAllWindows().find((w) => /index\\.html/.test(w.webContents.getURL())).isFocused()")) return
  await desk.click(...TASKBAR_BUTTON)
  await pause(900)
}
async function viaMenu(selector: string, want: boolean, picture?: string): Promise<string> {
  await raiseMain()
  if (!(await pressInMain(app, desk, MENU))) return 'NO MENU'
  if (picture) shot(`${picture}-before`)
  if (!(await pressInMain(app, desk, selector))) return 'NO BUTTON'
  await pause(400)
  if (picture) shot(`${picture}-after`)
  await closeMenu()
  return (await isLocked(app)) === want ? 'ok' : 'FAILED'
}

for (const ground of only.length > 0 ? only : GROUNDS) {
  for (let round = 1; round <= 2; round++) {
    // Saved locked, then the whole app started again: how the reporter's overlays open.
    await setLocked(app, true)
    await app.quit()
    app = await startCompanion(dir, makeHome('menu'))
    await pause(4_000)
    const under = new Standin(ground)
    await pause(2_000)
    const id = await app.xid(METER)
    const opened = `${await unmanaged()}, locked ${String(await isLocked(app))}`
    const own = await pressLock(app, desk, under)
    if (own.unlocked) await setLocked(app, true)
    say(`${ground} #${String(round)}: opened ${opened}; its own lock: drawn ${String(own.drawn)}, unlocks ${String(own.unlocked)}`)
    say(`  row unlocks: ${await viaMenu(ROW, false, round === 1 ? `menu-${ground}` : undefined)}`)
    const wrong = await moveAndResize(app, desk, id)
    say(`  move and 8 edges: ${wrong.length === 0 ? 'ok' : `WRONG ${wrong.join(' | ')}`}`)
    say(`  row locks: ${await viaMenu(ROW, true)}`)
    const through = await moveAndResize(app, desk, id, ['e'])
    say(`  locked, the mouse goes through: ${through.length === 2 ? 'ok' : 'FAILED'}, clicks under it ${String(under.clicks())}`)
    say(`  row unlocks again: ${await viaMenu(ROW, false)}`)
    say(`  move and 2 edges: ${(await moveAndResize(app, desk, id, ['e', 'nw'])).join(' | ') || 'ok'}`)
    await setLocked(app, true)
    say(`  Unlock all: ${await viaMenu(ALL, false, round === 1 ? `all-${ground}` : undefined)}; then move and 2 edges: ${(await moveAndResize(app, desk, id, ['se', 'w'])).join(' | ') || 'ok'}`)
    const pressed = await (async () => { await desk.click(1539, 498); await pause(600); return isLocked(app) })()
    say(`  unlocked, its own button locks it: ${pressed ? 'ok' : 'FAILED'}`)
    under.stop()
  }
}
await app.quit()
stopAll()
process.exit(0)
