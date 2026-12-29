import { expect, test } from 'bun:test'
import { checkControl, type SignalPatch } from '@e90/protocol'
import { createSSRApp } from 'vue'
import { carKey, createCar } from '../src/car/car'
import { useAlerts } from '../src/car/domains/alerts'
import { useGear } from '../src/car/domains/drive'
import { useEngine, useTurbo } from '../src/car/domains/engine'
import { useIgnition } from '../src/car/domains/power'
import { useFuel } from '../src/car/domains/trip'
import type { LinkEvents } from '../src/link/link'

function withCar<T>(use: () => T) {
  let events!: LinkEvents<SignalPatch>
  const car = createCar({
    open(given) {
      events = given
      return () => {}
    },
    send: async () => ({ ok: false, reason: 'unavailable' }),
    ping: async () => null,
  })
  const used = createSSRApp({}).provide(carKey, car).runWithContext(use)
  return { used, give: (values: SignalPatch) => events.values(values) }
}

test('boost is relative to the air outside, and unknown without it', () => {
  const { used: turbo, give } = withCar(useTurbo)
  give({ 'engine.boostPressure': 2100, 'engine.boostTarget': 2300 })
  expect(turbo.boost.value).toBeNull()
  give({ 'environment.pressure': 900 })
  expect(turbo.boost.value).toBeCloseTo(1.2)
  expect(turbo.boostTarget.value).toBeCloseTo(1.4)
  give({ 'engine.boostPressure': null })
  expect(turbo.boost.value).toBeNull()
  expect(turbo.boostTarget.value).toBeCloseTo(1.4)
})

test('the gear stays during a change, and neutral shows only when it is real', () => {
  const { used, give } = withCar(useGear)
  const { gear } = used
  give({ 'drive.gear': '2', 'drive.neutral': false, 'drive.speed': 30 })
  expect(gear.value).toBe('2')
  give({ 'drive.gear': 'N' })
  expect(gear.value).toBe('2')
  give({ 'drive.gear': '3' })
  expect(gear.value).toBe('3')
  give({ 'drive.gear': 'N', 'drive.neutral': true })
  expect(gear.value).toBe('N')
  give({ 'drive.gear': 'N', 'drive.neutral': false, 'drive.speed': 0 })
  expect(gear.value).toBeNull()
})

test('power reads 143 ch for the 105 kW of a 318d', () => {
  const { used: engine, give } = withCar(useEngine)
  expect(engine.powerCh.value).toBeNull()
  give({ 'engine.power': 105 })
  expect(Math.round(engine.powerCh.value!)).toBe(143)
  give({ 'engine.power': 0 })
  expect(engine.powerCh.value).toBe(0)
})

test('an empty tank is 0, an unknown one is not', () => {
  const { used: fuel, give } = withCar(useFuel)
  expect(fuel.share.value).toBeNull()
  give({ 'trip.fuelLevel': 0 })
  expect(fuel.share.value).toBe(0)
  give({ 'trip.fuelLevel': 61 })
  expect(fuel.share.value).toBe(1)
})

test('alerts come most severe first and keep the numbers we cannot name', () => {
  const { used: alerts, give } = withCar(useAlerts)
  const numberOf = (severity: string) => Number(Object.entries(checkControl).find(([, entry]) => entry.severity === severity)![0])
  const info = numberOf('info')
  const stop = numberOf('stop')
  const unknown = 99999

  expect(alerts.list.value).toBeNull()
  give({ 'alerts.checkControl': [] })
  expect(alerts.list.value).toEqual([])

  give({ 'alerts.checkControl': [info, unknown] })
  expect(alerts.list.value!.map(alert => alert.number)).toEqual([unknown, info])
  expect(alerts.list.value![0]!.label).toBeNull()

  give({ 'alerts.checkControl': [info, unknown, stop] })
  expect(alerts.list.value![0]).toMatchObject({ number: stop, label: checkControl[stop]!.label })
})

test('an order to stop known only by its own signal is an alert like the others, and told once', () => {
  const { used: alerts, give } = withCar(useAlerts)
  give({ 'alerts.oilPressureLow': true })
  expect(alerts.list.value!.map(({ number, severity }) => [number, severity])).toEqual([[212, 'stop']])
  give({ 'alerts.checkControl': [212] })
  expect(alerts.list.value).toHaveLength(1)
})

test('an ignition the car does not tell is unknown, not off', () => {
  const { used: ignition, give } = withCar(useIgnition)
  expect(ignition.on.value).toBeNull()
  expect(ignition.awake.value).toBeNull()
  give({ 'power.terminal': 'accessory', 'power.awake': true })
  expect(ignition.on.value).toBe(false)
  expect(ignition.awake.value).toBe(true)
})
