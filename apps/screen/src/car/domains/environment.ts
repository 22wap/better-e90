import { computed } from 'vue'
import { useCommand, useSignal } from '../car'

export function useOutsideTemperature() {
  return {
    temperature: useSignal('environment.outsideTemperature'),
    iceRisk: useSignal('environment.iceRisk'),
  }
}

/** Intensity in %. */
export function useRain() {
  const intensity = useSignal('environment.rain')
  return { intensity, raining: computed(() => (intensity.value === null ? null : intensity.value > 0)) }
}

export function useWipers() {
  const run = useCommand('environment.wipe')
  return {
    mode: useSignal('environment.wipers'),
    /** Blades moving right now, unlike `mode` which is what the stalk asks for. */
    wiping: useSignal('environment.wiping'),
    washer: useSignal('environment.washer'),
    wipeOnce: () => run({}),
  }
}

/** Brightness and sun in %. */
export function useDaylight() {
  return {
    brightness: useSignal('environment.brightness'),
    sun: useSignal('environment.sun'),
    night: useSignal('environment.night'),
  }
}
