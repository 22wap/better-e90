import { computed } from 'vue'
import { useSignal } from '../car'

/** Ignition: what the key is doing and whether the car is awake. */
export function useIgnition() {
  const terminal = useSignal('power.terminal')
  const awake = useSignal('power.awake')
  return {
    terminal,
    awake: computed(() => awake.value === true),
    /** Ignition on or engine being started: control units answer. */
    on: computed(() => terminal.value === 'on' || terminal.value === 'cranking'),
    /** Which of the car's keys is in use, 0 for none. */
    keyNumber: useSignal('power.keyNumber'),
  }
}

export function useBattery() {
  return {
    voltage: useSignal('power.batteryVoltage'),
    current: useSignal('power.batteryCurrent'),
    temperature: useSignal('power.batteryTemperature'),
  }
}

export function useAlternator() {
  return {
    load: useSignal('power.alternatorLoad'),
    current: useSignal('power.alternatorCurrent'),
  }
}

/** The car's own clock, which is the one to show: the head unit may have no network. */
export function useClock() {
  const clock = useSignal('power.clock')
  return {
    date: computed(() => clock.value?.slice(0, 10) ?? null),
    time: computed(() => clock.value?.slice(11, 16) ?? null),
    /** The same, to count with. */
    now: computed(() => (clock.value === null ? null : new Date(clock.value))),
  }
}
