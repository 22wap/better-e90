import { afterEach, expect, test } from 'bun:test'
import type { CarMessage, DeviceMessage } from '@e90/protocol'
import type { PanelMessage, SimulatorMessage } from '../src/server/control'
import { startServer } from '../src/server/server'

let stop = () => {}
afterEach(() => stop())

function connect<M>(url: string) {
  const socket = new WebSocket(url)
  const seen: M[] = []
  const waiting = new Set<() => void>()
  socket.onmessage = ({ data }) => {
    seen.push(JSON.parse(data))
    waiting.forEach(check => check())
  }
  const until = <R extends M>(match: (message: M) => message is R) =>
    new Promise<R>(resolve => {
      const check = () => {
        const found = seen.find(match)
        if (!found) return
        waiting.delete(check)
        resolve(found)
      }
      waiting.add(check)
      check()
    })
  return { socket, until }
}

test('a panel drives the car, the screen sees it and can command it', async () => {
  const server = startServer(0, {})
  stop = () => void server.stop()
  const screen = connect<CarMessage>(`ws://localhost:${server.port}/car`)
  const panel = connect<SimulatorMessage>(`ws://localhost:${server.port}/control`)
  await screen.until(m => m.type === 'hello')
  await panel.until(m => m.type === 'describe')

  const send = (message: PanelMessage) => panel.socket.send(JSON.stringify(message))
  send({ type: 'force', key: 'drive.speed', value: 42 })
  await screen.until((m): m is CarMessage => m.type === 'signals' && m.values['drive.speed'] === 42)

  screen.socket.send(JSON.stringify({ type: 'command', id: 7, name: 'body.openBoot', args: {} }))
  const answer = await screen.until((m): m is Extract<CarMessage, { type: 'result' }> => m.type === 'result')
  expect(answer).toEqual({ type: 'result', id: 7, result: { ok: false, reason: 'moving' } })

  const closed = new Promise(resolve => (screen.socket.onclose = resolve))
  send({ type: 'link', faults: { offline: true, latencyMs: 0, missing: [] } })
  await closed
  expect((await fetch(`http://localhost:${server.port}/car`)).status).toBe(503)
})

test('a malformed message is refused and the car goes on', async () => {
  const server = startServer(0, {})
  stop = () => void server.stop()
  const screen = connect<CarMessage>(`ws://localhost:${server.port}/car`)
  const device = connect<DeviceMessage>(`ws://localhost:${server.port}/device`)
  const panel = connect<SimulatorMessage>(`ws://localhost:${server.port}/control`)
  await Promise.all([screen.until(m => m.type === 'hello'), device.until(m => m.type === 'hello'), panel.until(m => m.type === 'describe')])

  for (const message of [
    null,
    { type: 'pace' },
    { type: 'link', faults: {} },
    { type: 'headUnit', action: { do: 'moveTo', longitude: 2, latitude: 48, road: [] } },
    { type: 'headUnit', action: { do: 'media', press: 'step' } },
  ])
    panel.socket.send(JSON.stringify(message))
  device.socket.send(JSON.stringify({ type: 'command', id: 1, name: 'position.followRoute', args: { points: [] } }))
  const answer = await device.until((m): m is Extract<DeviceMessage, { type: 'result' }> => m.type === 'result')
  expect(answer.result).toMatchObject({ ok: false, reason: 'invalidArguments' })

  panel.socket.send(JSON.stringify({ type: 'force', key: 'drive.speed', value: 42 }))
  await screen.until((m): m is CarMessage => m.type === 'signals' && m.values['drive.speed'] === 42)
  await device.until((m): m is DeviceMessage => m.type === 'state' && (m.state.position?.speed ?? 0) > 0)
})
