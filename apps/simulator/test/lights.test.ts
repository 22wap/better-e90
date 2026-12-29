import { expect, test } from 'bun:test'
import type { SignalKey } from '@e90/protocol'
import { Engine } from '../src/engine/engine'
import type { System } from '../src/engine/system'
import { environment } from '../src/engine/systems/environment'
import { lights } from '../src/engine/systems/lights'
import { power } from '../src/engine/systems/power'

const setup = (inputs: Record<string, unknown> = {}) => {
  const engine = new Engine([environment, power, lights] as unknown as System[])
  for (const [path, value] of Object.entries(inputs)) engine.setInput(path, value)
  return engine
}

/** Runs and returns how many times `key` changed. */
const run = (engine: Engine, seconds: number, key: SignalKey = 'lights.lowBeam', each?: () => void) => {
  let changes = 0
  for (let i = Math.round(seconds * 50); i > 0; i--) {
    const before = engine.get(key)
    each?.()
    engine.step()
    if (engine.get(key) !== before) changes++
  }
  return changes
}

test('automatic low beam follows nightfall and dawn without flicker', () => {
  const engine = setup({ 'power.key': 'on' })
  const hover = (around: number) => () => engine.setInput('environment.brightness', around + 4 * Math.sin(engine.time * 5))
  run(engine, 1)
  expect(engine.get('lights.lowBeam')).toBe(false)
  expect(run(engine, 20, 'lights.lowBeam', hover(20))).toBe(1)
  expect(engine.get('lights.lowBeam')).toBe(true)
  expect(run(engine, 20, 'lights.lowBeam', hover(30))).toBe(1)
  expect(engine.get('lights.lowBeam')).toBe(false)
})

test('the interior light fades in with a door and out after closing', () => {
  const engine = setup()
  engine.force('body.doorFrontLeft', true)
  run(engine, 0.5)
  expect(engine.get('lights.interior')).toBeCloseTo(50, 0)
  run(engine, 1)
  expect(engine.get('lights.interior')).toBe(100)
  engine.force('body.doorFrontLeft', false)
  run(engine, 5)
  expect(engine.get('lights.interior')).toBe(100)
  engine.setInput('power.key', 'on')
  run(engine, 0.5)
  expect(engine.get('lights.interior')).toBeCloseTo(50, 0)
  run(engine, 1)
  expect(engine.get('lights.interior')).toBe(0)
})

test('a level asked from the screen holds until a door opens', () => {
  const engine = setup()
  engine.command('lights.setInterior', { level: 30 })
  run(engine, 2)
  expect(engine.get('lights.interior')).toBe(30)
  engine.force('body.doorRearRight', true)
  run(engine, 2)
  expect(engine.get('lights.interior')).toBe(100)
})

test('hazard lights blink 1.5 times per second with the key out', () => {
  const engine = setup()
  expect(engine.command('lights.setIndicator', { indicator: 'left' })).toMatchObject({ ok: false })
  expect(engine.command('lights.setIndicator', { indicator: 'hazard' })).toEqual({ ok: true })
  run(engine, 0.1)
  expect(engine.get('lights.indicator')).toBe('hazard')
  const changes = run(engine, 10, 'lights.indicatorLit')
  expect(changes).toBeGreaterThanOrEqual(29)
  expect(changes).toBeLessThanOrEqual(31)
})

test('the indicator blinks twice as fast with a dead bulb and stops after the bend', () => {
  const engine = setup({ 'power.key': 'on', 'lights.indicatorLever': 'left', 'lights.failedBulb': 'indicatorFrontLeft' })
  run(engine, 0.1)
  expect(run(engine, 10, 'lights.indicatorLit')).toBeGreaterThanOrEqual(58)
  engine.force('drive.steeringAngle', 120)
  run(engine, 1)
  expect(engine.get('lights.indicator')).toBe('left')
  engine.force('drive.steeringAngle', 0)
  run(engine, 0.1)
  expect(engine.get('lights.indicator')).toBe('off')
})

test('lamps switched from the screen give the light back to automatic mode', () => {
  const engine = setup({ 'power.key': 'on' })
  run(engine, 0.1)
  expect(engine.command('lights.setLamp', { lamp: 'highBeam', on: true })).toMatchObject({ ok: false })
  engine.command('lights.setLamp', { lamp: 'lowBeam', on: true })
  run(engine, 0.1)
  expect(engine.get('lights.lowBeam')).toBe(true)
  engine.command('lights.setLamp', { lamp: 'lowBeam', on: false })
  run(engine, 0.1)
  expect(engine.get('lights.parking')).toBe(false)
  engine.setInput('environment.brightness', 5)
  run(engine, 0.1)
  expect(engine.get('lights.lowBeam')).toBe(true)
})

test('the switch set from the screen decides what nightfall does', () => {
  const engine = setup({ 'power.key': 'on', 'environment.brightness': 5 })
  run(engine, 0.1)
  engine.command('lights.setSwitch', { position: 'parking' })
  run(engine, 0.1)
  expect([engine.get('lights.parking'), engine.get('lights.lowBeam')]).toEqual([true, false])
  engine.command('lights.setSwitch', { position: 'auto' })
  run(engine, 0.1)
  expect(engine.get('lights.lowBeam')).toBe(true)
})

test('automatic wipers sweep more often when rain grows', () => {
  const engine = setup({ 'power.key': 'on', 'environment.wiperLever': 'auto' })
  const sweeps = (rain: number) => {
    engine.setInput('environment.rain', rain)
    run(engine, 5)
    return run(engine, 60, 'environment.wiping') / 2
  }
  expect(sweeps(0)).toBe(0)
  const [drizzle, rain, downpour] = [sweeps(15), sweeps(50), sweeps(100)]
  expect(drizzle).toBeGreaterThan(4)
  expect(rain).toBeGreaterThan(drizzle * 1.5)
  expect(downpour).toBeGreaterThan(rain * 1.5)
})

test('a single wipe is one sweep, then the lever is back to off', () => {
  const engine = setup({ 'power.key': 'on' })
  run(engine, 0.1)
  engine.setInput('environment.wiperLever', 'single')
  expect(run(engine, 5, 'environment.wiping')).toBe(2)
  expect(engine.get('environment.wipers')).toBe('off')
  engine.command('environment.wipe', {})
  expect(run(engine, 5, 'environment.wiping')).toBe(2)
})

test('the outside temperature lags, reads high at a standstill and warns of ice once', () => {
  const engine = setup({ 'environment.temperature': 12, 'environment.sun': 80 })
  engine.force('engine.coolantTemperature', 88)
  run(engine, 600)
  expect(engine.get('environment.outsideTemperature')).toBeGreaterThan(16)
  engine.force('drive.speed', 90)
  engine.setInput('environment.temperature', 1)
  run(engine, 5)
  expect(engine.get('environment.outsideTemperature')).toBeGreaterThan(10)
  expect(run(engine, 120, 'environment.iceRisk')).toBe(1)
  expect(run(engine, 60, 'environment.iceRisk', () => engine.setInput('environment.temperature', 3 + Math.sin(engine.time / 5)))).toBe(0)
})
