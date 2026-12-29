import { Group, Mesh, Vector3 } from 'three'
import { createWheelBlur } from '../wheel-blur'
import { createKit } from './kit'
import type { Materials } from './materials'
import { axle } from './shape'
import { turned } from './solids'
import { mirrored, skinned, steps, type P2 } from './surface'

const OUTWARDS = new Vector3(1, 0, 0)
const RIM = 0.232
const SPOKES = 5

/** One arm of a double spoke, from the hub to the rim: rounded edges and a slight dish. */
function spoke(centre: number, side: number) {
  const section: P2[] = [
    [-1, -0.03],
    [-1, -0.006],
    [-0.72, 0],
    [0.72, 0],
    [1, -0.006],
    [1, -0.03],
  ]
  const lines = section.map(([across, depth]) =>
    steps(0, 1, 4).map(k => {
      const radius = 0.04 + k * (RIM - 0.045)
      const half = 0.021 - 0.007 * k + 0.012 * k ** 5
      const angle = centre + side * (0.2 + 0.05 * k * k) * (1 - 0.35 * (1 - k))
      const x = 0.066 + 0.016 * Math.sin(k * Math.PI * 0.62) + depth
      const y = Math.cos(angle) * radius + Math.sin(angle) * across * half
      const z = Math.sin(angle) * radius - Math.cos(angle) * across * half
      return new Vector3(x, y, z)
    }),
  )
  return skinned(lines, true)
}

/** The wheel of the left side, centred on its hub, outside towards +x. */
function buildLeft(materials: Materials) {
  const kit = createKit(materials)
  const origin = new Vector3()
  const r = axle.height
  kit.part(
    'rubber',
    turned(
      [
        [RIM, -0.092],
        [0.28, -0.104],
        [r - 0.004, -0.088],
        [r, -0.07],
        [r, 0.07],
        [r - 0.004, 0.088],
        [0.296, 0.1],
        [0.265, 0.104],
        [RIM + 0.004, 0.094],
      ],
      origin,
      OUTWARDS,
      34,
    ),
  )
  kit.part(
    'alloy',
    turned(
      [
        [RIM + 0.006, 0.09],
        [RIM + 0.006, 0.097],
        [RIM, 0.098],
        [RIM - 0.007, 0.092],
        [RIM - 0.011, 0.07],
      ],
      origin,
      OUTWARDS,
      36,
    ),
  )
  kit.part(
    'alloyDark',
    turned(
      [
        [RIM - 0.011, 0.07],
        [RIM - 0.02, -0.02],
        [RIM - 0.03, -0.03],
        [0.0001, -0.032],
      ],
      origin,
      OUTWARDS,
      24,
    ),
  )
  kit.part(
    'steel',
    turned(
      [
        [0.15, -0.008],
        [0.149, 0.006],
        [0.07, 0.006],
        [0.066, 0.02],
      ],
      origin,
      OUTWARDS,
      24,
    ),
  )
  for (let i = 0; i < SPOKES; i++) for (const side of [-1, 1]) kit.part('alloy', spoke((i / SPOKES) * Math.PI * 2, side))
  kit.part(
    'alloy',
    turned(
      [
        [0.062, 0.03],
        [0.06, 0.06],
        [0.052, 0.074],
        [0.034, 0.075],
      ],
      origin,
      OUTWARDS,
      20,
    ),
  )
  kit.part(
    'gloss',
    turned(
      [
        [0.034, 0.075],
        [0.031, 0.079],
        [0.0001, 0.08],
      ],
      origin,
      OUTWARDS,
      20,
    ),
  )
  for (const angle of steps(0, Math.PI * 2, SPOKES).slice(1))
    kit.part(
      'steel',
      turned(
        [
          [0.008, 0.074],
          [0.0001, 0.078],
        ],
        new Vector3(0, Math.cos(angle + 0.63) * 0.045, Math.sin(angle + 0.63) * 0.045),
        OUTWARDS,
        6,
      ),
    )
  return kit
}

export function buildWheels(materials: Materials) {
  const left = buildLeft(materials)
  const blur = createWheelBlur(RIM - 0.004, 0.09)
  const blurs = { left: blur, right: mirrored(blur) }
  return (isRight: boolean, z: number) => {
    const steering = new Group()
    steering.position.set(((isRight ? -1 : 1) * axle.track) / 2, axle.height, z)
    const spin = left.build(new Vector3(), isRight)
    steering.add(spin, new Mesh(isRight ? blurs.right : blurs.left, materials.wheelBlur))
    return { steering, spin }
  }
}
