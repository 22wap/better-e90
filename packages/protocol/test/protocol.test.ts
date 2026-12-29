import { expect, test } from 'bun:test'
import { argumentsError, fieldError, signalKeys, signals } from '../src'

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
