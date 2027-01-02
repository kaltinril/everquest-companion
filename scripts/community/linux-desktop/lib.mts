// lib.mts - what every test in this folder uses: the mouse (tools/desk.c), the app, the stand-ins for the game.
// Runs inside the container with Fedora's Node 24 and nothing else: no npm package is needed there.

import { spawn, spawnSync, type ChildProcess } from 'node:child_process'
import { appendFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

export const OUT = process.env.OUT ?? '/out'
export const pause = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))
/** The clock desk.c stamps its samples with. */
export const clock = (): number => Number(process.hrtime.bigint()) / 1e6

export function say(...words: unknown[]): void {
  const line = words.map((w) => (typeof w === 'string' ? w : JSON.stringify(w))).join(' ')
  console.log(line)
  appendFileSync(join(OUT, 'result.txt'), `${line}\n`)
}

export async function until(ask: () => boolean | Promise<boolean>, ms: number): Promise<boolean> {
  const end = performance.now() + ms
  while (performance.now() < end) {
    if (await ask()) return true
    await pause(50)
  }
  return false
}

export const run = (cmd: string, args: string[]): string => spawnSync(cmd, args, { encoding: 'utf8' }).stdout ?? ''
export const shot = (name: string): string => run('python3', ['/opt/desk/shot.py', join(OUT, `${name}.png`)])

export interface Rect {
  x: number
  y: number
  width: number
  height: number
}
export type Point = [x: number, y: number]
export const rectText = (r: Rect): string => `${String(r.x)},${String(r.y)} ${String(r.width)}x${String(r.height)}`

/** One line of a `path` (tools/desk.c has the columns). */
export interface Sample {
  t: number
  asked: Point
  query: Point
  rect: Rect
  configures: number
  allow: number
  counter: number
}

const kids: ChildProcess[] = []
export function start(cmd: string, args: string[], env: NodeJS.ProcessEnv = process.env, log = 'ignore'): ChildProcess {
  const kid = spawn(cmd, args, { env, stdio: ['pipe', 'pipe', 'pipe'] })
  const keep = (d: Buffer): void => {
    if (log !== 'ignore') appendFileSync(join(OUT, log), d)
  }
  kid.stdout.on('data', keep)
  kid.stderr.on('data', keep)
  kids.push(kid)
  return kid
}
export function stopAll(): void {
  for (const k of kids) k.kill('SIGKILL')
}

/** The mouse, and what the X server says. */
/** The window whose size and place are sampled ('0': none), and whether the button is held on the way. */
export type Hand = [id: string, press: boolean]
export const FREE: Hand = ['0', false]
export const HELD: Hand = ['0', true]

export class Desk {
  readonly #kid = spawn('desk', [], { stdio: ['pipe', 'pipe', 'inherit'] })
  readonly #lines: string[] = []
  #rest = ''
  constructor() {
    kids.push(this.#kid)
    this.#kid.stdout.on('data', (d: Buffer) => {
      const parts = (this.#rest + d.toString()).split('\n')
      this.#rest = parts.pop() ?? ''
      this.#lines.push(...parts)
    })
  }
  async #answer(): Promise<string> {
    while (this.#lines.length === 0) await pause(2)
    return this.#lines.shift() ?? ''
  }
  async ask(command: string): Promise<string> {
    this.#kid.stdin.write(`${command}\n`)
    return this.#answer()
  }
  move = (x: number, y: number): Promise<string> => this.ask(`move ${String(x)} ${String(y)}`)
  async click(x: number, y: number, rest = 250): Promise<void> {
    await this.move(x, y)
    await pause(rest)
    await this.ask('down')
    await pause(60)
    await this.ask('up')
  }
  async rect(id: string): Promise<Rect> {
    const [x, y, width, height] = (await this.ask(`rect ${id}`)).split(' ').map(Number)
    return { x, y, width, height }
  }
  /** Go through these points; `ms` is the time of each leg. */
  async path([id, press]: Hand, points: Point[], ms: number | number[], hz = 500): Promise<Sample[]> {
    const legs = points.slice(1).map((p, i) => `${String(typeof ms === 'number' ? ms : ms[i])} ${p.join(' ')}`)
    this.#kid.stdin.write(`path ${String(hz)} ${id} ${press ? 'press' : 'free'} ${points[0].join(' ')} ${legs.join(' ')}\n`)
    const got: Sample[] = []
    for (;;) {
      const line = await this.#answer()
      if (!/^\d/.test(line)) return got
      const n = line.split(' ').map(Number)
      got.push({ t: n[0], asked: [n[1], n[2]], query: [n[3], n[4]], rect: { x: n[5], y: n[6], width: n[7], height: n[8] }, configures: n[9], allow: n[10], counter: n[11] })
    }
  }
}

export type Ground = 'desktop' | 'wayland' | 'x11'
export const GROUNDS: Ground[] = ['desktop', 'wayland', 'x11']

/** What lies under the overlay: nothing, or a window in the game's place that writes down its clicks. */
export class Standin {
  #clicks = 0
  readonly #kid: ChildProcess | null
  constructor(ground: Ground, size: 'big' | 'full' = 'big') {
    this.#kid = ground === 'desktop' ? null : start('standin', [`Game, ${ground}`, size], { ...process.env, GDK_BACKEND: ground })
    this.#kid?.stdout?.on('data', (d: Buffer) => (this.#clicks += d.toString().split('click').length - 1))
  }
  /** Clicks since last asked. */
  clicks(): number {
    const n = this.#clicks
    this.#clicks = 0
    return n
  }
  stop(): void {
    this.#kid?.kill('SIGKILL')
  }
}

interface Answer {
  result?: { result?: { value?: unknown }; exceptionDetails?: { exception?: { description?: string } } }
}

/** Any Electron program, driven through its main process's inspector. */
export class ElectronApp {
  #id = 0
  #socket: WebSocket | null = null
  readonly #waiting = new Map<number, (m: Answer) => void>()
  readonly kid: ChildProcess
  readonly port: number
  constructor(exe: string, args: string[], env: NodeJS.ProcessEnv, port = 9229) {
    this.port = port
    this.kid = start(exe, [`--inspect=${String(port)}`, ...args], env, 'app.log')
  }
  async connect(): Promise<void> {
    let url = ''
    await until(async () => {
      const list = await fetch(`http://127.0.0.1:${String(this.port)}/json`).then((r) => r.json() as Promise<{ webSocketDebuggerUrl: string }[]>).catch(() => [])
      url = list[0]?.webSocketDebuggerUrl ?? ''
      return url !== ''
    }, 60_000)
    if (url === '') throw new Error('the app did not start: see app.log')
    const socket = new WebSocket(url)
    await new Promise((r) => socket.addEventListener('open', r))
    socket.addEventListener('message', (e) => {
      const m = JSON.parse(String(e.data)) as Answer & { id: number }
      this.#waiting.get(m.id)?.(m)
      this.#waiting.delete(m.id)
    })
    this.#socket = socket
  }
  /** Run `code`, the body of an async function with `electron` in reach, in the main process. */
  async main<T>(code: string): Promise<T> {
    const expression = `(async () => { const electron = process.getBuiltinModule('module').createRequire(process.execPath)('electron'); ${code} })()`
    const id = ++this.#id
    const answer = new Promise<Answer>((r) => this.#waiting.set(id, r))
    this.#socket?.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }))
    const m = await Promise.race([answer, pause(30_000).then(() => null)])
    if (m === null) throw new Error(`no answer from the app: ${code.slice(0, 80)}`)
    if (m.result?.exceptionDetails) throw new Error(`${m.result.exceptionDetails.exception?.description ?? 'failed'} in ${code.slice(0, 120)}`)
    return m.result?.result?.value as T
  }
  /** Run `code` in the page whose address holds `where`. */
  page<T>(where: string, code: string): Promise<T> {
    return this.main<T>(`return ${findWindow(where)}.webContents.executeJavaScript(${JSON.stringify(`(async () => { ${code} })()`)}, true)`)
  }
  has = (where: string): Promise<boolean> => this.main(`return ${findWindow(where)} !== undefined`)
  async xid(where: string): Promise<string> {
    return `0x${(await this.main<number>(`return ${findWindow(where)}.getNativeWindowHandle().readUInt32LE(0)`)).toString(16)}`
  }
  bounds = (where: string): Promise<Rect> => this.main(`return ${findWindow(where)}.getBounds()`)
  setBounds = (where: string, r: Rect): Promise<void> => this.main(`${findWindow(where)}.setBounds(${JSON.stringify(r)})`)
  /** Start writing down how late the main process's timers are: [when, ms late] over 25. */
  watchLag = (): Promise<void> =>
    this.main(`globalThis.__lag = []; clearInterval(globalThis.__lagT); let last = Number(process.hrtime.bigint()) / 1e6
      globalThis.__lagT = setInterval(() => { const n = Number(process.hrtime.bigint()) / 1e6; if (n - last > 35) globalThis.__lag.push([Math.round(n), Math.round(n - last - 10)]); last = n }, 10)`)
  lag = (): Promise<[number, number][]> => this.main('const l = globalThis.__lag; globalThis.__lag = []; return l')
  async quit(): Promise<void> {
    await this.main('setTimeout(() => electron.app.quit(), 50)').catch(() => undefined)
    if (!(await until(() => this.kid.exitCode !== null || this.kid.signalCode !== null, 20_000))) this.kid.kill('SIGKILL')
    await pause(1_000)
  }
}

/** `main` is the companion's own window: the one page that is no overlay. */
function findWindow(where: string): string {
  const test = where === 'main' ? "/index\\.html/.test(w.webContents.getURL()) && !w.webContents.getURL().includes('kind=')" : `w.webContents.getURL().includes(${JSON.stringify(where)})`
  return `electron.BrowserWindow.getAllWindows().find((w) => ${test})`
}

const GAME = 'drive_c/users/Public/Daybreak Game Company/Installed Games/EverQuest Legends'

/** A player's home folder with a Wine prefix and a made-up log of about `megabytes`. */
export function makeHome(name: string, megabytes = 0): string {
  const home = join('/home/player', name)
  const logs = join(home, '.wine', GAME, 'Logs')
  mkdirSync(logs, { recursive: true })
  const log = join(logs, 'eqlog_Tester_freeport.txt')
  if (existsSync(log)) return home
  const lines = Array.from({ length: 4_000 }, (_, i) => {
    const at = `[Tue Dec 29 ${String(10 + Math.floor(i / 3600)).padStart(2, '0')}:${String(Math.floor(i / 60) % 60).padStart(2, '0')}:${String(i % 60).padStart(2, '0')} 2026]`
    const what = ['You slash a fire beetle for 41 points of damage.', 'A fire beetle bites YOU for 12 points of damage.', 'You gain experience!! (0.512%)', 'A fire beetle has been slain by Tester!', 'You have entered Qeynos Hills.']
    return `${at} ${what[i % 97 === 0 ? 4 : i % 13 === 0 ? 3 : i % 14 === 0 ? 2 : i % 2]}\r\n`
  })
  const block = lines.join('')
  writeFileSync(log, block)
  for (let size = block.length; size < megabytes * 1e6; size += block.length) appendFileSync(log, block)
  return home
}

/** A process that looks like the game to the app, which hides its overlays while there is none. */
export function startGame(): ChildProcess {
  return start('bash', ['-c', "exec -a 'C:\\users\\Public\\Daybreak Game Company\\Installed Games\\EverQuest Legends\\eqgame.exe' sleep 36000"])
}

/** The companion, started as a menu entry starts it. */
export async function startCompanion(dir: string, home: string, platform: 'x11' | 'wayland' = 'x11', more: string[] = []): Promise<ElectronApp> {
  const env: NodeJS.ProcessEnv = { ...process.env, HOME: home, XDG_CONFIG_HOME: join(home, '.config'), XDG_DATA_HOME: join(home, '.local/share') }
  if (platform === 'wayland') env.EQ_OZONE_PLATFORM = 'wayland'
  const app = new ElectronApp(join(dir, 'everquest-companion-ce'), [`--ozone-platform=${platform}`, '--mute-audio', ...more], env)
  await app.connect()
  if (!(await until(() => app.has('main').catch(() => false), 60_000))) throw new Error('no main window: see app.log')
  await until(() => app.page<boolean>('main', "return 'eq' in window && document.body.innerText.length > 200").catch(() => false), 60_000)
  return app
}

/** The program out of an AppImage, as Gear Lever and `--appimage-extract-and-run` start it. */
export function unpack(appImage: string, to: string): string {
  if (!existsSync(join(to, 'squashfs-root'))) {
    mkdirSync(to, { recursive: true })
    spawnSync('bash', ['-c', `cp ${JSON.stringify(appImage)} a.AppImage && chmod +x a.AppImage && ./a.AppImage --appimage-extract >/dev/null && rm a.AppImage`], { cwd: to, stdio: 'inherit' })
  }
  return join(to, 'squashfs-root')
}
