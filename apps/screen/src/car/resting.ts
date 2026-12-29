import type { SignalKey } from '@e90/protocol'
import { computed, type ComputedRef } from 'vue'
import type { Car, SignalRef } from './car'

/** What `read` gives, standing still while `resting`: whatever changes meanwhile wakes nobody. */
export const heldWhile = <T>(resting: () => boolean, read: () => T): ComputedRef<T> =>
  computed(before => (before !== undefined && resting() ? before : read()))

/** The same car, for what stays alive out of sight. */
export function restingCar(car: Car, resting: () => boolean): Car {
  const held = new Map<SignalKey, SignalRef<SignalKey>>()
  return {
    ...car,
    signal(key) {
      const source = car.signal(key)
      if (!held.has(key)) held.set(key, heldWhile(resting, () => source.value))
      return held.get(key) as typeof source
    },
  }
}
