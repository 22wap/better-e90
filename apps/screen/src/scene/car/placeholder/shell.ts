import { Vector3 } from 'three'
import { flank, kinkAt, REAR_FRAME_BACK } from './doors'
import type { Kit, paired } from './kit'
import { bonnetBack, lidSide, wingX } from './lids'
import {
  ARCH,
  axle,
  beltAt,
  bumperTop,
  cabin,
  cabinHalf,
  canopy,
  crease,
  cut,
  deck,
  deckHeight,
  doorEdge,
  edgeS,
  frameZ,
  PILLAR,
  railAt,
  sAtZ,
  shoulder,
  shoulderEdge,
  SILL,
  skin,
  wallTop,
  type Edge,
} from './shape'
import { block, wheelHouse } from './solids'
import { band, fan, lerp, lifted, sheet, skinned, steps, wall, type P2 } from './surface'

type Pair = ReturnType<typeof paired>

const SILL_TOP = SILL + 0.094
const GLASS_EDGE = 0.905
const FRAME_EDGE = 0.95
/** Where the painted rear pillar starts, against the door. */
const PILLAR_FRONT = -1.128
/** Stations of the canopy. The pillars go through the same ones, so that their edges meet without a gap. */
const stations = { windscreen: steps(0.1, 2.95, 9), roof: steps(2.95, 7.08, 12), rear: steps(7.08, 8.95, 7) }
const pillarStations = [0, ...stations.windscreen, ...stations.roof.slice(1), ...stations.rear.slice(1), 9]

const archLine = (z: number, from: number, to: number) =>
  steps(from, to, 26).map((angle): P2 => [sAtZ(z - Math.cos(angle) * ARCH), axle.height + Math.sin(angle) * ARCH])

/** A door's shut line from the bottom of the car to the crease, as points of the outline. */
const shutLine = (edge: Edge) => {
  const s = edgeS(edge)
  return steps(SILL, crease(s(0.78)), 7).map((y): P2 => [s(y), y])
}

/** A wing or a quarter: arch below, crease above, then the flank up to the shoulder. */
function buildWing(pair: Pair, z: number, outer: P2[], upper: [Edge, Edge], shoulderTo: number) {
  const arch = archLine(z, -0.45, Math.PI + 0.45)
  pair.paint(sheet(skin, fan([sAtZ(z), axle.height], arch, outer, 4)))
  pair.paint(sheet(skin, band(upper, crease, wallTop, 11, 4)))
  const [from, to] = [Math.min(upper[0](0.9), shoulderTo), Math.max(upper[1](0.9), shoulderTo)]
  pair.paint(
    sheet(
      shoulder,
      [0, 0.33, 0.66, 1].map(b => steps(from, to, 20).map((a): P2 => [a, b])),
    ),
  )
  pair.part('plastic', wall(skin, archLine(z, -0.4, Math.PI + 0.4).toReversed(), 0, 0.05))
  for (const piece of wheelHouse(z, axle.height, ARCH + 0.012, 0.57, 0.875)) pair.part('void', piece)
}

function buildFlanks(pair: Pair) {
  const front = shutLine(doorEdge.front)
  const headlamp = cut.headlampTail
  const bottom = Math.sqrt(ARCH ** 2 - (SILL - axle.height) ** 2)
  buildWing(
    pair,
    axle.front,
    [
      [sAtZ(axle.front - bottom), SILL],
      ...front,
      ...steps(front.at(-1)![0], headlamp, 9)
        .slice(1)
        .map((a): P2 => [a, crease(a)]),
      [headlamp, bumperTop.front(headlamp)],
      [sAtZ(axle.front + ARCH * Math.cos(0.44)), axle.height + ARCH * Math.sin(0.44)],
    ],
    [() => headlamp, edgeS(doorEdge.front)],
    headlamp,
  )
  const rear = shutLine(doorEdge.rear).toReversed()
  const joint = 0.47
  buildWing(
    pair,
    axle.rear,
    [
      [sAtZ(axle.rear - Math.sqrt(ARCH ** 2 - (joint - axle.height) ** 2)), joint],
      [cut.tailLamp, bumperTop.rear],
      ...steps(cut.tailLamp, rear[0]![0], 9).map((a): P2 => [a, crease(a)]),
      ...rear.slice(1),
      [sAtZ(axle.rear + bottom), SILL],
    ],
    [edgeS(doorEdge.rear), () => cut.tailLamp],
    cut.bootLid,
  )

  const sill = band(
    [edgeS(doorEdge.front), edgeS(doorEdge.rear)],
    () => SILL,
    () => SILL_TOP,
    14,
    2,
  )
  pair.paint(sheet(skin, sill))
  // Lip behind the bottom of the doors, or daylight would show under them.
  pair.part(
    'rubber',
    sheet(
      lifted(skin, -0.055),
      band(
        [edgeS(doorEdge.front), edgeS(doorEdge.rear)],
        () => SILL_TOP - 0.01,
        () => SILL_TOP + 0.03,
        14,
        1,
      ),
    ),
  )
  // Jambs and sill, seen once a door is open; their outer part stays black so that the shut lines do.
  const jamb = (edge: Edge) => steps(SILL_TOP, 0.9, 10).map((y): P2 => [edgeS(edge)(y), y])
  for (const line of [jamb(doorEdge.front).toReversed(), jamb(doorEdge.rear), sill.at(-1)!]) {
    pair.part('void', wall(skin, line, 0, 0.03))
    pair.paint(wall(skin, line, 0.03, 0.14))
  }
}

function buildCanopy(kit: Kit, pair: Pair) {
  const across = (edge: number, count: number) => steps(-edge, edge, count)
  const grid = (rows: number[], edge: number, columns: number) => rows.map(b => across(edge, columns).map((a): P2 => [a, b]))
  const frit = (rows: number[]) =>
    pair.part(
      'gloss',
      sheet(
        canopy,
        rows.map(b => [GLASS_EDGE, FRAME_EDGE].map((a): P2 => [a, b])),
      ),
    )

  kit.glass(0.6, sheet(canopy, grid(stations.windscreen, GLASS_EDGE, 14)))
  frit(stations.windscreen)
  const roof = grid(stations.roof, FRAME_EDGE, 16)
  kit.paint(sheet(canopy, roof))
  kit.inside('lining', sheet(lifted(canopy, -0.03), roof, true))
  kit.glass(0.68, sheet(canopy, grid(stations.rear, GLASS_EDGE, 14)))
  frit(stations.rear)

  const point = new Vector3()
  const pillar = (curves: number, along: number[]) =>
    steps(0, 1, curves).map(t =>
      along.map(b => {
        const top = canopy(FRAME_EDGE, b, new Vector3())
        const corner = canopy(1, b, point)
        const z = frameZ(b)
        const low = cabin(-z, corner.y - PILLAR, new Vector3())
        return low
          .multiplyScalar((1 - t) ** 2)
          .addScaledVector(corner, 2 * t * (1 - t))
          .addScaledVector(top, t * t)
      }),
    )
  pair.paint(skinned(pillar(4, pillarStations)))
  pair.inside(
    'lining',
    skinned(
      pillar(2, steps(0, 9, 15)).map(line => line.map(p => p.clone().add(new Vector3(-0.03, -0.022, 0)))),
      true,
    ),
  )

  pair.paint(
    sheet(
      cabin,
      flank(
        PILLAR_FRONT,
        REAR_FRAME_BACK - 0.003,
        z => beltAt(z) - 0.01,
        z => kinkAt(z) - 0.039,
        4,
        2,
      ),
    ),
  )
  pair.paint(
    sheet(
      cabin,
      flank(
        REAR_FRAME_BACK - 0.003,
        -1.6,
        z => beltAt(z) - 0.01,
        z => Math.max(beltAt(z) - 0.008, railAt(z)),
        14,
        4,
      ),
    ),
  )
  pair.inside(
    'lining',
    sheet(
      lifted(cabin, -0.03),
      flank(
        REAR_FRAME_BACK - 0.003,
        -1.6,
        z => beltAt(z) - 0.01,
        z => Math.max(beltAt(z) - 0.008, railAt(z)),
        8,
        3,
      ),
      true,
    ),
  )

  // From the shoulder to the foot of the rear pillar, then along the boot lid.
  const edges = [...steps(edgeS(doorEdge.rear)(0.96), cut.tailLamp, 16), ...steps(cut.tailLamp, cut.bootLid, 14).slice(1)].map(shoulderEdge)
  const rows = edges.map(edge => {
    const x = edge.z > -1.6 ? cabinHalf(edge.z, 0.97) - 0.004 : lidSide(edge.z)
    return steps(0, 1, 3).map((k): P2 => [lerp(x, edge.x, k), -edge.z])
  })
  pair.paint(sheet(deck, rows))

  pair.part(
    'void',
    sheet(
      lifted(cabin, -0.034),
      flank(-0.12, -0.23, z => beltAt(z) - 0.03, railAt, 1, 6),
    ),
  )

  const cowl = across(1, 16)
  const behind = cowl.map(u => {
    const edge = canopy(u, 0.15, new Vector3())
    return edge.setY(edge.y - 0.004)
  })
  const ahead = cowl.map(u => {
    const z = bonnetBack(u) + 0.01
    const x = u * wingX(bonnetBack(1))
    return new Vector3(x, deckHeight(x, z) - 0.02, z)
  })
  kit.part('plastic', skinned([ahead, behind]))
  const fin = block([0.032, 0.05, 0.13], [0, 0, 0], 0.012)
  const position = fin.getAttribute('position')
  for (let i = 0; i < position.count; i++)
    if (position.getY(i) > 0) position.setXYZ(i, position.getX(i) * 0.4, position.getY(i), position.getZ(i) * 0.45 - 0.035)
  fin.computeVertexNormals()
  kit.paint(fin.translate(0, 1.42, -0.86))
}

export function buildShell(kit: Kit, pair: Pair) {
  buildFlanks(pair)
  buildCanopy(kit, pair)
  // Closes the view under the car, between the wheels.
  kit.part('void', block([1.1, 0.02, 4.0], [0, 0.19, -0.05], 0.005))
}
