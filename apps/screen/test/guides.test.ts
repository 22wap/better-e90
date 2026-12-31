import { expect, test } from 'bun:test'
import { curvatureOf, projector, reverseBy } from '../src/parking/guides'
import { CAR } from '../src/parking/zones'

const pose = { height: 90, tilt: 35, width: 120 }
const project = projector(pose, 16 / 9)
const bumper = (distance: number, steeringAngle: number, x = 0) => reverseBy(distance, curvatureOf(steeringAngle), x, CAR.rearOverhang)

test('the ground lands where the lens sees it, the right of the car on the right', () => {
  // Straight ahead of the lens, 35° under the horizon.
  const [middle, centre] = project({ x: 0, back: 90 / Math.tan((35 * Math.PI) / 180) })
  expect(middle).toBeCloseTo(640)
  expect(centre).toBeCloseTo(360)
  // The edge of a 120° picture: as far aside as √3 times the way to the ground.
  const [edge] = project({ x: Math.sqrt(3) * (90 / Math.sin((35 * Math.PI) / 180)), back: 90 / Math.tan((35 * Math.PI) / 180) })
  expect(edge).toBeCloseTo(1280)
  expect(project({ x: 50, back: 200 })[1]).toBeLessThan(project({ x: 50, back: 50 })[1])
})

test('a picture wider than the screen loses its sides, a squarer one keeps them', () => {
  const point = { x: 80, back: 100 }
  expect(projector(pose, 32 / 9)(point)[0] - 640).toBeCloseTo((project(point)[0] - 640) * 2)
  expect(projector(pose, 4 / 3)(point)).toEqual(project(point))
})

test('in reverse, the wheel to the left sends the rear to the left, and as much to the right the other way', () => {
  expect(bumper(200, 0)).toEqual({ x: 0, back: 200 })
  const left = bumper(200, 400)
  const right = bumper(200, -400)
  expect(left.x).toBeLessThan(-60)
  expect(right.x).toBeCloseTo(-left.x)
  expect(right.back).toBeCloseTo(left.back)
  expect(project(left)[0]).toBeLessThan(640)
})

test('every point of the car keeps its distance to the turning centre, in line with the rear axle', () => {
  const curvature = curvatureOf(540)
  const centre = -1 / curvature
  const away = ({ x, back }: { x: number; back: number }) => Math.hypot(x - centre, back + CAR.rearOverhang)
  expect(away(bumper(200, 540, 91))).toBeCloseTo(away({ x: 91, back: 0 }))
  expect(away(bumper(200, 540, -91))).toBeCloseTo(away({ x: -91, back: 0 }))
  // As good as straight, without a jump.
  expect(bumper(200, 0.0001).x).toBeCloseTo(0, 2)
  expect(bumper(200, 0.0001).back).toBeCloseTo(200, 2)
})
