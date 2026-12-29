import { expect, jest, mock, spyOn, test } from 'bun:test'
import type { SignalPatch } from '@e90/protocol'
import { effect, ref } from 'vue'
import { createCar } from '../src/car/car'
import { restingCar } from '../src/car/resting'
import type { LinkEvents } from '../src/link/link'

function fakeCar() {
  let events!: LinkEvents<SignalPatch>
  const car = createCar({
    open(given) {
      events = given
      return () => {}
    },
    send: async () => ({ ok: true }),
    ping: async () => 1,
  })
  return { car, events }
}

test('values follow the car and go back to unknown when the link drops', () => {
  const { car, events } = fakeCar()
  const speed = car.signal('drive.speed')
  expect(speed.value).toBeNull()
  events.status('online')
  events.values({ 'drive.speed': 42 })
  expect(speed.value).toBe(42)
  events.values({ 'drive.speed': null })
  expect(speed.value).toBeNull()
  events.values({ 'drive.speed': 50 })
  events.status('connecting')
  expect(speed.value).toBeNull()
})

test('out of sight, a changing value wakes nobody, and is right as soon as it is seen again', () => {
  const { car, events } = fakeCar()
  const resting = ref(false)
  const speed = restingCar(car, () => resting.value).signal('drive.speed')
  const drawn: (number | null)[] = []
  effect(() => void drawn.push(speed.value))
  events.values({ 'drive.speed': 10 })
  resting.value = true
  events.values({ 'drive.speed': 20 })
  events.values({ 'drive.speed': 30 })
  expect(drawn).toEqual([null, 10])
  resting.value = false
  expect(drawn).toEqual([null, 10, 30])
})

test('the clock of the car goes on while the car is silent', () => {
  let now = 0
  spyOn(performance, 'now').mockImplementation(() => now)
  jest.useFakeTimers()
  const { car, events } = fakeCar()
  events.values({ 'power.clock': '2026-03-01T08:59:30' })
  events.status('connecting')
  now = 65_000
  jest.advanceTimersByTime(65_000)
  expect(car.clock.value).toEqual(new Date('2026-03-01T09:00:35'))
  jest.useRealTimers()
  mock.restore()
})

test('signals from a newer box are ignored', () => {
  const { car, events } = fakeCar()
  events.values({ 'future.signal': 1, 'drive.speed': 3 } as SignalPatch)
  expect(car.signal('drive.speed').value).toBe(3)
})
