import { distancesAlong, projectOn } from '../navigation/geometry'
import type { Point } from '../navigation/types'

/** Where a place falls on a line: metres from its start, metres away from it, and where the line heads there. */
export type Hit = { along: number; offset: number; heading: number }
export type Line = ReturnType<typeof createLine>

/** A road, measured in metres from its first point. */
export function createLine(points: Point[]) {
  const marks = distancesAlong(points)
  const length = marks.at(-1)!

  /** The last point at or before that mark. */
  function indexAt(mark: number) {
    let low = 0
    let high = marks.length - 1
    while (low < high) {
      const middle = (low + high + 1) >> 1
      if (marks[middle]! <= mark) low = middle
      else high = middle - 1
    }
    return low
  }

  function at(mark: number): Point {
    const index = Math.min(indexAt(mark), points.length - 2)
    const [start, end] = [points[index]!, points[index + 1]!]
    const share = (mark - marks[index]!) / (marks[index + 1]! - marks[index]! || 1)
    return [start[0] + (end[0] - start[0]) * share, start[1] + (end[1] - start[1]) * share]
  }

  function onSegment(index: number, place: Point): Hit {
    const { share, offset, heading } = projectOn(points[index]!, points[index + 1]!, place)
    return { along: marks[index]! + share * (marks[index + 1]! - marks[index]!), offset, heading }
  }

  return {
    points,
    length,
    onSegment,
    nearest(place: Point): Hit {
      let best: Hit = { along: 0, offset: Infinity, heading: 0 }
      for (let i = 0; i < points.length - 1; i++) {
        const hit = onSegment(i, place)
        if (hit.offset < best.offset) best = hit
      }
      return best
    },
    slice(from: number, to: number): Point[] {
      const start = Math.max(0, from)
      const end = Math.min(length, to)
      const first = indexAt(start) + 1
      let last = first
      while (last < points.length && marks[last]! < end) last++
      return [at(start), ...points.slice(first, last), at(end)]
    },
  }
}
