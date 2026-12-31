import type { Distance } from '../car'
import { formatNumber } from '../ui/format'
import { LIMITS, zoneOf, type Zone } from './zones'

/** cm under which each step of a sector lights up, from the one farthest from the car. All the limits of the zones are among them. */
export const STEPS = [LIMITS.far, 115, LIMITS.near, 65, LIMITS.close, LIMITS.stop] as const

/** cm an obstacle has to go beyond a limit before its step goes out. */
const MARGIN = 4
/** cm under which two sensors at the same step are as near as each other: a wall straight behind must not send the figure from side to side. */
const AS_NEAR = 10
/** cm over which the figure only counts in fives. */
const FINE = 50

const count = (distance: number) => STEPS.filter(limit => distance <= limit).length

/** How many steps light up, `before` being the last answer. At once when something comes near, a little later when it goes. */
export function litSteps(distance: Distance, before: number) {
  if (distance === null) return 0
  const lit = count(distance)
  return lit < before ? count(distance - MARGIN) : lit
}

export const zoneOfSteps = (lit: number): Zone => zoneOf(STEPS[lit - 1] ?? null)

/** Rank of the sensor that deserves the figure, null with nothing near. `before`: the last answer, kept as long as it is as good. */
export function mostConcerned(sensors: readonly { distance: Distance; lit: number }[], before: number | null) {
  let best: number | null = null
  sensors.forEach(({ distance, lit }, rank) => {
    if (!lit) return
    const other = best === null ? null : sensors[best]!
    if (!other || lit > other.lit || (lit === other.lit && distance! < other.distance!)) best = rank
  })
  if (best === null || before === null) return best
  const [first, last] = [sensors[best]!, sensors[before]!]
  return last.lit === first.lit && last.distance! - first.distance! <= AS_NEAR ? before : best
}

/** The distance to write, in cm: it does not follow the last centimetre of an echo that hesitates. */
export function steadyDistance(distance: number, before: number | null) {
  const grain = distance > FINE ? 5 : 1
  return before !== null && Math.abs(distance - before) <= grain / 2 + 1 ? before : Math.round(distance / grain) * grain
}

/** `distance` in cm. In the last zone a number would only be read too late. */
export function figureOf(distance: number, zone: Zone) {
  if (zone === 'stop') return { value: 'Stop', unit: '' }
  return distance < 100 ? { value: formatNumber(distance), unit: 'cm' } : { value: formatNumber(distance / 100, 2), unit: 'm' }
}
