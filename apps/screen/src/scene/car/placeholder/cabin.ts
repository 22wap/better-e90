import { Vector3 } from 'three'
import type { Kit, paired } from './kit'
import { block, plate, ring, rod } from './solids'
import { skinned } from './surface'

const DRIVER = 0.37

function seat(pair: ReturnType<typeof paired>) {
  pair.inside('leather', block([0.5, 0.13, 0.52], [DRIVER, 0.44, 0.1], 0.05, -0.1))
  pair.inside('cloth', block([0.3, 0.02, 0.46], [DRIVER, 0.51, 0.1], 0.01, -0.1))
  for (const side of [-0.205, 0.205]) {
    pair.inside('leather', block([0.09, 0.09, 0.46], [DRIVER + side, 0.505, 0.1], 0.04, -0.1))
    pair.inside('leather', block([0.085, 0.42, 0.12], [DRIVER + side * 0.98, 0.76, -0.215], 0.04, -0.3))
  }
  pair.inside('leather', block([0.47, 0.62, 0.11], [DRIVER, 0.77, -0.26], 0.05, -0.3))
  pair.inside('cloth', block([0.29, 0.5, 0.02], [DRIVER, 0.76, -0.2], 0.01, -0.3))
  pair.inside('leather', block([0.27, 0.17, 0.09], [DRIVER, 1.14, -0.38], 0.04, -0.2))
  pair.inside('plastic', block([0.42, 0.14, 0.44], [DRIVER, 0.31, 0.08], 0.03))
}

/** What shows through the glass and when a door is open. Left-hand drive. */
export function buildCabin(kit: Kit, pair: ReturnType<typeof paired>) {
  kit.inside('carpet', plate([-0.84, 0.84], 0.225, [-1.15, 1]))
  const wall = (z: number, top: number, half: number) =>
    skinned([
      [new Vector3(-half, 0.2, z), new Vector3(half, 0.2, z)],
      [new Vector3(-half, top, z), new Vector3(half, top, z)],
    ])
  kit.inside('carpet', wall(0.985, 0.9, 0.82))
  kit.inside('carpet', wall(-1.15, 0.93, 0.78))

  kit.inside('dash', block([1.5, 0.17, 0.42], [0, 0.835, 0.72], 0.06, 0.06))
  kit.inside('dash', block([1.46, 0.2, 0.26], [0, 0.69, 0.74], 0.05))
  kit.inside('trim', block([1.4, 0.035, 0.02], [0, 0.785, 0.512], 0.008, 0.06))
  kit.inside('dash', block([0.36, 0.09, 0.2], [DRIVER, 0.915, 0.62], 0.04, 0.05))
  kit.inside('dash', block([0.3, 0.07, 0.16], [0, 0.915, 0.62], 0.03, 0.05))
  kit.inside('plastic', block([0.24, 0.05, 0.01], [0, 0.918, 0.538], 0.004, 0.1))
  kit.inside('plastic', block([0.24, 0.24, 0.05], [0, 0.65, 0.56], 0.02, 0.25))
  kit.inside('dash', block([0.2, 0.26, 1.25], [0, 0.36, 0.02], 0.04))
  kit.inside('trim', block([0.14, 0.015, 0.5], [0, 0.495, 0.28], 0.005))
  kit.inside('leather', block([0.17, 0.1, 0.3], [0, 0.54, -0.18], 0.03))
  kit.inside('leather', rod(new Vector3(0, 0.49, 0.32), new Vector3(0, 0.6, 0.3), 0.02))
  kit.inside('leather', block([0.055, 0.06, 0.055], [0, 0.62, 0.297], 0.025))

  const hub = new Vector3(DRIVER, 0.82, 0.4)
  const facing = new Vector3(0, 0.4, -0.92).normalize()
  const up = new Vector3(0, 0.92, 0.4).normalize()
  const across = new Vector3(1, 0, 0)
  kit.inside('leather', ring(0.182, 0.0155, hub, facing, 28))
  const spoke = (x: number, y: number) => hub.clone().addScaledVector(across, x).addScaledVector(up, y).addScaledVector(facing, -0.012)
  for (const [x, y] of [
    [-0.17, 0.02],
    [0.17, 0.02],
    [0.05, -0.17],
    [-0.05, -0.17],
  ] as const)
    kit.inside('plastic', rod(spoke(0, 0), spoke(x, y), 0.014))
  kit.inside('dash', block([0.13, 0.11, 0.05], [hub.x, hub.y, hub.z], 0.025, 0.41))
  kit.inside('plastic', rod(hub, hub.clone().addScaledVector(facing, -0.2), 0.035))

  seat(pair)
  kit.inside('leather', block([1.3, 0.15, 0.5], [0, 0.42, -0.83], 0.06, -0.08))
  pair.inside('leather', block([0.62, 0.56, 0.13], [0.33, 0.74, -1.08], 0.06, -0.28))
  pair.inside('cloth', block([0.36, 0.44, 0.02], [0.35, 0.74, -1.01], 0.01, -0.28))
  pair.inside('leather', block([0.24, 0.12, 0.08], [0.36, 1.03, -1.2], 0.035, -0.2))
  kit.inside('dash', plate([-0.72, 0.72], 0.952, [-1.68, -1.12]))

  pair.inside('dash', block([0.05, 0.75, 0.11], [0.8, 0.58, -0.172], 0.02))
  kit.inside('plastic', block([0.22, 0.06, 0.03], [0, 1.27, 0.37], 0.02))
}
