import type { SignalPatch } from '@e90/protocol'
import { afterEach, beforeEach, expect, spyOn, test, type Mock } from 'bun:test'
import { createApp, effectScope, nextTick, type EffectScope } from 'vue'
import { carKey, createCar } from '../src/car/car'
import { createDevice, deviceKey } from '../src/device/device'
import type { LinkEvents } from '../src/link/link'
import { defaultPreferences, usePreferences } from '../src/preferences/preferences'
import { createStage, type Stage } from '../src/stage/stage'

const memory = new Map<string, string>()
globalThis.localStorage ??= {
  getItem: (key: string) => memory.get(key) ?? null,
  setItem: (key: string, value: string) => void memory.set(key, value),
} as Storage

let clock: Mock<() => number>
let scope: EffectScope
let car: LinkEvents<SignalPatch>
let next: FrameRequestCallback | null = null
let now = 0
let stage: Stage

/** Time goes by, at 50 pictures per second. */
function pass(seconds: number) {
  for (const end = now + seconds * 1000; now < end; ) {
    clock.mockReturnValue((now += 20))
    const frame = next
    next = null
    frame?.(now)
  }
}

function say(values: SignalPatch) {
  car.values(values)
  return nextTick()
}

beforeEach(async () => {
  Object.assign(usePreferences(), defaultPreferences())
  globalThis.requestAnimationFrame = callback => ((next = callback), 1)
  globalThis.cancelAnimationFrame = () => void (next = null)
  clock = spyOn(performance, 'now').mockReturnValue(now)
  const link = { send: async () => ({ ok: true }) as const, ping: async () => null }
  const host = createApp({})
  host.provide(carKey, createCar({ ...link, open: events => ((car = events), () => {}) }))
  host.provide(deviceKey, createDevice({ ...link, open: () => () => {} }))
  scope = effectScope()
  stage = host.runWithContext(() => scope.run(createStage)!)
  car.status('online')
  await say({ 'power.terminal': 'keyIn', 'power.awake': true, 'body.lock': 'unlocked' })
})
afterEach(() => {
  scope.stop()
  clock.mockRestore()
  Reflect.deleteProperty(globalThis, 'requestAnimationFrame')
  Reflect.deleteProperty(globalThis, 'cancelAnimationFrame')
})

test('the logo waits for the car and the map when the engine already runs, and nothing opens over the starting animation', async () => {
  await say({ 'power.terminal': 'on' })
  pass(5)
  expect(stage.boot.value).toMatchObject({ logo: 1, car: 0 })
  stage.carReady()
  pass(1)
  expect(stage.boot.value).toMatchObject({ logo: 1, car: 0 })
  stage.open('data')
  stage.mapReady()
  pass(1)
  expect(stage.boot.value).toMatchObject({ logo: 0, car: 1 })
  expect(stage.phase.value).toBe('boot')
  pass(3)
  expect(stage.phase.value).toBe('home')
  stage.open('data')
  expect(stage.phase.value).toBe('app')
})

test('in the dark nothing opens and no picture is asked for', () => {
  stage.carReady()
  stage.mapReady()
  stage.open('data')
  stage.openPlan()
  expect(stage.phase.value).toBe('off')
  expect(stage.app.value).toBeNull()
  expect(stage.mode.value).toBe('showroom')
  expect(next).toBeNull()
})

test('all being prepared, the animation starts with the ignition, once, and again after the car was left', async () => {
  stage.carReady()
  stage.mapReady()
  await say({ 'power.terminal': 'on' })
  expect(stage.layout.carOpacity).toBe(0)
  pass(2.5)
  expect(stage.boot.value).toMatchObject({ logo: 0, car: 1 })
  pass(3)
  expect(stage.phase.value).toBe('home')

  await say({ 'power.terminal': 'keyIn' })
  await say({ 'power.terminal': 'on' })
  expect(stage.phase.value).toBe('home')

  await say({ 'power.terminal': 'off' })
  expect(stage.phase.value).toBe('home')
  await say({ 'body.lock': 'locked' })
  expect(stage.phase.value).toBe('off')
  await say({ 'power.terminal': 'on' })
  expect(stage.phase.value).toBe('boot')
})

test('the map touched while the car settles opens its page at the end, not a touch on the logo', async () => {
  stage.carReady()
  stage.mapReady()
  await say({ 'power.terminal': 'on' })
  pass(1)
  stage.openPlan()
  pass(4)
  expect(stage.mode.value).toBe('showroom')

  stage.replayBoot()
  pass(4)
  expect(stage.revealed.value).toBeTrue()
  stage.openPlan()
  expect(stage.phase.value).toBe('boot')
  pass(1)
  expect(stage.phase.value).toBe('home')
  expect(stage.mode.value).toBe('plan')
})

test('the reverse gear comes over everything at once, the starting animation included, and what was there comes back', async () => {
  stage.carReady()
  stage.mapReady()
  await say({ 'power.terminal': 'on' })
  pass(1)
  await say({ 'drive.reverse': true })
  expect(stage.phase.value).toBe('parking')
  expect(stage.homeSeen.value).toBeFalse()
  pass(5)
  await say({ 'drive.reverse': false, 'drive.handbrake': true })
  expect(stage.phase.value).toBe('home')

  stage.open('media')
  await say({ 'drive.reverse': true })
  stage.closeParking()
  expect(stage.phase.value).toBe('parking')
  await say({ 'drive.reverse': false })
  expect(stage.phase.value).toBe('app')
  expect(stage.app.value).toBe('media')
})

test('the driver opens the parking view by hand, only when slow, and never in the dark', async () => {
  stage.toggleParking()
  expect(stage.phase.value).toBe('off')
  stage.carReady()
  stage.mapReady()
  await say({ 'power.terminal': 'on', 'drive.displayedSpeed': 30 })
  pass(6)
  stage.toggleParking()
  expect(stage.phase.value).toBe('home')
  await say({ 'drive.displayedSpeed': 0, 'drive.handbrake': true })
  stage.toggleParking()
  expect(stage.phase.value).toBe('parking')
  stage.toggleParking()
  expect(stage.phase.value).toBe('home')
})
