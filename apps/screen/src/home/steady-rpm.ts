import { computed } from 'vue'
import { useEngine } from '../car'

/** To the nearest ten: the last digit would only flicker. */
export function useSteadyRpm() {
  const { rpm } = useEngine()
  return computed(() => (rpm.value === null ? null : Math.round(rpm.value / 10) * 10))
}
