import type { Point } from '../types'

const PRECISION = 1e6

/** Google's polyline encoding, with the six decimals Valhalla uses. */
export function decodePolyline(encoded: string): Point[] {
  const points: Point[] = []
  let index = 0
  let latitude = 0
  let longitude = 0

  function next() {
    let value = 0
    let shift = 0
    let byte: number
    do {
      byte = encoded.charCodeAt(index++) - 63
      value |= (byte & 0x1f) << shift
      shift += 5
    } while (byte >= 0x20)
    return value & 1 ? ~(value >> 1) : value >> 1
  }

  while (index < encoded.length) {
    latitude += next()
    longitude += next()
    points.push([longitude / PRECISION, latitude / PRECISION])
  }
  return points
}
