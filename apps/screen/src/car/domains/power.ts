import { computed } from 'vue'
import { useCar, useSignal } from '../car'

/** Ignition: what the key is doing and whether the car is awake. */
export function useIgnition() {
  const terminal = useSignal('power.terminal')
  const awake = useSignal('power.awake')
  return {
    terminal,
    /** null: the car is not saying, which is not the same as asleep. */
    awake,
    /** Ignition on or engine being started: control units answer. null: the car is not saying. */
    on: computed(() => (terminal.value === null ? null : terminal.value === 'on' || terminal.value === 'cranking')),
  }
}

export const useBattery = () => ({ voltage: useSignal('power.batteryVoltage') })

const twoDigits = (value: number) => String(value).padStart(2, '0')

/** The car's own clock, which is the one to show: the head unit may have no network. `date` and `time` are null until the car has given it once. */
export function useClock() {
  const { clock } = useCar()
  return {
    date: computed(() => clock.value && [clock.value.getFullYear(), clock.value.getMonth() + 1, clock.value.getDate()].map(twoDigits).join('-')),
    time: computed(() => clock.value && `${twoDigits(clock.value.getHours())}:${twoDigits(clock.value.getMinutes())}`),
    /** To count with. */
    now: () => clock.value ?? new Date(),
  }
}
