import { expect, test } from 'bun:test'
import { firstAble } from '../src/navigation/engines/first-able'
import type { Point, Route, RouteEngine } from '../src/navigation/types'

const north = (metres: number): Point => [2.35, 48.85 + metres / 111_195]
const route: Route = {
  points: [north(0), north(500), north(1000), north(1500)],
  distance: 1500,
  duration: 150,
  steps: [
    { maneuver: 'depart', exit: null, turn: null, instruction: '', road: null, at: 0, end: 0, distance: 1500, duration: 150 },
    { maneuver: 'arrive', exit: null, turn: null, instruction: '', road: null, at: 3, end: 3, distance: 0, duration: 0 },
  ],
}
const ask = (engine: RouteEngine, signal = new AbortController().signal) =>
  engine.route(north(0), null, north(1500), { avoidTolls: false, avoidMotorways: false }, signal)

test('the network is only used when the engine on board cannot answer', async () => {
  let online = 0
  const network: RouteEngine = { route: async () => (online++, route) }
  const onBoard: RouteEngine = { route: async () => route }
  const outside: RouteEngine = {
    route: async () => {
      throw new Error('No suitable edges near location')
    },
  }
  await ask(firstAble(onBoard, network))
  expect(online).toBe(0)
  expect(await ask(firstAble(outside, network))).toBe(route)
  expect(online).toBe(1)
  await expect(ask(firstAble(outside, outside))).rejects.toThrow('No engine found a road')
})

test('the address book that could not be opened is tried again', async () => {
  let asked = 0
  const files = Bun.serve({ port: 0, fetch: () => (asked++, new Response(null, { status: 503 })) })
  const script = new URL('../src/navigation/engines/onboard/worker.ts', import.meta.url).href
  const worker = new Worker(URL.createObjectURL(new Blob([`self.name = 'http://localhost:${files.port}/'; await import('${script}')`])))
  const answer = () =>
    new Promise(resolve => {
      worker.onmessage = ({ data }) => resolve(data)
      worker.postMessage({ id: 1, find: 'gare', near: null })
    })
  await answer()
  const before = asked
  await answer()
  expect(asked).toBeGreaterThan(before)
  worker.terminate()
  await files.stop(true)
})
