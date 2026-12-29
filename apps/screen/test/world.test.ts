import { expect, test } from 'bun:test'
import type { SceneState } from '../src/scene/state'
import { advance, bendOf, createMotion, DASH_PERIOD, isSnow, ROAD_PERIOD, wrap } from '../src/scene/world/motion'

const parked: SceneState = {
  speed: 0,
  acceleration: { long: 0, lat: 0 },
  steering: 0,
  openings: { frontLeft: 0, frontRight: 0, rearLeft: 0, rearRight: 0, boot: 0, bonnet: 0 },
  windows: { frontLeft: 0, frontRight: 0, rearLeft: 0, rearRight: 0 },
  mirrorsFolded: false,
  parked: true,
  lamps: {
    parking: false,
    lowBeam: false,
    highBeam: false,
    fogFront: false,
    fogRear: false,
    brake: false,
    reverse: false,
    indicatorLeft: false,
    indicatorRight: false,
  },
  interiorLight: 0,
  wiping: false,
  rain: 0,
  daylight: 0.8,
  outsideTemperature: 15,
  iceRisk: false,
  awake: true,
}

function run(motion: ReturnType<typeof createMotion>, state: SceneState, seconds: number, dt = 1 / 60) {
  let moving = true
  for (let i = 0; i < Math.round(seconds / dt); i++) moving = advance(motion, state, dt)
  return moving
}

test('the road rolls by at the true speed, without a jump when the pattern wraps, forward and in reverse', () => {
  expect(ROAD_PERIOD % DASH_PERIOD).toBe(0)
  for (const speed of [200 / 3.6, 50 / 3.6, -3]) {
    for (const dt of [1 / 60, 1 / 30]) {
      const motion = createMotion()
      const state = { ...parked, speed }
      run(motion, state, 5, dt)
      let wraps = 0
      for (let i = 0; i < 60 / dt; i++) {
        const before = motion.travel
        advance(motion, state, dt)
        const step = wrap(motion.travel - before + ROAD_PERIOD / 2, ROAD_PERIOD) - ROAD_PERIOD / 2
        expect(step).toBeCloseTo(speed * dt, 6)
        if (Math.abs(motion.travel - before) > ROAD_PERIOD / 2) wraps++
      }
      expect(wraps).toBeGreaterThan(0)
    }
  }
})

test('rain turns to snow below 2 °C only, and an unknown temperature means rain', () => {
  expect(isSnow({ rain: 0.5, outsideTemperature: 1.5 })).toBe(true)
  expect(isSnow({ rain: 0.5, outsideTemperature: 2 })).toBe(false)
  expect(isSnow({ rain: 0.5, outsideTemperature: null })).toBe(false)
  expect(isSnow({ rain: 0, outsideTemperature: -10 })).toBe(false)
})

test('the picture comes back to rest once parked in the dry, not while it rains', () => {
  const motion = createMotion()
  const storm = { ...parked, speed: 36, rain: 0.8, steering: 0.3, outsideTemperature: 1, iceRisk: true }
  expect(run(motion, storm, 20)).toBe(true)
  expect(run(motion, { ...storm, speed: 0 }, 20)).toBe(true)
  expect(run(motion, parked, 20)).toBe(false)
  expect(motion).toMatchObject({ speed: 0, road: 0, bend: 0, rush: 0, rain: 0, snowCover: 0, frost: 0, daylight: 0.8 })
  expect(run(motion, { ...parked, awake: false, outsideTemperature: null }, 20)).toBe(false)
})

test('a change seen on a frame without elapsed time still asks for the next frame', () => {
  const motion = createMotion()
  run(motion, parked, 20)
  expect(advance(motion, { ...parked, daylight: 0 }, 0)).toBe(true)
})

test('night falls in about 1.5 s whatever the frame rate', () => {
  for (const dt of [1 / 60, 1 / 30]) {
    const motion = createMotion()
    run(motion, { ...parked, daylight: 1 }, 20, dt)
    run(motion, { ...parked, daylight: 0 }, 1.5, dt)
    expect(motion.daylight).toBeCloseTo(0.05, 2)
  }
})

test('the road bends to the side of the steering wheel, gently, and stays straight when parked', () => {
  expect(bendOf(0.5, 25)).toBeGreaterThan(0)
  expect(bendOf(-0.5, 25)).toBeCloseTo(-bendOf(0.5, 25))
  expect(bendOf(8, 25)).toBeLessThanOrEqual(0.003)
  expect(bendOf(8, 0)).toBe(0)
})
