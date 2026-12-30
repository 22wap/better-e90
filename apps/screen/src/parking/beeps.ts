import type { Distance } from '../car'
import type { ParkingView } from '../stage/manoeuvre'
import { LIMITS } from './zones'

export type End = 'front' | 'rear'

/** `period`: seconds from one beep to the next, 0 for one that does not stop. `pan`: from -1 (left) to 1 (right). */
export type Beep = { end: End; period: number; pan: number }

/** Distances from left to right. null: the car does not say. `backwards`: the way the car goes, or is about to. */
export type BeepInput = {
  rear: readonly Distance[]
  front: readonly Distance[]
  backwards: boolean
  speed: number | null
  handbrake: boolean | null
  ignition: boolean | null
  view: ParkingView
}

/** Seconds without anything new after which the driver knows. */
const KNOWN = 3
/** cm that make a real move, not a sensor that hesitates. Quicker to warn than to be quiet. */
const NEARER = 3
const AWAY = 5
/** Seconds between two beeps, from the nearest to the farthest. */
const FASTEST = 0.16
const SLOWEST = 0.9

const PANS = [-0.8, -0.3, 0.3, 0.8]
/** cm. What is hardly farther than the nearest also pulls the sound to its side: a wall is in the middle. */
const PAN_REACH = 20

/** `low` and `high` since the last real move. */
type Sensor = { distance: number; low: number; high: number; away: boolean; nearerAt: number }

function follow(sensor: Sensor | null, distance: Distance, now: number): Sensor | null {
  if (distance === null) return null
  if (!sensor || distance <= sensor.high - NEARER) return { distance, low: distance, high: distance, away: false, nearerAt: now }
  if (distance >= sensor.low + AWAY) return { ...sensor, distance, low: distance, high: distance, away: true }
  return { ...sensor, distance, low: Math.min(sensor.low, distance), high: Math.max(sensor.high, distance) }
}

function periodAt(distance: number) {
  if (distance <= LIMITS.stop) return 0
  const ratio = (distance - LIMITS.stop) / (LIMITS.far - LIMITS.stop)
  // Rounded: a centimetre must not change the rhythm each time.
  return Math.round((FASTEST + ratio * (SLOWEST - FASTEST)) * 50) / 50
}

function panOf(sensors: readonly (Sensor | null)[], nearest: number) {
  let sum = 0
  let weights = 0
  sensors.forEach((sensor, i) => {
    if (!sensor || sensor.away) return
    const weight = Math.max(0, 1 - (sensor.distance - nearest) / PAN_REACH)
    sum += weight * PANS[i]!
    weights += weight
  })
  return Math.round((sum / weights) * 20) / 20
}

/**
 * Tells which beep to play, null for silence.
 * Give `update` each change, even when nothing shows, and call it again after `again` seconds: nothing has to run meanwhile. `now` in seconds.
 */
export function createBeeps() {
  const ends: Record<End, (Sensor | null)[]> = { front: [], rear: [] }
  let ahead: End | null = null
  let moving = false
  let movedAt = -Infinity

  /** The nearest that does not move away and that the driver does not know yet. */
  function nearestOf(end: End, reach: number, knownFrom: (sensor: Sensor) => number, now: number) {
    let nearest: Sensor | null = null
    for (const sensor of ends[end]) {
      if (!sensor || sensor.away || sensor.distance > reach || now >= knownFrom(sensor)) continue
      if (!nearest || sensor.distance < nearest.distance) nearest = sensor
    }
    return nearest && { end, distance: nearest.distance, until: knownFrom(nearest) }
  }

  return {
    update(input: BeepInput, now: number): { beep: Beep | null; again: number | null } {
      const wasMoving = moving
      moving = (input.speed ?? 0) > 0
      if (moving || wasMoving) movedAt = now

      const way: End = input.backwards ? 'rear' : 'front'
      // What stands where the car now goes is news, whatever was said of it before.
      if (way !== ahead) ends[way] = []
      ahead = way
      for (const end of ['front', 'rear'] as const) ends[end] = input[end].map((distance, i) => follow(ends[end][i] ?? null, distance, now))

      if (!input.view || input.handbrake || input.ignition === false) return { beep: null, again: null }

      const reach = input.view === 'card' ? LIMITS.close : LIMITS.far
      const inTheWay = nearestOf(way, reach, sensor => (moving ? Infinity : Math.max(movedAt, sensor.nearerAt) + KNOWN), now)
      // On the other side only what comes nearer counts: moving off in a traffic jam says nothing of the car behind.
      const behindIt = nearestOf(way === 'rear' ? 'front' : 'rear', LIMITS.stop, sensor => sensor.nearerAt + KNOWN, now)
      const chosen = inTheWay && (inTheWay.distance <= LIMITS.stop || !behindIt) ? inTheWay : behindIt
      if (!chosen) return { beep: null, again: null }
      return {
        beep: { end: chosen.end, period: periodAt(chosen.distance), pan: panOf(ends[chosen.end], chosen.distance) },
        again: chosen.until === Infinity ? null : chosen.until - now,
      }
    },
  }
}
