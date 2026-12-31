import type { AssistantEvent, AssistantRequest, DeviceState, SignalPatch } from '@e90/protocol'
import { afterAll, afterEach, beforeEach, expect, mock, test } from 'bun:test'
import { createApp, effectScope, ref, type EffectScope } from 'vue'
import { usePages } from '../src/apps/data/pages'
import type { Heard } from '../src/assistant/onboard/dictation'
import type { Asked } from '../src/assistant/onboard/worker'
import { carKey, createCar } from '../src/car/car'
import { createReadings, readingsKey } from '../src/car/reading'
import { createDevice, deviceKey } from '../src/device/device'
import type { LinkEvents } from '../src/link/link'
import { navigationKey, type Navigation, type Place } from '../src/navigation/types'
import { defaultPreferences, usePreferences } from '../src/preferences/preferences'
import { stageKey, type Phase, type Stage } from '../src/stage/stage'

const memory = new Map<string, string>()
globalThis.localStorage ??= {
  getItem: (key: string) => memory.get(key) ?? null,
  setItem: (key: string, value: string) => void memory.set(key, value),
} as Storage

/** The relay, held by the test. */
class FakeSocket {
  static opened: FakeSocket[] = []
  sent: (string | ArrayBuffer)[] = []
  onopen?: () => void
  onmessage?: (message: { data: string }) => void
  onclose?: () => void
  constructor() {
    FakeSocket.opened.push(this)
  }
  send(message: string | ArrayBuffer) {
    this.sent.push(message)
  }
  close() {}
  tell(event: AssistantEvent) {
    this.onmessage?.({ data: JSON.stringify(event) })
  }
}

/** The engine on board, held by the test. */
class FakeWorker {
  static opened: FakeWorker[] = []
  asked: Asked[] = []
  onmessage: ((message: { data: Heard & { exchange: number } }) => void) | null = null
  constructor() {
    FakeWorker.opened.push(this)
  }
  tell(heard: Heard) {
    const { exchange } = this.asked.find(asked => 'listen' in asked)!
    this.onmessage!({ data: { ...heard, exchange } })
  }
  postMessage(asked: Asked) {
    this.asked.push(asked)
  }
  terminate() {}
}

class FakeNode {
  gain = { setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} }
  port: { onmessage?: (message: { data: ArrayBuffer }) => void } = {}
  fftSize = 512
  connect = (next: unknown) => next
  getFloatTimeDomainData() {}
  start() {}
  stop() {}
}
/** What listens to the microphone. */
let ears: FakeNode
/** What opening the microphone does, in order. */
const steps: string[] = []
let isBusy = false

const fakes = {
  location: { search: '', hostname: 'localhost', href: 'http://localhost/' },
  WebSocket: FakeSocket,
  Worker: FakeWorker,
  AudioContext: class {
    audioWorklet = { addModule: async () => void steps.push('module') }
    destination = {}
    currentTime = 0
    close = async () => {}
  },
  GainNode: FakeNode,
  AnalyserNode: FakeNode,
  OscillatorNode: FakeNode,
  MediaStreamAudioSourceNode: FakeNode,
  AudioWorkletNode: class extends FakeNode {
    constructor() {
      super()
      ears = this
    }
  },
}
const real = Object.fromEntries(Object.keys(fakes).map(name => [name, Object.getOwnPropertyDescriptor(globalThis, name)]))
for (const [name, value] of Object.entries(fakes)) Object.defineProperty(globalThis, name, { value, configurable: true, writable: true })
Object.defineProperty(navigator, 'onLine', { value: true, configurable: true })
Object.defineProperty(navigator, 'mediaDevices', {
  configurable: true,
  value: {
    async getUserMedia() {
      steps.push('microphone')
      if (isBusy) throw new Error('NotReadableError')
      return { getTracks: () => [] }
    },
  },
})
afterAll(() => {
  for (const [name, property] of Object.entries(real))
    if (property) Object.defineProperty(globalThis, name, property)
    else Reflect.deleteProperty(globalThis, name)
})

// An address only Vite can give.
mock.module('../src/assistant/microphone.worklet.js?url', () => ({ default: 'microphone' }))
const { useExchange } = await import('../src/assistant/use-exchange')

const melun: Place = { name: 'Melun', detail: '77000 Melun', longitude: 2.66, latitude: 48.54 }
let scope: EffectScope
beforeEach(() => {
  Object.assign(usePreferences(), defaultPreferences())
  FakeSocket.opened = []
  // It outlives an exchange.
  for (const worker of FakeWorker.opened) worker.asked = []
  steps.length = 0
  isBusy = false
})
afterEach(() => scope.stop())
const settled = () => Bun.sleep(5)

/** `found`: gives the places looked for, when the test wants. */
function mount(shown: Phase = 'home', stage: Partial<Stage> = {}) {
  const started: string[] = []
  const searches: { text: string; found(places: Place[]): void }[] = []
  let closed = 0
  let device!: LinkEvents<Partial<DeviceState>>
  const link = { send: async () => ({ ok: true as const }), ping: async () => null }
  const host = createApp({})
  host.provide(carKey, createCar({ ...link, open: (_: LinkEvents<SignalPatch>) => () => {} }))
  host.provide(deviceKey, createDevice({ ...link, open: events => ((device = events), () => {}) }))
  host.provide(navigationKey, {
    start: ({ name }: Place) => started.push(name),
    find: (text: string) => new Promise<Place[]>(found => searches.push({ text, found })),
    destination: ref(null),
    progress: ref(null),
  } as unknown as Navigation)
  host.provide(stageKey, { phase: ref(shown), movement: ref('parked'), goHome() {}, ...stage } as unknown as Stage)
  device.status('online')
  scope = effectScope()
  host.provide(readingsKey, host.runWithContext(() => scope.run(() => createReadings(() => []))!))
  const exchange = host.runWithContext(() => scope.run(() => useExchange(() => void closed++))!)
  return { exchange, started, searches, closes: () => closed }
}

test('nothing starts once the assistant is closed', async () => {
  usePreferences().assistantEngine = 'onboard'
  const { exchange, started, searches } = mount()
  exchange.submit('Emmène-moi à Melun')
  exchange.stop()
  searches[0]!.found([melun])
  await settled()
  expect(started).toEqual([])
})

test('the last destination said is the one that counts, whichever is found first', async () => {
  usePreferences().assistantEngine = 'onboard'
  const { exchange, started, searches } = mount()
  exchange.submit('Emmène-moi à Meaux')
  exchange.submit('Emmène-moi à Melun')
  searches[1]!.found([melun])
  searches[0]!.found([{ ...melun, name: 'Meaux' }])
  await settled()
  expect(started).toEqual(['Melun'])
})

test('the parking view opens when asked for, stays when asked again, and is refused when the stage does', async () => {
  usePreferences().assistantEngine = 'onboard'
  usePreferences().assistantVoice = false
  const parking = ref<Stage['parking']['value']>(null)
  let slow = false
  const { exchange } = mount('home', { parking, toggleParking: () => void (parking.value = slow && !parking.value ? 'full' : null) })
  exchange.submit('Montre la caméra de recul')
  await settled()
  expect(exchange.said.value).toBe('Seulement à moins de 10 km/h')
  slow = true
  for (let i = 0; i < 2; i++) {
    exchange.submit('Montre la caméra de recul')
    await settled()
    expect(parking.value).toBe('full')
  }
})

test('a black screen does not listen', async () => {
  const { exchange, closes } = mount('off')
  await exchange.start()
  expect(steps).toEqual([])
  expect(closes()).toBe(1)
})

test('asks for the microphone last, and again after a failure', async () => {
  const { exchange } = mount()
  isBusy = true
  await exchange.start()
  expect(exchange.phase.value).toBe('problem')
  isBusy = false
  await exchange.start()
  expect(exchange.phase.value).toBe('listening')
  expect(steps).toEqual(['module', 'microphone', 'module', 'microphone'])
})

test('the model is told the pages by the names they have now', () => {
  usePreferences().assistantEngine = 'online'
  const { exchange } = mount()
  usePages().value[0]!.name = 'Circuit'
  exchange.submit('Bonjour')
  FakeSocket.opened[0]!.onopen!()
  const start = JSON.parse(FakeSocket.opened[0]!.sent[0] as string) as Extract<AssistantRequest, { type: 'start' }>
  expect(JSON.stringify(start.tools)).toContain('Données : Circuit')
})

test('when the network fails, what was just said is given to the engine on board', async () => {
  const { exchange, searches, started } = mount()
  await exchange.start()
  const [relay] = FakeSocket.opened
  relay!.onopen!()
  relay!.tell({ type: 'ready' })
  const sounds = [new ArrayBuffer(2), new ArrayBuffer(4)]
  for (const data of sounds) ears.port.onmessage!({ data })
  relay!.onclose!()

  expect(exchange.onBoard.value).toBe(true)
  const [engine] = FakeWorker.opened
  expect(engine!.asked.flatMap(asked => ('sound' in asked ? [asked.sound] : []))).toEqual(sounds)

  // A place may go on after a breath: only a long pause ends it.
  engine!.tell({ text: 'Emmène-moi à Melun', pause: 'short' })
  expect(engine!.asked.at(-1)).not.toHaveProperty('finish')
  engine!.tell({ text: 'Emmène-moi à Melun', pause: 'long' })
  expect(engine!.asked.at(-1)).toEqual({ finish: 'again' })
  engine!.tell({ text: 'Emmène-moi à Melun.', pause: 'over' })
  searches[0]!.found([melun])
  await settled()
  expect(started).toEqual(['Melun'])
  expect(exchange.phase.value).toBe('done')
})

test('a plain order is done at the first pause, once', async () => {
  usePreferences().assistantEngine = 'onboard'
  const { exchange } = mount()
  await exchange.start()
  ears.port.onmessage!({ data: new ArrayBuffer(2) })
  const [engine] = FakeWorker.opened
  for (const pause of ['none', 'short', 'long', 'over'] as const) engine!.tell({ text: 'Nord en haut', pause })
  await settled()
  expect(usePreferences().mapOrientation).toBe('north')
  expect(exchange.phase.value).toBe('done')
  expect(engine!.asked.filter(asked => 'finish' in asked)).toEqual([{ finish: 'now' }])
})
