import { expect, test } from 'bun:test'
import { countStart, refuseStart, type StartPlace } from '../src/navigation/start-places'

/** Metres north of a point in Lyon. */
const at = (metres: number) => ({ longitude: 4.85123, latitude: 45.75 + metres / 111_195 })

function driver() {
  let places: StartPlace[] = []
  return {
    start(metres: number, day: number) {
      const counted = countStart(places, at(metres), `2026-03-${day}`)
      places = counted.places
      return counted.ask
    },
    refuse: (metres: number) => void (places = refuseStart(places, at(metres))),
    places: () => places,
  }
}

test('asks on the third different day, wherever the car slept in the neighbourhood', () => {
  const car = driver()
  expect([car.start(0, 1), car.start(0, 1), car.start(0, 1), car.start(9000, 1)]).toEqual([false, false, false, false])
  expect(car.start(150, 2)).toBe(false)
  expect(car.start(9000, 3)).toBe(false)
  expect(car.start(-150, 4)).toBe(true)
})

test('without an answer, three more days pass before asking again', () => {
  const car = driver()
  expect([1, 2, 3, 3, 4, 5, 6].map(day => car.start(0, day))).toEqual([false, false, true, false, false, false, true])
})

test('a refusal holds for that place only, and outlives a journey through many others', () => {
  const car = driver()
  for (const day of [1, 2, 3]) car.start(0, day)
  car.refuse(0)
  for (let i = 1; i <= 20; i++) car.start(i * 5000, 4)
  expect(car.places().length).toBeLessThan(10)
  expect([5, 6, 7, 8].some(day => car.start(0, day))).toBe(false)
  expect([5, 6, 7].map(day => car.start(-5000, day))).toEqual([false, false, true])
})

test('what is kept does not tell the exact address', () => {
  const car = driver()
  car.start(0, 1)
  expect(car.places()[0]).toMatchObject({ longitude: 4.851, latitude: 45.75 })
})
