import type { Obstacle, Point } from '../engine/surroundings'

/** Metres: right, ahead, up, in the frame of the surroundings. */
export type Vector = readonly [x: number, y: number, up: number]
export type Finish = 'plain' | 'paint' | 'concrete' | 'blocks' | 'post'
type Colour = readonly [red: number, green: number, blue: number]
/** A flat convex shape. `along` is the horizontal direction in which its finish runs from its first corner. */
export type Face = { corners: readonly Vector[]; along: Vector; finish: Finish; colour: Colour; height: number }

const CONCRETE: Colour = [0.34, 0.33, 0.3]
const PLASTER: Colour = [0.46, 0.43, 0.37]
const METAL: Colour = [0.1, 0.105, 0.11]
const GLASS: Colour = [0.025, 0.03, 0.034]
const RUBBER: Colour = [0.018, 0.018, 0.019]
const ALLOY: Colour = [0.24, 0.24, 0.25]
const TRIM: Colour = [0.03, 0.03, 0.031]
const PLATE: Colour = [0.72, 0.72, 0.66]
const TAIL_LAMP: Colour = [0.3, 0.02, 0.02]
const HEADLAMP: Colour = [0.5, 0.52, 0.55]
const BODIES: readonly Colour[] = [
  [0.33, 0.34, 0.35],
  [0.045, 0.06, 0.1],
  [0.6, 0.6, 0.58],
]

const plus = ([x, y, up]: Vector, [dx, dy]: Point, length: number, rise = 0): Vector => [x + dx * length, y + dy * length, up + rise]
const direction = (from: Point, to: Point): Point => {
  const length = Math.hypot(to[0] - from[0], to[1] - from[1])
  return [(to[0] - from[0]) / length, (to[1] - from[1]) / length]
}

export function facesOf(obstacles: readonly Obstacle[]): Face[] {
  return obstacles.flatMap((obstacle, index) => (obstacle.kind === 'car' ? carFaces(obstacle, BODIES[index % BODIES.length]!) : standing(obstacle)))
}

/** Straight up from the ground, with a flat top. */
function standing({ kind, corners, height }: Obstacle): Face[] {
  const finish = kind === 'wall' ? 'blocks' : kind === 'post' ? 'post' : 'concrete'
  const colour = kind === 'wall' ? PLASTER : kind === 'post' ? METAL : CONCRETE
  const sides = corners.map((from, i): Face => {
    const to = corners[(i + 1) % corners.length]!
    const [x, y] = direction(from, to)
    return { corners: [[...from, 0], [...to, 0], [...to, height], [...from, height]], along: [x, y, 0], finish, colour, height }
  })
  const [x, y] = direction(corners[0]!, corners[1]!)
  return [...sides, { corners: corners.map(corner => [...corner, height] as const), along: [x, y, 0], finish: 'concrete', colour, height }]
}

/** A saloon standing on the four corners of its footprint, its tail at the first side. */
function carFaces({ corners, height }: Obstacle, body: Colour): Face[] {
  const [a, b, c] = corners as [Point, Point, Point]
  const lengthwise = Math.hypot(c[0] - b[0], c[1] - b[1]) > Math.hypot(b[0] - a[0], b[1] - a[1])
  // `tail` and `side` start at the same corner.
  const [origin, across, ahead] = lengthwise ? [a, b, corners[3]!] : [b, c, a]
  const side = direction(origin, across)
  const nose = direction(origin, ahead)
  const width = Math.hypot(across[0] - origin[0], across[1] - origin[1])
  const length = Math.hypot(ahead[0] - origin[0], ahead[1] - origin[1])
  /** `s` from side to side, `l` from tail to nose, `up`. */
  const at = (s: number, l: number, up: number): Vector => plus(plus([...origin, 0], side, s), nose, l, up)

  const faces: Face[] = []
  const add = (corners: Vector[], colour: Colour, finish: Finish = 'plain', along: Point = side) =>
    void faces.push({ corners, along: [...along, 0], finish, colour, height })
  /** The same outline on both sides of the car, and the skin between them. `inset`: how far from the side, at a given height. */
  const extrude = (outline: readonly Point[], inset: (up: number) => number, sides: Colour, skin: (index: number) => Colour) => {
    const left = outline.map(([l, up]) => at(inset(up), l, up))
    const right = outline.map(([l, up]) => at(width - inset(up), l, up))
    add(left, sides, 'paint', nose)
    add(right, sides, 'paint', nose)
    outline.forEach((_, i) => {
      const next = (i + 1) % outline.length
      add([left[i]!, right[i]!, right[next]!, left[next]!], skin(i), 'paint')
    })
  }

  const waist = height * 0.65
  const bonnet = length - 1.2
  extrude(
    [
      [0.06, 0.2],
      [0, 0.5],
      [0.05, waist],
      [bonnet, waist],
      [length - 0.12, 0.7],
      [length, 0.48],
      [length - 0.07, 0.2],
    ],
    () => 0,
    body,
    () => body,
  )
  const cabin: readonly Point[] = [
    [0.5, waist],
    [1.05, height - 0.04],
    [1.5, height],
    [2.3, height],
    [2.6, height - 0.04],
    [bonnet - 0.1, waist],
  ]
  const lean = (up: number) => 0.05 + ((up - waist) / (height - waist)) * 0.2
  extrude(cabin, lean, body, i => (i === 0 || i === 4 ? GLASS : body))

  const outside = 0.008
  for (const [s, edge] of [
    [-outside, 1],
    [width + outside, -1],
  ] as const) {
    const pane = (outline: readonly Point[]) => add(outline.map(([l, up]) => at(s + edge * lean(up), l, up)), GLASS, 'paint', nose)
    pane([[0.82, waist + 0.04], [1.17, height - 0.09], [1.72, height - 0.07], [1.72, waist + 0.04]])
    pane([[1.8, waist + 0.04], [1.8, height - 0.07], [2.44, height - 0.09], [bonnet - 0.35, waist + 0.04]])
    for (const l of [0.95, length - 0.82]) {
      const disc = (radius: number, colour: Colour, out: number) =>
        add(Array.from({ length: 14 }, (_, i) => at(s - edge * out, l + Math.cos((i * Math.PI) / 7) * radius, 0.31 + Math.sin((i * Math.PI) / 7) * radius)), colour)
      disc(0.36, TRIM, 0)
      disc(0.31, RUBBER, 0.004)
      disc(0.2, ALLOY, 0.008)
    }
  }
  /** What is fixed on the tail (l = 0) or on the nose. */
  const panel = (l: number, [from, to]: Point, [low, high]: Point, colour: Colour) =>
    add([at(from, l, low), at(to, l, low), at(to, l, high), at(from, l, high)], colour)
  const middle = width / 2
  panel(-0.012, [0.04, width - 0.04], [0.2, 0.36], TRIM)
  panel(-0.012, [middle - 0.26, middle + 0.26], [0.56, 0.67], PLATE)
  panel(length + 0.012, [middle - 0.6, middle + 0.6], [0.22, 0.36], TRIM)
  panel(length + 0.012, [middle - 0.26, middle + 0.26], [0.4, 0.51], PLATE)
  for (const [from, to] of [[0.05, 0.42], [width - 0.42, width - 0.05]] as const) {
    panel(-0.012, [from, to], [0.7, 0.86], TAIL_LAMP)
    panel(length + 0.012, [from, to], [0.52, 0.66], HEADLAMP)
  }
  return faces
}
