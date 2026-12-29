import { expect, test } from 'bun:test'
import type { SignalValues } from '@e90/protocol'
import { Engine, STEP_SECONDS } from '../src/engine/engine'
import type { System } from '../src/engine/system'
import { climate } from '../src/engine/systems/climate'
import { trip } from '../src/engine/systems/trip'

const car = (forced: Partial<SignalValues>) => {
  const engine = new Engine([climate, trip] as unknown as readonly System[])
  force(engine, forced)
  return engine
}
const force = (engine: Engine, forced: Partial<SignalValues>) => {
  for (const [key, value] of Object.entries(forced)) engine.force(key as keyof SignalValues, value)
}
const run = (engine: Engine, seconds: number) => {
  for (let step = Math.round(seconds / STEP_SECONDS); step > 0; step--) engine.step()
}

const running = { 'power.terminal': 'on', 'engine.state': 'running', 'engine.rpm': 1800, 'engine.coolantTemperature': 88 } as const
const summer = { 'environment.outsideTemperature': 33, 'environment.sun': 100 } as const
const winter = { 'environment.outsideTemperature': -8, 'environment.sun': 0 } as const

test('a car left in the sun cools down only with the engine and the compressor', () => {
  const cabinAfter = (minutes: number, setup: Partial<SignalValues>, compressor = true) => {
    const engine = car({ ...summer, ...setup })
    engine.setInput('climate.compressor', compressor)
    run(engine, minutes * 60)
    return engine.get('climate.cabinTemperature')
  }
  expect(cabinAfter(1, { 'power.terminal': 'off' })).toBeGreaterThan(45)
  expect(cabinAfter(20, running)).toBeLessThan(25)
  expect(cabinAfter(20, { ...running, 'engine.state': 'stopped', 'engine.rpm': 0, 'engine.stopStartActive': true })).toBeGreaterThan(33)
  expect(cabinAfter(20, running, false)).toBeGreaterThan(33)
})

test('the compressor raises the gas pressure, more so in the heat, and it falls back once stopped', () => {
  const pressureAt = (outside: number) => {
    const engine = car({ ...running, ...summer, 'environment.outsideTemperature': outside, 'engine.state': 'stopped' })
    run(engine, 1)
    const rest = engine.get('climate.refrigerantPressure')
    engine.force('engine.state', 'running')
    run(engine, 120)
    const working = engine.get('climate.refrigerantPressure')
    expect(engine.get('climate.ventTemperature')).toBeLessThan(15)
    engine.force('engine.state', 'stopped')
    run(engine, 300)
    expect(engine.get('climate.refrigerantPressure')).toBeCloseTo(rest, 1)
    return { rest, working }
  }
  const mild = pressureAt(15)
  const hot = pressureAt(35)
  expect(mild.rest).toBeCloseTo(5, 0)
  expect(mild.working).toBeGreaterThan(10)
  expect(hot.working).toBeGreaterThan(mild.working + 3)
  expect(hot.working).toBeLessThan(23)
})

test('in winter the cabin waits for warm water, then settles near the setpoint', () => {
  const engine = car({ ...running, ...winter, 'engine.coolantTemperature': -8 })
  run(engine, 300)
  expect(engine.get('climate.cabinTemperature')).toBeLessThan(-5)
  expect(engine.get('climate.fan')).toBe(1)
  engine.force('engine.coolantTemperature', 88)
  run(engine, 1200)
  expect(Math.abs(engine.get('climate.cabinTemperature') - 21)).toBeLessThan(2)
  expect(engine.get('climate.airFeet')).toBe(true)
})

test('touching the fan leaves automatic mode without moving the air outlets, and auto brings it back', () => {
  const engine = car({ ...running, ...winter })
  run(engine, 30)
  const automaticFan = engine.get('climate.fan')
  expect(automaticFan).toBeGreaterThan(3)

  for (const touch of [() => engine.command('climate.setFan', { level: 2 }), () => engine.setInput('climate.fan', 2)]) {
    touch()
    run(engine, 1)
    expect(engine.snapshot).toMatchObject({ 'climate.auto': false, 'climate.fan': 2, 'climate.airFeet': true, 'climate.airFace': false })
    engine.command('climate.press', { button: 'auto' })
    run(engine, 5)
    expect(engine.snapshot).toMatchObject({ 'climate.auto': true, 'climate.airFeet': true })
    expect(engine.get('climate.fan')).toBeGreaterThan(3)
  }
})

test('touching an air outlet keeps the fan where automatic mode had put it', () => {
  const engine = car({ ...running, ...winter })
  run(engine, 30)
  const fan = engine.get('climate.fan')
  engine.command('climate.press', { button: 'face' })
  run(engine, 1)
  expect(engine.snapshot).toMatchObject({ 'climate.auto': false, 'climate.fan': fan, 'climate.airFace': true, 'climate.airFeet': true })
})

test('fan down to zero switches the system off, and the fan button wakes it up', () => {
  const engine = car(running)
  run(engine, 1)
  engine.command('climate.setFan', { level: 0 })
  run(engine, 1)
  expect(engine.snapshot).toMatchObject({ 'climate.on': false, 'climate.fan': 0, 'climate.compressor': false })
  engine.command('climate.setFan', { level: 3 })
  run(engine, 1)
  expect(engine.snapshot).toMatchObject({ 'climate.on': true, 'climate.fan': 3 })
})

test('front defrost and maximum cooling replace each other and give automatic mode back', () => {
  const engine = car({ ...running, ...summer })
  engine.command('climate.press', { button: 'maxCooling' })
  run(engine, 1)
  expect(engine.snapshot).toMatchObject({ 'climate.maxCooling': true, 'climate.fan': 7, 'climate.recirculation': 'on' })
  engine.command('climate.press', { button: 'defrostFront' })
  run(engine, 1)
  expect(engine.snapshot).toMatchObject({ 'climate.maxCooling': false, 'climate.defrostFront': true })
  expect(engine.snapshot).toMatchObject({ 'climate.airWindscreen': true, 'climate.airFace': false })
  engine.command('climate.press', { button: 'defrostFront' })
  run(engine, 1)
  expect(engine.snapshot).toMatchObject({ 'climate.defrostFront': false, 'climate.auto': true, 'climate.recirculation': 'auto' })
})

test('the rear defrost stops by itself, and residual heat ends 15 minutes after the ignition', () => {
  const engine = car({ ...running, ...winter })
  engine.command('climate.press', { button: 'defrostRear' })
  run(engine, 590)
  expect(engine.get('climate.defrostRear')).toBe(true)
  run(engine, 20)
  expect(engine.get('climate.defrostRear')).toBe(false)

  expect(engine.command('climate.press', { button: 'residualHeat' })).toMatchObject({ ok: false, reason: 'unavailable' })
  force(engine, { 'power.terminal': 'off', 'engine.state': 'stopped', 'engine.rpm': 0 })
  run(engine, 60)
  expect(engine.command('climate.press', { button: 'residualHeat' })).toEqual({ ok: true })
  run(engine, 800)
  expect(engine.get('climate.fan')).toBeGreaterThan(0)
  expect(engine.get('climate.cabinTemperature')).toBeGreaterThan(10)
  run(engine, 60)
  expect(engine.snapshot).toMatchObject({ 'climate.residualHeat': false, 'climate.on': false, 'climate.fan': 0 })
})

const cruising = { ...running, 'drive.speed': 130, 'engine.rpm': 2400, 'engine.torque': 95 } as const

test('10 km at 130 km/h burns a plausible amount and lowers the range', () => {
  const engine = car(cruising)
  engine.step()
  const range = engine.get('trip.range')
  run(engine, (10 / 130) * 3600)
  const burnt = 38 - engine.get('trip.fuelLevel')
  expect(burnt).toBeGreaterThan(0.55)
  expect(burnt).toBeLessThan(0.65)
  expect(engine.get('trip.consumptionNow')).toBeCloseTo(burnt * 10, 1)
  expect(engine.get('trip.consumptionAverage')).toBeCloseTo(burnt * 10, 1)
  expect(engine.get('trip.distance')).toBeCloseTo(10, 1)
  expect(engine.get('trip.odometer')).toBeCloseTo(210010, 1)
  expect(engine.get('trip.speedAverage')).toBeCloseTo(130, 1)
  expect(range - engine.get('trip.range')).toBeGreaterThan(8)
  expect(range - engine.get('trip.range')).toBeLessThan(40)
})

test('stopping never shows a wild consumption, and engine braking burns nothing', () => {
  const engine = car({ ...cruising, 'engine.torque': -(20 + 0.009 * 2400) })
  run(engine, 5)
  expect(engine.get('trip.fuelRate')).toBeCloseTo(0, 6)

  force(engine, { 'engine.rpm': 780, 'engine.torque': 5 })
  for (let speed = 20; speed > 0; speed -= 0.1) {
    engine.force('drive.speed', speed)
    engine.step()
    expect(engine.get('trip.consumptionNow')).toBeLessThan(15)
  }
  engine.force('drive.speed', 0)
  run(engine, 60)
  expect(engine.get('trip.consumptionNow')).toBe(0)
  expect(engine.get('trip.fuelRate')).toBeGreaterThan(0.5)
  expect(engine.get('trip.fuelRate')).toBeLessThan(0.65)
  expect(engine.get('trip.consumptionAverage')).toBeLessThan(15)
})

test('refuelling fills the tank without overflowing and a faked gauge does not empty it', () => {
  const engine = car({})
  engine.setInput('trip.startFuel', 5)
  engine.step()
  expect(engine.get('trip.fuelReserve')).toBe(true)
  engine.setInput('trip.refuel', 30)
  run(engine, 1)
  expect(engine.get('trip.fuelLevel')).toBe(35)
  expect(engine.get('trip.fuelReserve')).toBe(false)

  engine.force('trip.fuelLevel', 3)
  engine.step()
  expect(engine.get('trip.fuelReserve')).toBe(true)
  engine.release('trip.fuelLevel')
  engine.setInput('trip.refuel', 0)
  engine.step()
  engine.setInput('trip.refuel', 61)
  engine.step()
  expect(engine.get('trip.fuelLevel')).toBe(61)
})
