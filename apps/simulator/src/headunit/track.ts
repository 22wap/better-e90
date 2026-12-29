/** [longitude, latitude] */
export type Point = [number, number]

const METRES_PER_DEGREE = 111_195
const radians = (degrees: number) => (degrees * Math.PI) / 180

/** Metres east and north from `from` to `to`. Flat earth: good enough between two neighbouring points. */
function offset(from: Point, to: Point): Point {
  return [(to[0] - from[0]) * METRES_PER_DEGREE * Math.cos(radians(from[1])), (to[1] - from[1]) * METRES_PER_DEGREE]
}

export function moved([longitude, latitude]: Point, east: number, north: number): Point {
  return [longitude + east / (METRES_PER_DEGREE * Math.cos(radians(latitude))), latitude + north / METRES_PER_DEGREE]
}

export const metresBetween = (from: Point, to: Point) => Math.hypot(...offset(from, to))

/** Degrees clockwise from north. */
export function bearing(from: Point, to: Point) {
  const [east, north] = offset(from, to)
  return ((Math.atan2(east, north) * 180) / Math.PI + 360) % 360
}

const between = (from: Point, to: Point, share: number): Point => [from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share]

/** A road as a line, walked in metres from its first point. */
export class Track {
  readonly length: number
  /** Metres from the start to each point. */
  private readonly marks: number[] = [0]

  constructor(
    private readonly points: readonly Point[],
    readonly looped = false,
  ) {
    for (let i = 1; i < points.length; i++) this.marks.push(this.marks[i - 1]! + metresBetween(points[i - 1]!, points[i]!))
    this.length = this.marks.at(-1)!
  }

  /** Brings a distance back onto the track. */
  within(metres: number) {
    if (this.looped) return ((metres % this.length) + this.length) % this.length
    return Math.min(this.length, Math.max(0, metres))
  }

  at(metres: number): Point {
    const along = this.within(metres)
    let low = 0
    let high = this.points.length - 1
    while (high - low > 1) {
      const middle = (low + high) >> 1
      if (this.marks[middle]! <= along) low = middle
      else high = middle
    }
    const span = this.marks[high]! - this.marks[low]!
    return span ? between(this.points[low]!, this.points[high]!, (along - this.marks[low]!) / span) : this.points[low]!
  }

  /** Nearest place on the track. A first passage closer than `enough` wins over the later ones: a road may come back along itself. */
  nearest(point: Point, enough = 0) {
    let best = { along: 0, distance: metresBetween(point, this.points[0]!) }
    for (let i = 1; i < this.points.length; i++) {
      if (best.distance < enough && metresBetween(point, this.points[i - 1]!) > enough) break
      const [east, north] = offset(this.points[i - 1]!, this.points[i]!)
      const [x, y] = offset(this.points[i - 1]!, point)
      const squared = east ** 2 + north ** 2
      const share = squared ? Math.min(1, Math.max(0, (x * east + y * north) / squared)) : 0
      const distance = Math.hypot(x - east * share, y - north * share)
      if (distance < best.distance) best = { along: this.marks[i - 1]! + (this.marks[i]! - this.marks[i - 1]!) * share, distance }
    }
    return best
  }
}
