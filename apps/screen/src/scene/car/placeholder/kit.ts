import { Group, Mesh, Vector3, type BufferGeometry, type Material } from 'three'
import { glazed, tinted, type Materials, type Tint } from './materials'
import { bothSides, clamp01, merged, mirrored } from './surface'

const CABIN_LAMP = new Vector3(0, 1.3, 0.05)

/** Bakes how much of the cabin lamp each point receives: a real light would shine through the doors. */
function bakeCabinLight(geometry: BufferGeometry) {
  const position = geometry.getAttribute('position')
  const normal = geometry.getAttribute('normal')
  const uv = geometry.getAttribute('uv')
  const toLamp = new Vector3()
  const facing = new Vector3()
  for (let i = 0; i < position.count; i++) {
    toLamp.fromBufferAttribute(position, i).sub(CABIN_LAMP).negate()
    const distance = toLamp.length()
    const share =
      clamp01(0.12 + 0.95 * Math.abs(toLamp.dot(facing.fromBufferAttribute(normal, i)) / distance)) / (1 + (distance / 0.9) ** 2)
    uv.setY(i, 0.25 + 0.5 * clamp01(share * 1.5))
  }
  return geometry
}

/** Gathers the pieces of one moving part, then merges them into one mesh per material. */
export function createKit(materials: Materials) {
  const pieces = new Map<Material, BufferGeometry[]>()

  function add(material: Material, geometry: BufferGeometry) {
    const list = pieces.get(material)
    if (list) list.push(geometry)
    else pieces.set(material, [geometry])
  }

  const kit = {
    paint: (geometry: BufferGeometry) => add(materials.paint, geometry),
    part: (tint: Tint, geometry: BufferGeometry) => add(materials.parts, tinted(geometry, tint)),
    inside: (tint: Tint, geometry: BufferGeometry) => add(materials.interior, bakeCabinLight(tinted(geometry, tint))),
    glass: (darkness: number, geometry: BufferGeometry) => add(materials.glass, glazed(geometry, darkness)),
    lamp: (material: Material, geometry: BufferGeometry) => add(material, geometry),
    /** The pieces in a node placed at `pivot`; `mirror` builds the part of the other side. */
    build(pivot = new Vector3(), mirror = false): Group {
      const group = new Group()
      group.position.set(mirror ? -pivot.x : pivot.x, pivot.y, pivot.z)
      for (const [material, list] of pieces) {
        const whole = merged(list.map(geometry => (mirror ? mirrored(geometry) : geometry.clone())))
        group.add(new Mesh(whole.translate(-group.position.x, -pivot.y, -pivot.z), material))
      }
      return group
    },
  }
  return kit
}

export type Kit = ReturnType<typeof createKit>

/** The same kit, drawing each piece on the left and on the right. */
export function paired(kit: Kit): Pick<Kit, 'paint' | 'part' | 'inside' | 'glass' | 'lamp'> {
  return {
    paint: geometry => kit.paint(bothSides(geometry)),
    part: (tint, geometry) => kit.part(tint, bothSides(geometry)),
    inside: (tint, geometry) => kit.inside(tint, bothSides(geometry)),
    glass: (darkness, geometry) => kit.glass(darkness, bothSides(geometry)),
    lamp: (material, geometry) => kit.lamp(material, bothSides(geometry)),
  }
}
