import type { Position } from '@e90/protocol'
import { METRES_PER_DEGREE } from '../navigation/geometry'

export type Fix = Pick<Position, 'longitude' | 'latitude' | 'heading' | 'speed'>
export type Pose = {
  longitude: number
  latitude: number
  /** Degrees clockwise from north, null until the car has moved. */
  heading: number | null
  /** The pose will be another one at the next frame. */
  moving: boolean
}

/** Seconds to absorb most of the gap between what was foreseen and what came. */
const CATCH_UP = 0.35
/** Metres beyond which the car did not drive there: go at once. */
const JUMP = 150
/** Seconds to carry on when positions stop coming. */
const CARRY_ON = 1.5
/** Degrees per second: a sharper turn is a correction of the heading, not something to carry on. */
const SHARPEST_TURN = 45
/** Seconds between two positions outside which their difference tells nothing about the movement. */
const COMPARABLE = { min: 0.05, max: 2 }
const STILL = { metres: 0.05, degrees: 0.1 }

const radians = (degrees: number) => (degrees * Math.PI) / 180

/** Shortest way from one direction to another, -180..180. */
export const turnBetween = (from: number, to: number) => ((((to - from + 540) % 360) + 360) % 360) - 180

/** Metres east and north. */
export function offset(from: Fix | Pose, to: Fix | Pose) {
  const north = (to.latitude - from.latitude) * METRES_PER_DEGREE
  const east = (to.longitude - from.longitude) * METRES_PER_DEGREE * Math.cos(radians(from.latitude))
  return { east, north }
}

/**
 * Turns a few positions per second into one per frame. Between two of them the car carries on as it was going,
 * so that the map is never late; what was wrongly foreseen is absorbed little by little, so that it never jerks.
 */
export function createTracker() {
  let fix: Fix | null = null
  let receivedAt = 0
  /** Degrees and metres per second, per second. */
  let turnRate = 0
  let acceleration = 0
  /** What is shown minus what is foreseen, at `receivedAt`. */
  let gap = { east: 0, north: 0, turn: 0 }

  function at(now: number): Pose | null {
    if (!fix) return null
    const elapsed = now - receivedAt
    const carried = Math.min(CARRY_ON, elapsed)
    const rolling = acceleration < 0 ? Math.min(carried, -fix.speed / acceleration) : carried
    const metres = fix.speed * rolling + (acceleration * rolling ** 2) / 2
    const left = Math.exp(-elapsed / CATCH_UP)
    const direction = radians((fix.heading ?? 0) + (turnRate * rolling) / 2)
    const east = metres * Math.sin(direction) + gap.east * left
    const north = metres * Math.cos(direction) + gap.north * left
    const turn = gap.turn * left
    return {
      longitude: fix.longitude + east / (METRES_PER_DEGREE * Math.cos(radians(fix.latitude))),
      latitude: fix.latitude + north / METRES_PER_DEGREE,
      heading: fix.heading === null ? null : (fix.heading + turnRate * rolling + turn + 360) % 360,
      moving:
        (fix.speed > 0 && elapsed < CARRY_ON) ||
        Math.hypot(gap.east, gap.north) * left > STILL.metres ||
        Math.abs(turn) > STILL.degrees,
    }
  }

  return {
    at,
    /** `now` in seconds. */
    update(next: Fix, now: number) {
      const shown = at(now)
      const since = now - receivedAt
      const comparable = fix !== null && since > COMPARABLE.min && since < COMPARABLE.max
      const turned = comparable && next.speed > 0 && fix!.heading !== null && next.heading !== null
      turnRate = turned ? Math.min(SHARPEST_TURN, Math.max(-SHARPEST_TURN, turnBetween(fix!.heading!, next.heading!) / since)) : 0
      acceleration = comparable ? (next.speed - fix!.speed) / since : 0
      fix = next
      receivedAt = now
      gap = { east: 0, north: 0, turn: 0 }
      if (!shown) return
      const { east, north } = offset(next, shown)
      if (Math.hypot(east, north) > JUMP) return
      gap = { east, north, turn: shown.heading === null || next.heading === null ? 0 : turnBetween(next.heading, shown.heading) }
    },
  }
}
