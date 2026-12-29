import { computed } from 'vue'
import { useAlerts } from '../car'

/** Doors, bonnet and boot, belts, handbrake: the screen watches them by itself, with a telltale and a notification of their own. */
const watchedHere = new Set([14, 15, 16, 17, 18, 19, 46, 55, 91, 715, 716])

/** What only the car can tell. Most severe first. */
export function useCountedAlerts() {
  const { list } = useAlerts()
  return computed(() => list.value?.filter(({ number }) => !watchedHere.has(number)) ?? [])
}
