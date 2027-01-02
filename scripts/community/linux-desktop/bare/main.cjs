/* eslint-disable @typescript-eslint/no-require-imports -- Electron starts this file as it stands. */
// A frameless Electron window with none of the companion's code, to tell our bugs from Electron's (resize.mts).
const { app, BrowserWindow } = require('electron')
const { join } = require('node:path')
void app.whenReady().then(() => {
  const w = new BrowserWindow({ x: 100, y: 60, width: 1000, height: 700, minWidth: 300, minHeight: 200, show: process.env.BARE_HIDDEN !== '1', frame: false, backgroundColor: '#203040', title: 'Bare' })
  void w.loadFile(join(__dirname, 'index.html'))
})
