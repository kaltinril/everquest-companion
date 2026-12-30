// view.mts [unpacked app] - use the desktop by hand from a browser on this PC. It is the very desktop the tests run on: pictures come
// from KWin, and the browser's mouse and keys go into KWin (tools/desk.c). Slow (about 10 pictures a second), but no other
// program sits between the mouse and KWin. Only someone who has the address with its key can use it.

import { randomBytes } from 'node:crypto'
import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { join } from 'node:path'
import { Desk, GROUNDS, makeHome, OUT, Standin, startCompanion, startGame, type Ground } from './lib.mjs'

const PORT = 6080
const key = randomBytes(12).toString('hex')
const desk = new Desk()

const camera = spawn('python3', ['/opt/desk/shot.py', '--serve'], { stdio: ['pipe', 'pipe', 'inherit'] })
let held = Buffer.alloc(0)
let waiting: ((jpeg: Buffer) => void)[] = []
camera.stdout.on('data', (d: Buffer) => {
  held = Buffer.concat([held, d])
  const cut = held.indexOf(10)
  const size = Number(held.subarray(0, cut).toString())
  if (cut < 0 || held.length < cut + 1 + size) return
  const jpeg = held.subarray(cut + 1, cut + 1 + size)
  held = Buffer.from(held.subarray(cut + 1 + size))
  for (const give of waiting) give(jpeg)
  waiting = []
})
/** One picture at a time, shared by whoever asked meanwhile. */
function frame(): Promise<Buffer> {
  return new Promise((give) => {
    if (waiting.length === 0) camera.stdin.write('\n')
    waiting.push(give)
  })
}

/** The browser's key names to evdev numbers. */
const KEYS: Record<string, number> = { Escape: 1, Minus: 12, Equal: 13, Backspace: 14, Tab: 15, Enter: 28, ControlLeft: 29, ShiftLeft: 42, Comma: 51, Period: 52, Slash: 53, AltLeft: 56, Space: 57, ArrowUp: 103, ArrowLeft: 105, ArrowRight: 106, ArrowDown: 108, Delete: 111 }
'1234567890'.split('').forEach((c, i) => (KEYS[`Digit${c}`] = 2 + i))
for (const [row, first] of [['QWERTYUIOP', 16], ['ASDFGHJKL', 30], ['ZXCVBNM', 44]] as const) row.split('').forEach((c, i) => (KEYS[`Key${c}`] = first + i))

let under: Standin | null = null
const ORDER = /^(?:move [\d.]+ [\d.]+|(?:down|up) 27[23]|wheel -?1|key \w+ [01]|ground \w+)$/
async function obey(line: string): Promise<void> {
  if (!ORDER.test(line)) return
  const [word, what, on] = line.split(' ')
  if (word === 'ground') {
    under?.stop()
    under = GROUNDS.includes(what as Ground) ? new Standin(what as Ground) : null
  } else if (word === 'key') {
    if (what in KEYS) await desk.ask(`key ${String(KEYS[what])} ${on}`)
  } else await desk.ask(line)
}

const PAGE = `<!doctype html><title>Linux desktop</title><style>body{margin:0;background:#111;color:#ddd;font:14px sans-serif}img{display:block;width:100%;cursor:none}p{margin:6px}</style>
<img id="s" draggable="false"><p>Under the overlays: <button data-g="desktop">bare desktop</button> <button data-g="wayland">a Wayland window</button> <button data-g="x11">an X11 window (as the game under Wine)</button></p>
<script>
const s = document.getElementById('s'), q = location.search; let queue = [], busy = false
async function send(l) { if (l.startsWith('move') && queue.at(-1)?.startsWith('move')) queue.pop(); queue.push(l); if (busy) return; busy = true; while (queue.length) { const body = queue.join('\\n'); queue = []; await fetch('/input' + q, { method: 'POST', body }) } busy = false }
const at = (e) => { const r = s.getBoundingClientRect(); return 'move ' + ((e.clientX - r.x) * s.naturalWidth / r.width).toFixed(1) + ' ' + ((e.clientY - r.y) * s.naturalHeight / r.height).toFixed(1) }
s.onpointermove = (e) => send(at(e)); s.onpointerdown = (e) => { s.setPointerCapture(e.pointerId); send(at(e)); send('down ' + (e.button === 2 ? 273 : 272)) }; s.onpointerup = (e) => { send(at(e)); send('up ' + (e.button === 2 ? 273 : 272)) }
s.oncontextmenu = () => false; s.onwheel = (e) => { e.preventDefault(); send('wheel ' + Math.sign(e.deltaY)) }
onkeydown = (e) => { e.preventDefault(); if (!e.repeat) send('key ' + e.code + ' 1') }; onkeyup = (e) => send('key ' + e.code + ' 0')
for (const b of document.querySelectorAll('button')) b.onclick = () => send('ground ' + b.dataset.g)
;(async () => { for (;;) { try { const r = await fetch('/frame' + q); const u = URL.createObjectURL(await r.blob()); s.src = u; await s.decode(); URL.revokeObjectURL(u) } catch { await new Promise((r) => setTimeout(r, 1000)) } } })()
</script>`

createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost')
  if (url.searchParams.get('key') !== key) return void res.writeHead(403).end('Open the whole address the start script printed.')
  if (url.pathname === '/frame') return void frame().then((jpeg) => res.writeHead(200, { 'content-type': 'image/jpeg', 'cache-control': 'no-store' }).end(jpeg))
  if (url.pathname === '/input') {
    let body = ''
    req.on('data', (d: Buffer) => (body += d.toString()))
    req.on('end', () => {
      void (async () => {
        for (const line of body.slice(0, 20_000).split('\n')) await obey(line)
        res.end()
      })()
    })
    return
  }
  res.writeHead(200, { 'content-type': 'text/html' }).end(PAGE)
}).listen(PORT, () => console.log(`\n  Open this in a browser on this PC:  http://127.0.0.1:${process.env.VIEW_PORT ?? String(PORT)}/?key=${key}\n  Stop with Ctrl+C. The app's own output goes to ${join(OUT, 'app.log')}\n`))

startGame()
if (process.argv[2]) void startCompanion(process.argv[2], makeHome('view')).then(() => console.log('  The companion is up.'))
