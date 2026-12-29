import type { Point } from './types'

const RADIANS = Math.PI / 180
export const METRES_PER_DEGREE = 6_371_009 * RADIANS

/** Flat enough at the scale of a road segment. */
export function metresBetween([fromLon, fromLat]: Point, [toLon, toLat]: Point) {
  const x = (toLon - fromLon) * Math.cos(((fromLat + toLat) / 2) * RADIANS)
  return Math.hypot(x, toLat - fromLat) * METRES_PER_DEGREE
}

/** Metres from the first point to each point. */
export function distancesAlong(points: Point[]) {
  const along = new Float64Array(points.length)
  for (let i = 1; i < points.length; i++) along[i] = along[i - 1]! + metresBetween(points[i - 1]!, points[i]!)
  return along
}

/** The last of these growing marks at or before that one. */
export function indexBefore(marks: ArrayLike<number>, mark: number) {
  let low = 0
  let high = marks.length - 1
  while (low < high) {
    const middle = (low + high + 1) >> 1
    if (marks[middle]! <= mark) low = middle
    else high = middle - 1
  }
  return low
}

/** Degrees between two headings, 0..180. */
export const headingGap = (a: number, b: number) => Math.abs(((((a - b) % 360) + 540) % 360) - 180)

/** Where a position falls on a segment: share of its length, metres away from it, and where the segment heads. */
export function projectOn([startLon, startLat]: Point, [endLon, endLat]: Point, [lon, lat]: Point) {
  const scale = Math.cos(lat * RADIANS)
  const x = (endLon - startLon) * scale
  const y = endLat - startLat
  const px = (lon - startLon) * scale
  const py = lat - startLat
  const square = x * x + y * y
  const share = square === 0 ? 0 : Math.min(1, Math.max(0, (px * x + py * y) / square))
  return { share, offset: Math.hypot(px - share * x, py - share * y) * METRES_PER_DEGREE, heading: Math.atan2(x, y) / RADIANS }
}
