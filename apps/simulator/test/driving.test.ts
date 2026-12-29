import { expect, test } from 'bun:test'
import { Engine } from '../src/engine/engine'
import type { System } from '../src/engine/system'
import { drive } from '../src/engine/systems/drive'
import { engine } from '../src/engine/systems/engine'
import { power } from '../src/engine/systems/power'

const run = (car: Engine, seconds: number, each?: () => void) => {
  for (const end = car.time + seconds; car.time < end; ) {
    car.step()
    each?.()
  }
}

const startedCar = (inputs: Record<string, unknown> = {}, outside = 15) => {
  const car = new Engine([power, drive, engine] as unknown as System[])
  car.force('environment.outsideTemperature', outside)
  car.setInput('power.key', 'start')
  run(car, 3)
  expect(car.get('engine.state')).toBe('running')
  for (const [path, value] of Object.entries(inputs)) car.setInput(path, value)
  return car
}

const driveTo = (car: Engine, targetSpeed: number, seconds: number) => {
  car.setInput('drive.autopilot', true)
  car.setInput('drive.targetSpeed', targetSpeed)
  run(car, seconds)
}

const secondsTo = (car: Engine, speed: number) => {
  const from = car.time
  while (car.get('drive.speed') < speed && car.time - from < 120) car.step()
  return car.time - from
}

test('full throttle reaches 100 km/h like a 318d, and stops at its top speed', () => {
  const car = startedCar({ 'drive.handbrake': false, 'drive.throttle': 100 })
  const seconds = secondsTo(car, 100)
  expect(seconds).toBeGreaterThan(9)
  expect(seconds).toBeLessThan(11)
  run(car, 120)
  expect(car.get('drive.speed')).toBeGreaterThan(200)
  expect(car.get('drive.speed')).toBeLessThan(220)
})

test('the virtual driver pulls away calmly, holds 130 and shows the gear it is in', () => {
  const car = startedCar({ 'drive.autopilot': true, 'drive.targetSpeed': 130 })
  const seconds = secondsTo(car, 100)
  expect(seconds).toBeGreaterThan(18)
  expect(seconds).toBeLessThan(35)
  run(car, 40)
  run(car, 20, () => expect(Math.abs(car.get('drive.speed') - 130)).toBeLessThan(1))
  expect(car.get('drive.handbrake')).toBe(false)
  for (const speed of [90, 50, 30]) {
    driveTo(car, speed, 45)
    expect(car.get('drive.speed')).toBeCloseTo(speed, 0)
    expect(car.get('drive.gear')).not.toBe('N')
    expect(car.get('drive.gear')).toBe(car.getInput('drive.gear') as never)
  }
})

test('the car stops dead with the engine alive, even on a slope or in an emergency', () => {
  for (const slope of [0, 15, -12]) {
    const car = startedCar({ 'drive.slope': slope, 'engine.stopStartButton': false })
    driveTo(car, 50, 30)
    driveTo(car, 0, 25)
    run(car, 10, () => expect(car.get('drive.speed')).toBe(0))
    expect(car.get('engine.state')).toBe('running')
  }
  const car = startedCar({ 'engine.stopStartButton': false })
  driveTo(car, 100, 60)
  car.setInput('drive.brake', 100)
  run(car, 5)
  expect(car.get('drive.speed')).toBe(0)
  expect(car.get('engine.state')).toBe('running')
})

test('a hill start does not roll back', () => {
  const car = startedCar({ 'drive.slope': 15, 'drive.autopilot': true, 'drive.targetSpeed': 40 })
  run(car, 10, () => expect(car.get('drive.direction')).not.toBe('backward'))
  run(car, 20)
  const gear = car.getInput('drive.gear')
  run(car, 20, () => expect(car.getInput('drive.gear')).toBe(gear))
  expect(car.get('drive.speed')).toBeCloseTo(40, 0)
})

test('releasing the clutch by hand works in first gear and stalls in fourth', () => {
  const release = (gear: string) => {
    const car = startedCar({ 'drive.autoShift': false, 'drive.handbrake': false, 'drive.clutch': true, 'drive.gear': gear })
    run(car, 0.5)
    car.setInput('drive.throttle', 20)
    car.setInput('drive.clutch', false)
    run(car, 5)
    return car
  }
  const first = release('1')
  expect(first.get('engine.state')).toBe('running')
  expect(first.get('drive.speed')).toBeGreaterThan(5)
  expect(first.get('drive.gear')).toBe('1')
  const fourth = release('4')
  expect(fourth.get('engine.state')).toBe('stopped')
  expect(fourth.get('engine.stopStartActive')).toBe(false)
})

test('stop-start waits for a warm engine, cuts it at a stop and restarts to pull away', () => {
  const car = startedCar()
  driveTo(car, 50, 30)
  driveTo(car, 0, 25)
  expect(car.get('engine.state')).toBe('running')
  expect(car.get('engine.stopStartBlocker')).toBe('moteur froid')

  driveTo(car, 90, 900)
  driveTo(car, 0, 40)
  expect(car.get('engine.rpm')).toBe(0)
  expect(car.get('engine.stopStartActive')).toBe(true)
  expect(car.get('power.terminal')).toBe('on')

  driveTo(car, 50, 3)
  expect(car.get('engine.state')).toBe('running')
  expect(car.get('engine.stopStartActive')).toBe(false)
  expect(car.get('drive.speed')).toBeGreaterThan(0)

  driveTo(car, 50, 30)
  expect(car.command('engine.setStopStart', { enabled: false })).toEqual({ ok: true })
  driveTo(car, 0, 30)
  expect(car.get('engine.state')).toBe('running')
})

test('the engine needs a real drive to warm up, longer in the cold', () => {
  const warmUp = (outside: number) => {
    const car = startedCar({}, outside)
    const coolant: number[] = []
    for (let minute = 0; minute < 15; minute++) {
      driveTo(car, [50, 70, 90, 50, 30][minute % 5]!, 60)
      coolant.push(car.get('engine.coolantTemperature'))
      if (minute === 4) expect(car.get('engine.oilTemperature')).toBeLessThan(car.get('engine.coolantTemperature'))
    }
    return coolant
  }
  const mild = warmUp(15)
  const cold = warmUp(-10)
  expect(mild[0]).toBeLessThan(40)
  expect(mild[14]).toBeGreaterThan(80)
  expect(mild[14]).toBeLessThan(95)
  expect(cold[7]).toBeLessThan(mild[7]! - 10)
})

test('a car set as warm cuts at its first stop, and not before pulling away', () => {
  const car = startedCar({ 'engine.warm': true })
  run(car, 4)
  expect(car.get('engine.state')).toBe('running')
  expect(car.get('engine.stopStartBlocker')).toBe('')
  driveTo(car, 40, 15)
  driveTo(car, 0, 20)
  expect(car.get('engine.stopStartActive')).toBe(true)
})

test('without coolant the engine overheats within minutes, and recovers once topped up', () => {
  const car = startedCar({ 'engine.warm': true })
  driveTo(car, 90, 60)
  car.force('alerts.coolantLow', true)
  run(car, 30)
  expect(car.get('engine.coolantTemperature')).toBeLessThan(110)
  run(car, 150)
  expect(car.get('engine.coolantTemperature')).toBeGreaterThan(118)
  car.force('alerts.coolantLow', false)
  run(car, 120)
  expect(car.get('engine.coolantTemperature')).toBeLessThan(100)
})

test('a regeneration burns the soot on the road and is lost when the engine stops', () => {
  const car = startedCar()
  driveTo(car, 100, 600)
  const soot = car.get('engine.dpfSoot')
  const count = car.get('engine.dpfRegenerations')
  car.setInput('engine.requestRegeneration', true)
  run(car, 120)
  expect(car.get('engine.dpfRegeneration')).toBe('active')
  expect(car.get('engine.exhaustTemperature')).toBeGreaterThan(550)
  expect(car.get('engine.dpfSoot')).toBeLessThan(soot)
  car.setInput('power.key', 'out')
  run(car, 1)
  expect(car.get('engine.dpfRegeneration')).toBe('interrupted')
  car.setInput('power.key', 'start')
  run(car, 900)
  expect(car.get('engine.dpfRegeneration')).toBe('idle')
  expect(car.get('engine.dpfRegenerations')).toBe(count + 1)
})

test('wheels tell the story: bend, ice, stability control', () => {
  const bend = startedCar()
  driveTo(bend, 50, 30)
  bend.setInput('drive.steering', 60)
  run(bend, 2)
  expect(bend.get('drive.yawRate')).toBeGreaterThan(5)
  expect(bend.get('drive.accelerationLat')).toBeGreaterThan(2)
  expect(bend.get('drive.wheelFrontRight')).toBeGreaterThan(bend.get('drive.wheelFrontLeft') + 1)

  const spin = (stabilityButton: string) => {
    const car = startedCar({ 'drive.grip': 12, 'drive.handbrake': false, 'drive.throttle': 70, 'drive.stabilityButton': stabilityButton })
    let slip = 0
    let intervened = false
    run(car, 12, () => {
      slip += (car.get('drive.wheelRearLeft') - car.get('drive.speed')) / 600
      intervened ||= car.get('drive.stability') === 'intervening'
    })
    return { slip, intervened }
  }
  const helped = spin('on')
  const alone = spin('off')
  expect(helped.intervened).toBe(true)
  expect(alone.intervened).toBe(false)
  expect(alone.slip).toBeGreaterThan(helped.slip * 2)
})

test('acceleration points to the front of the car, reverse included', () => {
  const car = startedCar({ 'drive.handbrake': false, 'drive.gear': 'R', 'drive.throttle': 20 })
  run(car, 2)
  expect(car.get('drive.direction')).toBe('backward')
  expect(car.get('drive.gear')).toBe('R')
  expect(car.get('drive.accelerationLong')).toBeLessThan(0)
  run(car, 3)
  car.setInput('drive.throttle', 0)
  car.setInput('drive.brake', 30)
  run(car, 0.3)
  expect(car.get('drive.accelerationLong')).toBeGreaterThan(1)
})

test('cruise control holds the speed uphill until the brake is touched', () => {
  const car = startedCar({ 'drive.cruise': true })
  run(car, 0.1)
  expect(car.get('drive.cruiseActive')).toBe(false)
  driveTo(car, 90, 60)
  car.setInput('drive.autopilot', false)
  car.setInput('drive.cruise', true)
  run(car, 5)
  car.setInput('drive.slope', 4)
  run(car, 40)
  expect(car.get('drive.cruiseActive')).toBe(true)
  expect(car.get('drive.speed')).toBeCloseTo(car.get('drive.cruiseTarget'), 0)
  expect(car.get('drive.acceleratorPedal')).toBe(0)
  car.setInput('drive.brake', 5)
  run(car, 0.1)
  expect(car.get('drive.cruiseActive')).toBe(false)
  expect(car.getInput('drive.cruise')).toBe(false)
})
