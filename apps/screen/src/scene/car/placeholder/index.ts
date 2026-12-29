import { Group, Mesh, PlaneGeometry, Vector3, type Object3D } from 'three'
import { pause } from '../../pause'
import type { Corner } from '../../state'
import { createPlate } from '../plate'
import { hinged, travel, X, Y, Z, type CarRig, type Glow, type Mover } from '../rig'
import { buildCabin } from './cabin'
import { buildDoors, GLASS_TRAVEL } from './doors'
import { buildFront } from './front'
import { createKit, paired } from './kit'
import { buildBonnet, buildBoot, buildCompartments } from './lids'
import { createMaterials, type Materials } from './materials'
import { buildRear } from './rear'
import { axle, canopy, sAtZ, skin } from './shape'
import { buildShell } from './shell'
import { block, rod } from './solids'
import { mirrored, normalAt } from './surface'
import { buildWheels } from './wheels'

/** Metres. */
const PLATE = { width: 0.52, height: 0.11 }
const FORWARD = new Vector3(0, 0, 1)
const BACKWARD = new Vector3(0, 0, -1)

/** Blade and arm lying at the foot of the windscreen, their tip towards the passenger. */
function buildWiper(materials: Materials, from: number, to: number): Mover {
  const kit = createKit(materials)
  const at = (a: number, height: number) => canopy(a, 0.42, new Vector3()).addScaledVector(normalAt(canopy, a, 0.42, new Vector3()), height)
  const pivot = at(from, 0.012)
  const middle = at((from + to) / 2, 0.022)
  kit.part('plastic', rod(pivot, middle, 0.008, 6))
  kit.part('rubber', rod(at(from + (to - from) * 0.12, 0.012), at(to, 0.012), 0.007, 6))
  kit.part('plastic', rod(at(from, -0.01), at(from, 0.02), 0.016, 10))
  return hinged(kit.build(pivot), normalAt(canopy, from, 0.42, new Vector3()), -travel.wiper)
}

const across = (point: Vector3) => new Vector3(-point.x, point.y, point.z)

/** The E90 built in code, for as long as no real model is there. */
export async function createPlaceholder(): Promise<CarRig> {
  const materials = createMaterials()
  const kit = createKit(materials)
  const pair = paired(kit)
  await pause()
  buildShell(kit, pair)
  await pause()
  buildCabin(kit, pair)
  buildCompartments(kit, pair)
  await pause()
  const front = buildFront(kit, pair, materials)
  const rear = buildRear(kit, pair, materials)
  const repeater = block([0.006, 0.026, 0.07], skin(sAtZ(1.02), 0.68, new Vector3()).toArray(), 0.003)
  for (const [lamp, isRight] of [
    [materials.lamps.indicatorLeft, false],
    [materials.lamps.indicatorRight, true],
  ] as const)
    for (const piece of [front.blinker, rear.blinker, repeater]) kit.lamp(lamp, isRight ? mirrored(piece) : piece)

  await pause()
  const body = kit.build()
  const root = new Group().add(body)
  await pause()
  const bonnet = buildBonnet(materials).group
  const boot = buildBoot(materials)
  body.add(bonnet, boot.group)

  const plate = createPlate()
  const plateShape = new PlaneGeometry(PLATE.width, PLATE.height)
  const frontPlate = new Mesh(plateShape, plate.material)
  frontPlate.position.copy(skin(0, 0.475, new Vector3())).z += 0.008
  const rearPlate = new Mesh(plateShape, plate.material)
  rearPlate.position.copy(boot.plate.position)
  rearPlate.rotation.set(-boot.plate.tilt, Math.PI, 0, 'YXZ')
  body.add(frontPlate)
  boot.group.add(rearPlate)

  await pause()
  const [frontLeft, frontRight] = buildDoors(materials, 'front')
  await pause()
  const [rearLeft, rearRight] = buildDoors(materials, 'rear')
  const doors = { frontLeft: frontLeft!, frontRight: frontRight!, rearLeft: rearLeft!, rearRight: rearRight! }
  const swing = (node: Object3D, axis: Vector3, angle: number, isRight = false) => hinged(node, axis, isRight ? -angle : angle)
  await pause()
  const wheel = buildWheels(materials)
  const perCorner = <T>(build: (corner: Corner, isRight: boolean, isFront: boolean) => T): Record<Corner, T> => ({
    frontLeft: build('frontLeft', false, true),
    frontRight: build('frontRight', true, true),
    rearLeft: build('rearLeft', false, false),
    rearRight: build('rearRight', true, false),
  })
  for (const { door } of Object.values(doors)) body.add(door)
  const wheels = perCorner((_, isRight, isFront) => wheel(isRight, isFront ? axle.front : axle.rear))
  for (const { steering } of Object.values(wheels)) root.add(steering)
  const wipers = [buildWiper(materials, 0.72, -0.05), buildWiper(materials, -0.04, -0.76)]
  for (const { node } of wipers) body.add(node)

  const both = (glow: Glow): Glow[] => [glow, { ...glow, position: across(glow.position) }]
  const lamps = materials.lamps
  return {
    root,
    body,
    paint: [materials.paint],
    openings: {
      ...perCorner((corner, isRight, isFront) => swing(doors[corner].door, Y, isFront ? travel.frontDoor : travel.rearDoor, isRight)),
      boot: swing(boot.group, X, travel.boot),
      bonnet: swing(bonnet, X, travel.bonnet),
    },
    windows: perCorner((corner, isRight) => swing(doors[corner].window, Z, GLASS_TRAVEL, isRight)),
    mirrors: { left: swing(doors.frontLeft.mirror!, Y, travel.mirror), right: swing(doors.frontRight.mirror!, Y, travel.mirror, true) },
    wipers,
    wheels,
    wheelBlur: materials.wheelBlur,
    lamps: {
      ...(Object.fromEntries(Object.entries(lamps).map(([name, material]) => [name, [material]])) as CarRig['lamps']),
      parking: [lamps.parking, materials.ring],
    },
    interior: [materials.interior],
    glows: [
      ...both({ lamp: 'lowBeam', position: front.headlamp, direction: FORWARD }),
      ...both({ lamp: 'highBeam', position: across(front.headlamp).setX(0.462), direction: FORWARD }),
      ...both({ lamp: 'fogFront', position: front.fogAt, direction: FORWARD }),
      ...both({ lamp: 'parking', position: front.headlamp, direction: FORWARD }),
      ...both({ lamp: 'parking', position: rear.lampAt, direction: BACKWARD }),
      ...both({ lamp: 'brake', position: rear.lampAt, direction: BACKWARD }),
      ...both({ lamp: 'reverse', position: boot.lamps.reverseAt, direction: BACKWARD }),
      ...both({ lamp: 'fogRear', position: boot.lamps.fogAt, direction: BACKWARD }),
      { lamp: 'indicatorLeft', position: front.blinkerAt, direction: FORWARD },
      { lamp: 'indicatorLeft', position: rear.blinkerAt, direction: BACKWARD },
      { lamp: 'indicatorRight', position: across(front.blinkerAt), direction: FORWARD },
      { lamp: 'indicatorRight', position: across(rear.blinkerAt), direction: BACKWARD },
    ],
    headlamps: { left: front.headlamp, right: across(front.headlamp) },
    writePlate: plate.write,
    badge: boot.badge,
    dispose() {
      root.traverse(node => {
        if (node instanceof Mesh) node.geometry.dispose()
      })
      materials.dispose()
      plate.dispose()
    },
  }
}
