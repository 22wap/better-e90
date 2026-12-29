import type { SceneState } from '../state'

/** Motorway lane line: 3 m painted, 10 m bare. */
export const DASH = 3
export const DASH_PERIOD = 13
/** The road repeats itself after this distance, in metres. Every pattern laid on it must fit a whole number of times. */
export const ROAD_PERIOD = 8 * DASH_PERIOD
/** The box of air around the car where it rains, in metres. */
export const AIR = { width: 10, height: 3.6, length: 14 }
/** Drops fall at 3, 4 or 5 times the pace of `fall`: whole numbers, so that nothing jumps when it wraps. */
export const FALL_CYCLES = 4
/** Splashes lived by one spot before the pattern repeats. */
export const SPLASH_CYCLES = 16

const SPLASH_LIFE = 0.35
const FALL_SPEED = { rain: 9, snow: 1.4 }
/** Above this, wind would lay the rain flat: real, but it no longer reads as rain. */
const MAX_WIND = 15
const MAX_BEND = 0.003
const STEERING_RATIO = 16
const WHEELBASE = 2.76
/** The eye does not see a step this small: the value has arrived. */
const ARRIVED = 0.002
/** `warmth` only tints the light, by 5 % at most: a thermometer that hesitates must not keep the scene awake. */
const WARMTH_ARRIVED = 0.03

/** What the world is showing now, on its way to what the car says. Shares are 0..1. */
export type Motion = {
  /** m/s */
  speed: number
  /** Metres along the road, wrapped on ROAD_PERIOD. */
  travel: number
  /** 0 studio floor, 1 road. */
  road: number
  /** The road's sideways shift is bend × distance², positive to the left. */
  bend: number
  /** Side streaks: how many and how strong. */
  rush: number
  daylight: number
  /** Overall light: comes up with the first pictures. */
  power: number
  rain: number
  /** 0 it rains, 1 it snows. */
  snow: number
  wet: number
  snowCover: number
  frost: number
  /** -1 cold, 1 hot. */
  warmth: number
  /** m/s, air rushing backwards through the rain. */
  wind: number
  /** m/s */
  fallSpeed: number
  /** Wrapped on 1. */
  fall: number
  /** Metres, wrapped on AIR.length. */
  drift: number
  /** Wrapped on 1. */
  splash: number
}

export const createMotion = (): Motion => ({
  speed: 0,
  travel: 0,
  road: 0,
  bend: 0,
  rush: 0,
  daylight: 0,
  power: 0,
  rain: 0,
  snow: 0,
  wet: 0,
  snowCover: 0,
  frost: 0,
  warmth: 0,
  wind: 0,
  fallSpeed: FALL_SPEED.rain,
  fall: 0,
  drift: 0,
  splash: 0,
})

export const clamp = (value: number, min = 0, max = 1) => Math.min(max, Math.max(min, value))
export const mix = (from: number, to: number, share: number) => from + (to - from) * share
export const wrap = (value: number, period: number) => ((value % period) + period) % period

export function ramp(from: number, to: number, value: number) {
  const share = clamp((value - from) / (to - from))
  return share * share * (3 - 2 * share)
}

/** Below 2 °C what falls is snow. Unknown temperature: rain. */
export const isSnow = (state: Pick<SceneState, 'rain' | 'outsideTemperature'>) =>
  state.rain > 0 && state.outsideTemperature !== null && state.outsideTemperature < 2

export function bendOf(steering: number, speed: number) {
  const curvature = Math.tan(clamp(steering / STEERING_RATIO, -0.7, 0.7)) / WHEELBASE
  return MAX_BEND * Math.tanh(curvature / 2 / MAX_BEND) * ramp(2, 14, speed)
}

/** Neutral at 14 °C, and when unknown. */
const warmthOf = (temperature: number | null) => (temperature === null ? 0 : clamp((temperature - 14) / 18, -1, 1))

type Followed = 'speed' | 'road' | 'bend' | 'daylight' | 'power' | 'rain' | 'snow' | 'wet' | 'snowCover' | 'frost' | 'warmth'

/** Moves one value towards its target, 95 % there after `seconds`, whatever the frame rate. True while it is on its way. */
function follow(motion: Motion, key: Followed, target: number, seconds: number, dt: number, arrived = ARRIVED) {
  const next = target + (motion[key] - target) * Math.exp((-3 * dt) / seconds)
  motion[key] = Math.abs(next - target) < arrived ? target : next
  return motion[key] !== target
}

/** Moves one step towards the state. False: everything has arrived and nothing falls or rolls. */
export function advance(motion: Motion, state: Readonly<SceneState>, dt: number): boolean {
  const snows = isSnow(state)
  if (motion.rain === 0) motion.snow = Number(snows)

  let moving = follow(motion, 'speed', state.speed, 0.35, dt, 0.01)
  moving = follow(motion, 'road', clamp(Math.abs(state.speed) / 3), 1.6, dt) || moving
  moving = follow(motion, 'bend', bendOf(state.steering, motion.speed), 0.8, dt, 0.00001) || moving
  moving = follow(motion, 'daylight', state.daylight, 1.5, dt) || moving
  moving = follow(motion, 'power', 1, 1.5, dt) || moving
  moving = follow(motion, 'rain', state.rain, 1, dt) || moving
  // When it stops, the last drops stay what they were.
  if (state.rain > 0) moving = follow(motion, 'snow', Number(snows), 1.5, dt) || moving
  moving = follow(motion, 'wet', snows ? 0 : Math.min(1, state.rain * 2.5), 2.5, dt) || moving
  moving = follow(motion, 'snowCover', snows ? 0.35 + 0.55 * state.rain : 0, 4, dt) || moving
  moving = follow(motion, 'frost', Number(state.iceRisk), 2.5, dt) || moving
  moving = follow(motion, 'warmth', warmthOf(state.outsideTemperature), 2.5, dt, WARMTH_ARRIVED) || moving

  motion.rush = ramp(30 / 3.6, 140 / 3.6, Math.abs(motion.speed))
  motion.travel = wrap(motion.travel + motion.speed * dt, ROAD_PERIOD)
  if (motion.rain > 0) {
    motion.wind = MAX_WIND * Math.tanh(motion.speed / 18)
    motion.fallSpeed = mix(FALL_SPEED.rain, FALL_SPEED.snow, motion.snow)
    motion.fall = wrap(motion.fall + (motion.fallSpeed * dt) / (AIR.height * FALL_CYCLES), 1)
    motion.drift = wrap(motion.drift + motion.wind * dt, AIR.length)
    motion.splash = wrap(motion.splash + dt / (SPLASH_LIFE * SPLASH_CYCLES), 1)
  }
  return moving || motion.speed !== 0 || motion.rain > 0
}
