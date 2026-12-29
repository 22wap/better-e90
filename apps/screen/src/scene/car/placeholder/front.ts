import { Vector3 } from 'three'
import type { Kit } from './kit'
import type { Materials } from './materials'
import { bumperTop, cut, HEADLAMP_BACK, sAtX, sAtZ, SILL, skin, wallTop, ARCH, axle } from './shape'
import { ring, turned } from './solids'
import { band, fan, lerp, lifted, middle, rounded, sheet, shrunk, skinned, steps, wall, type P2 } from './surface'

type Pair = Pick<Kit, 'paint' | 'part' | 'inside' | 'glass' | 'lamp'>

const FORWARD = new Vector3(0, 0, 1)
const BAND = 0.43
const x = (value: number) => sAtX(value, 'front')

/** Outline of a panel cell, counter-clockwise from its lower left corner. */
export function cell(from: number, to: number, lower: (a: number) => number, upper: (a: number) => number, columns = 10, rows = 4): P2[] {
  return [
    ...steps(from, to, columns).map((a): P2 => [a, lower(a)]),
    ...steps(lower(to), upper(to), rows)
      .slice(1)
      .map((b): P2 => [to, b]),
    ...steps(to, from, columns)
      .slice(1)
      .map((a): P2 => [a, upper(a)]),
    ...steps(upper(from), lower(from), rows)
      .slice(1)
      .map((b): P2 => [from, b]),
  ]
}

/** Where the bumper stops: along the wheel arch, then up to the tail of the headlamp. */
export const bumperEnd = (y: number) => {
  const joint = axle.height + ARCH * Math.sin(0.44)
  const z =
    y < joint
      ? axle.front + Math.sqrt(ARCH ** 2 - (y - axle.height) ** 2)
      : lerp(axle.front + ARCH * Math.cos(0.44), HEADLAMP_BACK, (y - joint) / (bumperTop.front(cut.headlampTail) - joint))
  return sAtZ(z)
}

const inlet = {
  centre: rounded([
    [-0.4, 0.232, 0.03],
    [0.4, 0.232, 0.03],
    [0.345, 0.378, 0.04],
    [-0.345, 0.378, 0.04],
  ]),
  side: rounded([
    [x(0.52), 0.24, 0.03],
    [x(0.755), 0.262, 0.04],
    [x(0.735), 0.385, 0.05],
    [x(0.535), 0.365, 0.03],
  ]),
}
const kidney = rounded([
  [0.022, 0.612, 0.02],
  [0.062, 0.586, 0.03],
  [0.268, 0.592, 0.05],
  [0.31, 0.655, 0.05],
  [0.292, 0.712, 0.035],
  [0.022, 0.712, 0.015],
])

const lamp = (() => {
  const from = x(0.37)
  const to = cut.headlampTail - 0.012
  const top = (a: number) => wallTop(a) - 0.008
  const along = (k: number) => lerp(from, to, k)
  return rounded(
    [
      [along(0.03), 0.602, 0.03],
      [along(0.45), 0.592, 0.1],
      [along(0.8), 0.625, 0.1],
      [to, 0.7, 0.04],
      [to, top(to), 0.02],
      [along(0.75), top(along(0.75)), 0.05],
      [along(0.4), top(along(0.4)), 0.05],
      [from, top(from), 0.015],
    ],
    4,
  )
})()

function hole(pair: Pair, loop: P2[], depth: number, tint: 'void' | 'gloss' | 'plastic') {
  pair.part(tint, wall(skin, loop, 0, depth))
  pair.part('void', sheet(lifted(skin, -depth), fan(middle(loop), null, loop, 1)))
}

/** Raised frame around an opening. */
function frame(pair: Pair, loop: P2[], width: number, height: number) {
  const inner = shrunk(loop, width)
  pair.part('chrome', sheet(lifted(skin, height), fan(middle(loop), inner, loop, 1)))
  pair.part('chrome', wall(skin, inner, -height, 0.03))
  pair.part('chrome', wall(skin, loop.toReversed(), -height, 0))
}

/** Bumper, kidneys, headlamps and fog lamps. `left` pieces are doubled by `pair`; `kit` takes what sits on the centre line. */
export function buildFront(kit: Kit, pair: Pair, materials: Materials) {
  const flat = (height: number) => () => height
  const centre = 0.47
  const side = sAtZ(1.95)

  pair.paint(sheet(skin, band([() => 0, bumperEnd], flat(BAND), bumperTop.front, 20, 4)))
  pair.paint(sheet(skin, fan(middle(inlet.side), inlet.side, cell(centre, side, flat(SILL), flat(BAND), 8, 4), 2)))
  pair.paint(sheet(skin, band([() => side, bumperEnd], flat(SILL), flat(BAND), 6, 6)))
  kit.paint(sheet(skin, fan(middle(inlet.centre), inlet.centre, cell(-centre, centre, flat(SILL), flat(BAND), 12, 4), 2)))

  hole(kit, inlet.centre, 0.07, 'plastic')
  for (const height of [0.27, 0.306, 0.342])
    kit.part('plastic', sheet(lifted(skin, -0.02), band([flat(-0.4), flat(0.4)], flat(height - 0.006), flat(height + 0.006), 14, 1)))
  hole(pair, inlet.side, 0.06, 'plastic')
  const fog = skin(x(0.625), 0.316, new Vector3()).add(new Vector3(0, 0, -0.05))
  pair.part(
    'chrome',
    turned(
      [
        [0.05, 0.012],
        [0.044, 0.016],
        [0.036, -0.02],
      ],
      fog,
      FORWARD,
    ),
  )
  pair.lamp(
    materials.lamps.fogFront,
    turned(
      [
        [0.04, -0.002],
        [0.03, 0.006],
        [0.015, 0.01],
        [0.0001, 0.011],
      ],
      fog,
      FORWARD,
      20,
    ),
  )

  const kidneyCell = x(0.338)
  pair.paint(sheet(skin, fan(middle(kidney), kidney, cell(0, kidneyCell, bumperTop.front, wallTop), 2)))
  hole(pair, kidney, 0.06, 'gloss')
  frame(pair, kidney, 0.013, 0.007)
  for (const a of steps(0.05, 0.285, 8))
    pair.part('alloyDark', sheet(lifted(skin, -0.012), band([flat(a - 0.005), flat(a + 0.005)], flat(0.588), flat(0.71), 1, 3)))

  pair.paint(sheet(skin, fan(middle(lamp), lamp, cell(kidneyCell, cut.headlampTail, bumperTop.front, wallTop, 12), 3)))
  hole(pair, lamp, 0.1, 'gloss')
  pair.glass(0.12, sheet(lifted(skin, -0.002), fan(middle(lamp), null, lamp, 3)))

  const eyes = [
    { at: 0.462, height: 0.654, radius: 0.047, lamp: materials.lamps.highBeam },
    { at: 0.6, height: 0.664, radius: 0.053, lamp: materials.lamps.lowBeam },
  ]
  const headlamp = new Vector3()
  for (const eye of eyes) {
    const position = skin(x(eye.at), eye.height, headlamp).clone()
    position.z -= 0.045
    const r = eye.radius
    pair.part(
      'chrome',
      turned(
        [
          [r * 0.93, 0],
          [r * 0.8, -0.012],
          [r * 0.7, -0.004],
          [r * 0.64, -0.016],
        ],
        position,
        FORWARD,
        24,
      ),
    )
    pair.lamp(
      eye.lamp,
      turned(
        [
          [r * 0.65, -0.016],
          [r * 0.56, 0.002],
          [r * 0.36, 0.013],
          [0.0001, 0.018],
        ],
        position,
        FORWARD,
        18,
      ),
    )
    pair.lamp(materials.ring, ring(r, 0.0042, position, FORWARD, 26))
    pair.part(
      'satin',
      turned(
        [
          [r * 1.12, -0.05],
          [r * 1.12, -0.004],
          [r * 1.05, -0.002],
        ],
        position,
        FORWARD,
        24,
      ),
    )
  }

  const blinkerFrom = cut.headlampTail - 0.155
  const blinkerTo = cut.headlampTail - 0.035
  return {
    headlamp,
    fogAt: fog,
    blinker: sheet(
      lifted(skin, -0.028),
      band(
        [flat(blinkerFrom), flat(blinkerTo)],
        a => lerp(0.645, 0.7, (a - blinkerFrom) / 0.12),
        a => wallTop(a) - 0.024,
        6,
        2,
      ),
    ),
    blinkerAt: skin(blinkerFrom + 0.04, 0.7, new Vector3()),
  }
}

/** Roundel: black ring, blue and white quarters. */
export function badge(kit: Kit, at: Vector3, facing: Vector3, radius: number) {
  kit.part(
    'chrome',
    turned(
      [
        [radius, 0],
        [radius, 0.003],
        [radius * 0.93, 0.004],
      ],
      at,
      facing,
      24,
    ),
  )
  kit.part(
    'gloss',
    turned(
      [
        [radius * 0.94, 0.0035],
        [radius * 0.62, 0.0045],
      ],
      at,
      facing,
      24,
    ),
  )
  kit.part(
    'white',
    turned(
      [
        [radius * 0.62, 0.0045],
        [0.0001, 0.005],
      ],
      at,
      facing,
      24,
    ),
  )
  const up = new Vector3(0, 1, 0).addScaledVector(facing, -facing.y).normalize()
  const across = new Vector3().crossVectors(up, facing)
  const point = (angle: number, r: number) =>
    at
      .clone()
      .addScaledVector(facing, 0.0062)
      .addScaledVector(across, Math.cos(angle) * r)
      .addScaledVector(up, Math.sin(angle) * r)
  for (const start of [0, Math.PI]) {
    const arc = steps(start, start + Math.PI / 2, 6)
    const outer = arc.map(angle => point(angle, radius * 0.6))
    const inner = arc.map(angle => point(angle, 0.0002))
    kit.part('blue', skinned([outer, inner]))
  }
}
