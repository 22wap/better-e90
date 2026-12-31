import { CAR } from './zones'

/** cm above the ground, degrees under the horizon, degrees from side to side of the whole picture. */
export type CameraPose = { height: number; tilt: number; width: number }

/** On the ground, in cm: `x` to the right of the middle of the car, `back` behind its bumper. */
export type GroundPoint = { x: number; back: number }

export type Guides = {
  /** Where the two sides of the car go, cut at the marks. */
  sides: Record<Reach, string>
  /** Where the bumper is once the car has gone that far. */
  marks: Record<Reach, string>
  /** Where the two rear wheels go. */
  wheels: string
}
export type Reach = keyof typeof REACHES

/** How far the car has gone at each mark, in cm. */
export const REACHES = { stop: 50, near: 100, far: 200 } as const
/** cm between two points of a bend. */
const STEP = 10
/** Nothing is drawn nearer to the lens than this, in cm: the projection has no end there. */
const NEAREST = 1

const PICTURE = { width: 1280, height: 720 }

const radians = (degrees: number) => (degrees * Math.PI) / 180

/** 1/cm, positive with the wheel to the left: the car turns around a point in line with its rear axle. */
export const curvatureOf = (steeringAngle: number) => Math.tan(radians(steeringAngle / CAR.steeringRatio)) / CAR.wheelbase

/** Where a point of the car, `behind` its rear axle, comes once the axle has gone back by `distance`. */
export function reverseBy(distance: number, curvature: number, x: number, behind: number): GroundPoint {
  const turned = distance * curvature
  // Nearly straight, the centre is too far away to divide by the curvature.
  const straight = Math.abs(turned) < 1e-6
  const axleX = straight ? 0 : (Math.cos(turned) - 1) / curvature
  const axleBack = straight ? distance : Math.sin(turned) / curvature
  return {
    x: axleX + x * Math.cos(turned) - behind * Math.sin(turned),
    back: axleBack + x * Math.sin(turned) + behind * Math.cos(turned) - CAR.rearOverhang,
  }
}

/**
 * Puts a point of the ground in the picture, the left of the car on the left, as in a mirror. The lens is above the bumper, in the middle.
 * `aspect`: width over height of what the camera gives. The picture is filled with it: a wider one loses its sides.
 */
export function projector({ height, tilt, width }: CameraPose, aspect: number) {
  const focal = Math.max(PICTURE.width, PICTURE.height * aspect) / 2 / Math.tan(radians(width / 2))
  const sin = Math.sin(radians(tilt))
  const cos = Math.cos(radians(tilt))
  return ({ x, back }: GroundPoint): [x: number, y: number] => {
    const scale = focal / Math.max(back * cos + height * sin, NEAREST)
    return [PICTURE.width / 2 + x * scale, PICTURE.height / 2 + (height * cos - back * sin) * scale]
  }
}

/** The lines to draw over the picture, as paths of an SVG. */
export function guidesOf(steeringAngle: number, project: ReturnType<typeof projector>): Guides {
  const curvature = curvatureOf(steeringAngle)
  const half = CAR.width / 2

  const line = (points: GroundPoint[]) => `M${points.map(point => project(point).map(value => value.toFixed(1)).join(' ')).join('L')}`
  const trail = (from: number, to: number, x: number, behind: number) => {
    const steps = Math.ceil((to - from) / STEP)
    return line(Array.from({ length: steps + 1 }, (_, i) => reverseBy(from + ((to - from) * i) / steps, curvature, x, behind)))
  }
  const sides = (from: number, to: number) => trail(from, to, -half, CAR.rearOverhang) + trail(from, to, half, CAR.rearOverhang)
  const mark = (distance: number) => line([-half, half].map(x => reverseBy(distance, curvature, x, CAR.rearOverhang)))
  const wheel = (x: number) => {
    // A wheel comes out from under the bumper once it has gone the overhang, on its own circle.
    const hidden = curvature === 0 ? CAR.rearOverhang : Math.asin((CAR.rearOverhang * curvature) / (1 + curvature * x)) / curvature
    return trail(hidden, hidden + REACHES.far, x, 0)
  }

  return {
    sides: { stop: sides(0, REACHES.stop), near: sides(REACHES.stop, REACHES.near), far: sides(REACHES.near, REACHES.far) },
    marks: { stop: mark(REACHES.stop), near: mark(REACHES.near), far: mark(REACHES.far) },
    wheels: wheel(-CAR.track / 2) + wheel(CAR.track / 2),
  }
}
