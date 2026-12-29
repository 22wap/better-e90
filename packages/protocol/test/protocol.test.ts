import { expect, test } from 'bun:test'
import { argumentsError, atStep, fieldError, signalKeys, signals } from '../src'

test('every default value fits its own signal', () => {
  const wrong = signalKeys.flatMap(key => {
    const error = fieldError(signals[key], signals[key].default)
    return error ? [`${key}: ${error}`] : []
  })
  expect(wrong).toEqual([])
})

test('command arguments are checked before reaching the car', () => {
  expect(argumentsError('climate.setTemperature', { side: 'left', temperature: 21.5 })).toBeNull()
  expect(argumentsError('climate.setTemperature', { side: 'left', temperature: 40 })).toContain('temperature')
  expect(argumentsError('climate.setTemperature', { side: 'left' })).toContain('temperature')
  expect(argumentsError('body.openBoot', { force: true })).toContain('unknown argument')
  expect(argumentsError('body.openBoot', null)).toContain('object')
})

test('a number sent keeps the precision of its signal and no more', () => {
  expect(atStep(signals['drive.speed'], 43.573632)).toBe(43.6)
  expect(atStep(signals['drive.accelerationLong'], -0.5605)).toBe(-0.55)
  expect(atStep(signals['engine.oilLevel'], 52.04)).toBe(51.9)
  expect(atStep(signals['engine.rpm'], 1571.38)).toBe(1571)
})
