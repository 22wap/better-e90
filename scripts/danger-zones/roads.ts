import { VectorTile } from '@mapbox/vector-tile'
import { PbfReader } from 'pbf'
import { PMTiles } from 'pmtiles'
import { headingGap, metresBetween, projectOn } from '../../apps/screen/src/navigation/geometry'
import type { Point } from '../../apps/screen/src/navigation/types'
import type { Camera } from './read'

const ZOOM = 14
const TILES = 2 ** ZOOM
/** Metres between the ends of two pieces of the same road. */
const JOINED = 2.5
/** Degrees a road turns by at most where two pieces meet, and the handicap of a piece that is not the same road. */
const SHARPEST = 70
const OTHER_ROAD = 35
/** Metres around a camera where its road is looked for. */
const REACH = 40
/** Metres of difference under which nothing says on which side of a central reservation the camera stands. */
const SIDE = 5

export type RoadClass = 'motorway' | 'trunk' | 'primary' | 'secondary' | 'tertiary' | 'minor'
type Road = { points: Point[]; class: RoadClass; link: boolean; oneWay: boolean; name: string }
/** Place on a road. */
type Spot = { road: Road; at: number; point: Point; offset: number; heading: number }

/** The road a camera watches, as the map draws it. One way: from upstream to downstream. */
export type Watched = { point: Point; class: RoadClass; bothWays: boolean; upstream: Point[]; downstream: Point[] }

const classes: Record<string, RoadClass> = { motorway: 'motorway', trunk: 'trunk', primary: 'primary', secondary: 'secondary', tertiary: 'tertiary' }

/** Metres of handicap for a road that does not go with such a limit. */
function unlikely({ class: kind, link }: Road, limit: number | null) {
  const fast = kind === 'motorway' || kind === 'trunk'
  if (limit === null) return kind === 'motorway' ? 40 : 0
  if (limit >= 110) return fast && !link ? 0 : 60
  if (limit >= 70) return (kind === 'minor' ? 20 : 0) + (link ? 12 : 0)
  return kind === 'motorway' ? 12 : 0
}

/** The part of a line inside its tile: tiles overlap a little, their lines must not. */
function inside(line: { x: number; y: number }[], extent: number) {
  const parts: { x: number; y: number }[][] = []
  let part: { x: number; y: number }[] | null = null
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1]!, line[i]!]
    let [from, to] = [0, 1]
    for (const axis of ['x', 'y'] as const) {
      const span = b[axis] - a[axis]
      if (span === 0) {
        if (a[axis] < 0 || a[axis] > extent) to = -1
        continue
      }
      const crossings = [-a[axis] / span, (extent - a[axis]) / span].sort((one, other) => one - other)
      from = Math.max(from, crossings[0]!)
      to = Math.min(to, crossings[1]!)
    }
    if (from >= to) continue
    const at = (share: number) => ({ x: a.x + (b.x - a.x) * share, y: a.y + (b.y - a.y) * share })
    if (!part || from > 0) parts.push((part = [at(from)]))
    part.push(at(to))
    if (to < 1) part = null
  }
  return parts
}

export type Roads = NonNullable<Awaited<ReturnType<typeof openRoads>>>

/** The roads of the offline map, null when it was not fetched. */
export async function openRoads(path: string) {
  const file = Bun.file(path)
  if (!(await file.exists())) return null
  const getBytes = async (start: number, length: number) => ({ data: await file.slice(start, start + length).arrayBuffer() })
  const archive = new PMTiles({ getKey: () => path, getBytes })
  const tiles = new Map<string, Promise<Road[]>>()

  async function load(x: number, y: number): Promise<Road[]> {
    const packed = await archive.getZxy(ZOOM, x, y)
    const layer = packed && new VectorTile(new PbfReader(new Uint8Array(packed.data))).layers.roads
    const roads: Road[] = []
    for (let i = 0; layer && i < layer.length; i++) {
      const feature = layer.feature(i)
      const { kind, kind_detail: detail, oneway, ref, name } = feature.properties
      if (kind !== 'highway' && kind !== 'major_road' && kind !== 'minor_road') continue
      if (detail === 'service') continue
      const type = String(detail).replace('_link', '')
      for (const line of feature.loadGeometry()) {
        for (const part of inside(line, layer.extent)) {
          const points = part.map(({ x: px, y: py }): Point => {
            const [left, down] = [(x + px / layer.extent) / TILES, (y + py / layer.extent) / TILES]
            return [left * 360 - 180, (Math.atan(Math.sinh(Math.PI * (1 - 2 * down))) * 180) / Math.PI]
          })
          roads.push({ points, class: classes[type] ?? 'minor', link: type !== detail, oneWay: oneway === 'yes', name: String(ref ?? name ?? '') })
        }
      }
    }
    return roads
  }

  /** The tile of a point and those it nearly touches. */
  async function around([longitude, latitude]: Point, metres: number): Promise<Road[]> {
    const x = ((longitude + 180) / 360) * TILES
    const y = ((1 - Math.asinh(Math.tan((latitude * Math.PI) / 180)) / Math.PI) / 2) * TILES
    const margin = metres / ((40_075_017 * Math.cos((latitude * Math.PI) / 180)) / TILES)
    const found: Promise<Road[]>[] = []
    for (let column = Math.floor(x - margin); column <= Math.floor(x + margin); column++) {
      for (let row = Math.floor(y - margin); row <= Math.floor(y + margin); row++) {
        const key = `${column}/${row}`
        if (!tiles.has(key)) tiles.set(key, load(column, row))
        found.push(tiles.get(key)!)
      }
    }
    return (await Promise.all(found)).flat()
  }

  function nearest(road: Road, point: Point): Spot {
    let best: Spot = { road, at: 0, point, offset: Infinity, heading: 0 }
    for (let i = 0; i < road.points.length - 1; i++) {
      const [start, end] = [road.points[i]!, road.points[i + 1]!]
      const { share, offset, heading } = projectOn(start, end, point)
      if (offset >= best.offset) continue
      best = { road, at: i, point: [start[0] + (end[0] - start[0]) * share, start[1] + (end[1] - start[1]) * share], offset, heading }
    }
    return best
  }

  /** Where the road goes on from the end of a piece, `forward` or not along the way it was drawn. */
  async function next(end: Point, heading: number, from: Road, withTraffic: boolean) {
    let best: { road: Road; index: number; forward: boolean; score: number } | null = null
    for (const road of await around(end, JOINED)) {
      if (road === from) continue
      for (const [index, point] of road.points.entries()) {
        if (metresBetween(point, end) > JOINED) continue
        for (const forward of [true, false]) {
          const following = road.points[index + (forward ? 1 : -1)]
          if (!following || (road.oneWay && forward !== withTraffic)) continue
          const turn = headingGap(heading, projectOn(point, following, point).heading)
          const same = road.name === from.name && road.class === from.class && road.link === from.link
          const score = turn + (same ? 0 : OTHER_ROAD)
          if (turn <= SHARPEST && (!best || score < best.score)) best = { road, index, forward, score }
        }
      }
    }
    return best
  }

  /** The way the road goes from a place on it, over so many metres. */
  async function walk({ road, at, point }: Spot, forward: boolean, metres: number): Promise<Point[]> {
    const withTraffic = forward
    const points = [point]
    let index = forward ? at + 1 : at
    let left = metres
    while (left > 0) {
      const corner = road.points[index]
      if (corner) {
        const last = points.at(-1)!
        const step = metresBetween(last, corner)
        index += forward ? 1 : -1
        if (step < 0.5) continue
        const share = Math.min(1, left / step)
        points.push([last[0] + (corner[0] - last[0]) * share, last[1] + (corner[1] - last[1]) * share])
        left -= step
        continue
      }
      if (points.length < 2) break
      const [before, end] = [points.at(-2)!, points.at(-1)!]
      const following = await next(end, projectOn(before, end, end).heading, road, withTraffic)
      if (!following) break
      ;({ road, forward } = following)
      index = following.index + (forward ? 1 : -1)
    }
    return points
  }

  return {
    /** `lengths`: metres of road wanted before and after the camera, once its road is known. */
    async watchedBy(camera: Camera, lengths: (road: RoadClass) => number): Promise<Watched | null> {
      const place: Point = [camera.longitude, camera.latitude]
      const reach = Math.max(REACH, camera.vague)
      const spots = (await around(place, reach)).map(road => nearest(road, place)).filter(({ offset }) => offset <= reach)
      const score = (spot: Spot) => spot.offset + unlikely(spot.road, camera.limit)
      const best = spots.toSorted((one, other) => score(one) - score(other))[0]
      if (!best) return null
      const { road, offset, heading, point } = best
      const facing = spots.find(other => other.road.oneWay && other.road.class === road.class && headingGap(other.heading, heading) > 140)
      const eitherSide = facing !== undefined && facing.offset - offset < Math.max(SIDE, camera.vague)
      const metres = lengths(road.class)
      const [upstream, downstream] = await Promise.all([walk(best, false, metres), walk(best, true, metres)])
      return { point, class: road.class, bothWays: camera.bothWays || !road.oneWay || eitherSide, upstream: upstream.reverse(), downstream }
    },
  }
}
