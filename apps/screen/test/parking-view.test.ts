import { expect, test } from 'bun:test'
import { LIMITS, zoneOf } from '../src/parking/zones'
import { figureOf, litSteps, mostConcerned, STEPS, steadyDistance, zoneOfSteps } from '../src/parking/steps'

const at = (...distances: (number | null)[]) => distances.map(distance => ({ distance, lit: litSteps(distance, 0) }))

test('a sector fills up as something comes near, in the colour of its zone', () => {
  expect([Infinity, 151, 150, 90, 80, 60, 50, 30, 0].map(distance => litSteps(distance, 0))).toEqual([0, 0, 1, 2, 3, 4, 5, 6, 6])
  expect(litSteps(null, 6)).toBe(0)
  for (let distance = 0; distance <= 200; distance++) expect(zoneOfSteps(litSteps(distance, 0))).toBe(zoneOf(distance))
})

test('an echo that hesitates on a limit does not make its step blink, a nearer one is told at once', () => {
  let lit = 0
  const follow = (distance: number) => (lit = litSteps(distance, lit))
  expect([31, 30, 31, 33, 32, 30].map(follow)).toEqual([5, 6, 6, 6, 6, 6])
  expect(follow(35)).toBe(5)
  expect(follow(Infinity)).toBe(0)
  expect(follow(LIMITS.stop)).toBe(STEPS.length)
})

test('the figure stays on its side along a wall, and goes to whatever is clearly nearer', () => {
  expect(mostConcerned(at(null, Infinity, 160), null)).toBeNull()
  expect(mostConcerned(at(62, 60, 58, 61), null)).toBe(2)
  expect(mostConcerned(at(58, 60, 62, 61), 2)).toBe(2)
  expect(mostConcerned(at(52, 60, 64, 61), 2)).toBe(0)
  // Nearly as near, but already one step further.
  expect(mostConcerned(at(30, 60, 32, 61), 2)).toBe(0)
  expect(mostConcerned(at(null, 60, null, null), 2)).toBe(1)
})

test('the figure counts in fives from afar, by the centimetre up close, and stands still under a trembling echo', () => {
  expect(steadyDistance(83, null)).toBe(85)
  let written: number | null = null
  const follow = (distance: number) => (written = steadyDistance(distance, written))
  expect([84, 82, 83, 82, 88, 81].map(follow)).toEqual([85, 85, 85, 85, 85, 80])
  expect([44, 45, 44, 43, 41].map(follow)).toEqual([44, 44, 44, 44, 41])
})

test('centimetres under a metre, metres above, and a word when it is time to stop', () => {
  expect(figureOf(95, 'far')).toEqual({ value: '95', unit: 'cm' })
  expect(figureOf(105, 'far')).toEqual({ value: '1,05', unit: 'm' })
  expect(figureOf(28, 'stop')).toEqual({ value: 'Stop', unit: '' })
})
