import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CylinderGeometry,
  LatheGeometry,
  Matrix4,
  Quaternion,
  TorusGeometry,
  Vector2,
  Vector3,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { skinned, steps, type P2 } from './surface'

type Place = readonly [number, number, number]

/** RoundedBoxGeometry has no index, unlike the sheets it is merged with. */
function indexed(geometry: BufferGeometry): BufferGeometry {
  geometry.deleteAttribute('uv')
  if (geometry.index) return geometry
  const count = geometry.getAttribute('position').count
  return geometry.setIndex(
    new BufferAttribute(
      Uint32Array.from({ length: count }, (_, i) => i),
      1,
    ),
  )
}

/** Below this radius a rounded edge is smaller than a pixel. */
const ROUND = 0.01

/** `tilt`: radians around x, `turn`: around y. */
export function block(size: Place, at: Place, radius = 0.01, tilt = 0, turn = 0): BufferGeometry {
  const box = indexed(
    radius < ROUND ? new BoxGeometry(...size) : new RoundedBoxGeometry(...size, 1, Math.min(radius, Math.min(...size) / 2)),
  )
  return box
    .rotateX(tilt)
    .rotateY(turn)
    .translate(...at)
}

/** Profile [radius, height] turned around the axis that starts at `at` and looks towards `facing`. */
export function turned(profile: P2[], at: Vector3, facing: Vector3, segments = 20): BufferGeometry {
  const geometry = indexed(
    new LatheGeometry(
      profile.map(([r, h]) => new Vector2(r, h)),
      segments,
    ),
  )
  return geometry.applyMatrix4(
    new Matrix4().compose(at, new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), facing), new Vector3(1, 1, 1)),
  )
}

export function ring(radius: number, thickness: number, at: Vector3, facing: Vector3, segments = 28): BufferGeometry {
  const geometry = indexed(new TorusGeometry(radius, thickness, 4, segments))
  return geometry.applyMatrix4(
    new Matrix4().compose(at, new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), facing), new Vector3(1, 1, 1)),
  )
}

export function rod(from: Vector3, to: Vector3, radius: number, sides = 8): BufferGeometry {
  const geometry = indexed(new CylinderGeometry(radius, radius, from.distanceTo(to), sides))
  const facing = to.clone().sub(from).normalize()
  return geometry.applyMatrix4(
    new Matrix4().compose(
      from.clone().lerp(to, 0.5),
      new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), facing),
      new Vector3(1, 1, 1),
    ),
  )
}

type Rim = (x: number, z: number) => number

/** Open-topped box seen from inside; `rim` is the height of its walls, `sill` the one of the wall at the back of the car. */
export function tub(from: Place, to: readonly [number, number], rim: Rim, sill = rim): BufferGeometry[] {
  const [x0, floor, z0] = from
  const [x1, z1] = to
  const face = (a: P2, b: P2, top = rim) =>
    skinned([
      [new Vector3(a[0], floor, a[1]), new Vector3(b[0], floor, b[1])],
      [new Vector3(a[0], top(...a), a[1]), new Vector3(b[0], top(...b), b[1])],
    ])
  return [
    plate([x0, x1], floor, [z0, z1]),
    face([x0, z0], [x1, z0], sill),
    face([x1, z1], [x0, z1]),
    face([x0, z1], [x0, z0]),
    face([x1, z0], [x1, z1]),
  ]
}

/** Horizontal rectangle seen from above. */
export function plate([x0, x1]: P2, y: number, [z0, z1]: P2): BufferGeometry {
  return skinned([
    [new Vector3(x0, y, z1), new Vector3(x1, y, z1)],
    [new Vector3(x0, y, z0), new Vector3(x1, y, z0)],
  ])
}

/** Half tunnel around the axle, seen from the wheel. */
export function wheelHouse(z: number, height: number, radius: number, inner: number, outer: number): BufferGeometry[] {
  const arc = steps(-0.33, Math.PI + 0.33, 16).map(angle => [z + Math.cos(angle) * radius, height + Math.sin(angle) * radius] as const)
  const at = (x: number) => arc.map(([az, ay]) => new Vector3(x, ay, az))
  const hub = arc.map(() => new Vector3(inner, height, z))
  return [skinned([at(outer), at(inner)], true), skinned([hub, at(inner)], true)]
}
