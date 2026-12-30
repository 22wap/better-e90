/** full: what is behind and around the car, over everything else. card: the sensors alone, in a corner. */
export type ParkingView = 'full' | 'card' | null

/** null: the car does not say. `nearest`: cm, Infinity with nothing in reach, null without sensors. */
export type ManoeuvreInput = { reverse: boolean | null; speed: number | null; handbrake: boolean; nearest: number | null }

/** km/h. Parking is over above the first; under the second, something close deserves a look. */
const DONE_SPEED = 10
const CREEP_SPEED = 10
const LEAVE_SPEED = 12
/** Seconds the view outlives the reverse gear, and as long as something is within `CLOSE`: one goes back and forth to park. */
const BETWEEN_GEARS = 8
/** cm */
const CLOSE = 100
const AWAY = 130
/** Seconds at a standstill after which the card goes: what stands in front is known by then. */
const KNOWN = 4

/** Tells when the driver needs to see around the car. Call it regularly: it needs time to pass. `now` in seconds. */
export function createManoeuvre() {
  let view: ParkingView = null
  let reverse = false
  /** The reverse gear was in, and the parking is not over. */
  let parking = false
  let reversedAt = 0
  let asked = false
  let movedAt = -Infinity
  /** The driver sent the card away: not again for the same thing. */
  let dismissed = false

  function goesOn(speed: number, { handbrake, nearest }: ManoeuvreInput, now: number) {
    if (speed > DONE_SPEED || handbrake) return false
    return now - reversedAt < BETWEEN_GEARS || (nearest !== null && nearest < CLOSE)
  }

  function next(input: ManoeuvreInput, now: number): ParkingView {
    // What is no longer said has not changed: the picture must not go in the middle of it.
    reverse = input.reverse ?? reverse
    const speed = input.speed ?? 0
    const nearest = input.nearest ?? Infinity
    if (speed > 0) movedAt = now
    if (speed > LEAVE_SPEED || nearest > AWAY) dismissed = false
    if (reverse) {
      parking = true
      reversedAt = now
      return 'full'
    }
    if (speed > DONE_SPEED) asked = false
    parking &&= goesOn(speed, input, now)
    if (parking || asked) return 'full'
    const shown = view === 'card'
    const near = nearest < (shown ? AWAY : CLOSE) && speed <= (shown ? LEAVE_SPEED : CREEP_SPEED)
    return near && !dismissed && !input.handbrake && now - movedAt < KNOWN ? 'card' : null
  }

  return {
    update: (input: ManoeuvreInput, now: number): ParkingView => (view = next(input, now)),
    /** The driver wants to see, whatever the gear. Only makes sense at low speed. */
    ask: () => void (asked = true),
    /** The driver has seen enough. In reverse it stays: a finger that slips must not take it away. */
    close() {
      parking = asked = false
      dismissed = true
    },
  }
}
