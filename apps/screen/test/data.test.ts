import { expect, test } from 'bun:test'
import type { SignalPatch } from '@e90/protocol'
import { createSSRApp, effectScope, ref } from 'vue'
import { isFree, moved, placeAt, resized } from '../src/apps/data/grid'
import { readPages, recordedKeys, storePages, widgetRules, type Page } from '../src/apps/data/pages'
import { fitScale, graduations, timeMarks } from '../src/apps/data/scale'
import { shippedPages } from '../src/apps/data/shipped'
import { Sprint } from '../src/apps/data/sprint'
import { carKey, createCar } from '../src/car/car'
import { History } from '../src/car/history'
import { createReadings } from '../src/car/reading'
import { readings, type ReadingKey } from '../src/car/reading-catalogue'
import type { LinkEvents } from '../src/link/link'

test('a history holds the last value until just before the next one', () => {
  const history = new History(10)
  history.push(0, 10)
  history.push(5, 20)
  expect(history.at(-1)).toBeNaN()
  expect(history.at(4)).toBe(10)
  expect(history.at(5 - history.ramp / 2)).toBeCloseTo(15)
  expect(history.at(60)).toBe(20)
})

test('a full history forgets the oldest samples and keeps its peaks', () => {
  const history = new History(1, 10)
  for (let second = 0; second < 100; second++) history.push(second, second === 3 ? 500 : second)
  expect(history.end - history.first).toBeGreaterThanOrEqual(10)
  expect(history.end - history.first).toBeLessThan(15)
  expect(history.at(99)).toBe(99)
  expect(history.at(50)).toBeNaN()
  expect(history.extent(95)).toEqual({ low: 95, high: 99 })
  expect(history.highest).toBe(500)
  history.forgetPeaks()
  expect(history.highest).toBe(99)
})

test('an unknown value is a hole, not a zero', () => {
  const history = new History(10)
  history.push(0, 10)
  history.push(1, null)
  history.push(2, 30)
  expect(history.at(0.95)).toBe(10)
  expect(history.at(1.5)).toBeNaN()
  expect(history.at(2)).toBe(30)
  expect(history.lowest).toBe(10)
})

function withReadings(recorded: () => readonly ReadingKey[]) {
  let events!: LinkEvents<SignalPatch>
  const car = createCar({
    open(given) {
      events = given
      return () => {}
    },
    send: async () => ({ ok: true }),
    ping: async () => 1,
  })
  const scope = effectScope()
  const used = createSSRApp({}).provide(carKey, car).runWithContext(() => scope.run(() => createReadings(recorded))!)
  return { readings: used, give: events.values, stop: () => scope.stop() }
}

test('only the wanted values are recorded, derived ones included', () => {
  const wanted = ref<ReadingKey[]>(['engine.boost'])
  const { readings, give, stop } = withReadings(() => wanted.value)
  give({ 'environment.pressure': 1000, 'engine.boostPressure': 1500, 'drive.speed': 10 })
  const boost = readings.history('engine.boost')
  expect(boost.value(boost.end - 1)).toBeCloseTo(0.5)

  wanted.value = ['engine.boost', 'drive.speed']
  give({ 'drive.speed': 20 })
  expect(readings.history('engine.boost')).toBe(boost)
  expect(readings.history('drive.speed').highest).toBe(20)

  wanted.value = ['drive.speed']
  const samples = boost.end
  give({ 'engine.boostPressure': 1700 })
  expect(boost.end).toBe(samples)
  stop()
})

test('an axis covers its values with few round graduations', () => {
  const speed = { min: 0, max: 220 }
  for (const [low, high, intervals] of [[0, 128, 3], [90, 131, 2], [0, 3, 4], [0, 219, 1]] as const) {
    const scale = fitScale(low, high, speed, intervals)
    expect(scale.min).toBe(0)
    expect(scale.max).toBeGreaterThanOrEqual(high)
    expect(graduations(scale).length).toBeLessThanOrEqual(intervals + 1)
  }
  const water = fitScale(89, 90, { min: 40, max: 130 }, 3)
  expect(water.min).toBeGreaterThan(40)
  expect(water.min).toBeLessThanOrEqual(89)
  expect(water.max).toBeGreaterThanOrEqual(90)
  const steering = fitScale(-80, 200, { min: -540, max: 540 }, 1)
  expect(steering.min).toBeLessThanOrEqual(-80)
  expect(steering.max).toBeGreaterThanOrEqual(200)
  // Beyond what is worth drawing, the curve is cut rather than the rest crushed.
  expect(fitScale(0, 50, { min: 0, max: 25 }, 5).max).toBeLessThanOrEqual(30)
})

test('a time axis ends now', () => {
  expect(timeMarks(30).map(({ text }) => text)).toEqual(['−30 s', '−20 s', '−10 s'])
  expect(timeMarks(120).map(({ text }) => text)).toEqual(['−2 min', '−1 min 30', '−1 min', '−30 s'])
  expect(timeMarks(600)[0]!.share).toBe(0)
})

test('pages survive a round trip', () => {
  const pages = shippedPages()
  pages[0]!.name = 'Circuit'
  expect(readPages(storePages(pages))).toEqual(pages)
})

test('pages of another version give way to the shipped ones', () => {
  expect(readPages(null)).toEqual(shippedPages())
  expect(readPages(JSON.stringify({ version: 0, pages: [] }))).toEqual(shippedPages())
})

test('a widget outlives a signal that disappeared, unless nothing is left to show', () => {
  const at = { x: 0, y: 0, w: 4, h: 2 }
  const pages = [
    {
      id: 1,
      name: 'Mienne',
      widgets: [
        { id: 1, kind: 'curve', keys: ['drive.speed', 'gone.signal'], ...at },
        { id: 2, kind: 'value', keys: ['gone.signal'], ...at },
        { id: 3, kind: 'hologram', keys: [], ...at },
        { id: 4, kind: 'alerts', keys: [], ...at },
      ],
    },
  ] as unknown as Page[]
  const [page] = readPages(storePages(pages))
  expect(page!.widgets.map(({ id }) => id)).toEqual([1, 4])
  expect([...recordedKeys([page!])]).toEqual(['drive.speed'])
})

test('shipped pages fit the grid and their own rules', () => {
  for (const { widgets } of shippedPages())
    for (const widget of widgets) {
      const { least, choice } = widgetRules[widget.kind]
      expect(isFree(widget, widgets.filter(other => other !== widget))).toBe(true)
      expect(widget.w >= least.w && widget.h >= least.h).toBe(true)
      expect(widget.keys.length).toBeGreaterThanOrEqual(choice?.min ?? 0)
      expect(widget.keys.length).toBeLessThanOrEqual(choice?.max ?? 0)
      if (choice?.numbersOnly) for (const key of widget.keys) expect(readings[key].kind).toBe('number')
    }
})

test('widgets move over their neighbours, grow where there is room, and are added where they fit', () => {
  const wall = { x: 3, y: 0, w: 3, h: 6 }
  expect(moved({ x: 0, y: 0, w: 3, h: 2 }, 1, 0, [wall])).toEqual({ x: 6, y: 0, w: 3, h: 2 })
  expect(moved({ x: 0, y: 0, w: 3, h: 2 }, -1, 0, [wall])).toBeNull()
  expect(resized({ x: 1, y: 0, w: 2, h: 2 }, 1, 0, { w: 2, h: 1 }, [wall])).toEqual({ x: 0, y: 0, w: 3, h: 2 })
  expect(resized({ x: 0, y: 0, w: 2, h: 1 }, -1, 0, { w: 2, h: 1 }, [])).toBeNull()
  expect(placeAt({ x: 11, y: 5 }, { w: 3, h: 2 }, { w: 2, h: 1 }, [wall])).toEqual({ x: 9, y: 4, w: 3, h: 2 })
  expect(placeAt({ x: 1, y: 1 }, { w: 8, h: 4 }, { w: 4, h: 2 }, [wall])).toBeNull()
})

/** 10 km/h per second, after `still` seconds at rest. */
function accelerate(sprint: Sprint, still: number, upTo: number) {
  sprint.push(0, 0)
  for (let tenth = 1; tenth <= upTo; tenth++) sprint.push(still + tenth / 10, tenth)
}

test('the chronometer times a standing start to a tenth', () => {
  const sprint = new Sprint()
  accelerate(sprint, 30, 100)
  expect(sprint.last!.to50).toBeCloseTo(5, 1)
  expect(sprint.last!.to100).toBeCloseTo(10, 1)
  expect(sprint.phase).toBe('idle')
})

test('the chronometer gives up when the foot lifts or the speed is lost, and keeps the last time', () => {
  const sprint = new Sprint()
  accelerate(sprint, 30, 100)
  const { last } = sprint
  sprint.push(50, 0)
  expect(sprint.phase).toBe('ready')
  sprint.push(50.1, 5)
  sprint.push(52, 60)
  sprint.push(53, 50)
  expect(sprint.phase).toBe('idle')
  sprint.push(54, 120)
  expect(sprint.last).toBe(last)
  sprint.push(60, 0)
  sprint.push(61, NaN)
  expect(sprint.phase).toBe('idle')
})

test('a value that stays at zero keeps its axis on its own side', () => {
  expect(fitScale(0, 0, { min: -0.2, max: 1.6 }, 4)).toMatchObject({ min: 0 })
  const steering = fitScale(0, 0, { min: -540, max: 540 }, 4)
  expect(steering.min).toBe(-steering.max)
})
