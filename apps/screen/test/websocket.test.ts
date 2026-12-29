import { afterEach, expect, test } from 'bun:test'
import { PROTOCOL_VERSION, type CarMessage } from '@e90/protocol'
import type { CarLink } from '../src/car/car'
import { webSocketLink } from '../src/link/websocket'

let clean = () => {}
afterEach(() => clean())

function fakeBox(version = PROTOCOL_VERSION) {
  const server = Bun.serve({
    port: 0,
    fetch: (request, server) => (server.upgrade(request) ? undefined : new Response(null, { status: 400 })),
    websocket: {
      open: socket => void socket.send(JSON.stringify({ type: 'hello', version, name: 'Fake', software: '1' } satisfies CarMessage)),
      message(socket, raw) {
        const { id, name } = JSON.parse(String(raw))
        if (name === 'body.openBoot') return void socket.close()
        socket.send(JSON.stringify({ type: 'result', id, result: { ok: true } } satisfies CarMessage))
      },
    },
  })
  const link: CarLink = webSocketLink(`ws://localhost:${server.port}`, (message: Extract<CarMessage, { type: 'signals' }>) => message.values)
  const statuses: string[] = []
  const online = new Promise<void>(resolve => {
    const close = link.open({ values() {}, identity() {}, status: status => void (statuses.push(status), status !== 'connecting' && resolve()) })
    clean = () => (close(), void server.stop(true))
  })
  return { link, online, statuses }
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
