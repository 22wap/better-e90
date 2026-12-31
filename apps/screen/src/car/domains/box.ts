import { signalKeys, signals, type SignalKey, type SignalValue } from '@e90/protocol'
import { computed } from 'vue'
import { useCar } from '../car'
import { frontSensors, rearSensors } from './parking'

export type SignalFamily = 'power' | 'drive' | 'engine' | 'body' | 'lights' | 'climate' | 'environment' | 'trip' | 'alerts' | 'controls' | 'parking'

/** Why a signal is not coming. `fault`: in this state, the car should be giving it. `notFitted`: this car was built without. */
export type Silence = 'fault' | 'notFitted' | 'ignitionOff' | 'asleep'

export type MissingSignals = { silence: Silence; count: number; families: { family: SignalFamily; labels: string[] }[] }

type CarState = { awake: boolean | null; terminal: SignalValue<'power.terminal'> | null }

/** Parking sensors are fitted by the whole bumper: one that is silent among others that speak is broken. */
const bumpers = [rearSensors, frontSensors].map(sensors => sensors.map((name): SignalKey => `parking.${name}`))

function silenceOf(key: SignalKey, missing: readonly SignalKey[], { awake, terminal }: CarState): Silence {
  const { via } = signals[key].source
  if (via === 'box' || key === 'power.awake') return 'fault'
  if (awake === false) return 'asleep'
  // Control units only answer with the ignition on, and the parking sensors only watch then.
  const ignition = terminal === null || terminal === 'on' || terminal === 'cranking'
  const bumper = bumpers.find(keys => keys.includes(key))
  if (!ignition && (via === 'diagnostic' || bumper)) return 'ignitionOff'
  return bumper?.every(other => missing.includes(other)) ? 'notFitted' : 'fault'
}

/** Faults first, then what is silent for a good reason. */
export function sortMissing(missing: readonly SignalKey[], state: CarState): MissingSignals[] {
  return (['fault', 'notFitted', 'ignitionOff', 'asleep'] as const).flatMap(silence => {
    const keys = missing.filter(key => silenceOf(key, missing, state) === silence)
    if (!keys.length) return []
    const families = new Map<SignalFamily, string[]>()
    for (const key of keys) {
      const family = key.slice(0, key.indexOf('.')) as SignalFamily
      families.set(family, [...(families.get(family) ?? []), signals[key].label])
    }
    return [{ silence, count: keys.length, families: [...families].map(([family, labels]) => ({ family, labels })) }]
  })
}

const unitOf = (key: SignalKey) => {
  const { source } = signals[key]
  // 'all' asks every unit at once: it says nothing about one of them.
  return source.via === 'diagnostic' && source.unit !== 'all' ? source.unit : null
}
const units = [...new Set(signalKeys.flatMap(key => unitOf(key) ?? []))]

/** The box between the car and the screen: is it there, and what does it bring. */
export function useBox() {
  const { status, identity, signal, ping, lastValueAt } = useCar()
  const awake = signal('power.awake')
  const terminal = signal('power.terminal')

  // Values change many times a second, the list of those missing hardly ever: keep the same array.
  const missing = computed<SignalKey[]>(before => {
    const now = signalKeys.filter(key => signal(key).value === null)
    return before?.length === now.length && before.every((key, index) => key === now[index]) ? before : now
  })

  return {
    status,
    identity,
    known: signalKeys.length,
    received: computed(() => signalKeys.length - missing.value.length),
    missing: computed(() => sortMissing(missing.value, { awake: awake.value, terminal: terminal.value })),
    /** Control units asked for diagnostics, and those of which nothing comes. */
    units,
    silentUnits: computed(() => {
      const silent = new Set(missing.value)
      return units.filter(unit => signalKeys.every(key => unitOf(key) !== unit || silent.has(key)))
    }),
    ping,
    /** Seconds since the car last said something, null when it never did. */
    silentFor: () => {
      const at = lastValueAt()
      return at === null ? null : (performance.now() - at) / 1000
    },
  }
}
