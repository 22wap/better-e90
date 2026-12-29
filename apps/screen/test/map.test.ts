import { describe, expect, test } from 'bun:test'
import { createCameraMan, drivingZoom, fit, mixCameras, shift, type Camera } from '../src/map/camera'
import { createMapControl } from '../src/map/map-control'
import { createRouteLine, toWorld } from '../src/map/route-line'
import { createTracker, offset, turnBetween, type Fix } from '../src/map/tracker'
import type { Point } from '../src/navigation/types'
import { layouts, showsMap } from '../src/stage/layouts'

const paris = { longitude: 2.35, latitude: 48.85 }
const DEGREE = 111_195
const north = (metres: number) => ({ ...paris, latitude: paris.latitude + metres / DEGREE })
const camera = (over: Partial<Camera> = {}): Camera => ({ ...paris, zoom: 16, bearing: 0, pitch: 0, focusX: 960, focusY: 360, ...over })

describe('position between two messages', () => {
  const drive = (heading: number, speed = 20) => {
    const tracker = createTracker()
    const fix = (at: number): Fix => ({ ...north(speed * at), heading, speed })
    return { tracker, fix }
  }

  test('carries on at the speed of the car, without lag and without a jump', () => {
    const { tracker, fix } = drive(0)
    let before = 0
    for (let frame = 0; frame <= 120; frame++) {
      const now = frame / 60
      if (frame % 12 === 0) tracker.update(fix(now), now)
      const { north: metres } = offset({ ...paris, heading: 0, speed: 0 }, tracker.at(now)!)
      expect(Math.abs(metres - 20 * now)).toBeLessThan(0.1)
      if (frame) expect(metres - before).toBeCloseTo(20 / 60, 1)
      before = metres
    }
  })

  test('absorbs a wrong guess little by little', () => {
    const { tracker } = drive(0)
    tracker.update({ ...paris, heading: 0, speed: 0 }, 0)
    tracker.update({ ...north(4), heading: 0, speed: 0 }, 10)
    const at = (now: number) => offset({ ...paris, heading: 0, speed: 0 }, tracker.at(now)!).north
    expect(at(10)).toBeCloseTo(0, 1)
    expect(at(10.35)).toBeGreaterThan(2)
    expect(at(12)).toBeCloseTo(4, 1)
    expect(tracker.at(10.5)!.moving).toBeTrue()
    expect(tracker.at(14)!.moving).toBeFalse()
  })

  test('braking to a halt does not send the car past where it stops', () => {
    const { tracker } = drive(0)
    tracker.update({ ...paris, heading: 0, speed: 5 }, 0)
    tracker.update({ ...north(4), heading: 0, speed: 3 }, 1)
    const furthest = offset({ ...paris, heading: 0, speed: 0 }, tracker.at(2.4)!).north
    expect(furthest).toBeLessThan(4 + 2.26)
  })

  test('turns the short way across north', () => {
    expect(turnBetween(350, 10)).toBe(20)
    expect(turnBetween(10, 350)).toBe(-20)
    const { tracker } = drive(0)
    tracker.update({ ...paris, heading: 358, speed: 10 }, 0)
    tracker.update({ ...paris, heading: 2, speed: 10 }, 0.2)
    const { heading } = tracker.at(0.3)!
    expect(Math.abs(turnBetween(0, heading!))).toBeLessThan(6)
  })

  test('goes at once to a place it cannot have driven to', () => {
    const { tracker } = drive(0)
    tracker.update({ ...paris, heading: null, speed: 0 }, 0)
    tracker.update({ ...north(5000), heading: null, speed: 0 }, 1)
    expect(tracker.at(1)!.latitude).toBeCloseTo(north(5000).latitude, 6)
  })
})

describe('camera', () => {
  test('stands back with speed and comes closer to a manoeuvre', () => {
    expect(drivingZoom(130, null)).toBeLessThan(drivingZoom(90, null))
    expect(drivingZoom(90, null)).toBeLessThan(drivingZoom(50, null))
    expect(drivingZoom(0, null)).toBe(drivingZoom(50, null))
    expect(drivingZoom(170, null)).toBe(drivingZoom(130, null))
    expect(drivingZoom(130, 20_000)).toBe(drivingZoom(130, null))
    expect(drivingZoom(130, 400)).toBeGreaterThan(drivingZoom(130, 1200))
    expect(drivingZoom(50, 0)).toBeLessThanOrEqual(17)
  })

  test('the overview holds the whole route in its frame', () => {
    const points: Point[] = [[2.1, 48.7], [2.5, 48.75], [2.3, 49]]
    const frame = { left: 850, right: 1880, top: 60, bottom: 660 }
    const view = fit(points, frame, 15)
    const centre = toWorld([view.longitude, view.latitude])
    for (const point of points) {
      const [x, y] = toWorld(point)
      const scale = 512 * 2 ** view.zoom
      const [left, top] = [view.focusX + (x - centre[0]) * scale, view.focusY + (y - centre[1]) * scale]
      expect(left).toBeWithin(frame.left - 0.01, frame.right + 0.01)
      expect(top).toBeWithin(frame.top - 0.01, frame.bottom + 0.01)
    }
  })

  test('gliding from far to close never sends the target further away on the screen', () => {
    const far = camera({ longitude: 1.8, zoom: 10 })
    const close = camera({ zoom: 17 })
    let before = Infinity
    for (let share = 0; share <= 1; share += 0.05) {
      const view = mixCameras(far, close, share)
      const pixels = (toWorld([close.longitude, close.latitude])[0] - toWorld([view.longitude, view.latitude])[0]) * 512 * 2 ** view.zoom
      expect(pixels).toBeLessThanOrEqual(before + 0.001)
      before = pixels
    }
    expect(mixCameras(close, far, 1).longitude).toBeCloseTo(far.longitude, 9)
    expect(mixCameras(close, far, 0).longitude).toBeCloseTo(close.longitude, 9)
  })

  test('reaches its target, then rests', () => {
    const man = createCameraMan()
    man.step(camera(), 0)
    const target = camera({ zoom: 15, bearing: 350, pitch: 55 })
    let view = camera()
    for (let frame = 0; frame < 300; frame++) {
      const next = man.step(target, 1 / 60)
      expect(shift(view, next)).toBeLessThan(60)
      view = next
    }
    expect(man.settled).toBeTrue()
    expect(view).toEqual(target)
  })

  test('after a tap, soon catches up with the car', () => {
    const framesFrom = (from: Camera) => {
      const man = createCameraMan()
      man.step(camera(), 0)
      man.glideFrom(from)
      let frames = 0
      do man.step(camera(), 1 / 60)
      while (++frames && !man.settled)
      return frames
    }
    expect(framesFrom(camera({ focusX: 970 }))).toBeLessThan(25)
    expect(framesFrom(camera({ focusX: 1500 }))).toBeGreaterThan(45)
  })
})

describe('by hand', () => {
  test('going back to the car forgets what the hand did', () => {
    const map = createMapControl()
    map.zoomBy(1)
    map.release()
    expect(map.touches.value).toBeGreaterThan(0)
    map.follow()
    expect([map.view.value, map.zoom.value, map.touches.value]).toEqual(['follow', 0, 0])
  })

  test('zooming past the limit is not to be undone step by step', () => {
    const map = createMapControl()
    for (let press = 0; press < 20; press++) map.zoomBy(1)
    const closest = map.zoom.value
    map.zoomBy(-1)
    expect(map.zoom.value).toBe(closest - 1)
    expect(closest).toBeLessThan(5)
  })

  test('beside the car, only the part of the map one sees opens it', () => {
    expect(showsMap(layouts.showroom, 1880, 40)).toBeTrue()
    expect(showsMap(layouts.showroom, 1500, 200)).toBeTrue()
    expect(showsMap(layouts.showroom, 300, 300)).toBeFalse()
    expect(showsMap(layouts.showroom, 1880, 580)).toBeFalse()
    expect(showsMap(layouts.split, 1880, 580)).toBeTrue()
    expect(showsMap(layouts.split, 1880, 660)).toBeFalse()
    expect(showsMap(layouts.split, 610, 388)).toBeFalse()
  })
})

describe('route', () => {
  const points: Point[] = [[2.3, 48.8], [2.3, 48.81], [2.32, 48.81]]
  const line = createRouteLine(points)

  test('measures what is behind the car', () => {
    expect(line.driven(2, 0)).toBe(1)
    expect(line.driven(0, 0)).toBe(0)
    const corner = line.driven(1, 0)
    expect(line.driven(1, 0.005 * DEGREE)).toBeCloseTo(corner / 2, 2)
  })

  test('cuts out the road around a manoeuvre', () => {
    const [before, corner, after] = line.around(1, 50, 50)
    expect(corner).toEqual(points[1]!)
    expect((points[1]![1] - before![1]) * DEGREE).toBeCloseTo(50, 0)
    expect((after![0] - points[1]![0]) * DEGREE * Math.cos((48.81 * Math.PI) / 180)).toBeCloseTo(50, 0)
    expect(line.around(2, 50, 50).at(-1)![0]).toBeCloseTo(points[2]![0], 9)
  })
})
