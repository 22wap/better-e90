import { computed } from 'vue'
import { useAlerts } from '../car'

/** Doors, bonnet and boot, belts, handbrake: each has a telltale and a notification of its own. */
const watchedHere = new Set([14, 15, 16, 17, 18, 19, 46, 55, 91, 715, 716])

/** All the others. Most severe first. */
export function useCountedAlerts() {
  const { list } = useAlerts()
  return computed(() => list.value?.filter(({ number }) => !watchedHere.has(number)) ?? [])
}
