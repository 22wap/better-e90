import { BufferAttribute, BufferGeometry, Vector3 } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

export type P2 = readonly [number, number]
/** A sheet of the car: where the point (a, b) lies in space. a goes right and b goes up when seen from outside. */
export type Surface = (a: number, b: number, out: Vector3) => Vector3

export const lerp = (from: number, to: number, k: number) => from + (to - from) * k
export const clamp01 = (k: number) => Math.min(1, Math.max(0, k))
export const smoothstep = (from: number, to: number, value: number) => {
  const k = clamp01((value - from) / (to - from))
  return k * k * (3 - 2 * k)
}
export const steps = (from: number, to: number, count: number) => Array.from({ length: count + 1 }, (_, i) => lerp(from, to, i / count))

/** Smooth curve through points sorted by x, never overshooting them, straight beyond the ends. */
export function curve(...points: P2[]): (x: number) => number {
  const slopes = points.slice(1).map(([x, y], i) => (y - points[i]![1]) / (x - points[i]![0]))
  const tangents = points.map((_, i) => {
    const before = slopes[i - 1] ?? slopes[i]!
    const after = slopes[i] ?? before
    return before * after <= 0 ? 0 : (2 * before * after) / (before + after)
  })
  return x => {
    const last = points.length - 1
    if (x <= points[0]![0]) return points[0]![1] + (x - points[0]![0]) * tangents[0]!
    if (x >= points[last]![0]) return points[last]![1] + (x - points[last]![0]) * tangents[last]!
    let i = 0
    while (x > points[i + 1]![0]) i++
    const [x0, y0] = points[i]!
    const [x1, y1] = points[i + 1]!
    const width = x1 - x0
    const t = (x - x0) / width
    const t2 = t * t
    const t3 = t2 * t
    return (
      (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * width * tangents[i]! + (3 * t2 - 2 * t3) * y1 + (t3 - t2) * width * tangents[i + 1]!
    )
  }
}

const STEP = 0.003

const right = new Vector3()
const left = new Vector3()
const up = new Vector3()
const down = new Vector3()
/** The sheet each lifted one comes from: parallel sheets have the same normals, and the original is much cheaper to ask. */
const origins = new WeakMap<Surface, Surface>()

export function normalAt(surface: Surface, a: number, b: number, out: Vector3) {
  const origin = origins.get(surface) ?? surface
  origin(a + STEP, b, right).sub(origin(a - STEP, b, left))
  origin(a, b + STEP, up).sub(origin(a, b - STEP, down))
  return out.crossVectors(right, up).normalize()
}

/** The same sheet pushed outwards (or inwards when negative). */
export function lifted(surface: Surface, distance: number): Surface {
  const normal = new Vector3()
  const result: Surface = (a, b, out) => {
    normalAt(surface, a, b, normal)
    return surface(a, b, out).addScaledVector(normal, distance)
  }
  origins.set(result, origins.get(surface) ?? surface)
  return result
}

function gridIndex(rows: number, columns: number, flip: boolean) {
  const index: number[] = []
  for (let r = 0; r < rows - 1; r++)
    for (let c = 0; c < columns - 1; c++) {
      const i = r * columns + c
      const j = i + columns
      if (flip) index.push(i, j + 1, i + 1, i, j, j + 1)
      else index.push(i, i + 1, j + 1, i, j + 1, j)
    }
  return index
}

/** Points of a sheet (rows go up, columns go right). Normals come from the sheet itself, so neighbouring panels shade as one. */
export function sheet(surface: Surface, grid: P2[][], flip = false): BufferGeometry {
  const columns = grid[0]!.length
  const positions = new Float32Array(grid.length * columns * 3)
  const normals = new Float32Array(positions.length)
  const point = new Vector3()
  const normal = new Vector3()
  grid.flat().forEach(([a, b], i) => {
    surface(a, b, point).toArray(positions, i * 3)
    normalAt(surface, a, b, normal)
      .multiplyScalar(flip ? -1 : 1)
      .toArray(normals, i * 3)
  })
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(positions, 3))
  geometry.setAttribute('normal', new BufferAttribute(normals, 3))
  return geometry.setIndex(gridIndex(grid.length, columns, flip))
}

/** Ruled sheet through lines of points; shading is smooth across it. */
export function skinned(lines: Vector3[][], flip = false): BufferGeometry {
  const columns = lines[0]!.length
  const geometry = new BufferGeometry().setFromPoints(lines.flat())
  geometry.setIndex(gridIndex(lines.length, columns, flip))
  geometry.computeVertexNormals()
  return geometry
}

/** Area between two side edges (a as a function of b) and two lines (b as a function of a). */
export function band(
  edges: [(b: number) => number, (b: number) => number],
  lower: (a: number) => number,
  upper: (a: number) => number,
  columns: number,
  rows: number,
): P2[][] {
  return steps(0, 1, rows).map(v => {
    const [from, to] = edges.map(edge => {
      let a = edge(0.6)
      for (let i = 0; i < 6; i++) a = edge(lerp(lower(a), upper(a), v))
      return a
    }) as [number, number]
    return steps(from, to, columns).map(a => [a, lerp(lower(a), upper(a), v)] as const)
  })
}

const angleFrom = (centre: P2, point: P2) => Math.atan2(point[1] - centre[1], point[0] - centre[0])

/** Distance from the centre to a line of points, in one direction. */
function reach(centre: P2, line: P2[], angle: number) {
  const dx = Math.cos(angle)
  const dy = Math.sin(angle)
  let best = 0
  for (let i = 0; i < line.length - 1; i++) {
    const px = line[i]![0] - centre[0]
    const py = line[i]![1] - centre[1]
    const ex = line[i + 1]![0] - line[i]![0]
    const ey = line[i + 1]![1] - line[i]![1]
    const cross = dx * ey - dy * ex
    if (Math.abs(cross) < 1e-12) continue
    const along = (px * dy - py * dx) / cross
    if (along < -1e-6 || along > 1 + 1e-6) continue
    best = Math.max(best, (px * ey - py * ex) / cross)
  }
  return best
}

/** Area between two lines both seen from `centre`, turning counter-clockwise from the start of `outer`. `inner` null: down to the centre. */
export function fan(centre: P2, inner: P2[] | null, outer: P2[], rows: number): P2[][] {
  const start = angleFrom(centre, outer[0]!)
  const turn = (point: P2) => {
    const angle = (angleFrom(centre, point) - start) % (Math.PI * 2)
    return angle < -1e-6 ? angle + Math.PI * 2 : Math.max(0, angle)
  }
  const closed = Math.hypot(outer[0]![0] - outer.at(-1)![0], outer[0]![1] - outer.at(-1)![1]) < 1e-6
  const end = closed ? Math.PI * 2 : turn(outer.at(-1)!)
  const angles = [...outer, ...(inner ?? [])].map(turn).filter(angle => angle < end - 1e-4)
  const sorted = [...angles, 0, end].sort((x, y) => x - y).filter((angle, i, all) => i === 0 || angle - all[i - 1]! > 1e-4)
  return sorted.map(turned => {
    const angle = start + turned
    const near = inner ? reach(centre, inner, angle) : 0
    const far = reach(centre, outer, angle)
    return steps(near, far, rows).map(r => [centre[0] + Math.cos(angle) * r, centre[1] + Math.sin(angle) * r] as const)
  })
}

export const middle = (loop: P2[]): P2 => {
  const a = loop.map(p => p[0])
  const b = loop.map(p => p[1])
  return [(Math.min(...a) + Math.max(...a)) / 2, (Math.min(...b) + Math.max(...b)) / 2]
}

/** Closed outline with rounded corners, counter-clockwise like the points given: [a, b, radius]. */
export function rounded(corners: (readonly [number, number, number])[], detail = 4): P2[] {
  const loop: P2[] = corners.flatMap(([a, b, radius], i) => {
    const before = corners.at(i - 1)!
    const after = corners[(i + 1) % corners.length]!
    const cut = (to: readonly number[]) => {
      const length = Math.hypot(to[0]! - a, to[1]! - b)
      const k = Math.min(radius / length, 0.49)
      return [lerp(a, to[0]!, k), lerp(b, to[1]!, k)] as const
    }
    const from = cut(before)
    const to = cut(after)
    return steps(0, 1, detail).map(
      t =>
        [
          (1 - t) ** 2 * from[0] + 2 * t * (1 - t) * a + t * t * to[0],
          (1 - t) ** 2 * from[1] + 2 * t * (1 - t) * b + t * t * to[1],
        ] as const,
    )
  })
  return [...loop, loop[0]!]
}

/** The same closed outline, moved inwards. */
export function shrunk(loop: P2[], distance: number): P2[] {
  const points = loop.slice(0, -1)
  const moved = points.map((point, i): P2 => {
    const before = points.at(i - 1)!
    const after = points[(i + 1) % points.length]!
    const da = after[0] - before[0]
    const db = after[1] - before[1]
    const length = Math.hypot(da, db)
    return [point[0] - (db / length) * distance, point[1] + (da / length) * distance]
  })
  return [...moved, moved[0]!]
}

/** Wall going inwards from a line drawn on a sheet. Counter-clockwise around a hole: the wall faces the hole. */
export function wall(surface: Surface, line: P2[], from: number, to: number): BufferGeometry {
  const near = lifted(surface, -from)
  const far = lifted(surface, -to)
  return skinned([line.map(([a, b]) => near(a, b, new Vector3())), line.map(([a, b]) => far(a, b, new Vector3()))], true)
}

export function mirrored(geometry: BufferGeometry): BufferGeometry {
  const copy = geometry.clone().scale(-1, 1, 1)
  const index = copy.index!.array
  for (let i = 0; i < index.length; i += 3) [index[i + 1], index[i + 2]] = [index[i + 2]!, index[i + 1]!]
  return copy
}

export const bothSides = (geometry: BufferGeometry) => merged([geometry, mirrored(geometry)])

export function merged(geometries: BufferGeometry[]): BufferGeometry {
  const result = mergeGeometries(geometries)
  geometries.forEach(geometry => geometry.dispose())
  return result
}
