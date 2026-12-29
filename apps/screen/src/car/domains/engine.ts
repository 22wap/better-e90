import { computed } from 'vue'
import { useSignal, type SignalRef } from '../car'

const KW_PER_CH = 0.73549875

export function useEngine() {
  const state = useSignal('engine.state')
  const power = useSignal('engine.power')
  return {
    running: computed(() => state.value === 'running'),
    rpm: useSignal('engine.rpm'),
    powerCh: computed(() => (power.value === null ? null : power.value / KW_PER_CH)),
  }
}

export const useCoolant = () => ({ temperature: useSignal('engine.coolantTemperature') })

export const useOil = () => ({ temperature: useSignal('engine.oilTemperature') })

/** What a boost gauge shows: bar above the air outside. The car gives absolute pressures, in hPa. */
export function useTurbo() {
  const outside = useSignal('environment.pressure')
  const relative = (absolute: SignalRef<'engine.boostPressure' | 'engine.boostTarget'>) =>
    computed(() => (absolute.value === null || outside.value === null ? null : (absolute.value - outside.value) / 1000))
  return { boost: relative(useSignal('engine.boostPressure')), boostTarget: relative(useSignal('engine.boostTarget')) }
}
