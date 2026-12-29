import { expect, test } from 'bun:test'
import { Engine, STEP_SECONDS } from '../src/engine/engine'
import type { System } from '../src/engine/system'
import { systems } from '../src/engine/systems'
import { alerts } from '../src/engine/systems/alerts'

function setup() {
  const engine = new Engine([alerts as unknown as System])
  engine.force('power.terminal', 'on')
  engine.force('body.beltDriver', true)
  engine.force('drive.handbrake', false)
  const run = (seconds: number) => {
    for (let i = Math.round(seconds / STEP_SECONDS); i > 0; i--) engine.step()
  }
  return { engine, run, shown: () => engine.get('alerts.checkControl') }
}

test('driving off with a door open warns until it is closed', () => {
  const { engine, run, shown } = setup()
  engine.force('power.terminal', 'off')
  engine.force('body.doorRearRight', true)
  run(1)
  expect(shown()).toEqual([])
  engine.force('drive.speed', 20)
  run(1)
  expect(shown()).toEqual([17])
  engine.force('body.doorRearRight', false)
  run(1)
  expect(shown()).toEqual([])
})

test('the ice warning comes once per trip, without flickering around the threshold', () => {
  const { engine, run, shown } = setup()
  run(1)
  let changes = 0
  let last = shown()
  for (const temperature of [3.5, 3, 3.5, 3, 4, 2.5, 4.5, 3, 6, 3, 6, 2]) {
    engine.force('environment.outsideTemperature', temperature)
    run(1)
    if (shown() !== last) changes++
    last = shown()
    if (temperature === 4.5) expect(last).toEqual([79])
  }
  expect(changes).toBe(2)
  expect(last).toEqual([])

  engine.force('power.terminal', 'off')
  run(1)
  engine.force('power.terminal', 'on')
  run(1)
  expect(shown()).toEqual([79])
})

test('a fault code stays stored once its cause is gone, its message does not', () => {
  const { engine, run, shown } = setup()
  engine.setInput('alerts.extraFault', 'egrValve')
  run(1)
  expect(shown()).toEqual([31])
  engine.setInput('alerts.extraFault', 'none')
  run(1)
  expect(shown()).toEqual([])
  expect(engine.get('alerts.faultCodes')).toEqual(['40E9'])
  engine.force('power.terminal', 'off')
  run(1)
  expect(engine.get('alerts.faultCodes')).toEqual(['40E9'])
  engine.reset()
  run(1)
  expect(engine.get('alerts.faultCodes')).toEqual([])
})

test('messages are ordered by severity then arrival, in a list that only changes with its content', () => {
  const { engine, run, shown } = setup()
  engine.setInput('alerts.washerFluidLow', true)
  run(1)
  engine.force('trip.fuelReserve', true)
  run(1)
  engine.force('body.boot', true)
  run(1)
  engine.force('engine.coolantTemperature', 120)
  engine.setInput('alerts.extraFault', 'glowPlug')
  run(1)
  expect(shown()).toEqual([39, 275, 19, 164])

  const messages = shown()
  const codes = engine.get('alerts.faultCodes')
  run(5)
  expect(shown()).toBe(messages)
  expect(engine.get('alerts.faultCodes')).toBe(codes)
})

test('a leaking tyre is noticed after minutes of driving, not while parked', () => {
  const { engine, run, shown } = setup()
  engine.setInput('alerts.tyreLeak', true)
  run(300)
  expect(engine.get('alerts.tyrePressure')).toBe(false)
  engine.force('drive.speed', 60)
  run(60)
  expect(engine.get('alerts.tyrePressure')).toBe(false)
  run(180)
  expect(engine.get('alerts.tyrePressure')).toBe(true)
  expect(shown()).toEqual([63])
})

test('an empty passenger seat never asks for its belt', () => {
  const { engine, run } = setup()
  engine.force('drive.speed', 30)
  run(1)
  expect(engine.get('alerts.seatbelt')).toBe(false)
  engine.force('body.passengerSeated', true)
  run(1)
  expect(engine.get('alerts.seatbelt')).toBe(true)
  engine.force('body.beltPassenger', true)
  run(1)
  expect(engine.get('alerts.seatbelt')).toBe(false)
})

test('service distances follow the kilometres driven, not an odometer being set', () => {
  const { engine, run } = setup()
  run(1)
  const before = engine.get('alerts.serviceOilDistance')
  engine.force('trip.odometer', 150000)
  run(1)
  for (let km = 1; km <= 10; km++) {
    engine.force('trip.odometer', 150000 + km / 2)
    run(1)
  }
  expect(before - engine.get('alerts.serviceOilDistance')).toBeCloseTo(5)
})

test('a dead alternator empties the battery before it is announced, a weak turbo takes the power away', () => {
  const engine = new Engine(systems)
  const run = (seconds: number) => {
    for (let i = Math.round(seconds / STEP_SECONDS); i > 0; i--) engine.step()
  }
  engine.setInput('engine.warm', true)
  engine.setInput('power.key', 'start')
  run(5)
  expect(engine.get('power.batteryVoltage')).toBeGreaterThan(13.5)
  engine.setInput('alerts.extraFault', 'alternator')
  run(10)
  expect(engine.get('power.batteryVoltage')).toBeLessThan(12.9)
  expect(engine.get('power.alternatorCurrent')).toBe(0)
  expect(engine.get('alerts.checkControl')).toContain(213)

  const fullTorque = () => {
    engine.setInput('drive.throttle', 100)
    run(8)
    const torque = engine.get('engine.torque')
    engine.setInput('drive.throttle', 0)
    run(8)
    return torque
  }
  engine.setInput('drive.handbrake', false)
  engine.setInput('drive.autoShift', true)
  const healthy = fullTorque()
  engine.setInput('alerts.extraFault', 'boostPressure')
  expect(fullTorque()).toBeLessThan(healthy * 0.7)
})
