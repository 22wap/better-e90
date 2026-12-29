import type { CommandResult, DeviceState, SignalPatch } from '@e90/protocol'
import { afterEach, beforeEach, expect, test } from 'bun:test'
import { createApp, effectScope, ref, type EffectScope } from 'vue'
import { useTargets } from '../src/actions/targets'
import { usePages } from '../src/apps/data/pages'
import { carKey, createCar } from '../src/car/car'
import { createDevice, deviceKey } from '../src/device/device'
import type { LinkEvents } from '../src/link/link'
import { navigationKey, type Navigation, type Place } from '../src/navigation/types'
import { defaultPreferences, usePreferences } from '../src/preferences/preferences'
import { stageKey, type AppName, type Phase, type Stage } from '../src/stage/stage'

const memory = new Map<string, string>()
globalThis.localStorage ??= {
  getItem: (key: string) => memory.get(key) ?? null,
  setItem: (key: string, value: string) => void memory.set(key, value),
} as Storage
// The engines read the address of the page as soon as they are imported.
globalThis.location ??= { search: '', hostname: 'localhost' } as Location
const { useActions } = await import('../src/actions/use-actions')
const { useButtonCapture, useButtons } = await import('../src/actions/use-buttons')

const home: Place = { name: 'Maison', detail: null, longitude: 2.35, latitude: 48.85 }
let scope: EffectScope
beforeEach(() => void Object.assign(usePreferences(), defaultPreferences()))
afterEach(() => scope.stop())

/** A screen driven by hand. `did` holds what it did, in order. */
function mount<T>(setup: () => T) {
  const did: string[] = []
  const app = ref<AppName | null>(null)
  const phase = ref<Phase>('home')
  let car!: LinkEvents<SignalPatch>
  let device!: LinkEvents<Partial<DeviceState>>
  const send = async (name: string): Promise<CommandResult> => (did.push(name), { ok: true })
  const link = { send, ping: async () => null }

  const host = createApp({})
  host.provide(carKey, createCar({ ...link, open: events => ((car = events), () => {}) }))
  host.provide(deviceKey, createDevice({ ...link, open: events => ((device = events), () => {}) }))
  host.provide(navigationKey, { start: ({ name }: Place) => did.push(`start ${name}`) } as unknown as Navigation)
  host.provide(stageKey, {
    app,
    phase,
    open(name: AppName, view?: string) {
      app.value = name
      did.push(view === undefined ? `open ${name}` : `open ${name} ${view}`)
    },
    goHome() {
      app.value = null
      did.push('home')
    },
    openPlan: () => did.push('plan'),
  } as unknown as Stage)

  car.status('online')
  car.values({ 'controls.wheelButton': 'none', 'controls.console1': false, 'controls.console4': false })
  device.status('online')
  device.values({ display: { on: true, brightness: 80 } })
  scope = effectScope()
  const result = host.runWithContext(() => scope.run(setup)!)
  return { result, did, phase, car, device }
}

test('the screens follow each other in a ring, the home among them', () => {
  const { result, did } = mount(useActions)
  for (let i = 0; i < 4; i++) result.act({ do: 'nextScreen' })
  expect(did).toEqual(['open media', 'open data', 'open settings', 'home'])
  result.act({ do: 'previousScreen' })
  expect(did.at(-1)).toBe('open settings')
})

test('going home starts the trip, or asks where to go while the address is unknown', () => {
  const { result, did } = mount(useActions)
  result.act({ do: 'goTo', place: 'home' })
  expect(did).toEqual(['plan'])
  usePreferences().home = home
  result.act({ do: 'goTo', place: 'home' })
  expect(did.slice(1)).toEqual(['start Maison', 'home'])
})

test('what a button shows is never left under the screen of the phone', () => {
  const { result, did, device } = mount(useActions)
  device.values({ projection: { available: 'carplay', open: true } })
  result.act({ do: 'home' })
  expect(did).toEqual(['projection.close', 'home'])
  result.act({ do: 'nextTrack' })
  expect(did.slice(2)).toEqual(['media.next'])
})

test('a wheel button opens the very page it was set to, and the targets know its name', () => {
  const { result: targets, did, car } = mount(() => (useButtons(), useTargets()))
  usePreferences().buttons.wheelPhone = { do: 'open', app: 'data', view: '3' }
  car.values({ 'controls.wheelButton': 'phone' })
  expect(did).toEqual(['open data 3'])
  const label = () => targets.value.find(({ app, view }) => app === 'data' && view === '3')?.label
  expect(label()).toBe('Moteur')
  usePages().value.find(({ id }) => id === 3)!.name = 'Turbo'
  expect(label()).toBe('Turbo')
})

test('on a dark screen the music obeys, and the rest only lights it when it can be', () => {
  const { did, phase, car, device } = mount(useButtons)
  phase.value = 'off'
  device.values({ display: { on: false, brightness: 80 } })
  usePreferences().buttons.wheelVoice = { do: 'open', app: 'data', view: null }
  car.values({ 'controls.wheelButton': 'voice' })
  car.values({ 'controls.wheelButton': 'next' })
  expect(did).toEqual(['display.turn', 'media.next'])
  // Black without the ignition.
  device.values({ display: { on: true, brightness: 80 } })
  car.values({ 'controls.wheelButton': 'voice', 'controls.console4': true })
  expect(did).toHaveLength(2)
})

test('while the buttons are being set, a press only says which one it is', () => {
  const told: string[] = []
  const { did, car } = mount(() => {
    useButtons()
    useButtonCapture(button => told.push(button))
  })
  car.values({ 'controls.console1': true })
  car.values({ 'controls.console1': false })
  car.values({ 'controls.wheelButton': 'volumeUp' })
  car.values({ 'controls.wheelButton': 'next' })
  expect(told).toEqual(['console1', 'wheelNext'])
  expect(did).toEqual([])
})
