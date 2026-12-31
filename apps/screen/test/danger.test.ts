import { afterEach, beforeEach, describe, expect, jest, test } from 'bun:test'
import type { Position } from '@e90/protocol'
import { effectScope, nextTick, ref, shallowRef } from 'vue'
import { readCameras } from '../../../scripts/danger-zones/read'
import { createAlert } from '../src/danger/alert'
import { readDangers, type Dangers } from '../src/danger/data'
import type { DangerRow } from '../src/danger/file'
import { createLine } from '../src/danger/line'
import { aheadOf, alongRoute, createLookout, type Notice, type Shown } from '../src/danger/matching'
import type { Point } from '../src/navigation/types'

/** A plane laid on Lyon, in metres to the east and to the north. */
const ground = (x: number, y: number): Point => [4.85 + x / (111_195 * Math.cos((45.75 * Math.PI) / 180)), 45.75 + y / 111_195]

type Camera = { at: [number, number]; road?: [number, number][]; bothWays?: boolean; limit?: number }

/** A zone from 500 m before the camera to 1000 m after it. */
function dangers(...cameras: Camera[]) {
  const rows = cameras.map(({ at, road, bothWays = false, limit = 80 }): DangerRow => {
    const points = road?.map(([x, y]) => ground(x, y).map(degrees => Math.round(degrees * 1e6)) as Point)
    const steps = points?.flatMap(([x, y], i) => [x - (points[i - 1]?.[0] ?? 0), y - (points[i - 1]?.[1] ?? 0)])
    const along = road ? Math.hypot(at[0] - road[0]![0], at[1] - road[0]![1]) : 0
    return [...ground(...at), 'fixed', limit, 500, 1000, bothWays ? 1 : 0, steps ?? null, along]
  })
  return readDangers({ source: { name: 'Essai', licence: '', url: '', date: '2026-01-01' }, dangers: rows })
}

/** Northbound, the camera at 3000 m. */
const north: Camera = { at: [0, 3000], road: [[0, 0], [0, 6000]] }
const route = (...corners: [number, number][]) => createLine(corners.map(([x, y]) => ground(x, y)))

/** Drives straight, without guidance, one position per second, and tells where each warning began and ended, in metres driven. */
function drive(known: Dangers, from: [number, number], to: [number, number], speed: number, shown: Shown = 'exact') {
  const lookout = createLookout()
  const [east, up] = [to[0] - from[0], to[1] - from[1]]
  const length = Math.hypot(east, up)
  const warnings: { began: number; ended: number | null }[] = []
  let before: Notice | null = null
  for (let driven = 0, now = 0; driven <= length; driven += speed, now++) {
    const [longitude, latitude] = ground(from[0] + (east * driven) / length, from[1] + (up * driven) / length)
    const here: Position = { longitude, latitude, heading: (Math.atan2(east, up) * 180) / Math.PI, speed, accuracy: 4, source: 'satellites' }
    const notice = lookout.update(aheadOf(known, here, shown), speed, now)
    if (notice && !before) warnings.push({ began: driven, ended: null })
    if (!notice && before) warnings.at(-1)!.ended = driven
    before = notice
  }
  return warnings
}

describe('along the route', () => {
  test('a camera on the road, before a turn', async () => {
    const [met, ...others] = alongRoute(await dangers(north), route([0, 0], [0, 4000], [2000, 4000]), 'exact')
    expect(met!.start).toBeCloseTo(3000, -1)
    expect(others).toBeEmpty()
  })

  test('not one on a parallel road, the opposite carriageway or a road that crosses', async () => {
    const parallel: Camera = { at: [35, 3000], road: [[35, 0], [35, 6000]], bothWays: true }
    const opposite: Camera = { at: [-10, 3000], road: [[-10, 6000], [-10, 0]] }
    const crossing: Camera = { at: [5, 2000], road: [[-2000, 2000], [2000, 2000]], bothWays: true }
    expect(alongRoute(await dangers(parallel, opposite, crossing), route([0, 0], [0, 6000]), 'zones')).toBeEmpty()
  })

  test('when one drives the other way, the zone is where it lies, not mirrored', async () => {
    const [met] = alongRoute(await dangers({ ...north, bothWays: true }), route([0, 6000], [0, 0]), 'zones')
    expect(met!.start).toBeCloseTo(6000 - 4000, -1)
    expect(met!.end).toBeCloseTo(6000 - 2500, -1)
  })

  test('twice, when the route comes back', async () => {
    expect(alongRoute(await dangers(north), route([0, 0], [0, 4000], [500, 4000], [500, 0], [0, 0], [0, 4000]), 'exact')).toHaveLength(2)
  })
})

test('a camera the route meets again is announced when it comes, not once the first pass is over', async () => {
  const known = await dangers(north)
  const road = route([0, 0], [0, 5000], [500, 5000], [500, 0], [0, 0], [0, 5000])
  const met = alongRoute(known, road, 'exact')
  const lookout = createLookout()
  const announced: number[] = []
  for (let driven = 0, warned = false; driven < road.length; driven += 20) {
    const from = met.map(stretch => ({ ...stretch, start: stretch.start - driven, end: stretch.end - driven }))
    const notice = lookout.update(from, 20, driven / 20)
    if (notice && !warned) announced.push(notice.before)
    warned = notice !== null
  }
  expect(announced).toHaveLength(2)
  for (const metres of announced) expect(metres).toBeLessThanOrEqual(500)
})

describe('without a route', () => {
  test('warned in time for the speed, until it is passed', async () => {
    const [fast, ...others] = drive(await dangers(north), [0, 0], [0, 6000], 25)
    expect(3000 - fast!.began).toBeWithin(20 * 25, 30 * 25)
    expect(fast!.ended! - 3000).toBeWithin(0, 60)
    expect(others).toBeEmpty()
    // In town, 25 s would be too late.
    expect(3000 - drive(await dangers(north), [0, 0], [0, 6000], 10)[0]!.began).toBeWithin(490, 511)
  })

  test('a zone is announced before it begins and left when it ends', async () => {
    const [zone] = drive(await dangers(north), [0, 0], [0, 6000], 20, 'zones')
    expect(zone!.began).toBeWithin(2500 - 30 * 20, 2500 - 20 * 20)
    expect(zone!.ended!).toBeWithin(4000, 4050)
  })

  test('silent on a parallel road, in the opposite direction, and with the camera behind', async () => {
    const known = await dangers(north)
    expect(drive(known, [45, 0], [45, 6000], 25)).toBeEmpty()
    expect(drive(known, [-10, 6000], [-10, 0], 25)).toBeEmpty()
    expect(drive(known, [0, 3050], [0, 6000], 25)).toBeEmpty()
  })

  test('where the road is unknown, only what lies straight ahead', async () => {
    const known = await dangers({ at: [0, 3000] })
    expect(drive(known, [0, 0], [0, 6000], 25)).toHaveLength(1)
    expect(drive(known, [200, 0], [200, 6000], 25)).toBeEmpty()
    expect(drive(known, [0, 3050], [0, 6000], 25)).toBeEmpty()
  })

  test('warned from afar only when the road is known to lead there', async () => {
    const unknown = await dangers({ at: [0, 3000] })
    expect(3000 - drive(unknown, [0, 0], [0, 6000], 5)[0]!.began).toBeWithin(140, 151)
    expect(3000 - drive(unknown, [0, 0], [0, 6000], 10)[0]!.began).toBeWithin(240, 251)
    const [met] = alongRoute(unknown, route([0, 0], [0, 6000]), 'exact')
    expect(createLookout().update([{ ...met!, start: 490, end: 490 }], 5, 0)).not.toBeNull()
  })

  test('one position beside the road does not make the warning blink', async () => {
    const lookout = createLookout()
    const known = await dangers(north)
    const at = (x: number, y: number) => {
      const [longitude, latitude] = ground(x, y)
      return aheadOf(known, { longitude, latitude, heading: 0, speed: 20, accuracy: 4, source: 'satellites' }, 'exact')
    }
    expect(lookout.update(at(0, 2700), 20, 0)).not.toBeNull()
    expect(lookout.update(at(60, 2720), 20, 1)).not.toBeNull()
    expect(lookout.update(at(60, 2800), 20, 5)).toBeNull()
  })
})

describe('the glow', () => {
  beforeEach(() => void jest.useFakeTimers())
  afterEach(() => void jest.useRealTimers())

  async function approach() {
    const [danger] = (await dangers(north)).all
    const notice = shallowRef<Notice | null>(null)
    const speed = ref<number | null>(70)
    const scope = effectScope()
    const alert = scope.run(() => createAlert(notice, speed))!
    return {
      alert,
      async at(before: number, kmh = 70) {
        notice.value = { danger: danger!, before, left: before + 1500, warnedFrom: 500 }
        speed.value = kmh
        await nextTick()
      },
      async passed() {
        notice.value = null
        await nextTick()
      },
      async wait(ms: number) {
        jest.advanceTimersByTime(ms)
        await nextTick()
      },
      stop: () => scope.stop(),
    }
  }

  test('lasts for the approach, rests inside the zone, and comes back above the limit', async () => {
    const { alert, at, passed, wait, stop } = await approach()
    expect(alert.pressing.value).toBeFalse()
    await at(500)
    await wait(60_000)
    expect(alert.pressing.value).toBeTrue()
    await at(0)
    expect(alert.pressing.value).toBeTrue()
    await wait(5000)
    expect(alert.pressing.value).toBeFalse()

    await at(0, 90)
    await wait(60_000)
    expect([alert.pressing.value, alert.over.value]).toEqual([true, true])
    await at(0, 75)
    await wait(5000)
    expect([alert.pressing.value, alert.over.value]).toEqual([false, false])

    await passed()
    await wait(60_000)
    expect(alert.pressing.value).toBeFalse()
    stop()
  })

  test('goes out with the danger, even above its limit', async () => {
    const { alert, at, passed, stop } = await approach()
    await at(0, 90)
    await passed()
    expect([alert.pressing.value, alert.over.value]).toEqual([false, false])
    stop()
  })
})

describe('files of cameras', () => {
  const read = (text: string, name = 'zones.csv') =>
    readCameras([{ name, text, date: null }]).map(({ longitude, latitude, kind, limit }) => [longitude, latitude, kind, limit])

  test('as Lufop writes them', () => {
    const text = [
      '2.123305, 48.817236, "FR Radar Fixe FR 50"',
      '2.2, 48.8, "Radar Feu Rouge FR"',
      '2.3, 48.8, "Radar Troncon Debut FR"',
      '2.4, 48.8, "Radar Troncon Fin FR"',
      '2.5, 48.8, "Radar Fixe FR Passage Niveau"',
      '6.1197, 60.1, "Radar Fixe NO 80"',
    ].join('\r\n')
    expect(read(text)).toEqual([
      [2.123305, 48.817236, 'fixed', 50],
      [2.2, 48.8, 'redLight', null],
      [2.3, 48.8, 'average', null],
      [2.5, 48.8, 'crossing', null],
    ])
    expect(read('2.1,48.8,"Dans les deux sens"', 'CSV/FrFixe90.csv')).toEqual([[2.1, 48.8, 'fixed', 90]])
  })

  test('with a title row, semicolons and decimal commas', () => {
    expect(read('X;Y;TYPE;SPEED;DIRTYPE;DIRECTION\n5,32739;45,95796;1;80;1;210')).toEqual([[5.32739, 45.95796, 'fixed', 80]])
    expect(read('Numéro de radar;Type de radar;VMA ;Latitude; Longitude\n103;ETF;70;+48.67029;+2.27976\n7;ETFR;NA;+48.1;+2.1')).toEqual([
      [2.27976, 48.67029, 'fixed', 70],
      [2.1, 48.1, 'redLight', null],
    ])
  })
})
