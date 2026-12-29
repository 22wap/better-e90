import { expect, test } from 'bun:test'
import type { Position } from '@e90/protocol'
import { nextTick, shallowReactive, shallowRef } from 'vue'
import { readPlaces } from '../src/navigation/engines/geoplateforme'
import { readRoute } from '../src/navigation/engines/valhalla'
import { distanceBefore, formatDistance } from '../src/navigation/format'
import { createGuidance, type Trip } from '../src/navigation/guidance'
import type { Maneuver, Place, Point, Route, Step } from '../src/navigation/types'

/** A plane laid on Lyon, in metres to the east and to the north. */
const ground = (x: number, y: number): Point => [4.85 + x / (111_195 * Math.cos((45.75 * Math.PI) / 180)), 45.75 + y / 111_195]

/** Corners in metres, each with what to do there. Driven at 10 m/s, according to the engine. */
function road(...corners: [x: number, y: number, maneuver?: Maneuver][]): Route {
  const steps: Step[] = []
  let distance = 0
  corners.forEach(([x, y, maneuver], at) => {
    const previous = corners[at - 1]
    if (previous) {
      const length = Math.hypot(x - previous[0], y - previous[1])
      distance += length
      steps.at(-1)!.distance += length
      steps.at(-1)!.duration += length / 10
    }
    if (maneuver) steps.push({ maneuver, exit: null, turn: null, instruction: maneuver, road: `${maneuver} ${at}`, at, end: at, distance: 0, duration: 0 })
  })
  return { points: corners.map(([x, y]) => ground(x, y)), distance, duration: distance / 10, steps }
}

const destination: Place = { name: 'Chez Paul', detail: null, longitude: 4.9, latitude: 45.8 }

function drive(answer: Route | (() => Promise<Route>), saved: Trip | null = null) {
  let now = 5_000_000
  /** The date of the machine, which may be put right at any moment. */
  let today = 1_800_000_000_000
  const position = shallowRef<Position | null>(null)
  const asked: { from: Point; heading: number | null }[] = []
  const followed: (Point[] | null)[] = []
  const trip = { current: saved }
  const options = shallowReactive({ avoidTolls: false, avoidMotorways: false })
  const { navigation } = createGuidance({
    engine: {
      route(from, heading) {
        asked.push({ from, heading })
        return typeof answer === 'function' ? answer() : Promise.resolve(answer)
      },
    },
    finder: { find: async () => [], describe: async () => destination },
    position,
    options: () => ({ ...options }),
    followRoute: points => followed.push(points),
    trip: { load: () => trip.current, save: next => (trip.current = next) },
    started: () => {},
    now: () => now,
    today: () => today,
    clock: () => new Date(today),
  })

  function pass(seconds: number) {
    now += seconds * 1000
    today += seconds * 1000
  }
  function stand(x: number, y: number, heading: number, speed: number, seconds = 0) {
    pass(seconds)
    const [longitude, latitude] = ground(x, y)
    position.value = { longitude, latitude, heading, speed, accuracy: 5, source: 'satellites' }
  }
  /** Straight from one place to another, one position per second, engines answering in between. */
  async function go(from: [number, number], to: [number, number], speed: number) {
    const length = Math.hypot(to[0] - from[0], to[1] - from[1])
    const heading = (Math.atan2(to[0] - from[0], to[1] - from[1]) * 180) / Math.PI
    for (let done = 0; done <= length; done += speed) {
      const share = done / length
      stand(from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share, heading, speed, 1)
      await Bun.sleep(0)
    }
  }
  return { navigation, position, asked, followed, trip, options, stand, go, setClock: (hours: number) => (today += hours * 3_600_000) }
}

test('the next manoeuvre comes closer, then gives way to the one after', async () => {
  const car = drive(road([0, 0, 'depart'], [0, 1000, 'right'], [100, 1000, 'left'], [100, 3000, 'arrive']))
  car.stand(0, 0, 0, 0)
  car.navigation.start(destination)
  await Bun.sleep(0)
  const { progress } = car.navigation
  expect(progress.value!.distance).toBeCloseTo(3100, -1)
  expect(progress.value!.duration).toBeCloseTo(310, 0)

  await car.go([0, 0], [0, 700], 10)
  expect(progress.value!.next.maneuver).toBe('right')
  expect(progress.value!.nextDistance).toBeCloseTo(300, -1)
  expect(progress.value!.then?.maneuver).toBe('left')
  expect(progress.value!.duration).toBeCloseTo(240, -1)

  await car.go([0, 1000], [100, 1000], 10)
  await car.go([100, 1010], [100, 1100], 10)
  expect(progress.value!.next.maneuver).toBe('arrive')
  expect(progress.value!.then).toBeNull()
})

test('slow traffic pushes the arrival back', async () => {
  const car = drive(road([0, 0, 'depart'], [0, 6000, 'arrive']))
  car.stand(0, 0, 0, 0)
  car.navigation.start(destination)
  await Bun.sleep(0)
  await car.go([0, 0], [0, 3000], 5)
  expect(car.navigation.progress.value!.duration).toBeGreaterThan(400)
  expect(car.navigation.progress.value!.duration).toBeLessThan(600)
})

test('a road that crosses itself and comes back is followed in order', async () => {
  const loop = road([0, 0, 'depart'], [0, 1000, 'right'], [300, 1000, 'right'], [300, 500, 'right'], [-400, 500, 'uTurn'], [-1000, 500, 'uTurn'], [-400, 500, 'arrive'])
  const car = drive(loop)
  car.stand(0, 0, 0, 0)
  car.navigation.start(destination)
  await Bun.sleep(0)
  const left: number[] = []
  const legs: [[number, number], [number, number]][] = [
    [[0, 0], [0, 1000]],
    [[0, 1000], [300, 1000]],
    [[300, 1000], [300, 500]],
    [[300, 500], [-1000, 500]],
    [[-1000, 500], [-500, 500]],
  ]
  for (const [from, to] of legs) {
    await car.go(from, to, 12)
    left.push(Math.round(car.navigation.progress.value!.distance / 100) * 100)
  }
  expect(left).toEqual([2700, 2400, 1900, 600, 100])
  expect(car.asked).toHaveLength(1)
})

test('leaving the road asks for one new road, and shows the old one until it comes', async () => {
  const first = road([0, 0, 'depart'], [0, 2000, 'arrive'])
  const second = road([500, 1000, 'depart'], [1500, 1000, 'arrive'])
  const answers = [first, second]
  const car = drive(async () => answers.shift()!)
  car.stand(0, 0, 0, 0)
  car.navigation.start(destination)
  await Bun.sleep(0)
  await car.go([0, 0], [0, 1000], 14)
  await car.go([0, 1000], [90, 1000], 14)
  expect(car.navigation.route.value).toBe(first)
  expect(car.navigation.progress.value).not.toBeNull()
  await car.go([104, 1000], [1000, 1000], 14)
  expect(car.asked).toHaveLength(2)
  expect(car.asked[1]!.heading).toBeCloseTo(90)
  expect(car.navigation.route.value).toBe(second)
  expect(car.followed).toEqual([first.points, second.points])
})

test('a new road never shows a manoeuvre of the old one', async () => {
  const answers = [road([0, 0, 'depart'], [0, 2000, 'right'], [500, 2000, 'arrive']), road([90, 1000, 'depart'], [-3000, 1000, 'arrive'])]
  const car = drive(async () => answers.shift()!)
  car.stand(0, 0, 0, 0)
  car.navigation.start(destination)
  await Bun.sleep(0)
  await car.go([0, 0], [0, 1000], 14)
  expect(car.navigation.progress.value!.next.maneuver).toBe('right')
  // The new road starts the other way: the car is not on it yet.
  await car.go([0, 1000], [160, 1000], 14)
  expect(car.navigation.route.value!.steps).toHaveLength(2)
  expect(car.navigation.progress.value).toBeNull()
})

test('says so when the distances can no longer be believed', async () => {
  const car = drive(road([0, 0, 'depart'], [0, 3000, 'arrive']))
  expect(car.navigation.doubt.value).toBe('noPosition')
  car.stand(0, 0, 0, 0)
  car.navigation.start(destination)
  await Bun.sleep(0)
  await car.go([0, 0], [0, 1000], 14)
  expect(car.navigation.doubt.value).toBeNull()
  car.stand(60, 1000, 90, 14, 1)
  expect(car.navigation.doubt.value).toBe('offRoad')
  car.stand(0, 1010, 0, 14, 1)
  expect(car.navigation.doubt.value).toBeNull()
  car.position.value = null
  expect(car.navigation.doubt.value).toBe('noPosition')
  expect(car.navigation.status.value).toBe('guiding')
})

test('other choices of roads are for the current trip too', async () => {
  const car = drive(road([0, 0, 'depart'], [0, 3000, 'arrive']))
  car.stand(0, 0, 0, 0)
  car.options.avoidTolls = true
  await nextTick()
  expect(car.asked).toHaveLength(0)
  car.navigation.start(destination)
  await Bun.sleep(0)
  car.options.avoidTolls = false
  car.options.avoidMotorways = true
  await nextTick()
  expect(car.asked).toHaveLength(2)
})

test('a clock put right while driving does not end the trip', async () => {
  const car = drive(road([0, 0, 'depart'], [0, 3000, 'arrive']))
  car.stand(0, 0, 0, 0)
  car.navigation.start(destination)
  await Bun.sleep(0)
  car.setClock(5)
  car.stand(0, 10, 0, 10, 1)
  expect(car.navigation.destination.value).toBe(destination)
})

test('driving the wrong way asks for a new road', async () => {
  const car = drive(road([0, 0, 'depart'], [0, 3000, 'arrive']))
  car.stand(0, 0, 0, 0)
  car.navigation.start(destination)
  await Bun.sleep(0)
  await car.go([0, 0], [0, 1000], 14)
  await car.go([0, 1000], [0, 900], 14)
  expect(car.asked).toHaveLength(2)
})

test('a car park away from any road does not flood the engine', async () => {
  const car = drive(road([200, 0, 'depart'], [200, 3000, 'arrive']))
  car.stand(0, 0, 90, 0)
  car.navigation.start(destination)
  await Bun.sleep(0)
  for (let i = 0; i < 60; i++) car.stand(0, 0, 90, 0, 1)
  await car.go([0, 0], [190, 0], 3)
  expect(car.asked).toHaveLength(1)
  await car.go([200, 0], [200, 500], 14)
  expect(car.navigation.progress.value!.distance).toBeCloseTo(2500, -2)
})

test('arriving slowly ends the guidance, passing by does not', async () => {
  const car = drive(road([0, 0, 'depart'], [0, 500, 'arrive']))
  car.stand(0, 0, 0, 0)
  car.navigation.start(destination)
  await Bun.sleep(0)
  await car.go([0, 0], [0, 490], 14)
  expect(car.navigation.status.value).toBe('guiding')
  car.stand(0, 492, 0, 2, 1)
  expect(car.navigation.status.value).toBe('arrived')
  expect(car.followed.at(-1)).toBeNull()
  expect(car.trip.current).toBeNull()
  car.navigation.stop()
  expect(car.navigation.status.value).toBe('idle')
})

test('without network, the destination is kept and tried again', async () => {
  const good = road([0, 0, 'depart'], [0, 500, 'arrive'])
  let online = false
  const car = drive(async () => {
    if (!online) throw new Error('offline')
    return good
  })
  car.stand(0, 0, 0, 0)
  car.navigation.start(destination)
  await Bun.sleep(0)
  expect(car.navigation.status.value).toBe('failed')
  online = true
  for (let i = 0; i < 20; i++) car.stand(0, 0, 0, 0, 1)
  await Bun.sleep(0)
  expect(car.navigation.status.value).toBe('guiding')
  expect(car.asked).toHaveLength(2)
})

test('a trip survives a reload, but not a night', async () => {
  const route = road([0, 0, 'depart'], [0, 500, 'arrive'])
  const resumed = drive(route, { place: destination, seenAt: 1_800_000_000_000 - 60_000 })
  expect(resumed.navigation.status.value).toBe('computing')
  resumed.stand(0, 0, 0, 0)
  await Bun.sleep(0)
  expect(resumed.navigation.status.value).toBe('guiding')

  resumed.stand(0, 0, 0, 0, 10 * 3600)
  expect(resumed.navigation.destination.value).toBeNull()
  expect(drive(route, { place: destination, seenAt: 1_800_000_000_000 - 10 * 3_600_000 }).navigation.destination.value).toBeNull()
})

test('a road looked at is not followed until one says so, and is not asked for twice', async () => {
  const route = road([0, 0, 'depart'], [0, 500, 'arrive'])
  const car = drive(route)
  car.stand(0, 0, 0, 0)
  car.navigation.preview(destination)
  await Bun.sleep(0)
  expect(car.navigation.status.value).toBe('ready')
  expect(car.navigation.destination.value).toBeNull()
  expect(car.followed).toEqual([])
  car.navigation.start(destination)
  expect(car.navigation.status.value).toBe('guiding')
  expect(car.followed).toEqual([route.points])
  expect(car.asked).toHaveLength(1)
})

test('distances are said in round figures', () => {
  expect([12_340, 9_960, 2_449, 990, 948, 310, 60].map(formatDistance)).toEqual([
    '12\u00a0km', '10\u00a0km', '2,4\u00a0km', '1,0\u00a0km', '950\u00a0m', '300\u00a0m', '50\u00a0m',
  ])
  expect(distanceBefore(31)).toEqual({ value: '50', unit: 'm' })
  expect(distanceBefore(29)).toBeNull()
})

test('a roundabout is one manoeuvre, from its entry to its exit', () => {
  const { steps } = readRoute({
    trip: {
      summary: { length: 1, time: 60 },
      legs: [
        {
          shape: '',
          maneuvers: [
            { type: 1, instruction: 'Conduisez.', bearing_after: 100, length: 0.5, time: 30, begin_shape_index: 0 },
            { type: 26, instruction: 'Entrez.', street_names: ['Rond-Point'], roundabout_exit_count: 3, bearing_before: 112, bearing_after: 139, length: 0.142, time: 22, begin_shape_index: 62 },
            { type: 27, instruction: 'Quittez.', street_names: ['Rue d’Espagne'], bearing_before: 308, bearing_after: 337, length: 0.644, time: 50, begin_shape_index: 89 },
            { type: 5, instruction: 'Arrivée.', length: 0, time: 0, begin_shape_index: 140 },
          ],
        },
      ],
    },
  })
  expect(steps.map(({ maneuver }) => maneuver)).toEqual(['depart', 'roundabout', 'arrive'])
  expect(steps[1]).toMatchObject({ exit: 3, turn: -135, road: 'Rue d’Espagne', at: 62, end: 89, distance: 786, duration: 72 })
})

test('a place nearby comes before its namesake far away', () => {
  const street = (city: string, coordinates: Point, score: number) => ({
    geometry: { coordinates },
    properties: { _type: 'address' as const, name: 'Rue des Grès', postcode: '00000', city, type: 'street', score },
  })
  const answer = { features: [street('Bordeaux', [-0.57, 44.84], 0.78), street('Millery', [4.78, 45.63], 0.71)] }
  expect(readPlaces(answer, [4.85, 45.75]).map(({ detail }) => detail)).toEqual(['00000 Millery', '00000 Bordeaux'])
})

test('a road already known is followed at once, and asking for one changes nothing', async () => {
  const route = road([0, 0, 'depart'], [0, 500, 'arrive'])
  const car = drive(route)
  car.stand(0, 0, 0, 0)
  const known = await car.navigation.roadTo(destination, new AbortController().signal)
  expect(car.navigation.status.value).toBe('idle')
  expect(car.navigation.route.value).toBeNull()
  car.navigation.start(destination, known)
  expect(car.navigation.status.value).toBe('guiding')
  expect(car.navigation.progress.value).not.toBeNull()
  expect(car.asked).toHaveLength(1)
})
