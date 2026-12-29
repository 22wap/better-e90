import { expect, test } from 'bun:test'
import { firstAble } from '../src/navigation/engines/first-able'
import { readSpeedLimits } from '../src/navigation/engines/valhalla'
import { createTracker } from '../src/navigation/tracker'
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
  speedLimits: [],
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

test('the speed limit follows the car, and is not guessed where nobody knows it', () => {
  const speedLimits = readSpeedLimits({
    edges: [
      { begin_shape_index: 0, speed_limit: 50 },
      { begin_shape_index: 1 },
      { begin_shape_index: 2, speed_limit: 30 },
      { begin_shape_index: 3, speed_limit: 30 },
    ],
  })
  expect(speedLimits).toHaveLength(3)
  const tracker = createTracker({ ...route, speedLimits })
  const limitAt = (metres: number) => {
    const [longitude, latitude] = north(metres)
    const here = { longitude, latitude, heading: 0, speed: 10, accuracy: 5, source: 'satellites' as const }
    return tracker.update(here, metres / 10, new Date(0)).progress.speedLimit
  }
  expect([100, 300, 600, 900, 1100, 1400].map(limitAt)).toEqual([50, 50, null, null, 30, 30])
})
