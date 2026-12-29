import { afterEach, expect, test } from 'bun:test'
import { PROTOCOL_VERSION, type CarMessage } from '@e90/protocol'
import type { CarLink } from '../src/car/car'
import { webSocketLink } from '../src/link/websocket'

let clean = () => {}
afterEach(() => clean())

function fakeBox(version = PROTOCOL_VERSION) {
  let hung = false
  const server = Bun.serve({
    port: 0,
    fetch: (request, server) => (server.upgrade(request) ? undefined : new Response(null, { status: 400 })),
    websocket: {
      open: socket => void socket.send(JSON.stringify({ type: 'hello', version, name: 'Fake', software: '1' } satisfies CarMessage)),
      message(socket, raw) {
        const { id, name } = JSON.parse(String(raw))
        if (name === 'body.openBoot') return void socket.close()
        // Hangs from there on, without closing anything.
        if (name === 'body.lock') hung = true
        if (hung) return
        socket.send(JSON.stringify({ type: 'result', id, result: { ok: true } } satisfies CarMessage))
      },
    },
  })
  const link: CarLink = webSocketLink(`ws://localhost:${server.port}`, (message: Extract<CarMessage, { type: 'signals' }>) => message.values)
  const statuses: string[] = []
  let lost = () => {}
  const online = new Promise<void>(resolve => {
    const close = link.open({ values() {}, identity() {}, status: status => void (statuses.push(status), status === 'connecting' ? lost() : resolve()) })
    clean = () => (close(), void server.stop(true))
  })
  return { link, online, statuses, lost: () => new Promise<void>(resolve => (lost = resolve)) }
}

test('commands are answered, and a cut link answers offline', async () => {
  const { link, online } = fakeBox()
  expect(await link.send('environment.wipe', {})).toEqual({ ok: false, reason: 'offline' })
  await online
  expect(await link.send('environment.wipe', {})).toEqual({ ok: true })
  expect(await link.send('body.openBoot', {})).toEqual({ ok: false, reason: 'offline' })
})

test('another protocol version is reported instead of being misread', async () => {
  const { online, statuses } = fakeBox(99)
  await online
  expect(statuses.at(-1)).toBe('incompatible')
})

test('a box that hangs without closing is a lost link, not a car at a steady speed', async () => {
  const { link, online, statuses, lost } = fakeBox()
  await online
  const answer = link.send('body.lock', { action: 'lock' })
  await lost()
  expect(statuses).toEqual(['connecting', 'online', 'connecting'])
  expect(await answer).toMatchObject({ ok: false, reason: 'offline' })
}, 10_000)
