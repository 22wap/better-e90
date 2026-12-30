/** Metres, seen from above: x to the right, y ahead, as the car stood when its surroundings were set. */
export type Point = readonly [x: number, y: number]
/** The middle of the rear axle, and radians turned to the left since. */
export type Pose = { x: number; y: number; heading: number }
/** A shape on the ground, corner after corner, closed; and how high it stands, in metres. */
export type Obstacle = { kind: 'wall' | 'car' | 'post' | 'kerb'; corners: readonly Point[]; height: number }

/** Metres. The rear axle is where the car turns around. */
export const CAR = { length: 4.53, width: 1.82, wheelbase: 2.76, rearOverhang: 0.96 } as const

/** What stands around the car. Known to the parking sensors, to the reversing camera and to the panel; the car never publishes it. */
export class Surroundings {
  pose: Pose = { x: 0, y: 0, heading: 0 }
  obstacles: readonly Obstacle[] = []
}
