import { Vector3, type BufferGeometry, type Group } from 'three'
import { createKit, type Kit } from './kit'
import type { Materials } from './materials'
import {
  beltAt,
  cabin,
  cabinHalf,
  crease,
  doorEdge,
  edgeS,
  glass,
  glassAxis,
  railAt,
  sAtZ,
  shoulder,
  shoulderEdge,
  SILL,
  skin,
  wallTop,
  type Edge,
} from './shape'
import { block, rod, turned } from './solids'
import { band, lerp, lifted, merged, sheet, skinned, wall, type P2, type Surface } from './surface'

const GAP = 0.003
const BOTTOM = SILL + 0.1
const DEPTH = 0.065
const FRAME = 0.032
const PILLAR_WIDTH = 0.07
const DIVIDER = -0.94
/** The Hofmeister kink: the rear window's edge comes back forwards near the belt. */
const KINK = { foot: -1.09, back: -1.17 }

const glassTop = (z: number) => railAt(z) - FRAME - GAP
export const kinkAt = (z: number) => beltAt(KINK.foot) + 0.008 + ((KINK.foot - z) / (KINK.foot - KINK.back)) * 0.1
export const REAR_FRAME_BACK = KINK.back - 0.028

/** Part of the cabin's flank between two z, front one first. */
export const flank = (
  from: number,
  to: number,
  lower: (z: number) => number,
  upper: (z: number) => number,
  columns: number,
  rows: number,
) =>
  band(
    [() => -from, () => -to],
    a => lower(-a),
    a => upper(-a),
    columns,
    rows,
  )

const contour = (grid: P2[][]): P2[] => [
  ...grid[0]!,
  ...grid.map(row => row.at(-1)!),
  ...grid.at(-1)!.toReversed(),
  ...grid.map(row => row[0]!).toReversed(),
]

/** A piece of a sheet with a thickness: front, back and edges. */
function slab(surface: Surface, grid: P2[][], depth: number): BufferGeometry {
  return merged([sheet(surface, grid), sheet(lifted(surface, -depth), grid, true), wall(surface, contour(grid).toReversed(), 0, depth)])
}

type Shape = {
  front: Edge
  back: Edge
  /** Hinge, on the left side of the car. */
  pivot: Vector3
  /** z of the frame above the belt. */
  frame: { from: number; to: number }
  /** z of the glass that slides. */
  glass: { from: number; to: number }
}

const shapes = {
  front: {
    front: doorEdge.front,
    back: doorEdge.middle,
    pivot: new Vector3(0.865, 0.6, 0.875),
    frame: { from: 0.812, to: -0.17 },
    glass: { from: 0.66, to: -0.17 + PILLAR_WIDTH },
  },
  rear: {
    front: doorEdge.middle,
    back: doorEdge.rear,
    pivot: new Vector3(0.865, 0.6, -0.185),
    frame: { from: -0.176, to: REAR_FRAME_BACK },
    glass: { from: -0.176 - PILLAR_WIDTH, to: DIVIDER + 0.012 },
  },
} satisfies Record<string, Shape>

function buildPanel(kit: Kit, shape: Shape) {
  const edges: [Edge, Edge] = [edgeS(shape.front, GAP), edgeS(shape.back, -GAP)]
  const lower = band(edges, () => BOTTOM, crease, 12, 5)
  const upper = band(edges, crease, wallTop, 12, 4)
  const crown = [0, 0.33, 0.66, 1].map(b => upper.at(-1)!.map(([a]): P2 => [a, b]))
  kit.paint(sheet(skin, lower))
  kit.paint(sheet(skin, upper))
  kit.paint(sheet(shoulder, crown))
  const rows = [...lower, ...upper.slice(1)]
  for (const side of [lower[0]!.toReversed(), rows.map(row => row.at(-1)!).toReversed(), rows.map(row => row[0]!)]) {
    kit.part('rubber', wall(skin, side, 0, 0.02))
    kit.paint(wall(skin, side, 0.02, DEPTH))
  }

  const card = lifted(skin, -DEPTH)
  kit.inside('cloth', sheet(card, lower, true))
  kit.inside('dash', sheet(card, upper, true))
  const stations = upper.at(-1)!.map(([a]) => shoulderEdge(a))
  const sill = stations.map(edge => new Vector3(cabinHalf(edge.z, glass.belt) - 0.012, edge.y + 0.004, edge.z))
  kit.part('gloss', skinned([stations.map(edge => new Vector3(edge.x, edge.y, edge.z)), sill]))
  const cardTop = upper.at(-1)!.map(([a, b]) => card(a, b, new Vector3()))
  kit.inside('dash', skinned([sill, cardTop]))

  const z = (k: number) => lerp(shape.front(0.6), shape.back(0.6), k)
  const inner = (at: number, y: number, off: number) => card(sAtZ(at), y, new Vector3()).add(new Vector3(-off, 0, 0))
  const rest = inner(z(0.5), 0.66, 0.025)
  kit.inside('leather', block([0.07, 0.06, 0.52], [rest.x, rest.y, rest.z], 0.02))
  const pull = inner(z(0.24), 0.77, 0.008)
  kit.part('satin', block([0.014, 0.022, 0.11], [pull.x, pull.y, pull.z], 0.006))
  const speaker = inner(z(0.2), 0.4, 0.014)
  kit.inside(
    'plastic',
    turned(
      [
        [0.085, 0],
        [0.08, 0.008],
        [0.0001, 0.004],
      ],
      speaker,
      new Vector3(-1, 0, 0),
      20,
    ),
  )

  const grip = z(0.86)
  const handle = skin(sAtZ(grip), 0.805, new Vector3())
  kit.part('gloss', block([0.004, 0.046, 0.15], [handle.x - 0.0005, handle.y, handle.z + 0.012], 0.002, 0, 0))
  kit.paint(block([0.02, 0.026, 0.21], [handle.x + 0.012, handle.y + 0.004, handle.z], 0.008))
}

function buildFrame(kit: Kit, shape: Shape, isRear: boolean) {
  const { from, to } = shape.frame
  const top = (z: number) => railAt(z) - GAP
  const add = (grid: P2[][]) => kit.part('gloss', slab(cabin, grid, 0.03))
  const base = (z: number) => Math.min(beltAt(z), top(z) - 0.002)
  add(flank(from, to, z => Math.max(base(z), glassTop(z)), top, 12, 1))
  if (isRear) {
    add(flank(from, from - PILLAR_WIDTH, base, glassTop, 1, 6))
    add(flank(DIVIDER + 0.012, DIVIDER - 0.012, base, glassTop, 1, 4))
    add(flank(KINK.back, to, kinkAt, glassTop, 1, 2))
    add(flank(KINK.foot + 0.03, to, z => Math.max(beltAt(z), kinkAt(z) - 0.036), kinkAt, 4, 1))
    kit.glass(
      0.62,
      sheet(
        lifted(cabin, -0.008),
        flank(DIVIDER - 0.01, KINK.back, z => Math.max(beltAt(z), kinkAt(z)), glassTop, 6, 4),
      ),
    )
  } else {
    add(flank(to + PILLAR_WIDTH, to, base, glassTop, 1, 6))
    add(flank(from, shape.glass.from, base, glassTop, 4, 2))
  }
  const line = lifted(cabin, 0.003)
  const end = isRear ? KINK.foot + 0.01 : to
  kit.part(
    'satin',
    sheet(
      line,
      flank(
        from,
        end,
        z => beltAt(z) + 0.003,
        z => beltAt(z) + 0.016,
        16,
        1,
      ),
    ),
  )
}

function buildGlass(materials: Materials, shape: Shape) {
  const kit = createKit(materials)
  const { from, to } = shape.glass
  kit.glass(
    0.62,
    sheet(
      lifted(cabin, -0.01),
      flank(
        from + 0.01,
        to - 0.01,
        z => beltAt(z) - 0.02,
        z => glassTop(z) + 0.008,
        8,
        6,
      ),
    ),
  )
  return kit
}

export const mirrorPivot = new Vector3(0.875, 0.965, 0.7)

function buildMirror(materials: Materials) {
  const kit = createKit(materials)
  const { x, y, z } = mirrorPivot
  const shell = block([0.215, 0.135, 0.12], [0, 0, 0], 0.058)
  const position = shell.getAttribute('position')
  const normal = shell.getAttribute('normal')
  // Flat at the back where the mirror sits, narrower towards the tip.
  for (let i = 0; i < position.count; i++) {
    const outwards = position.getX(i) / 0.215 + 0.5
    const forward = position.getZ(i) / 0.12 + 0.5
    position.setY(i, position.getY(i) * lerp(1.04, 0.8, outwards) * lerp(1, 0.86, forward))
    position.setZ(i, position.getZ(i) - outwards * outwards * 0.045 * forward)
  }
  normal.needsUpdate = true
  kit.paint(shell.translate(x + 0.115, y + 0.052, z + 0.01))
  kit.part('chrome', block([0.158, 0.09, 0.006], [x + 0.108, y + 0.052, z - 0.0515], 0.003))
  kit.part('gloss', block([0.17, 0.1, 0.006], [x + 0.108, y + 0.052, z - 0.0495], 0.002))
  kit.part('gloss', block([0.13, 0.03, 0.07], [x + 0.03, y - 0.02, z + 0.01], 0.014))
  return kit
}

export type Door = { door: Group; window: Group; mirror: Group | null }

/** Both doors of a row, left then right. */
export function buildDoors(materials: Materials, row: 'front' | 'rear'): Door[] {
  const shape: Shape = shapes[row]
  const panel = createKit(materials)
  buildPanel(panel, shape)
  buildFrame(panel, shape, row === 'rear')
  if (row === 'front') panel.part('gloss', rod(new Vector3(0.79, 0.945, 0.7), new Vector3(0.9, 0.95, 0.7), 0.022))
  const pane = buildGlass(materials, shape)
  const glassPivot = new Vector3(glassAxis.x, glassAxis.y, 0)
  const mirror = row === 'front' ? buildMirror(materials) : null

  return [false, true].map(isRight => {
    const door = panel.build(shape.pivot, isRight)
    const attach = (kit: Kit, pivot: Vector3) => {
      const group = kit.build(pivot, isRight)
      group.position.sub(door.position)
      door.add(group)
      return group
    }
    return { door, window: attach(pane, glassPivot), mirror: mirror && attach(mirror, mirrorPivot) }
  })
}

/** How far the glass turns around its cylinder to disappear into the door. */
export const GLASS_TRAVEL = -0.37
