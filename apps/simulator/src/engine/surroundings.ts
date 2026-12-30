/** Metres, seen from above: x to the right, y ahead, as the car stood when its surroundings were set. */
export type Point = readonly [x: number, y: number]
/** The middle of the rear axle, and radians turned to the left since. */
export type Pose = { x: number; y: number; heading: number }
/** A shape on the ground, corner after corner, closed, without any hollow; and how high it stands, in metres. */
export type Obstacle = { kind: 'wall' | 'car' | 'post' | 'kerb'; corners: readonly Point[]; height: number }
/** A strip painted on the ground, 10 cm wide. */
export type Marking = readonly [from: Point, to: Point]

/** Metres. The rear axle is where the car turns around. */
export const CAR = { length: 4.53, width: 1.82, wheelbase: 2.76, rearOverhang: 0.96 } as const

const REAR = -CAR.rearOverhang
const FRONT = CAR.length - CAR.rearOverhang
const SIDE = CAR.width / 2

/** Where a sensor sits on the car (rear axle at 0, 0), where it faces in radians to the left of straight ahead, and how far it hears, in metres. */
export type Sensor = { name: 'rearLeft' | 'rearLeftMid' | 'rearRightMid' | 'rearRight' | 'frontLeft' | 'frontLeftMid' | 'frontRightMid' | 'frontRight'; at: Point; facing: number; reach: number }

const degrees = (value: number) => (value * Math.PI) / 180
/** Half the opening of the cone a sensor hears in. */
export const SENSOR_HALF_ANGLE = degrees(38)
/** The bumpers are round: the outer sensors sit a little back, and look sideways. */
const CORNER = { x: 0.72, back: 0.12, turned: degrees(35), reach: 0.6 }
const MIDDLE = { x: 0.26, turned: degrees(5) }

export const SENSORS: readonly Sensor[] = [
  { name: 'rearLeft', at: [-CORNER.x, REAR + CORNER.back], facing: Math.PI - CORNER.turned, reach: CORNER.reach },
  { name: 'rearLeftMid', at: [-MIDDLE.x, REAR], facing: Math.PI - MIDDLE.turned, reach: 1.5 },
  { name: 'rearRightMid', at: [MIDDLE.x, REAR], facing: Math.PI + MIDDLE.turned, reach: 1.5 },
  { name: 'rearRight', at: [CORNER.x, REAR + CORNER.back], facing: Math.PI + CORNER.turned, reach: CORNER.reach },
  { name: 'frontLeft', at: [-CORNER.x, FRONT - CORNER.back], facing: CORNER.turned, reach: CORNER.reach },
  { name: 'frontLeftMid', at: [-MIDDLE.x, FRONT], facing: MIDDLE.turned, reach: 0.8 },
  { name: 'frontRightMid', at: [MIDDLE.x, FRONT], facing: -MIDDLE.turned, reach: 0.8 },
  { name: 'frontRight', at: [CORNER.x, FRONT - CORNER.back], facing: -CORNER.turned, reach: CORNER.reach },
]

const box = (kind: Obstacle['kind'], height: number, [left, right]: Point, [back, front]: Point): Obstacle => ({
  kind,
  height,
  corners: [
    [left, back],
    [right, back],
    [right, front],
    [left, front],
  ],
})
const post = (x: number, y: number, radius: number): Obstacle => ({
  kind: 'post',
  height: 1,
  corners: Array.from({ length: 8 }, (_, i): Point => [x + radius * Math.cos((i * Math.PI) / 4), y + radius * Math.sin((i * Math.PI) / 4)]),
})
/** A parked car, like ours. `left`: its left side; `back`: its rear bumper. */
const parked = (left: number, back: number) => box('car', 1.42, [left, left + CAR.width], [back, back + CAR.length])

const THICK = 0.2
/** Inside of the garage, wall to wall. */
const GARAGE = { width: 2.5, depth: 6, behind: 3 }
const garageBack = REAR - GARAGE.behind
/** Parked cars on the right, ours beside the first one, rear bumpers level. */
const STREET = { aside: 0.8, gap: 6.6, kerb: 0.2 }
const rowLeft = SIDE + STREET.aside
const kerb = rowLeft + CAR.width + STREET.kerb

/** Two lines along the car, `aside` from its middle. */
const lines = (aside: number, back: number, front: number): readonly Marking[] => [
  [
    [-aside, back],
    [-aside, front],
  ],
  [
    [aside, back],
    [aside, front],
  ],
]
const BAY = { aside: 1.25, length: 5 }

/** What can be laid around the car, from where it stands. */
const SCENES = {
  clear: [],
  /** 4 m behind. */
  wall: [box('wall', 2.2, [-4, 4], [REAR - 4 - THICK, REAR - 4])],
  /** The car stands half in, nose out. */
  garage: [
    box('wall', 2.2, [-GARAGE.width / 2 - THICK, GARAGE.width / 2 + THICK], [garageBack - THICK, garageBack]),
    box('wall', 2.2, [-GARAGE.width / 2 - THICK, -GARAGE.width / 2], [garageBack, garageBack + GARAGE.depth]),
    box('wall', 2.2, [GARAGE.width / 2, GARAGE.width / 2 + THICK], [garageBack, garageBack + GARAGE.depth]),
  ],
  parallel: [
    parked(rowLeft, REAR),
    parked(rowLeft, REAR - STREET.gap - CAR.length),
    box('kerb', 0.12, [kerb, kerb + 0.15], [REAR - STREET.gap - CAR.length - 2, FRONT + 2]),
  ],
  /** 2.5 m behind, on the right. */
  post: [post(0.7, REAR - 2.5, 0.05)],
  /** 3 m ahead. */
  queue: [parked(-SIDE, FRONT + 3)],
} satisfies Record<string, readonly Obstacle[]>
export type Scene = keyof typeof SCENES

const MARKINGS: Partial<Record<Scene, readonly Marking[]>> = {
  wall: lines(BAY.aside, REAR - 4, REAR - 4 + BAY.length),
  parallel: [
    [
      [rowLeft - 0.2, REAR - STREET.gap - CAR.length - 2],
      [rowLeft - 0.2, FRONT + 2],
    ],
  ],
  post: lines(BAY.aside, REAR - 2.5, REAR - 2.5 + BAY.length),
  queue: lines(1.75, REAR - 15, FRONT + 15),
}

/** Metres. Lower than that, the sensors hear nothing and the car drives over it. */
const LOW = 0.25
const CAR_MIDDLE = (FRONT + REAR) / 2
const CAR_RADIUS = Math.hypot(CAR.length, CAR.width) / 2
export const LONGEST_REACH = Math.max(...SENSORS.map(({ reach }) => reach))

/** An obstacle that counts, with the circle around it: most of the time it is enough to tell it is far. */
type Solid = { corners: readonly Point[]; x: number; y: number; radius: number }

const solid = ({ corners }: Obstacle): Solid => {
  const x = corners.reduce((sum, corner) => sum + corner[0], 0) / corners.length
  const y = corners.reduce((sum, corner) => sum + corner[1], 0) / corners.length
  return { corners, x, y, radius: Math.max(...corners.map(corner => Math.hypot(corner[0] - x, corner[1] - y))) }
}

/** From the car's own axes to the ground. */
const toGround = ({ x, y, heading }: Pose, [right, ahead]: Point): Point => {
  const cos = Math.cos(heading)
  const sin = Math.sin(heading)
  return [x + right * cos - ahead * sin, y + right * sin + ahead * cos]
}

/** What stands around the car. Known to the parking sensors, to the reversing camera and to the panel; the car never publishes it. */
export class Surroundings {
  pose: Pose = { x: 0, y: 0, heading: 0 }
  markings: readonly Marking[] = []
  /** The bumpers that carry sensors: many E90 have none in front. */
  fitted: 'both' | 'rear' | 'none' = 'both'
  private laid: readonly Obstacle[] = []
  private solids: readonly Solid[] = []

  get obstacles() {
    return this.laid
  }
  set obstacles(obstacles: readonly Obstacle[]) {
    this.laid = obstacles
    this.solids = obstacles.filter(({ height }) => height >= LOW).map(solid)
  }

  /** Around the car, where it stands now. */
  lay(scene: Scene) {
    this.pose = { x: 0, y: 0, heading: 0 }
    this.obstacles = SCENES[scene]
    this.markings = MARKINGS[scene] ?? []
  }

  /** Rolls by `metres` (negative backwards) while turning by `turn` radians to the left. The car stays where it is rather than enter an obstacle, and this says false. */
  move(metres: number, turn: number) {
    const { x, y, heading } = this.pose
    const along = heading + turn / 2
    const next = { x: x - Math.sin(along) * metres, y: y + Math.cos(along) * metres, heading: heading + turn }
    if (this.touches(next)) return false
    this.pose = next
    return true
  }

  /** Metres from the car to the closest thing, roughly and never too much. Infinity when nothing stands around. */
  get clearance() {
    return this.solids.reduce((least, other) => Math.min(least, gap(this.pose, other)), Infinity)
  }

  /** Metres from a sensor to the closest thing it hears, or Infinity. */
  hear({ at, facing, reach }: Sensor) {
    let closest = Infinity
    const [x, y] = toGround(this.pose, at)
    const angle = this.pose.heading + facing
    const cone: Cone = { x, y, axis: ahead(angle), edges: [ahead(angle - SENSOR_HALF_ANGLE), ahead(angle + SENSOR_HALF_ANGLE)] }
    for (const other of this.solids) {
      if (Math.hypot(other.x - x, other.y - y) - other.radius > reach) continue
      const { corners } = other
      for (let i = 0; i < corners.length; i++) closest = closestOnSide(cone, corners[i]!, corners[(i + 1) % corners.length]!, closest)
    }
    return closest <= reach ? closest : Infinity
  }

  private touches(pose: Pose) {
    let corners: Point[] | undefined
    for (const other of this.solids) {
      if (gap(pose, other) > 0) continue
      corners ??= [toGround(pose, [-SIDE, REAR]), toGround(pose, [SIDE, REAR]), toGround(pose, [SIDE, FRONT]), toGround(pose, [-SIDE, FRONT])]
      if (!standApart(corners, other.corners) && !standApart(other.corners, corners)) return true
    }
    return false
  }
}

const gap = (pose: Pose, { x, y, radius }: Solid) =>
  Math.hypot(x - pose.x + Math.sin(pose.heading) * CAR_MIDDLE, y - pose.y - Math.cos(pose.heading) * CAR_MIDDLE) - radius - CAR_RADIUS

const ahead = (angle: number): Point => [-Math.sin(angle), Math.cos(angle)]

/** Which side of the line from `a` to `b`: positive on its left. */
const sideOf = (a: Point, b: Point, x: number, y: number) => (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])

/** One side of `shape`, whose corners all turn left, has all of `other` beyond it. */
const standApart = (shape: readonly Point[], other: readonly Point[]) =>
  shape.some((a, i) => other.every(([x, y]) => sideOf(a, shape[(i + 1) % shape.length]!, x, y) <= 0))

type Cone = { x: number; y: number; axis: Point; edges: readonly [Point, Point] }
const COS_HALF_ANGLE = Math.cos(SENSOR_HALF_ANGLE)

/**
 * The closest point of the side from `a` to `b` inside the cone, when closer than `closest`: its closest point of all, or
 * else where an edge of the cone meets it. Unlike a fan of rays, no thin post slips through.
 */
function closestOnSide({ x, y, axis, edges }: Cone, a: Point, b: Point, closest: number) {
  const alongX = b[0] - a[0]
  const alongY = b[1] - a[1]
  const fromX = a[0] - x
  const fromY = a[1] - y
  const share = Math.min(1, Math.max(0, -(fromX * alongX + fromY * alongY) / (alongX ** 2 + alongY ** 2)))
  const toX = fromX + alongX * share
  const toY = fromY + alongY * share
  const distance = Math.hypot(toX, toY)
  if (distance >= closest) return closest
  if (toX * axis[0] + toY * axis[1] >= COS_HALF_ANGLE * distance) return distance
  for (const [edgeX, edgeY] of edges) {
    const across = edgeX * alongY - edgeY * alongX
    if (across === 0) continue
    const ray = (fromX * alongY - fromY * alongX) / across
    const met = (fromX * edgeY - fromY * edgeX) / across
    if (ray > 0 && ray < closest && met >= 0 && met <= 1) closest = ray
  }
  return closest
}
