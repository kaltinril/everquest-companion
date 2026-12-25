// x11Client.test.mts — the X11 questions the Linux presence watcher asks, against a stand-in server
// that answers the wire format (src/main/x11Client.ts). Runs on every platform: it is one local socket.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createConnection, createServer, type AddressInfo, type Socket } from 'node:net'
import { connectOn, localDisplay, pictureIsDrawn, rootOfSetup, setupRequest, xauthCookie, type X11Client } from '../src/main/x11Client'

const ROOT = 0x1e7

/** An accepted setup: an odd-length vendor name and two pixmap formats sit before the first screen. */
function setupAnswer(): Buffer {
  const vendor = 'Fake X.'
  const out = Buffer.alloc(8 + 32 + 8 + 16 + 40)
  out.writeUInt8(1, 0)
  out.writeUInt16LE((out.length - 8) / 4, 6)
  out.writeUInt16LE(vendor.length, 24)
  out.writeUInt8(1, 28)
  out.writeUInt8(2, 29)
  out.write(vendor, 40, 'latin1')
  out.writeUInt32LE(ROOT, 40 + 8 + 16)
  return out
}

type Answer = (opcode: number, message: Buffer) => Buffer | 'error' | null

function reply(extra: Buffer = Buffer.alloc(0)): Buffer {
  const out = Buffer.concat([Buffer.alloc(32), extra])
  out.writeUInt8(1, 0)
  out.writeUInt32LE(extra.length / 4, 4)
  return out
}

/** A stand-in server; `null` from `answer` says nothing at all. Bytes go out in small pieces. */
async function withServer(answer: Answer, run: (c: X11Client, socket: Socket) => Promise<void>): Promise<void> {
  const server = createServer((socket) => {
    let pending = Buffer.alloc(0)
    let ready = false
    let sequence = 0
    socket.on('error', () => undefined)
    socket.on('data', (chunk: Buffer) => {
      pending = Buffer.concat([pending, chunk])
      if (!ready) {
        if (pending.length < 12) return
        pending = pending.subarray(12)
        ready = true
        const hello = setupAnswer()
        socket.write(hello.subarray(0, 5))
        setTimeout(() => socket.write(hello.subarray(5)), 5)
      }
      while (pending.length >= 4 && pending.length >= pending.readUInt16LE(2) * 4) {
        const size = pending.readUInt16LE(2) * 4
        const message = pending.subarray(0, size)
        pending = pending.subarray(size)
        sequence += 1
        const got = answer(message.readUInt8(0), message)
        if (got === null) continue
        const out = got === 'error' ? Buffer.alloc(32) : got
        out.writeUInt16LE(sequence, 2)
        // An event nobody asked for comes first: it must be stepped over.
        const event = Buffer.alloc(32)
        event.writeUInt8(28, 0)
        socket.write(Buffer.concat([event, out]))
      }
    })
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const socket = createConnection((server.address() as AddressInfo).port, '127.0.0.1')
  await new Promise<void>((resolve) => socket.once('connect', () => resolve()))
  const client = await connectOn(socket, null)
  assert.ok(client)
  try {
    await run(client, socket)
  } finally {
    client.close()
    server.close()
  }
}

test('only a local display is asked', () => {
  assert.equal(localDisplay(':0'), 0)
  assert.equal(localDisplay(':1.0'), 1)
  assert.equal(localDisplay('unix:12'), 12)
  for (const no of [undefined, '', 'somehost:0', 'localhost:10.0', 'wayland-0']) assert.equal(localDisplay(no), null, String(no))
})

test('the magic cookie: this host and display first, another host as a fallback, other schemes never', () => {
  const field = (b: Buffer): Buffer => Buffer.concat([Buffer.from([b.length >> 8, b.length & 0xff]), b])
  const entry = (host: string, display: string, name: string, data: string): Buffer =>
    Buffer.concat([Buffer.from([1, 0]), ...[host, display, name, data].map((s) => field(Buffer.from(s, 'latin1')))])
  const file = Buffer.concat([
    entry('deck', '0', 'XDM-AUTHORIZATION-1', 'no'),
    entry('other', '0', 'MIT-MAGIC-COOKIE-1', 'fallback'),
    entry('deck', '1', 'MIT-MAGIC-COOKIE-1', 'display one'),
    entry('deck', '0', 'MIT-MAGIC-COOKIE-1', 'right')
  ])
  assert.equal(xauthCookie(file, 0, 'deck')?.data.toString(), 'right')
  assert.equal(xauthCookie(file, 0, 'renamed')?.data.toString(), 'fallback')
  assert.equal(xauthCookie(file, 7, 'deck'), null)
  assert.equal(xauthCookie(file.subarray(0, file.length - 3), 0, 'deck')?.data.toString(), 'fallback', 'a torn last record is left out')
})

test('the setup message pads its cookie, and the root is read past the vendor and formats', () => {
  const m = setupRequest({ name: 'MIT-MAGIC-COOKIE-1', data: Buffer.alloc(16, 7) })
  assert.equal(m.length, 12 + 20 + 16)
  assert.equal(m.readUInt16LE(6), 18)
  assert.equal(m.readUInt8(32), 7)
  assert.equal(rootOfSetup(setupAnswer()), ROOT)
})

test('questions asked together are answered each with its own reply; an X error is "no answer"', async () => {
  await withServer(
    (opcode, message) => {
      if (opcode === 16) {
        const out = reply()
        out.writeUInt32LE(300 + message.readUInt16LE(4), 8)
        return out
      }
      if (opcode === 20) {
        if (message.readUInt32LE(4) === 99) return 'error'
        const out = reply(Buffer.from('game'))
        out.writeUInt8(8, 1)
        out.writeUInt32LE(31, 8)
        out.writeUInt32LE(3, 16)
        return out
      }
      const out = reply()
      out.writeInt16LE(-20, 12) // TranslateCoordinates
      out.writeInt16LE(40, 14)
      out.writeInt16LE(opcode === 38 ? -5 : 640, 16) // pointer x, or width
      out.writeInt16LE(opcode === 38 ? 17 : 480, 18)
      return out
    },
    async (c) => {
      assert.equal(c.root, ROOT)
      const [atom, gone, value, bounds, pointer] = await Promise.all([c.atom('WM_NAME'), c.property(99, 1), c.property(5, 1), c.bounds(5), c.pointer()])
      assert.equal(atom, 307)
      assert.equal(gone, null)
      assert.equal(value?.value.toString(), 'gam', 'the padding byte is cut off')
      assert.deepEqual(bounds, { x: -20, y: 40, width: 640, height: 480 })
      assert.deepEqual(pointer, { x: -5, y: 17 })
      assert.equal(c.alive(), true)
    }
  )
})

test('giving a window the keyboard has no answer of its own, and the next question still gets its reply', async () => {
  const asked: number[] = []
  await withServer(
    (opcode, message) => {
      asked.push(opcode)
      if (opcode === 42) return message.readUInt32LE(4) === 5 ? null : 'error'
      const out = reply()
      out.writeInt16LE(17, 18)
      return out
    },
    async (c) => {
      await c.focus(5)
      await c.focus(99) // gone: an error, dropped
      assert.equal((await c.pointer())?.y, 17)
      assert.deepEqual(asked, [42, 43, 42, 43, 38])
      assert.equal(c.alive(), true)
    }
  )
})

test('a server that goes away answers null from then on, at once', async () => {
  await withServer(
    () => null,
    async (c, socket) => {
      const asked = c.pointer()
      socket.destroy()
      assert.equal(await asked, null)
      assert.equal(c.alive(), false)
      assert.equal(await c.pointer(), null)
    }
  )
})

test('a hidden cursor is a picture with nothing drawn in it', () => {
  const picture = (alphas: number[]): Buffer => {
    const out = reply(Buffer.alloc(alphas.length * 4))
    out.writeUInt16LE(alphas.length, 12)
    out.writeUInt16LE(1, 14)
    alphas.forEach((a, i) => out.writeUInt8(a, 32 + i * 4 + 3))
    return out
  }
  assert.equal(pictureIsDrawn(picture([0, 0, 0])), false)
  assert.equal(pictureIsDrawn(picture([0, 0, 200])), true)
})
