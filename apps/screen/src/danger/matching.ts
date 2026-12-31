import type { Position } from '@e90/protocol'
import { headingGap, METRES_PER_DEGREE, metresBetween } from '../navigation/geometry'
import type { Point } from '../navigation/types'
import type { Danger, Dangers } from './data'
import type { Hit, Line } from './line'

/** Zones of danger, or the very place of the cameras. */
export type Shown = 'zones' | 'exact'

/** Where a danger begins and ends, in metres: from the start of the route, or from the car. The same place twice for an exact one. */
export type Stretch = {
  danger: Danger
  start: number
  end: number
  /** Metres before it from which to warn, however slow the car. */
  warnAtLeast: number
}

export type Notice = {
  danger: Danger
  /** Metres before it begins, 0 once inside. */
  before: number
  /** Metres before it ends. */
  left: number
  /** Metres there were before it at the first warning. */
  warnedFrom: number
}

/** Metres between the route and the road of a camera: its own carriageway, or either when one cannot tell which. */
const SAME_CARRIAGEWAY = 12
const EITHER_CARRIAGEWAY = 24
/** For a camera whose road is unknown, and that stands beside it. */
const BESIDE = 30
/** Degrees over which it is another road, or the other direction. */
const OTHER_WAY = 50
/** Metres driven after which the same place is met again rather than still. */
const AGAIN = 400

/** Where the road is sure to lead to the danger, and where it is only straight ahead: from afar it would often be on another street. */
const WARN_AT_LEAST = 500
const WARN_AT_LEAST_UNSURE = 150

/** null: this road does not lead there. */
function direction(danger: Danger, heading: number): 1 | -1 | null {
  if (!danger.road) return 1
  const gap = headingGap(heading, danger.road.heading)
  if (gap <= OTHER_WAY) return 1
  return danger.bothWays && gap >= 180 - OTHER_WAY ? -1 : null
}

/** Told from a camera, the way one drives. */
function stretch(danger: Danger, at: number, way: 1 | -1, shown: Shown, warnAtLeast = WARN_AT_LEAST): Stretch {
  if (shown === 'exact') return { danger, start: at, end: at, warnAtLeast }
  const [before, after] = way === 1 ? [danger.before, danger.after] : [danger.after, danger.before]
  return { danger, start: at - before, end: at + after, warnAtLeast }
}

/** All that a route meets, in order. */
export function alongRoute(dangers: Dangers, route: Line, shown: Shown): Stretch[] {
  const { points } = route
  const met = new Map<Danger, Hit[]>()

  function meet(danger: Danger, index: number) {
    const hit = route.onSegment(index, danger.point)
    const reach = !danger.road ? BESIDE : danger.bothWays ? EITHER_CARRIAGEWAY : SAME_CARRIAGEWAY
    if (hit.offset > reach || !direction(danger, hit.heading)) return
    const hits = met.get(danger)
    if (!hits) return void met.set(danger, [hit])
    const last = hits.at(-1)!
    if (hit.along - last.along > AGAIN) hits.push(hit)
    else if (hit.offset < last.offset) hits[hits.length - 1] = hit
  }

  for (let i = 0; i < points.length - 1; i++) {
    const [start, end] = [points[i]!, points[i + 1]!]
    const reach = BESIDE / METRES_PER_DEGREE
    const [south, north] = [Math.min(start[1], end[1]) - reach, Math.max(start[1], end[1]) + reach]
    const wide = reach / Math.cos((start[1] * Math.PI) / 180)
    const [west, east] = [Math.min(start[0], end[0]) - wide, Math.max(start[0], end[0]) + wide]
    const here = dangers.near(start)
    const there = dangers.near(end)
    for (const near of here === there ? [here] : [here, there]) {
      for (const danger of near) {
        const [longitude, latitude] = danger.point
        if (latitude > south && latitude < north && longitude > west && longitude < east) meet(danger, i)
      }
    }
  }
  const stretches = [...met].flatMap(([danger, hits]) =>
    hits.map(({ along, heading }) => stretch(danger, along, direction(danger, heading)!, shown)),
  )
  return stretches.sort((one, other) => one.start - other.start)
}

/** Metres beside a road for the car to be on it, and the most a vague position may add. */
const ON_ROAD = 15
const VAGUEST = 40
/** Without its road, a danger must be straight ahead: metres aside, and more of them the farther it is. */
const ASIDE = 15
const ASIDE_PER_METRE = 0.12

/** Without a route: what lies on the road the car is on, the way it goes. Metres from the car. */
export function aheadOf(dangers: Dangers, { longitude, latitude, heading, accuracy }: Position, shown: Shown): Stretch[] {
  if (heading === null) return []
  const here: Point = [longitude, latitude]
  const found: Stretch[] = []
  for (const danger of dangers.near(here)) {
    if (danger.road) {
      const { line, along } = danger.road
      const hit = line.nearest(here)
      const reach = Math.min(VAGUEST, Math.max(ON_ROAD, accuracy * 2)) + (danger.bothWays ? EITHER_CARRIAGEWAY - SAME_CARRIAGEWAY : 0)
      if (hit.offset > reach) continue
      const gap = headingGap(heading, hit.heading)
      const way = gap <= OTHER_WAY ? 1 : danger.bothWays && gap >= 180 - OTHER_WAY ? -1 : null
      if (way) found.push(stretch(danger, (along - hit.along) * way, way, shown))
      continue
    }
    const distance = metresBetween(here, danger.point)
    const east = (danger.point[0] - longitude) * Math.cos((latitude * Math.PI) / 180)
    const turn = Math.atan2(east, danger.point[1] - latitude) - (heading * Math.PI) / 180
    const forward = distance * Math.cos(turn)
    if (Math.abs(distance * Math.sin(turn)) <= ASIDE + ASIDE_PER_METRE * Math.abs(forward)) {
      found.push(stretch(danger, forward, 1, shown, WARN_AT_LEAST_UNSURE))
    }
  }
  return found
}

/** Warned that long before, whatever the speed, and never later than `warnAtLeast`. */
const WARN_S = 25
/** Metres driven past an exact place before letting it go. */
const PASSED = 15
/** A position that jumps aside must not make the warning blink. */
const LOST_AFTER_S = 2

/** Tells which danger deserves a warning now, and stays with it until it is over. */
export function createLookout() {
  let current: Notice | null = null
  let seenAt = 0

  return {
    /** `stretches`: metres from the car. `speed`: m/s. `now`: seconds. */
    update(stretches: Stretch[], speed: number, now: number): Notice | null {
      const known = current?.danger
      const left = ({ start, end }: Stretch) => (start === end ? end + PASSED : end)
      let next: Stretch | null = null
      let seen = false
      let goesOn = false
      for (const candidate of stretches) {
        // Farther than it was, it is not the one being passed: the road comes back there.
        const same = candidate.danger === known && candidate.start < current!.before + AGAIN
        seen ||= same
        if (left(candidate) <= 0 || (!same && candidate.start > Math.max(candidate.warnAtLeast, speed * WARN_S))) continue
        const sooner = next && Math.max(0, candidate.start) - Math.max(0, next.start)
        if (sooner !== null && (sooner > 0 || (sooner === 0 && !same))) continue
        next = candidate
        goesOn = same
      }
      if (known && !seen && !next && now - seenAt < LOST_AFTER_S) return current
      if (!next) return (current = null)
      seenAt = now
      const before = Math.max(0, next.start)
      const warnedFrom = Math.max(before, goesOn ? current!.warnedFrom : 0)
      return (current = { danger: next.danger, before, left: Math.max(0, next.end), warnedFrom })
    },
  }
}
