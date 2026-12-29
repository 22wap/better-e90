import type { Point } from '../navigation/types'
import { dangerKinds, type DangerFile, type DangerKind, type DangerRow, type DangerSource } from './file'
import { createLine, type Line } from './line'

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

const SLICE_MS = 4
const MILLIONTH = 1e-6
/** Degrees. */
const CELL = 0.1
/** Around the road of a danger, or the danger alone when its road is unknown: about 100 m, and 4 km. */
const MARGIN = 0.0014
const WIDE_MARGIN = 0.05
/** The roads kept are a few kilometres long. */
const WIDEST = 1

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

/** A single wrong row says that the file is not what it should be. */
function isRow(row: DangerRow) {
  const [longitude, latitude, kind, limit, before, after, bothWays, road, along] = row
  if (![longitude, latitude, limit, before, after, bothWays, along].every(Number.isFinite) || !dangerKinds.includes(kind)) return false
  return road === null || (road.length >= 4 && road.length % 2 === 0 && road.every(Number.isFinite))
}

/** A few milliseconds at a time: the whole of it would cost the screen several frames. Fails when the file is not a sound one. */
export async function readDangers({ source, dangers }: DangerFile): Promise<Dangers> {
  const cells = new Map<number, Danger[]>()
  const all: Danger[] = []
  let until = performance.now() + SLICE_MS
  for (const row of dangers) {
    if (performance.now() > until) {
      await new Promise(resolve => setTimeout(resolve))
      until = performance.now() + SLICE_MS
    }
    if (!isRow(row)) throw new Error(`Not a danger: ${JSON.stringify(row)}`)
    const [longitude, latitude, kind, limit, before, after, bothWays, road, along] = row
    const line = road && createLine(readRoad(road))
    const point: Point = [longitude, latitude]
    const danger: Danger = {
      point,
      kind,
      limit: limit || null,
      before,
      after,
      bothWays: bothWays === 1,
      road: line && { line, along, heading: line.nearest(point).heading },
    }
    all.push(danger)

    const points = line?.points ?? [point]
    const margin = line ? MARGIN : WIDE_MARGIN
    const [longitudes, latitudes] = [points.map(([longitude]) => longitude), points.map(([, latitude]) => latitude)]
    const [west, east] = [Math.min(...longitudes), Math.max(...longitudes)]
    const [south, north] = [Math.min(...latitudes), Math.max(...latitudes)]
    if (east - west > WIDEST || north - south > WIDEST) throw new Error('Not a road')
    for (let column = cellOf(west - margin); column <= cellOf(east + margin); column++) {
      for (let rank = cellOf(south - margin); rank <= cellOf(north + margin); rank++) {
        const key = keyOf(column, rank)
        const cell = cells.get(key)
        if (cell) cell.push(danger)
        else cells.set(key, [danger])
      }
    }
  }
  return { source, all, near: ([longitude, latitude]) => cells.get(keyOf(cellOf(longitude), cellOf(latitude))) ?? NOTHING }
}
