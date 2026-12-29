import { MathUtils, type MeshStandardMaterial } from 'three'
import { corners, type Lamp, type Opening, type SceneState } from '../state'
import type { CarRig, Mover } from './rig'

const OPENING_TIME = 0.7
const FOLDING_TIME = 1.1
const SWEEP_TIME = 1.25
const WHEEL_RADIUS = 0.316
const STEERING_RATIO = 16
/** m/s between which the spokes melt into a disc: beyond, 60 images a second would show them turning backwards. */
const BLUR = { from: 4, to: 11 }
/** Radians of lean per m/s². */
const LEAN = { roll: 0.0055, pitch: 0.0035 }
/** Metres the car sits down per m/s², accelerating or braking. */
const SQUAT = 0.0012
const BULB_TIME = 0.09
const FOLDED = { left: 1, right: 1 }
const UNFOLDED = { left: 0, right: 0 }

const brightness: Record<Lamp, number> = {
  parking: 1.6,
  lowBeam: 5,
  highBeam: 6,
  fogFront: 4,
  fogRear: 2.2,
  brake: 2.2,
  reverse: 3,
  indicatorLeft: 2.6,
  indicatorRight: 2.6,
}
const lampNames = Object.keys(brightness) as Lamp[]

/** Constant speed towards the target, reached exactly. */
function step(now: number, target: number, distance: number) {
  return now < target ? Math.min(target, now + distance) : Math.max(target, now - distance)
}

type Spring = { value: number; velocity: number }

const spring = (): Spring => ({ value: 0, velocity: 0 })

/**
 * Follows a target that the car only gives 5 to 20 times a second: without a bounce, and without a jolt at each new value.
 * Lands exactly on it once the rest is too small to be seen. True while moving.
 */
function follow(now: Spring, target: number, stiffness: number, dt: number, unseen: number) {
  if (now.value === target && now.velocity === 0) return false
  const gap = now.value - target
  const push = (now.velocity + stiffness * gap) * dt
  const fade = Math.exp(-stiffness * dt)
  now.value = target + (gap + push) * fade
  now.velocity = (now.velocity - stiffness * push) * fade
  if (Math.abs(now.value - target) >= unseen || Math.abs(now.velocity) >= unseen * stiffness) return true
  now.value = target
  now.velocity = 0
  return false
}

export function place({ node, closed, open }: Mover, amount: number) {
  node.position.lerpVectors(closed.position, open.position, amount)
  node.quaternion.slerpQuaternions(closed.quaternion, open.quaternion, amount)
}

type Track<K> = { key: K; mover: Mover; amount: number }

const tracks = <K extends string>(movers: Record<K, Mover | null>): Track<K>[] =>
  (Object.keys(movers) as K[]).flatMap(key => {
    const mover = movers[key]
    return mover ? [{ key, mover, amount: 0 }] : []
  })

/** Moves any car towards the state. `update` answers false once nothing moves any more. */
export function createAnimator(rig: CarRig) {
  const openings = tracks<Opening>(rig.openings)
  const windows = tracks(rig.windows).map(({ key, mover }) => ({ key, mover, now: spring() }))
  const mirrors = tracks(rig.mirrors)
  const levels = Object.fromEntries(lampNames.map(name => [name, 0])) as Record<Lamp, number>
  const speed = spring()
  const steering = spring()
  const rolled = spring()
  const pitched = spring()
  const squat = spring()
  const cabin = spring()
  let angle = 0
  let sweep = 0

  /** Moves the parts of a list at constant pace with a soft start and end. */
  function swing<K extends string>(list: Track<K>[], goals: Readonly<Record<K, number>>, distance: number) {
    let moving = false
    for (const track of list) {
      const goal = goals[track.key]
      if (track.amount === goal) continue
      track.amount = step(track.amount, goal, distance)
      place(track.mover, MathUtils.smootherstep(track.amount, 0, 1))
      moving ||= track.amount !== goal
    }
    return moving
  }

  function slide(state: Readonly<SceneState>, dt: number) {
    let moving = false
    for (const { key, mover, now } of windows) {
      if (now.value === state.windows[key] && now.velocity === 0) continue
      moving = follow(now, state.windows[key], 9, dt, 0.002) || moving
      place(mover, now.value)
    }
    return moving
  }

  function roll(speedGoal: number, steeringGoal: number, dt: number) {
    const turning = follow(steering, steeringGoal / STEERING_RATIO, 9, dt, 0.0005)
    follow(speed, speedGoal, 9, dt, 0.02)
    angle = (angle + (speed.value * dt) / WHEEL_RADIUS) % (Math.PI * 2)
    for (const corner of corners) {
      const wheel = rig.wheels[corner]
      if (!wheel) continue
      wheel.spin.rotation.x = angle
      if (corner === 'frontLeft' || corner === 'frontRight') wheel.steering.rotation.y = steering.value
    }
    rig.wheelBlur.opacity = MathUtils.smoothstep(Math.abs(speed.value), BLUR.from, BLUR.to)
    rig.wheelBlur.visible = rig.wheelBlur.opacity > 0
    return turning || speed.value !== 0 || speedGoal !== 0
  }

  function lean(long: number, lat: number, dt: number) {
    let moving = follow(rolled, lat * LEAN.roll, 7, dt, 0.0002)
    moving = follow(pitched, -long * LEAN.pitch, 7, dt, 0.0002) || moving
    moving = follow(squat, -Math.abs(long) * SQUAT, 7, dt, 0.0002) || moving
    rig.body.rotation.set(pitched.value, 0, rolled.value)
    rig.body.position.y = squat.value
    return moving
  }

  /** Always finishes the sweep it started. */
  function wipe(wiping: boolean, dt: number) {
    if (!wiping && sweep === 0) return false
    sweep += dt / SWEEP_TIME
    if (sweep >= 1) sweep = wiping ? sweep % 1 : 0
    const amount = (1 - Math.cos(sweep * Math.PI * 2)) / 2
    for (const wiper of rig.wipers) place(wiper, amount)
    return wiping || sweep !== 0
  }

  function light(lamps: SceneState['lamps'], dt: number) {
    let moving = false
    for (const name of lampNames) {
      const goal = lamps[name] ? 1 : 0
      if (levels[name] === goal) continue
      const sharp = name === 'indicatorLeft' || name === 'indicatorRight'
      levels[name] = sharp ? goal : step(levels[name], goal, dt / BULB_TIME)
      glow(rig.lamps[name], levels[name] * brightness[name])
      moving ||= levels[name] !== goal
    }
    return moving
  }

  function lightCabin(goal: number, dt: number) {
    const moving = follow(cabin, goal, 8, dt, 0.004)
    glow(rig.interior, cabin.value)
    return moving
  }

  return {
    /** How lit each lamp is at this instant, 0 to 1. */
    levels: levels as Readonly<Record<Lamp, number>>,
    update(state: Readonly<SceneState>, dt: number): boolean {
      let moving = swing(openings, state.openings, dt / OPENING_TIME)
      moving = swing(mirrors, state.mirrorsFolded ? FOLDED : UNFOLDED, dt / FOLDING_TIME) || moving
      moving = slide(state, dt) || moving
      moving = roll(state.speed, state.steering, dt) || moving
      moving = lean(state.acceleration.long, state.acceleration.lat, dt) || moving
      moving = wipe(state.wiping, dt) || moving
      moving = light(state.lamps, dt) || moving
      return lightCabin(state.interiorLight, dt) || moving
    },
  }
}

function glow(materials: MeshStandardMaterial[], intensity: number) {
  for (const material of materials) material.emissiveIntensity = intensity
}
