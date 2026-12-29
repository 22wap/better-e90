import type { Point } from '../navigation/types'
import { createLine, type Line } from './line'

export type DangerKind = 'fixed' | 'average' | 'redLight' | 'crossing' | 'lane' | 'mobile'

/** Who publishes the cameras, and the day of their file. The licences ask for both to be shown. */
export type DangerSource = { name: string; licence: string; url: string; /** YYYY-MM-DD */ date: string }

/** Written by `scripts/fetch-danger-zones.ts`. */
export type DangerFile = { source: DangerSource; dangers: DangerRow[] }
export type DangerRow = [
  longitude: number,
  latitude: number,
  kind: DangerKind,
  /** km/h, 0 when it watches something else than speed. */
  limit: number,
  /** Metres of the zone before and after the camera, along the road below when it is known, otherwise the way one drives. */
  before: number,
  after: number,
  bothWays: 0 | 1,
  /** The road watched, in the direction of the traffic: millionths of a degree, each point told from the previous one. null outside the map on board. */
  road: number[] | null,
  /** Metres from the start of that road to the camera. */
  along: number,
]

export type Danger = {
  /** On the road, where the camera looks. */
  point: Point
  kind: DangerKind
  limit: number | null
  before: number
  after: number
  bothWays: boolean
  /** `along`: metres from its start to the camera. `heading`: where the traffic goes there. */
  road: { line: Line; along: number; heading: number } | null
}

export type Dangers = {
  source: DangerSource
  all: Danger[]
  /** Those one may be about to meet from there. */
  near(point: Point): readonly Danger[]
}

const ADDRESS = 'map/danger-zones.json'
const MILLIONTH = 1e-6
/** Degrees. */
const CELL = 0.1
/** Around the road of a danger, or the danger alone when its road is unknown: about 100 m, and 4 km. */
const MARGIN = 0.0014
const WIDE_MARGIN = 0.05

const NOTHING: readonly Danger[] = []

function readRoad(steps: number[]): Point[] {
  const points: Point[] = []
  let [longitude, latitude] = [0, 0]
  for (let i = 0; i < steps.length; i += 2) {
    longitude += steps[i]!
    latitude += steps[i + 1]!
    points.push([longitude * MILLIONTH, latitude * MILLIONTH])
  }
  return points
}

const cellOf = (degrees: number) => Math.floor(degrees / CELL)
const keyOf = (column: number, row: number) => column * 10_000 + row

export function readDangers({ source, dangers }: DangerFile): Dangers {
  const cells = new Map<number, Danger[]>()
  const all = dangers.map(([longitude, latitude, kind, limit, before, after, bothWays, road, along]): Danger => {
    const line = road && createLine(readRoad(road))
    const point: Point = [longitude, latitude]
    return { point, kind, limit: limit || null, before, after, bothWays: bothWays === 1, road: line && { line, along, heading: line.nearest(point).heading } }
  })
  for (const danger of all) {
    const points = danger.road?.line.points ?? [danger.point]
    const margin = danger.road ? MARGIN : WIDE_MARGIN
    const [longitudes, latitudes] = [points.map(([longitude]) => longitude), points.map(([, latitude]) => latitude)]
    for (let column = cellOf(Math.min(...longitudes) - margin); column <= cellOf(Math.max(...longitudes) + margin); column++) {
      for (let row = cellOf(Math.min(...latitudes) - margin); row <= cellOf(Math.max(...latitudes) + margin); row++) {
        const key = keyOf(column, row)
        const cell = cells.get(key)
        if (cell) cell.push(danger)
        else cells.set(key, [danger])
      }
    }
  }
  return { source, all, near: ([longitude, latitude]) => cells.get(keyOf(cellOf(longitude), cellOf(latitude))) ?? NOTHING }
}

/** The dangers kept on board, null when they were never fetched. */
export async function loadDangers(): Promise<Dangers | null> {
  try {
    const response = await fetch(`${import.meta.env.BASE_URL}${ADDRESS}`)
    return readDangers((await response.json()) as DangerFile)
  } catch {
    return null
  }
}
