import { computed } from 'vue'
import { frontSensors, rearSensors, useParkingSensors, type Distance } from '../car'
import type { End } from './beeps'
import { figureOf, litSteps, mostConcerned, steadyDistance, zoneOfSteps } from './steps'

/** What stands around the car, ready to be drawn. Distances come ten times a second: each value here changes only when the picture does. */
export function useObstacles() {
  const { rear, front, nearest: distance } = useParkingSensors()
  const at = (end: End, names: readonly string[], distances: typeof rear) =>
    names.map((name, rank) => {
      const lit = computed<number>(before => litSteps(distances[rank]!.value, before ?? 0))
      return { name, end, rank, side: rank < names.length / 2 ? ('left' as const) : ('right' as const), distance: distances[rank]!, fitted: computed(() => distances[rank]!.value !== null), lit }
    })
  const sensors = [...at('rear', rearSensors, rear), ...at('front', frontSensors, front)]

  const concerned = computed<number | null>(before => mostConcerned(sensors.map(({ distance, lit }) => ({ distance: distance.value, lit: lit.value })), before ?? null))
  const zone = computed(() => (concerned.value === null ? 'clear' : zoneOfSteps(sensors[concerned.value]!.lit.value)))
  const written = computed<Distance>(before => (concerned.value === null ? null : steadyDistance(distance.value!, before ?? null)))

  return {
    sensors,
    /** False without any sensor: nothing can be said of what is around. */
    fitted: computed(() => sensors.some(({ fitted }) => fitted.value)),
    /** The one the figure is about. null with nothing near. */
    concerned: computed(() => (concerned.value === null ? null : sensors[concerned.value]!)),
    zone,
    figure: computed(() => (written.value === null ? null : figureOf(written.value, zone.value))),
  }
}

export type Obstacles = ReturnType<typeof useObstacles>
