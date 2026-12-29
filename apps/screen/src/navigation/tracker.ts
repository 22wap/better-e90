import type { Position } from '@e90/protocol'
import { distancesAlong, headingGap, projectOn } from './geometry'
import type { Progress, Route } from './types'

/** Metres away from the road that count as having left it, unless the position itself is vague. */
const LEFT_AFTER = 40
const LOST_AFTER_S = 4
/** Off the road, wait this long before looking for it farther ahead: a crossing must not pull the car along. */
const LOOK_AHEAD_AFTER_S = 2
const WRONG_WAY = 120
/** m/s: below, a heading says little. */
const HEADING_SPEED = 2.5
const ARRIVED_WITHIN = 30
const ARRIVED_SPEED = 4.5
const THEN_WITHIN = 150
const WINDOW_BEHIND = 40
const WINDOW_AHEAD = 250
/** Metres a segment is handicapped by when the car heads against it, and per metre away from where the car should be. */
const AGAINST = 60
const SURPRISE = 0.05
/** Seconds of driving after which reality weighs as much as the engine's forecast. */
const TRUST_S = 600
/** The arrival time is left alone for less than this: it must not hesitate between two minutes. */
const STEADY_ARRIVAL_MS = 40_000
/** A longer stop is a break, not traffic. */
const LONGEST_STOP_S = 120

export type Tracking = {
  progress: Progress
  onRoad: boolean
  /** Off the road for good: another route is needed. */
  lost: boolean
  arrived: boolean
}

/** Follows the car along one route. Seconds everywhere. */
export function createTracker(route: Route) {
  const { points, steps, speedLimits } = route
  const marks = distancesAlong(points)
  const total = marks.at(-1)!
  /** Seconds left from each step to the end, as forecast. */
  const forecast = steps.map(() => 0)
  for (let i = steps.length - 2; i >= 0; i--) forecast[i] = forecast[i + 1]! + steps[i]!.duration

  let along = 0
  let last: number | null = null
  let offSince: number | null = null
  /** How far the car stood when the route was asked for: a car park may be far from any road. null once on it. */
  let approach: number | null = null
  let joined = false
  let real = TRUST_S
  let planned = TRUST_S
  let stopped = 0
  let arrival = new Date(0)

  function closest(from: number, to: number, here: Position, expected: number) {
    let best = { along: from, offset: Infinity, heading: 0, score: Infinity }
    let low = 0
    let high = marks.length - 1
    while (low < high) {
      const middle = (low + high + 1) >> 1
      if (marks[middle]! <= from) low = middle
      else high = middle - 1
    }
    for (let i = low; i < points.length - 1 && marks[i]! <= to; i++) {
      const { share, offset, heading } = projectOn(points[i]!, points[i + 1]!, [here.longitude, here.latitude])
      const at = marks[i]! + share * (marks[i + 1]! - marks[i]!)
      const against = here.heading !== null && here.speed > HEADING_SPEED && headingGap(here.heading, heading) > 90
      const score = offset + (against ? AGAINST : 0) + Math.abs(at - expected) * SURPRISE
      if (score < best.score) best = { along: at, offset, heading, score }
    }
    return best
  }

  function timeLeft(at: number) {
    let index = steps.length - 1
    while (index > 0 && marks[steps[index]!.at]! > at) index--
    const start = marks[steps[index]!.at]!
    const end = marks[steps[index + 1]?.at ?? points.length - 1]!
    return forecast[index]! - (end > start ? ((at - start) / (end - start)) * steps[index]!.duration : 0)
  }

  /** Compares the time spent with the time forecast for the same stretch. */
  function learn(elapsed: number, before: number, speed: number) {
    stopped = speed < 0.5 ? stopped + elapsed : 0
    if (stopped > LONGEST_STOP_S) return
    const fade = Math.exp(-elapsed / TRUST_S)
    real = real * fade + elapsed
    planned = planned * fade + timeLeft(before) - timeLeft(along)
  }

  function progress(clock: Date): Progress {
    const found = steps.findIndex((step, i) => i > 0 && marks[step.end]! > along)
    const index = found < 0 ? steps.length - 1 : found
    const next = steps[index]!
    const after = steps[index + 1]
    const duration = timeLeft(along) * Math.min(1.6, Math.max(0.7, real / planned))
    const expected = clock.getTime() + duration * 1000
    if (Math.abs(expected - arrival.getTime()) > STEADY_ARRIVAL_MS) arrival = new Date(expected)
    return {
      distance: total - along,
      duration,
      arrival,
      next,
      nextDistance: Math.max(0, marks[next.at]! - along),
      then: after && marks[after.at]! - marks[next.end]! <= THEN_WITHIN ? after : null,
      speedLimit: speedLimits.findLast(({ at }) => marks[at]! <= along)?.limit ?? null,
    }
  }

  return {
    update(here: Position, now: number, clock: Date): Tracking {
      const elapsed = last === null ? 0 : now - last
      last = now
      const moved = here.speed * elapsed
      const moving = here.speed > HEADING_SPEED && here.heading !== null
      const wrongWay = (heading: number) => moving && headingGap(here.heading!, heading) > WRONG_WAY

      let match = closest(along - WINDOW_BEHIND, along + WINDOW_AHEAD + 3 * moved, here, along + moved)
      if (offSince !== null && now - offSince >= LOOK_AHEAD_AFTER_S) {
        const ahead = closest(along, total, here, along)
        const sure = ahead.offset < LEFT_AFTER / 2 && (!moving || headingGap(here.heading!, ahead.heading) < 45)
        if (sure) {
          match = ahead
          along = ahead.along
        }
      }

      const allowed = Math.max(LEFT_AFTER, here.accuracy * 2)
      if (match.offset <= allowed) joined = true
      if (!joined) approach ??= match.offset
      const onRoad = match.offset <= (joined ? allowed : approach! + LEFT_AFTER) && !wrongWay(match.heading)
      if (onRoad) offSince = null
      else offSince ??= now

      if (onRoad && joined) {
        const before = along
        along = Math.max(along, match.along)
        learn(elapsed, before, here.speed)
      }
      return {
        progress: progress(clock),
        onRoad,
        lost: offSince !== null && now - offSince >= LOST_AFTER_S,
        arrived: onRoad && joined && total - along <= ARRIVED_WITHIN && here.speed < ARRIVED_SPEED,
      }
    },
  }
}
