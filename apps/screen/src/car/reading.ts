import type { AnyValue } from '@e90/protocol'
import { computed, inject, onScopeDispose, watch, type InjectionKey, type Ref } from 'vue'
import { useCar } from './car'
import { useEngine, useTurbo } from './domains/engine'
import { History } from './history'
import { readings, type DerivedKey, type ReadingKey } from './reading-catalogue'

/**
 * Any value of the car by its key, for the views that let the driver choose what they show.
 * Everywhere else, the composables of `domains/` are the way.
 */
export type Readings = {
  value(key: ReadingKey): Readonly<Ref<AnyValue | null>>
  /** Only the keys being recorded have one. */
  history(key: ReadingKey): History
}

/** Seconds, on the clock of every history. */
export const readingTime = () => performance.now() / 1000

/** `recorded`: the numbers to remember, from now on and whatever is on screen. One per screen. */
export function createReadings(recorded: () => Iterable<ReadingKey>): Readings {
  const car = useCar()
  const { boost, boostTarget } = useTurbo()
  const { powerCh } = useEngine()
  const derived: Record<DerivedKey, Readonly<Ref<number | null>>> = { 'engine.boost': boost, 'engine.boostAim': boostTarget, 'engine.powerCh': powerCh }
  const value = (key: ReadingKey): Readonly<Ref<AnyValue | null>> => (key in derived ? derived[key as DerivedKey] : car.signal(key as Exclude<ReadingKey, DerivedKey>))

  const recordings = new Map<ReadingKey, { history: History; stop: () => void }>()

  function start(key: ReadingKey) {
    const history = new History(readings[key].hz)
    const source = value(key) as Readonly<Ref<number | null>>
    // Sync: each sample is dated when it arrives.
    const stop = watch(source, next => history.push(readingTime(), next), { immediate: true, flush: 'sync' })
    recordings.set(key, { history, stop })
  }

  // Sync: a widget added to a page finds its history when it is created.
  watch(
    computed(() => new Set(recorded())),
    keys => {
      for (const [key, { stop }] of recordings) {
        if (keys.has(key)) continue
        stop()
        recordings.delete(key)
      }
      for (const key of keys) if (!recordings.has(key)) start(key)
    },
    { immediate: true, flush: 'sync' },
  )
  onScopeDispose(() => recordings.forEach(({ stop }) => stop()))

  return { value, history: key => recordings.get(key)!.history }
}

export const readingsKey: InjectionKey<Readings> = Symbol('readings')

export function useReadings(): Readings {
  const found = inject(readingsKey)
  if (!found) throw new Error('No readings provided')
  return found
}
