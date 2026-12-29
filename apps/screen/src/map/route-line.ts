import { indexBefore } from '../navigation/geometry'
import type { Point } from '../navigation/types'

const EARTH_AROUND = 40_075_017
const radians = (degrees: number) => (degrees * Math.PI) / 180

/** Position on the flat square world of web maps, 0..1 from west to east and north to south. */
export function toWorld([longitude, latitude]: Point): Point {
  return [(longitude + 180) / 360, (1 - Math.asinh(Math.tan(radians(latitude))) / Math.PI) / 2]
}

export function fromWorld([x, y]: Point): Point {
  return [x * 360 - 180, (Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI]
}

/** A route measured along the flat world, as the map measures it when it colours the part already driven. */
export function createRouteLine(points: Point[]) {
  const world = points.map(toWorld)
  const marks = [0]
  for (let i = 1; i < world.length; i++) {
    marks.push(marks[i - 1]! + Math.hypot(world[i]![0] - world[i - 1]![0], world[i]![1] - world[i - 1]![1]))
  }
  const length = marks.at(-1)!

  /** Metres near the point of that index, as a length on the flat world. */
  const flat = (metres: number, index: number) => metres / (EARTH_AROUND * Math.cos(radians(points[index]![1])))

  function at(mark: number): Point {
    const index = indexBefore(marks, mark)
    if (index === points.length - 1) return points[index]!
    const share = (mark - marks[index]!) / (marks[index + 1]! - marks[index]!)
    const [from, to] = [world[index]!, world[index + 1]!]
    return fromWorld([from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share])
  }

  return {
    /** Share of the route behind the car, 0..1, when that many metres are left before the point of that index. */
    driven: (index: number, metresBefore: number) => Math.min(1, Math.max(0, (marks[index]! - flat(metresBefore, index)) / length)),
    /** The piece of road around a point of the route. */
    around(index: number, before: number, after: number): Point[] {
      const start = Math.max(0, marks[index]! - flat(before, index))
      const end = Math.min(length, marks[index]! + flat(after, index))
      return [at(start), ...points.filter((_, i) => marks[i]! > start && marks[i]! < end), at(end)]
    },
  }
}
