import { Vector3, type Material, type MeshStandardMaterial, type Object3D, type Quaternion } from 'three'
import type { Corner, Lamp, Opening } from '../state'

export type Side = 'left' | 'right'

type Pose = { position: Vector3; quaternion: Quaternion }

/** A part that travels between two poses, given in its parent's space. */
export type Mover = { node: Object3D; closed: Pose; open: Pose }

export type Wheel = {
  /** Stands at the wheel centre, y up. Turned for the front wheels only. */
  steering: Object3D
  /** Rolls around x. */
  spin: Object3D
}

/** Where a lamp dazzles from, in the space of `body`. */
export type Glow = { lamp: Lamp; position: Vector3; direction: Vector3 }

/** A round badge: centre, direction it looks to, radius. */
export type Badge = { position: Vector3; facing: Vector3; radius: number }

/**
 * What any model of the car offers to the animator. Metres, y up, front towards +z, left towards +x, ground at y = 0.
 * null: this model has no such part, it simply does not move.
 */
export type CarRig = {
  root: Object3D
  /** Everything the springs carry, wheels excluded. Its origin is on the ground, in the middle of the car. */
  body: Object3D
  paint: MeshStandardMaterial[]
  openings: Record<Opening, Mover | null>
  windows: Record<Corner, Mover | null>
  /** Open means folded. */
  mirrors: Record<Side, Mover | null>
  /** Closed means parked. */
  wipers: Mover[]
  wheels: Record<Corner, Wheel | null>
  /** Covers the spokes at speed, so that they never seem to turn backwards. */
  wheelBlur: Material
  /** Every material that lights up with a lamp, both sides. */
  lamps: Record<Lamp, MeshStandardMaterial[]>
  /** Cabin materials that glow with the interior light. */
  interior: MeshStandardMaterial[]
  glows: Glow[]
  /** Where the two beams leave from, in the space of `body`. */
  headlamps: Record<Side, Vector3>
  /** What its plates say. */
  writePlate(text: string): void
  /** The roundel at the back, in the space of `body`: the starting animation leaves from it. */
  badge: Badge
  dispose(): void
}

/** A mover that turns around an axis of its parent, from the pose it has now. */
export function hinged(node: Object3D, axis: Vector3, angle: number): Mover {
  const closed = { position: node.position.clone(), quaternion: node.quaternion.clone() }
  return {
    node,
    closed,
    open: {
      position: closed.position,
      quaternion: closed.quaternion.clone().premultiply(node.quaternion.clone().setFromAxisAngle(axis, angle)),
    },
  }
}

/** How far each part goes, in radians, for a part on the left; the other side is mirrored. */
export const travel = {
  frontDoor: -1.08,
  rearDoor: -1.05,
  boot: 1.25,
  bonnet: -0.85,
  mirror: 1.15,
  wiper: 1.5,
}

export const X = new Vector3(1, 0, 0)
export const Y = new Vector3(0, 1, 0)
export const Z = new Vector3(0, 0, 1)
