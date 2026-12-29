import { expect, test } from 'bun:test'
import { Group, MeshStandardMaterial, Vector3 } from 'three'
import { createAnimator } from '../src/scene/car/animator'
import { hinged, travel, Y, type CarRig, type Wheel } from '../src/scene/car/rig'
import type { Lamp, SceneState } from '../src/scene/state'

const FRAME = 1 / 60
const perCorner = <T>(value: () => T) => ({ frontLeft: value(), frontRight: value(), rearLeft: value(), rearRight: value() })
const lampNames: Lamp[] = ['parking', 'lowBeam', 'highBeam', 'fogFront', 'fogRear', 'brake', 'reverse', 'indicatorLeft', 'indicatorRight']
const perLamp = <T>(value: (name: Lamp) => T) => Object.fromEntries(lampNames.map(name => [name, value(name)])) as Record<Lamp, T>

const parked: SceneState = {
  speed: 0,
  acceleration: { long: 0, lat: 0 },
  steering: 0,
  openings: { ...perCorner(() => 0), boot: 0, bonnet: 0 },
  windows: perCorner(() => 0),
  mirrorsFolded: false,
  parked: true,
  lamps: perLamp(() => false),
  interiorLight: 0,
  wiping: false,
  rain: 0,
  daylight: 1,
  outsideTemperature: 15,
  iceRisk: false,
  awake: true,
}

/** A car reduced to its pivots; the boot, the bonnet and the mirrors are missing, as they may be in a real model. */
function fakeCar() {
  const door = () => hinged(new Group(), Y, travel.frontDoor)
  const rig: CarRig = {
    root: new Group(),
    body: new Group(),
    paint: [],
    openings: { ...perCorner(door), boot: null, bonnet: null },
    windows: perCorner(door),
    mirrors: { left: null, right: null },
    wipers: [door()],
    wheels: perCorner((): Wheel => ({ steering: new Group(), spin: new Group() })),
    wheelBlur: new MeshStandardMaterial(),
    lamps: perLamp(() => [new MeshStandardMaterial({ emissiveIntensity: 0 })]),
    interior: [new MeshStandardMaterial({ emissiveIntensity: 0 })],
    glows: [],
    headlamps: { left: new Vector3(), right: new Vector3() },
    plate: null,
    badge: { position: new Vector3(), facing: new Vector3(0, 0, -1), radius: 0.04 },
    dispose() {},
  }
  const animator = createAnimator(rig)
  /** Seconds until nothing moves any more. */
  function settle(state: SceneState) {
    for (let frame = 1; frame <= 600; frame++) if (!animator.update(state, FRAME)) return frame * FRAME
    throw new Error('still moving after 10 seconds')
  }
  return { rig, animator, settle }
}

test('a door swings fully open in about 0.7 s, then the scene goes to sleep', () => {
  const { rig, settle } = fakeCar()
  const time = settle({ ...parked, openings: { ...parked.openings, frontLeft: 1 } })
  expect(time).toBeWithin(0.6, 0.8)
  const { node, open } = rig.openings.frontLeft!
  expect(node.quaternion.angleTo(open.quaternion)).toBeCloseTo(0, 5)
  expect(rig.openings.rearLeft!.node.quaternion.angleTo(open.quaternion)).toBeGreaterThan(1)
})

test('waking up on a first frame of zero seconds does not end the movement before it starts', () => {
  const { animator } = fakeCar()
  expect(animator.update(parked, 0)).toBe(false)
  expect(animator.update({ ...parked, openings: { ...parked.openings, rearRight: 1 } }, 0)).toBe(true)
  expect(animator.update({ ...parked, steering: 1 }, 0)).toBe(true)
  expect(animator.update({ ...parked, speed: 10 }, 0)).toBe(true)
})

test('wheels cover the distance driven, backwards in reverse', () => {
  const { rig, animator, settle } = fakeCar()
  const spin = rig.wheels.rearLeft!.spin
  const turned = (speed: number) => {
    for (let frame = 0; frame < 120; frame++) animator.update({ ...parked, speed }, FRAME)
    const before = spin.rotation.x
    for (let frame = 0; frame < 6; frame++) animator.update({ ...parked, speed }, FRAME)
    return spin.rotation.x - before
  }
  expect(turned(1)).toBeCloseTo(0.1 / 0.316, 2)
  expect(turned(-1)).toBeCloseTo(-0.1 / 0.316, 2)
  settle(parked)
})

test('a wiper finishes its sweep before parking', () => {
  const { rig, animator, settle } = fakeCar()
  const { node, closed } = rig.wipers[0]!
  for (let frame = 0; frame < 30; frame++) animator.update({ ...parked, wiping: true }, FRAME)
  expect(node.quaternion.angleTo(closed.quaternion)).toBeGreaterThan(0.5)
  settle(parked)
  expect(node.quaternion.angleTo(closed.quaternion)).toBeCloseTo(0, 5)
})

test('a lost link brings a car caught in full action back to rest', () => {
  const { rig, animator, settle } = fakeCar()
  const busy: SceneState = {
    ...parked,
    speed: 40,
    acceleration: { long: -6, lat: 4 },
    steering: 2,
    openings: { ...parked.openings, frontLeft: 1 },
    windows: perCorner(() => 1),
    lamps: perLamp(() => true),
    interiorLight: 1,
    wiping: true,
  }
  for (let frame = 0; frame < 90; frame++) expect(animator.update(busy, FRAME)).toBe(true)
  expect(rig.wheels.frontLeft!.steering.rotation.y).toBeGreaterThan(0.1)
  settle({ ...parked, awake: false })
  expect(rig.wheels.frontLeft!.steering.rotation.y).toBe(0)
  expect(rig.body.rotation.x).toBeCloseTo(0, 6)
  expect(rig.body.rotation.z).toBeCloseTo(0, 6)
  expect(rig.wheelBlur.visible).toBe(false)
  for (const name of lampNames) expect(rig.lamps[name][0]!.emissiveIntensity).toBe(0)
  expect(rig.interior[0]!.emissiveIntensity).toBe(0)
})
