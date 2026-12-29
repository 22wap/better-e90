/**
 * Turns `public/models/e90.glb` into a CarRig.
 *
 * Expected file: metres, y up, front towards +z, left side towards +x, standing on y = 0 with the middle of the car at the origin; no Draco or
 * Meshopt compression. Parts are found by node name (see `names`), wherever they are in the tree; what is missing does not move.
 * The origin of a node is its pivot; its orientation does not matter:
 * - doors: anywhere on the hinge line; bonnet: middle of its rear hinge; boot: middle of its front hinge
 * - wheels: centre of the hub; everything in the node turns (leave the brake caliper out)
 * - mirrors: folding axis; wipers: arm spindle, modelled at rest; windows: anywhere, they slide down by their own height
 * - lamps: any mesh or group, its materials light up; they must not be shared with parts that stay dark
 * - plate: every mesh in it is covered with the plate of the driver, its texture coordinates filling it from 0 to 1
 * - badge_rear: the round badge of the boot, the starting animation leaves from its middle
 * Two materials are looked up by name too: `paint` and `interior`.
 */
import { Box3, Color, Group, Mesh, MeshStandardMaterial, Quaternion, Texture, Vector3, type Object3D } from 'three'
import type { Corner, Lamp } from '../state'
import { hinged, travel, X, Y, type CarRig, type Glow, type Mover, type Side, type Wheel } from './rig'
import { createPlate } from './plate'
import { createWheelBlur, createWheelBlurMaterial } from './wheel-blur'

const MODEL = '/models/e90.glb'

const names = {
  corner: { frontLeft: 'front_left', frontRight: 'front_right', rearLeft: 'rear_left', rearRight: 'rear_right' },
  door: 'door_',
  window: 'window_',
  wheel: 'wheel_',
  boot: 'boot',
  bonnet: 'bonnet',
  mirror: { left: 'mirror_left', right: 'mirror_right' },
  wipers: ['wiper_left', 'wiper_right'],
  plate: 'plate',
  badge: 'badge_rear',
  lamps: {
    parking: ['lamp_parking_front_left', 'lamp_parking_front_right', 'lamp_parking_rear_left', 'lamp_parking_rear_right'],
    lowBeam: ['lamp_low_left', 'lamp_low_right'],
    highBeam: ['lamp_high_left', 'lamp_high_right'],
    fogFront: ['lamp_fog_front_left', 'lamp_fog_front_right'],
    fogRear: ['lamp_fog_rear_left', 'lamp_fog_rear_right'],
    brake: ['lamp_brake_left', 'lamp_brake_right', 'lamp_brake_centre'],
    reverse: ['lamp_reverse_left', 'lamp_reverse_right'],
    indicatorLeft: ['lamp_indicator_front_left', 'lamp_indicator_rear_left'],
    indicatorRight: ['lamp_indicator_front_right', 'lamp_indicator_rear_right'],
  } satisfies Record<Lamp, string[]>,
  materials: { paint: 'paint', interior: 'interior' },
}

const colors: Record<Lamp, { front: string; rear: string }> = {
  parking: { front: '#fff3df', rear: '#ff1a10' },
  lowBeam: { front: '#fff1dc', rear: '#fff1dc' },
  highBeam: { front: '#eef3ff', rear: '#eef3ff' },
  fogFront: { front: '#fff0d0', rear: '#fff0d0' },
  fogRear: { front: '#ff1408', rear: '#ff1408' },
  brake: { front: '#ff1408', rear: '#ff1408' },
  reverse: { front: '#ffffff', rear: '#ffffff' },
  indicatorLeft: { front: '#ff7a00', rear: '#ff7a00' },
  indicatorRight: { front: '#ff7a00', rear: '#ff7a00' },
}

/** Perpendicular to the windscreen. */
const WINDSCREEN = new Vector3(0, 0.87, 0.5).normalize()
const CABIN_LIGHT = '#ffe2b8'

/** null when there is no model: a development server answers its own page for an unknown path. */
export async function loadModel(signal: AbortSignal): Promise<CarRig | null> {
  const answer = await fetch(MODEL, { method: 'HEAD', signal })
  if (!answer.ok || answer.headers.get('content-type')?.includes('html')) return null
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js')
  const { scene } = await new GLTFLoader().loadAsync(MODEL)
  return createModelRig(scene)
}

export function createModelRig(scene: Object3D): CarRig {
  const missing: string[] = []
  const find = (name: string) => {
    const node = scene.getObjectByName(name) ?? null
    if (!node) missing.push(name)
    return node
  }

  const body = new Group().add(scene)
  const root = new Group().add(body)
  root.updateMatrixWorld(true)

  /** `direction`, given in the space of the car, as the parent of `node` sees it. */
  const local = (node: Object3D, direction: Vector3) =>
    direction.clone().applyQuaternion(node.parent!.getWorldQuaternion(new Quaternion()).invert())
  const hinge = (node: Object3D | null, axis: Vector3, angle: number): Mover | null => node && hinged(node, local(node, axis), angle)
  const perCorner = <T>(build: (corner: Corner, name: string) => T) =>
    Object.fromEntries(Object.entries(names.corner).map(([corner, name]) => [corner, build(corner as Corner, name)])) as Record<Corner, T>
  const isRight = (name: string) => name.endsWith('right')

  const plate = createPlate()
  find(names.plate)?.traverse(node => {
    if (node instanceof Mesh) node.material = plate.material
  })

  const doors = perCorner((_, name) => find(names.door + name))
  const ride = (door: Object3D | null, node: Object3D | null) => {
    if (door && node) door.attach(node)
    return node
  }

  const windows = perCorner((corner, name): Mover | null => {
    const node = ride(doors[corner], find(names.window + name))
    if (!node) return null
    const drop = new Box3().setFromObject(node).getSize(new Vector3()).y
    const scale = node.parent!.getWorldScale(new Vector3())
    const closed = { position: node.position.clone(), quaternion: node.quaternion.clone() }
    return {
      node,
      closed,
      open: { position: closed.position.clone().add(local(node, new Vector3(0, -drop, 0)).divide(scale)), quaternion: closed.quaternion },
    }
  })
  const mirror = (side: Side, corner: Corner) =>
    hinge(ride(doors[corner], find(names.mirror[side])), Y, side === 'right' ? -travel.mirror : travel.mirror)
  const mirrors = { left: mirror('left', 'frontLeft'), right: mirror('right', 'frontRight') }

  const wheelBlur = createWheelBlurMaterial()
  const wheels = perCorner((_, name): Wheel | null => {
    const node = find(names.wheel + name)
    if (!node) return null
    const size = new Box3().setFromObject(node).getSize(new Vector3())
    const steering = new Group()
    node.getWorldPosition(steering.position)
    const spin = new Group()
    root.add(steering.add(spin))
    steering.updateMatrixWorld(true)
    spin.attach(node)
    const blur = new Mesh(createWheelBlur(size.y * 0.35, size.x * 0.46), wheelBlur)
    if (isRight(name)) blur.rotation.y = Math.PI
    steering.add(blur)
    return { steering, spin }
  })

  const materialsOf = (node: Object3D, prepare: (material: MeshStandardMaterial) => void) => {
    const found = new Set<MeshStandardMaterial>()
    node.traverse(child => {
      if (!(child instanceof Mesh)) return
      for (const material of [child.material].flat()) if (material instanceof MeshStandardMaterial) found.add(material)
    })
    found.forEach(prepare)
    return [...found]
  }
  const named = (name: string) => {
    const found = materialsOf(scene, () => {}).filter(material => material.name === name)
    if (!found.length) missing.push(`material ${name}`)
    return found
  }

  const glows: Glow[] = []
  const lamp = (name: Lamp) =>
    names.lamps[name].flatMap(nodeName => {
      const node = find(nodeName)
      if (!node) return []
      const position = new Box3().setFromObject(node).getCenter(new Vector3())
      const direction = new Vector3(0, 0, Math.sign(position.z))
      glows.push({ lamp: name, position, direction })
      return materialsOf(node, material => {
        material.emissive = new Color(colors[name][position.z > 0 ? 'front' : 'rear'])
        material.emissiveIntensity = 0
      })
    })
  const lamps = Object.fromEntries((Object.keys(names.lamps) as Lamp[]).map(name => [name, lamp(name)])) as Record<
    Lamp,
    MeshStandardMaterial[]
  >
  const headlamp = (x: number) =>
    glows.find(glow => glow.lamp === 'lowBeam' && glow.position.x * x > 0)?.position ?? new Vector3(x, 0.66, 2.05)

  const badge = find(names.badge)
  const badgeBox = badge && new Box3().setFromObject(badge)

  const interior = named(names.materials.interior)
  for (const material of interior) {
    material.emissive = new Color(CABIN_LIGHT)
    material.emissiveMap = material.map
    material.emissiveIntensity = 0
  }

  const rig: CarRig = {
    root,
    body,
    paint: named(names.materials.paint),
    openings: {
      ...perCorner((corner, name) => {
        const angle = name.startsWith('front') ? travel.frontDoor : travel.rearDoor
        return hinge(doors[corner], Y, isRight(name) ? -angle : angle)
      }),
      boot: hinge(find(names.boot), X, travel.boot),
      bonnet: hinge(find(names.bonnet), X, travel.bonnet),
    },
    windows,
    mirrors,
    wipers: names.wipers.flatMap(name => hinge(find(name), WINDSCREEN, -travel.wiper) ?? []),
    wheels,
    wheelBlur,
    lamps,
    interior,
    glows,
    headlamps: { left: headlamp(0.6), right: headlamp(-0.6) },
    writePlate: plate.write,
    badge: {
      position: badgeBox?.getCenter(new Vector3()) ?? new Vector3(0, 0.945, -2.2),
      facing: new Vector3(0, 0, -1),
      radius: badgeBox ? badgeBox.getSize(new Vector3()).x / 2 : 0.036,
    },
    dispose() {
      wheelBlur.dispose()
      plate.dispose()
      root.traverse(node => {
        if (!(node instanceof Mesh)) return
        node.geometry.dispose()
        for (const material of [node.material].flat()) {
          for (const value of Object.values(material)) if (value instanceof Texture) value.dispose()
          material.dispose()
        }
      })
    },
  }
  if (missing.length) console.warn(`${MODEL}: parts not found, they will not move: ${missing.join(', ')}`)
  return rig
}
