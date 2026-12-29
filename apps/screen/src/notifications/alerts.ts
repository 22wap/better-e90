import { computed } from 'vue'
import { useAlerts } from '../car'

/** Doors, bonnet and boot: the 3D car shows them, and one notification of their own covers them all. */
const openingAlerts = new Set([14, 15, 16, 17, 18, 19, 715, 716])

/** What the car warns about, openings aside. Most severe first. */
export function useCountedAlerts() {
  const { list } = useAlerts()
  return computed(() => list.value?.filter(({ number }) => !openingAlerts.has(number)) ?? [])
}
