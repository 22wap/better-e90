import { expect, test } from 'bun:test'
import type { SignalPatch } from '@e90/protocol'
import { createCar } from '../src/car/car'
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

test('signals from a newer box are ignored', () => {
  const { car, events } = fakeCar()
  events.values({ 'future.signal': 1, 'drive.speed': 3 } as SignalPatch)
  expect(car.signal('drive.speed').value).toBe(3)
})
