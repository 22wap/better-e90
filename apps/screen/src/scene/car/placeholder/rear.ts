import { Vector3 } from 'three'
import { cell } from './front'
import type { Kit } from './kit'
import type { Materials } from './materials'
import { ARCH, axle, bumperTop, cut, END, LAMP_FRONT, sAtX, sAtZ, SILL, skin, wallTop } from './shape'
import { block, turned } from './solids'
import { band, fan, lerp, lifted, middle, rounded, sheet, smoothstep, steps, wall, type P2 } from './surface'

type Pair = Pick<Kit, 'paint' | 'part' | 'inside' | 'glass' | 'lamp'>

const JOINT = 0.47
const DIFFUSER = 0.29
const flat = (height: number) => () => height
/** The bumper rises towards the middle of the car. */
const underside = (a: number) => lerp(SILL, 0.235, smoothstep(cut.tailLamp, cut.bootLid, a))
const lampTop = (a: number) => Math.min(0.94, wallTop(a) - 0.014)

export const bumperEnd = (y: number) => {
  const arch = axle.rear - Math.sqrt(ARCH ** 2 - (Math.min(y, JOINT) - axle.height) ** 2)
  return sAtZ(y < JOINT ? arch : lerp(arch, LAMP_FRONT, (y - JOINT) / (bumperTop.rear - JOINT)))
}

/** A line of constant width drawn on a sheet, along an open path. */
function stroke(path: P2[], width: number): P2[][] {
  const sides = path.map((point, i) => {
    const before = path[Math.max(0, i - 1)]!
    const after = path[Math.min(path.length - 1, i + 1)]!
    const length = Math.hypot(after[0] - before[0], after[1] - before[1])
    return { point, a: (-(after[1] - before[1]) / length) * (width / 2), b: ((after[0] - before[0]) / length) * (width / 2) }
  })
  return [-1, 1].map(sign => sides.map(({ point, a, b }) => [point[0] + sign * a, point[1] + sign * b] as const))
}

/** The part of a rounded outline between two of its corners: a bend. */
const bend = (from: P2, corner: P2, to: P2, radius: number): P2[] => {
  const loop = rounded(
    [
      [...from, 0],
      [...corner, radius],
      [...to, 0],
    ],
    6,
  )
  return [from, ...loop.slice(7, 14), to]
}

const outer = {
  from: cut.tailLamp + 0.014,
  to: cut.bootLid - 0.004,
  low: 0.735,
}
const inner = { from: cut.bootLid + 0.004, to: sAtX(0.315, 'rear') }

const outerLamp = rounded([
  [outer.from + 0.07, 0.765, 0.05],
  [outer.from + 0.19, outer.low, 0.06],
  [outer.to, outer.low, 0.004],
  [outer.to, lampTop(outer.to), 0.004],
  [outer.from + 0.12, lampTop(outer.from + 0.12), 0.05],
  [outer.from, 0.915, 0.02],
])
const innerLamp = rounded([
  [inner.from, outer.low, 0.004],
  [inner.to - 0.02, 0.752, 0.03],
  [inner.to, 0.875, 0.05],
  [inner.to - 0.09, lampTop(inner.to), 0.06],
  [inner.from, lampTop(inner.from), 0.004],
])

function lens(pair: Pair, loop: P2[]) {
  pair.part('gloss', wall(skin, loop, 0, 0.02))
  pair.part('redLens', sheet(skin, fan(middle(loop), null, loop, 3)))
}

/** Bumper, quarter corner and the lamps that stay on the body. */
export function buildRear(kit: Kit, pair: Pair, materials: Materials) {
  pair.paint(sheet(skin, band([bumperEnd, () => END], flat(DIFFUSER), flat(bumperTop.rear), 20, 6)))
  pair.part('plastic', sheet(skin, band([bumperEnd, () => END], underside, flat(DIFFUSER), 18, 2)))
  pair.part('redLens', sheet(lifted(skin, 0.002), band([flat(sAtX(0.74, 'rear')), flat(sAtX(0.5, 'rear'))], flat(0.4), flat(0.425), 8, 1)))

  pair.paint(sheet(skin, fan(middle(outerLamp), outerLamp, cell(cut.tailLamp, cut.bootLid, flat(bumperTop.rear), wallTop, 12), 3)))
  lens(pair, outerLamp)

  // Lip behind the shut line of the boot, or daylight would show through it.
  const lip = band([flat(cut.bootLid - 0.03), flat(END)], flat(bumperTop.rear - 0.06), flat(bumperTop.rear + 0.008), 14, 1)
  pair.part('rubber', sheet(lifted(skin, -0.012), lip))

  const glowing = lifted(skin, 0.003)
  const first = outer.from + 0.1
  const line = (path: P2[], width: number) => sheet(glowing, stroke(path, width))
  const run = (from: number, to: number, height: number) => steps(from, to, 8).map((a): P2 => [a, height])
  pair.lamp(
    materials.lamps.parking,
    line(
      [...bend([first, 0.905], [first + 0.045, 0.757], [first + 0.13, 0.757], 0.05), ...run(first + 0.15, outer.to - 0.004, 0.757)],
      0.017,
    ),
  )
  pair.lamp(
    materials.lamps.parking,
    line(
      [...bend([first + 0.045, 0.9], [first + 0.085, 0.79], [first + 0.15, 0.79], 0.035), ...run(first + 0.17, outer.to - 0.004, 0.79)],
      0.013,
    ),
  )
  pair.lamp(materials.lamps.brake, sheet(glowing, band([flat(first + 0.105), flat(outer.to - 0.008)], flat(0.812), flat(0.856), 8, 2)))
  kit.lamp(materials.lamps.brake, block([0.3, 0.012, 0.01], [0, 1.305, -1.06], 0.003))

  const pipe = new Vector3(0, 0, -1)
  for (const at of [0.5, 0.57]) {
    kit.part(
      'chrome',
      turned(
        [
          [0.031, -0.12],
          [0.031, 0],
          [0.027, 0.002],
          [0.026, -0.03],
        ],
        new Vector3(at, 0.258, -2.175),
        pipe,
        16,
      ),
    )
    kit.part(
      'void',
      turned(
        [
          [0.027, -0.03],
          [0.0001, -0.03],
        ],
        new Vector3(at, 0.258, -2.175),
        pipe,
        16,
      ),
    )
  }

  return {
    blinker: sheet(
      glowing,
      band([flat(first + 0.1), flat(outer.to - 0.008)], flat(0.876), a => lampTop(a) - 0.012, 8, 2),
    ),
    blinkerAt: skin(first + 0.15, 0.9, new Vector3()),
    lampAt: skin(first + 0.2, 0.8, new Vector3()),
  }
}

/** The back of the boot lid: a = s from the shut line to the centre. */
export function buildLidFace(pair: Pair, materials: Materials) {
  const from = cut.bootLid + 0.0005
  const bottom = flat(bumperTop.rear + 0.007)
  const split = inner.to + 0.02
  pair.paint(sheet(skin, fan(middle(innerLamp), innerLamp, cell(from, split, bottom, wallTop), 3)))
  pair.paint(sheet(skin, band([flat(split), flat(END)], bottom, wallTop, 8, 8)))
  lens(pair, innerLamp)

  const glowing = lifted(skin, 0.003)
  const line = (height: number, width: number) =>
    sheet(glowing, band([flat(inner.from + 0.002), flat(inner.to - 0.055)], flat(height - width / 2), flat(height + width / 2), 8, 1))
  pair.lamp(materials.lamps.parking, line(0.757, 0.017))
  pair.lamp(materials.lamps.parking, line(0.79, 0.013))
  pair.lamp(
    materials.lamps.reverse,
    sheet(glowing, band([flat(inner.from + 0.006), flat(inner.to - 0.05)], flat(0.812), flat(0.856), 8, 2)),
  )
  pair.lamp(
    materials.lamps.fogRear,
    sheet(
      glowing,
      band([flat(inner.from + 0.006), flat(inner.to - 0.09)], flat(0.876), a => lampTop(a) - 0.012, 8, 2),
    ),
  )
  return { reverseAt: skin(inner.from + 0.12, 0.834, new Vector3()), fogAt: skin(inner.from + 0.1, 0.9, new Vector3()) }
}
