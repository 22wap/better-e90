import { afterEach, expect, mock, spyOn, test } from 'bun:test'
import type { CommandResult, SignalPatch } from '@e90/protocol'
import { createApp, effectScope } from 'vue'
import { carKey, createCar } from '../src/car/car'
import { useDoors, useLock, useWindows } from '../src/car/domains/body'
import { useConsoleButtons, useWheelButton, type ButtonEvent, type ConsoleButton, type WheelButton } from '../src/car/domains/controls'
import type { LinkEvents } from '../src/link/link'

let now = 0
const fakeClock = () => spyOn(performance, 'now').mockImplementation(() => now)
afterEach(() => void mock.restore())

/** Runs `setup` as a component would, against a car driven by hand. */
function mount<T>(setup: () => T, answer: CommandResult = { ok: true }) {
  let events!: LinkEvents<SignalPatch>
  const sent: unknown[] = []
  const app = createApp({})
  app.provide(
    carKey,
    createCar({
      open(given) {
        events = given
        return () => {}
      },
      async send(name, args) {
        sent.push([name, args])
        return answer
      },
      ping: async () => null,
    }),
  )
  events.status('online')
  const scope = effectScope()
  const result = app.runWithContext(() => scope.run(setup)!)
  return { result, events, sent, unmount: () => scope.stop() }
}

function mountWheel() {
  now = 1000
  fakeClock()
  const seen: ButtonEvent<WheelButton>[] = []
  return { seen, ...mount(() => useWheelButton(event => seen.push(event))) }
}

test('a wheel button gives one press, then a release with how long it was held', () => {
  const { seen, events } = mountWheel()
  events.values({ 'controls.wheelButton': 'none' })
  events.values({ 'controls.wheelButton': 'next' })
  events.values({ 'controls.wheelButton': 'next' })
  expect(seen).toEqual([{ type: 'press', button: 'next' }])
  now += 1200
  events.values({ 'controls.wheelButton': 'none' })
  expect(seen.slice(1)).toEqual([{ type: 'release', button: 'next', heldMs: 1200 }])
})

test('sliding from one wheel button to another releases the first before pressing the second', () => {
  const { seen, events } = mountWheel()
  events.values({ 'controls.wheelButton': 'none' })
  events.values({ 'controls.wheelButton': 'volumeUp' })
  now += 80
  events.values({ 'controls.wheelButton': 'volumeDown' })
  expect(seen).toEqual([
    { type: 'press', button: 'volumeUp' },
    { type: 'release', button: 'volumeUp', heldMs: 80 },
    { type: 'press', button: 'volumeDown' },
  ])
})

test('a button held through a link loss is neither released nor pressed again', () => {
  const { seen, events } = mountWheel()
  events.values({ 'controls.wheelButton': 'none' })
  events.values({ 'controls.wheelButton': 'voice' })
  events.status('connecting')
  events.status('online')
  events.values({ 'controls.wheelButton': 'voice' })
  events.values({ 'controls.wheelButton': 'none' })
  expect(seen).toEqual([{ type: 'press', button: 'voice' }])
  events.values({ 'controls.wheelButton': 'voice' })
  expect(seen).toHaveLength(2)
})

test('console buttons held together are timed apart, and nothing is heard after unmount', () => {
  now = 0
  fakeClock()
  const seen: ButtonEvent<ConsoleButton>[] = []
  const { events, unmount } = mount(() => useConsoleButtons(event => seen.push(event)))
  events.values({ 'controls.console1': false, 'controls.console4': false })
  events.values({ 'controls.console1': true })
  now = 300
  events.values({ 'controls.console4': true })
  now = 500
  events.values({ 'controls.console1': false })
  now = 900
  events.values({ 'controls.console4': false })
  expect(seen).toEqual([
    { type: 'press', button: 1 },
    { type: 'press', button: 4 },
    { type: 'release', button: 1, heldMs: 500 },
    { type: 'release', button: 4, heldMs: 600 },
  ])
  unmount()
  events.values({ 'controls.console1': true })
  expect(seen).toHaveLength(4)
})

test('open doors are listed, and "all closed" is only claimed when every door is known', () => {
  const { result: doors, events } = mount(useDoors)
  const closed = { 'body.doorFrontLeft': false, 'body.doorFrontRight': false, 'body.doorRearLeft': false, 'body.doorRearRight': false, 'body.bonnet': false }
  expect(doors.anyOpen.value).toBeNull()
  events.values(closed)
  expect(doors.anyOpen.value).toBeNull()
  events.values({ 'body.boot': false })
  expect(doors.anyOpen.value).toBe(false)
  events.values({ 'body.boot': true, 'body.doorRearLeft': true, 'body.bonnet': null })
  expect(doors.open.value).toEqual(['rearLeft', 'boot'])
  expect(doors.anyOpen.value).toBe(true)
})

test('moving a window asks the car for that window and that move', async () => {
  const { result: windows, sent } = mount(useWindows)
  await windows.move('rearLeft', 'close')
  expect(sent).toEqual([['body.moveWindow', { window: 'rearLeft', action: 'close' }]])
})

test('a refused unlock says why and leaves the lock as the car reports it', async () => {
  const { result: lock, events, sent } = mount(useLock, { ok: false, reason: 'moving' })
  events.values({ 'body.lock': 'secured' })
  expect(await lock.unlockDriver()).toEqual({ ok: false, reason: 'moving' })
  expect(sent).toEqual([['body.lock', { action: 'unlockDriver' }]])
  expect(lock.locked.value).toBe(true)
})
