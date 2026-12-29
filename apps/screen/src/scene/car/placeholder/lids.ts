import { Vector3 } from 'three'
import { badge } from './front'
import { createKit, paired, type Kit } from './kit'
import type { Materials } from './materials'
import { buildLidFace } from './rear'
import { bumperTop, canopy, cut, deck, deckHeight, END, sAtX, sAtZ, shoulder, shoulderEdge, skin, wallTop } from './shape'
import { block, plate, tub } from './solids'
import { band, lerp, lifted, normalAt, sheet, skinned, steps, wall, type P2 } from './surface'

/** Edge of the bonnet against the wings: the deck starts where the shoulder ends. */
export function wingX(z: number) {
  let s = sAtZ(z)
  for (let i = 0; i < 4; i++) s += shoulderEdge(s).z - z
  return shoulderEdge(s).x
}

const GAP = 0.006
const BONNET_BACK = { centre: 1.17, side: 0.95 }
const PILLAR_FOOT = { x: canopy(1, 9, new Vector3()).x, z: canopy(1, 9, new Vector3()).z }
const LID_CORNER = shoulderEdge(cut.bootLid)

export const bonnetBack = (u: number) => lerp(BONNET_BACK.centre, BONNET_BACK.side, u * u)
/** Shut line of the boot on top of the car, from the foot of the rear window to the lamps. */
export const lidSide = (z: number) =>
  lerp(PILLAR_FOOT.x, LID_CORNER.x, Math.min(1, Math.max(0, (z - PILLAR_FOOT.z) / (LID_CORNER.z - PILLAR_FOOT.z))) ** 1.6)

/** Top of a lid, from its hinge line to the lip that turns down; u runs from the centre (0) to the side (1). */
function lidTop(lip: { u: number; z: number }[], hinge: (u: number) => number, side: (z: number) => number, rows: number): P2[][] {
  const across = [
    ...lip
      .slice(1)
      .toReversed()
      .map(({ u, z }) => ({ u: -u, z })),
    ...lip,
  ]
  const grid = steps(0, 1, rows).map(v =>
    across.map(({ u, z }): P2 => {
      const edge = side(lerp(hinge(1), lip.at(-1)!.z, v))
      return [u * edge, -lerp(hinge(Math.abs(u)), z, v)]
    }),
  )
  return grid[0]![0]![1] < grid.at(-1)![0]![1] ? grid : grid.toReversed()
}

/** Points of the lip, from the centre outwards. */
const lipOf = (stations: number[]) => {
  const points = stations.map(shoulderEdge)
  const reach = points.at(-1)!.x
  return points.map(({ x, z }) => ({ u: x / reach, z }))
}

export function buildBonnet(materials: Materials) {
  const kit = createKit(materials)
  const pair = paired(kit)
  const corner = cut.headlampTail - GAP
  const lip = lipOf([...steps(0, sAtX(0.6, 'front'), 8), ...steps(sAtX(0.6, 'front'), corner, 6).slice(1)])
  const top = lidTop(
    lip,
    u => bonnetBack(u) + GAP,
    z => wingX(z) - GAP,
    11,
  )
  kit.paint(sheet(deck, top))
  kit.part('plastic', sheet(lifted(deck, -0.025), top, true))
  pair.paint(
    sheet(
      shoulder,
      [0, 0.33, 0.66, 1].map(b =>
        [...steps(0, sAtX(0.6, 'front'), 8), ...steps(sAtX(0.6, 'front'), corner, 6).slice(1)].map((a): P2 => [a, lerp(0.06, 1, b)]),
      ),
    ),
  )
  pair.part('plastic', wall(deck, top.map(row => row.at(-1)!).toReversed(), 0, 0.025))
  const nose = new Vector3(0, 0, 2.085)
  deck(0, -nose.z, nose)
  const { mesh: mark } = badge(kit, materials, nose, normalAt(deck, 0, -nose.z, new Vector3()), 0.041)
  const pivot = new Vector3(0, 0.95, BONNET_BACK.side + 0.03)
  mark.position.sub(pivot)
  return { group: kit.build(pivot).add(mark) }
}

export function buildBoot(materials: Materials) {
  const kit = createKit(materials)
  const pair = paired(kit)
  const from = cut.bootLid + GAP / 2
  const outward = steps(END, from, 12)
  const top = lidTop(
    lipOf(outward),
    u => canopy(u, 9, new Vector3()).z - 0.012,
    z => lidSide(z) - GAP,
    8,
  )
  kit.paint(sheet(deck, top))
  kit.inside('carpet', sheet(lifted(deck, -0.03), top, true))
  pair.paint(
    sheet(
      shoulder,
      [0, 0.33, 0.66, 1].map(b => outward.toReversed().map((a): P2 => [a, b])),
    ),
  )
  const lamps = buildLidFace(pair, materials)
  pair.inside(
    'carpet',
    sheet(
      lifted(skin, -0.045),
      band([() => from, () => END], () => 0.665, wallTop, 8, 2),
      true,
    ),
  )

  const number = skin(END, 0.815, new Vector3())
  const facing = normalAt(skin, END, 0.815, new Vector3())
  const tilt = Math.asin(facing.y)
  kit.part('plastic', block([0.56, 0.135, 0.012], [0, number.y, number.z + 0.002], 0.005, tilt))
  kit.part('chrome', block([0.6, 0.02, 0.022], [0, 0.896, number.z + 0.004], 0.006, tilt))
  const mark = badge(kit, materials, skin(END, 0.945, new Vector3()), normalAt(skin, END, 0.945, new Vector3()), 0.036)

  const pivot = new Vector3(0, 1.0, -1.66)
  mark.mesh.position.sub(pivot)
  return {
    group: kit.build(pivot).add(mark.mesh),
    badge: mark.anchor,
    lamps,
    plate: { position: number.addScaledVector(facing, 0.007).sub(pivot), tilt },
  }
}

/** Dark ledge between a compartment and the shut line around it. */
const ledge = (inner: (z: number) => number, outer: (z: number) => number, from: number, to: number) =>
  sheet(
    lifted(deck, -0.04),
    steps(from, to, 8).map(z => steps(inner(z), outer(z), 2).map((x): P2 => [x, -z])),
  )

/** What shows under the lids: engine and boot. */
export function buildCompartments(kit: Kit, pair: ReturnType<typeof paired>) {
  const bay = { half: 0.6, back: 1.2, front: 1.95 }
  const rim = (x: number, z: number) => deckHeight(x, z) - 0.04
  for (const face of tub([-bay.half, 0.42, bay.back], [bay.half, bay.front], rim)) kit.part('plastic', face)
  pair.part(
    'plastic',
    ledge(() => bay.half, wingX, 1.99, 1),
  )
  kit.part(
    'plastic',
    sheet(
      lifted(deck, -0.04),
      steps(0, 1, 2).map(v =>
        steps(-0.62, 0.62, 14).map((x): P2 => [x, -lerp(shoulderEdge(sAtX(Math.abs(x), 'front')).z - 0.01, bay.front, v)]),
      ),
    ),
  )
  kit.part('plastic', block([0.46, 0.1, 0.5], [0, 0.77, 1.52], 0.04, 0.12))
  kit.part('satin', block([0.3, 0.02, 0.1], [0, 0.808, 1.68], 0.008, 0.12))
  for (const x of [-0.13, 0, 0.13]) kit.part('gloss', block([0.08, 0.03, 0.26], [x, 0.826, 1.47], 0.012, 0.12))
  kit.part('gloss', block([0.2, 0.16, 0.3], [-0.42, 0.7, 1.42], 0.03))
  kit.part('plastic', block([0.24, 0.12, 0.34], [0.42, 0.74, 1.5], 0.04))
  for (const x of [-0.5, 0.5]) kit.part('steel', block([0.14, 0.05, 0.14], [x, 0.84, 1.27], 0.04))

  const boot = { half: 0.54, back: -2.1, front: -1.3 }
  for (const face of tub(
    [-boot.half, 0.36, boot.back],
    [boot.half, boot.front],
    () => 0.94,
    () => 0.655,
  ))
    kit.inside('cloth', face)
  pair.part(
    'plastic',
    ledge(
      () => boot.half,
      z => lidSide(z) + 0.02,
      -1.45,
      -2.14,
    ),
  )
  // Closes the side of the opening, between the lamp and the boot.
  const heights = steps(bumperTop.rear - 0.01, LID_CORNER.y - 0.01, 6)
  pair.part(
    'plastic',
    skinned(
      heights.map(y => [
        skin(cut.bootLid, Math.min(y, wallTop(cut.bootLid)), new Vector3()),
        new Vector3(boot.half - 0.004, y, boot.back + 0.1),
      ]),
    ),
  )
  kit.part('plastic', plate([-0.52, 0.52], 0.655, [-2.17, boot.back]))
  kit.part('plastic', plate([-0.61, 0.61], 0.645, [-2.16, -1.95]))
}
