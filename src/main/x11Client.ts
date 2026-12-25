// x11Client.ts — the few X11 questions the Linux presence watcher asks, over the X server's own
// socket (Linux and Mac plan, phase 2). No window is created, moved or written to; the one
// thing it changes is which window has the keyboard (overlayKeyboard.ts).
//
// WHY NOT libX11 THROUGH koffi. Xlib's default error handler ends the whole process when a window
// disappears between two questions, and a native library would have to be packaged for it. The wire
// format is small and fixed, so this file speaks it: nothing native is loaded, an error is one
// 32-byte answer read as "no answer", and a test can stand in for the server (tests/x11Client.test.mts).
//
// Everything is little-endian: the client chooses the byte order in its first byte (`l`).

import { createConnection, type Socket } from 'node:net'
import { readFile } from 'node:fs/promises'
import { homedir, hostname } from 'node:os'
import { join } from 'node:path'

/** How long one answer may take before the connection is given up. */
const REPLY_MS = 2_000

/** The local display number a DISPLAY names (`:0`, `:1.0`, `unix:0`), or null for a remote one. */
export function localDisplay(display: string | undefined): number | null {
  const m = /^(?:unix)?:(\d+)(?:\.\d+)?$/.exec(display?.trim() ?? '')
  return m ? Number(m[1]) : null
}

export interface XAuth {
  name: string
  data: Buffer
}

/** The MIT-MAGIC-COOKIE-1 for this display in an Xauthority file (big-endian records), or null. */
export function xauthCookie(file: Buffer, display: number, host: string): XAuth | null {
  let at = 0
  let fallback: XAuth | null = null
  const field = (): Buffer | null => {
    if (at + 2 > file.length) return null
    const end = at + 2 + file.readUInt16BE(at)
    if (end > file.length) return null
    const out = file.subarray(at + 2, end)
    at = end
    return out
  }
  while (at + 2 <= file.length) {
    at += 2 // the address family
    const [address, number, name, data] = [field(), field(), field(), field()]
    if (address === null || number === null || name === null || data === null) break
    if (name.toString('latin1') !== 'MIT-MAGIC-COOKIE-1') continue
    if (number.length > 0 && number.toString('latin1') !== String(display)) continue
    const auth = { name: 'MIT-MAGIC-COOKIE-1', data }
    if (address.toString('latin1') === host) return auth
    fallback ??= auth
  }
  return fallback
}

const pad4 = (n: number): number => (n + 3) & ~3

/** The connection's first message. */
export function setupRequest(auth: XAuth | null): Buffer {
  const name = Buffer.from(auth?.name ?? '', 'latin1')
  const data = auth?.data ?? Buffer.alloc(0)
  const out = Buffer.alloc(12 + pad4(name.length) + pad4(data.length))
  out.writeUInt8(0x6c, 0)
  out.writeUInt16LE(11, 2)
  out.writeUInt16LE(name.length, 6)
  out.writeUInt16LE(data.length, 8)
  name.copy(out, 12)
  data.copy(out, 12 + pad4(name.length))
  return out
}

/** The root window of the first screen in an accepted setup answer. */
export function rootOfSetup(setup: Buffer): number {
  return setup.readUInt32LE(40 + pad4(setup.readUInt16LE(24)) + setup.readUInt8(29) * 8)
}

export interface XRect {
  x: number
  y: number
  width: number
  height: number
}

/** One property's value: 8-, 16- or 32-bit items as raw bytes. */
export interface XProperty {
  format: number
  value: Buffer
}

export interface X11Client {
  readonly root: number
  /** False once the server went away; every later question answers null. */
  alive(): boolean
  atom(name: string): Promise<number>
  property(window: number, atom: number, maxBytes?: number): Promise<XProperty | null>
  /** The window's rectangle on the root, or null when it is gone. */
  bounds(window: number): Promise<XRect | null>
  pointer(): Promise<{ x: number; y: number } | null>
  /** Is a pointer drawn? A game hides it with an empty picture. Null when the server cannot say. */
  cursorDrawn(): Promise<boolean | null>
  /** Give a window the keyboard. Resolves once the server has done it, or refused. */
  focus(window: number): Promise<void>
  close(): void
}

/** A request: opcode, the byte beside it, then 32-bit words. */
function request(opcode: number, detail: number, words: readonly number[]): Buffer {
  const out = Buffer.alloc(4 + words.length * 4)
  out.writeUInt8(opcode, 0)
  out.writeUInt8(detail, 1)
  out.writeUInt16LE(1 + words.length, 2)
  words.forEach((w, i) => out.writeUInt32LE(w >>> 0, 4 + i * 4))
  return out
}

/** InternAtom and QueryExtension: a length-prefixed name. */
function named(opcode: number, name: string): Buffer {
  const text = Buffer.from(name, 'latin1')
  const out = Buffer.alloc(8 + pad4(text.length))
  out.writeUInt8(opcode, 0)
  out.writeUInt16LE(out.length / 4, 2)
  out.writeUInt16LE(text.length, 4)
  text.copy(out, 8)
  return out
}

/** Splits the byte stream into setup answer, replies, errors and events, and pairs replies up. */
class Wire {
  private pending = Buffer.alloc(0)
  private readonly waiting = new Map<number, (reply: Buffer | null) => void>()
  private sequence = 0
  private setup: ((answer: Buffer | null) => void) | null = null
  open = true

  constructor(private readonly socket: Socket) {
    socket.on('data', (chunk: Buffer) => {
      this.pending = Buffer.concat([this.pending, chunk])
      this.drain()
    })
    socket.on('error', () => this.end())
    socket.on('close', () => this.end())
    socket.unref()
  }

  end(): void {
    if (!this.open) return
    this.open = false
    this.socket.destroy()
    this.setup?.(null)
    this.setup = null
    for (const done of this.waiting.values()) done(null)
    this.waiting.clear()
  }

  hello(auth: XAuth | null): Promise<Buffer | null> {
    return this.timed((done) => {
      this.setup = done
      this.socket.write(setupRequest(auth))
    })
  }

  /** A message the server answers only with an error, which is dropped. */
  tell(message: Buffer): void {
    if (!this.open) return
    this.sequence = (this.sequence + 1) & 0xffff
    this.socket.write(message)
  }

  /** The reply, or null for an X error (a window that is gone) or a lost server. */
  ask(message: Buffer): Promise<Buffer | null> {
    if (!this.open) return Promise.resolve(null)
    this.sequence = (this.sequence + 1) & 0xffff
    const seq = this.sequence
    return this.timed((done) => {
      this.waiting.set(seq, done)
      this.socket.write(message)
    })
  }

  private timed(start: (done: (answer: Buffer | null) => void) => void): Promise<Buffer | null> {
    return new Promise((resolve) => {
      const timer = setTimeout(() => this.end(), REPLY_MS)
      start((answer) => {
        clearTimeout(timer)
        resolve(answer)
      })
    })
  }

  private drain(): void {
    while (this.open && this.pending.length >= 8) {
      const size = this.nextSize()
      if (this.pending.length < size) return
      const message = this.pending.subarray(0, size)
      this.pending = this.pending.subarray(size)
      this.take(message)
    }
  }

  private nextSize(): number {
    if (this.setup) return 8 + this.pending.readUInt16LE(6) * 4
    const kind = this.pending.readUInt8(0)
    // A reply, or a generic event, says how many 4-byte units follow its 32 bytes.
    return kind === 1 || (kind & 0x7f) === 35 ? 32 + this.pending.readUInt32LE(4) * 4 : 32
  }

  private take(message: Buffer): void {
    if (this.setup) {
      const done = this.setup
      this.setup = null
      done(message.readUInt8(0) === 1 ? message : null)
      return
    }
    const kind = message.readUInt8(0)
    if (kind > 1) return // an event: none were asked for
    const seq = message.readUInt16LE(2)
    const done = this.waiting.get(seq)
    this.waiting.delete(seq)
    done?.(kind === 1 ? message : null)
  }
}

/** Whether a cursor picture has any pixel that is not fully transparent. */
export function pictureIsDrawn(reply: Buffer): boolean {
  const pixels = reply.readUInt16LE(12) * reply.readUInt16LE(14)
  for (let i = 0; i < pixels; i++) if (reply.readUInt8(32 + i * 4 + 3) !== 0) return true
  return false
}

/** Turn on XFIXES (it must be asked its version first); its opcode, or null when missing. */
async function startXfixes(wire: Wire): Promise<number | null> {
  const found = await wire.ask(named(98, 'XFIXES'))
  if (found?.readUInt8(8) !== 1) return null
  const major = found.readUInt8(9)
  return (await wire.ask(request(major, 0, [4, 0]))) === null ? null : major
}

function client(wire: Wire, root: number): X11Client {
  const atoms = new Map<string, number>()
  let xfixes: Promise<number | null> | null = null
  return {
    root,
    alive: () => wire.open,
    async atom(name) {
      const known = atoms.get(name)
      if (known !== undefined) return known
      const id = (await wire.ask(named(16, name)))?.readUInt32LE(8) ?? 0
      if (id !== 0) atoms.set(name, id)
      return id
    },
    async property(window, atom, maxBytes = 1024) {
      const reply = await wire.ask(request(20, 0, [window, atom, 0, 0, Math.ceil(maxBytes / 4)]))
      if (reply === null || reply.readUInt32LE(8) === 0) return null
      const format = reply.readUInt8(1)
      return { format, value: reply.subarray(32, 32 + (reply.readUInt32LE(16) * format) / 8) }
    },
    async bounds(window) {
      const [size, at] = await Promise.all([
        wire.ask(request(14, 0, [window])),
        wire.ask(request(40, 0, [window, root, 0]))
      ])
      if (size === null || at === null) return null
      return { x: at.readInt16LE(12), y: at.readInt16LE(14), width: size.readUInt16LE(16), height: size.readUInt16LE(18) }
    },
    async pointer() {
      const reply = await wire.ask(request(38, 0, [root]))
      return reply === null ? null : { x: reply.readInt16LE(16), y: reply.readInt16LE(18) }
    },
    async cursorDrawn() {
      const major = await (xfixes ??= startXfixes(wire))
      const reply = major === null ? null : await wire.ask(request(major, 4, []))
      return reply === null ? null : pictureIsDrawn(reply)
    },
    async focus(window) {
      wire.tell(request(42, 2, [window, 0])) // SetInputFocus; back to its parent when it goes; now
      await wire.ask(request(43, 0, [])) // GetInputFocus: its answer says the other is done
    },
    close: () => wire.end()
  }
}

/** Open a unix socket, or null when nothing listens there. */
function dial(path: string): Promise<Socket | null> {
  return new Promise((resolve) => {
    const socket = createConnection({ path })
    socket.once('connect', () => resolve(socket))
    socket.once('error', () => resolve(null))
  })
}

/** Connect on an open socket (the tests' way in); null when the server refuses. */
export async function connectOn(socket: Socket, auth: XAuth | null): Promise<X11Client | null> {
  const wire = new Wire(socket)
  const setup = await wire.hello(auth)
  if (setup === null) {
    wire.end()
    return null
  }
  return client(wire, rootOfSetup(setup))
}

/** Connect to the local X server the environment names; null when there is none to ask. */
export async function connectX11(env: Readonly<Record<string, string | undefined>>): Promise<X11Client | null> {
  const display = localDisplay(env.DISPLAY)
  if (display === null) return null
  const path = `/tmp/.X11-unix/X${String(display)}`
  const socket = (await dial(path)) ?? (await dial(`\0${path}`))
  if (socket === null) return null
  const named = env.XAUTHORITY?.trim()
  const file = await readFile(named !== undefined && named !== '' ? named : join(homedir(), '.Xauthority')).catch(() => null)
  return connectOn(socket, file === null ? null : xauthCookie(file, display, hostname()))
}
