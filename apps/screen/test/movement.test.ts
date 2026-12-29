import { expect, test } from 'bun:test'
import { createMovement, type MovementInput } from '../src/stage/movement'
import { homeMode } from '../src/stage/stage'

function drive() {
  const detector = createMovement()
  let now = 0
  return (seconds: number, input: Partial<MovementInput>) => {
    const full = { speed: 0, handbrake: false, ignition: true, ...input }
    let movement = detector.update(full, now)
    for (const end = now + seconds; now < end; now += 0.25) movement = detector.update(full, now)
    return movement
  }
}

test('a red light pauses, the handbrake parks, a crawl changes nothing', () => {
  const after = drive()
  expect(after(10, {})).toBe('parked')
  expect(after(10, { speed: 5 })).toBe('parked')
  expect(after(2, { speed: 20 })).toBe('rolling')
  expect(after(3, { speed: 0 })).toBe('rolling')
  expect(after(3, { speed: 0 })).toBe('paused')
  expect(after(2, { speed: 20 })).toBe('rolling')
  expect(after(2, { speed: 0, handbrake: true })).toBe('parked')
})

test('a lost link keeps the screen as it is while driving', () => {
  const after = drive()
  after(2, { speed: 50 })
  expect(after(20, { speed: null, ignition: null })).toBe('rolling')
  expect(after(2, { speed: null, ignition: false })).toBe('parked')
})

test('the map takes over only when rolling along a route', () => {
  expect(homeMode('rolling', true)).toBe('guide')
  expect(homeMode('paused', true)).toBe('split')
  expect(homeMode('rolling', false)).toBe('split')
  expect(homeMode('parked', true)).toBe('showroom')
})
