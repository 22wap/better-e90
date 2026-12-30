import type { Distance } from '../car'

/** How near, for the picture and for the beeps alike. */
export type Zone = 'clear' | 'far' | 'near' | 'close' | 'stop'

/** cm under which each begins. */
export const LIMITS = { far: 150, near: 80, close: 50, stop: 30 } as const

export function zoneOf(distance: Distance): Zone {
  if (distance === null || distance > LIMITS.far) return 'clear'
  if (distance > LIMITS.near) return 'far'
  if (distance > LIMITS.close) return 'near'
  return distance > LIMITS.stop ? 'close' : 'stop'
}

/** The car seen from above, in cm. The rear axle is where it turns around. */
export const CAR = { length: 453, width: 182, wheelbase: 276, rearOverhang: 96, track: 152, /** Turns of the steering wheel for one of the wheels. */ steeringRatio: 16 } as const
