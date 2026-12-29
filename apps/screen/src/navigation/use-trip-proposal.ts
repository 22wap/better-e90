import { computed, onScopeDispose, ref, shallowRef, type Ref } from 'vue'
import { useNavigation, type Route } from '.'
import { usePosition } from '../device'
import { usePreferences } from '../preferences/preferences'
import { useStage } from '../stage/stage'
import { metresBetween } from './geometry'
import { usualWay, type Usual } from './trip-proposal'
import { CONFIRMED_MS, useStartQuestion } from './use-start-question'

/** Metres driven since the road was computed, after which it is asked for again from where the car is. */
const STALE_AFTER = 150

/** The usual trip proposed at the start, and the road there once it is known. */
export function useTripProposal(ready: Readonly<Ref<boolean>>) {
  const { destination, start, roadTo } = useNavigation()
  const { position } = usePosition()
  const { mode } = useStage()
  const preferences = usePreferences()

  const road = shallowRef<Route | null>(null)
  let request: AbortController | null = null
  const started = ref<Usual | null>(null)
  let farewell: ReturnType<typeof setTimeout> | undefined

  const way = computed(() => {
    const { home, work, tripProposal } = preferences
    if (tripProposal === 'off' || !home || !work) return null
    return position.value ? usualWay(position.value, home, work) : undefined
  })
  const startsAlone = computed(() => preferences.tripProposal === 'start')

  const { proposal, clear, accept, refuse } = useStartQuestion({
    way,
    startsAlone,
    ready,
    accept(to) {
      const from = road.value?.points[0]
      const here = position.value
      const fresh = from && here && metresBetween(from, [here.longitude, here.latitude]) < STALE_AFTER
      start(preferences[to]!, fresh ? road.value! : undefined)
      started.value = to
      clearTimeout(farewell)
      farewell = setTimeout(() => (started.value = null), CONFIRMED_MS)
    },
    changed(next) {
      request?.abort()
      if (!next) return
      road.value = null
      const { signal } = (request = new AbortController())
      // Without a road the question stands all the same.
      roadTo(preferences[next.to]!, signal).then(
        found => {
          if (!signal.aborted) road.value = found
        },
        () => {},
      )
    },
  })
  onScopeDispose(() => clearTimeout(farewell))

  return {
    proposal,
    /** Said for a moment after the trip has started. Not when rolling: the guidance takes the place at once. */
    confirmed: computed(() => (destination.value && mode.value !== 'drive' && clear.value ? started.value : null)),
    road,
    startsAlone,
    accept,
    refuse,
  }
}
