import type { DangerRow } from '../../apps/screen/src/danger/data'
import { distancesAlong, projectOn } from '../../apps/screen/src/navigation/geometry'
import type { Point } from '../../apps/screen/src/navigation/types'
import type { Camera } from './read'
import type { RoadClass, Watched } from './roads'

/** Metres of road a zone covers, those the French rules on driving aids ask for. */
const LENGTH = { motorway: 4000, road: 2000, town: 300 }
/** Seconds of road kept before the zone, for the car to be recognised on it in time to warn. */
const APPROACH_S = 32
/** Metres a point may be moved by to make a line lighter. */
const DETAIL = 1.5

function lengthOf({ limit, kind }: Camera, road: RoadClass | null) {
  if (limit === null ? kind === 'redLight' : limit <= 50) return LENGTH.town
  return road === 'motorway' || (limit ?? 0) >= 110 ? LENGTH.motorway : LENGTH.road
}

const speedOf = ({ limit }: Camera, length: number) => (limit ?? (length === LENGTH.town ? 50 : 80)) / 3.6

/** Share of the zone that comes before the camera: never the middle, always the same for one camera, and nothing to guess it from. */
function shareBefore({ longitude, latitude }: Camera) {
  const random = Bun.hash.crc32(`${longitude} ${latitude}`) / 2 ** 32
  return random < 0.5 ? 0.25 + random * 0.3 : 0.45 + random * 0.3
}

export const roadNeeded = (camera: Camera, road: RoadClass) => {
  const length = lengthOf(camera, road)
  return length + speedOf(camera, length) * APPROACH_S
}

/** Fewer points, the same road. */
function lighten(points: Point[]): Point[] {
  const [first, last] = [points[0]!, points.at(-1)!]
  let worst = 0
  let at = 0
  for (let i = 1; i < points.length - 1; i++) {
    const { offset } = projectOn(first, last, points[i]!)
    if (offset > worst) [worst, at] = [offset, i]
  }
  if (worst <= DETAIL) return [first, last]
  return [...lighten(points.slice(0, at + 1)), ...lighten(points.slice(at)).slice(1)]
}

function shorten(points: Point[], metres: number) {
  const marks = distancesAlong(points)
  const end = marks.findIndex(mark => mark >= metres)
  if (end < 1) return points
  const [from, to] = [points[end - 1]!, points[end]!]
  const share = (metres - marks[end - 1]!) / (marks[end]! - marks[end - 1]!)
  return [...points.slice(0, end), [from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share] satisfies Point]
}

const millionths = (degrees: number) => Math.round(degrees * 1e6)

function pack(points: Point[]) {
  let [x, y] = [0, 0]
  return points.flatMap(point => {
    const [longitude, latitude] = [millionths(point[0]), millionths(point[1])]
    const step = [longitude - x, latitude - y]
    ;[x, y] = [longitude, latitude]
    return step
  })
}

/** Lays the zone of a camera on its road, or on nothing more than its two lengths when the road is unknown. */
export function placeZone(camera: Camera, watched: Watched | null): DangerRow {
  const { longitude, latitude, kind, limit } = camera
  const length = lengthOf(camera, watched?.class ?? null)
  let before = length * shareBefore(camera)
  let after = length - before
  if (!watched) return [longitude, latitude, kind, limit ?? 0, Math.round(before), Math.round(after), 1, null, 0]

  // Where the road ends early, the zone keeps its length on the other side.
  const available = { before: distancesAlong(watched.upstream).at(-1)!, after: distancesAlong(watched.downstream).at(-1)! }
  if (available.before < before) [before, after] = [available.before, Math.min(available.after, length - available.before)]
  else if (available.after < after) [before, after] = [Math.min(available.before, length - available.after), available.after]

  const approach = speedOf(camera, length) * APPROACH_S
  const upstream = lighten(shorten(watched.upstream.toReversed(), before + approach).reverse())
  const downstream = lighten(shorten(watched.downstream, after + (watched.bothWays ? approach : 0)))
  const road = [...upstream, ...downstream.slice(1)]
  const along = distancesAlong(upstream).at(-1)!
  const [x, y] = watched.point.map(degrees => millionths(degrees) / 1e6) as Point
  return [x, y, kind, limit ?? 0, Math.round(before), Math.round(after), watched.bothWays ? 1 : 0, pack(road), Math.round(along)]
}
