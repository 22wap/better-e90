/**
 * - parked: the driver is done driving, or has not started
 * - rolling
 * - paused: stopped, or nearly, in traffic
 */
export type Movement = 'parked' | 'rolling' | 'paused'

export type MovementInput = { /** km/h, null when unknown */ speed: number | null; handbrake: boolean; /** null when the link is lost */ ignition: boolean | null }

/** Between the two, what was happening goes on: a crawl must not make the screen hesitate. */
const ROLLING_SPEED = 6
const STOPPED_SPEED = 3
/** Seconds a change must last. */
const START_AFTER = 0.5
const PAUSE_AFTER = 2
const PARK_AFTER = 1

/** Tells driving from standing, calmly. Call it regularly: it needs time to pass. */
export function createMovement() {
  let movement: Movement = 'parked'
  let candidate: Movement = movement
  let since = 0

  function wanted({ speed, handbrake, ignition }: MovementInput): Movement {
    if (speed === null) return ignition === false ? 'parked' : movement
    if (speed > ROLLING_SPEED) return 'rolling'
    if (speed > STOPPED_SPEED || movement === 'parked') return movement
    return handbrake || ignition === false ? 'parked' : 'paused'
  }

  return {
    /** `now` in seconds. */
    update(input: MovementInput, now: number): Movement {
      const next = wanted(input)
      if (next !== candidate) {
        candidate = next
        since = now
      }
      const patience = { rolling: START_AFTER, paused: PAUSE_AFTER, parked: PARK_AFTER }[candidate]
      if (candidate !== movement && now - since >= patience) movement = candidate
      return movement
    },
  }
}
