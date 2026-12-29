import { computed, onScopeDispose, shallowRef, watch } from 'vue'
import { useNavigation, type Place } from '.'
import { useClock, useIgnition } from '../car'
import { usePosition } from '../device'
import { usePreferences } from '../preferences/preferences'
import { useStage } from '../stage/stage'
import { countStart, isNear, refuseStart } from './start-places'
import type { Spot, Usual } from './trip-proposal'
import { CONFIRMED_MS, useStartQuestion } from './use-start-question'

/** Where the car is often started from, asks whether it is home or work, as long as one of them is missing. */
export function usePlaceQuestion() {
  const { describe } = useNavigation()
  const { position } = usePosition()
  const { on } = useIgnition()
  const { date } = useClock()
  const { movement } = useStage()
  const preferences = usePreferences()

  const missing = computed(() => (['home', 'work'] as const).filter(name => !preferences[name]))
  const useful = computed(() => preferences.tripProposal !== 'off' && missing.value.length > 0)
  const parked = computed(() => movement.value === 'parked')

  /** Where to ask during this start. */
  const spot = shallowRef<Spot | null>(null)
  let counted = false
  watch(
    [() => useful.value && position.value, on, parked, date],
    ([here, ignition, standing, day]) => {
      if (ignition === null) return
      if (!ignition || !standing) {
        // Once on its way, where it stops with the ignition on is not where it started from.
        counted = ignition
        spot.value = null
      } else if (!counted && here && day) {
        counted = true
        if ([preferences.home, preferences.work].some(known => known && isNear(known, here))) return
        const { places, ask } = countStart(preferences.startPlaces, here, day)
        preferences.startPlaces = places
        if (ask) spot.value = here
      }
    },
    { immediate: true },
  )
  watch(missing, ({ length }) => {
    spot.value = null
    if (!length) preferences.startPlaces = []
  })

  /** What stands there, once it is known. */
  const place = shallowRef<Place | null>(null)
  let naming: Promise<Place>
  const kept = shallowRef<Usual | null>(null)
  let farewell: ReturnType<typeof setTimeout> | undefined

  async function keep(name: Usual) {
    kept.value = name
    clearTimeout(farewell)
    farewell = setTimeout(() => (kept.value = null), CONFIRMED_MS)
    preferences[name] = await naming
  }

  const { proposal, clear, accept, refuse } = useStartQuestion({
    way: computed(() => (spot.value ? missing.value[0] : null)),
    startsAlone: computed(() => false),
    ready: parked,
    accept: keep,
    changed(next) {
      if (!next) return
      const { longitude, latitude } = spot.value!
      place.value = null
      naming = describe([longitude, latitude], new AbortController().signal)
      void naming.then(found => (place.value = found))
    },
  })
  onScopeDispose(() => clearTimeout(farewell))

  return {
    /** `to`: what the place most likely is. */
    question: proposal,
    /** What else it may be. */
    other: computed(() => missing.value.find(name => name !== proposal.value?.to)),
    place,
    /** Said for a moment. */
    kept: computed(() => (parked.value && clear.value ? kept.value : null)),
    accept,
    keepAs(name: Usual) {
      refuse()
      void keep(name)
    },
    refuse() {
      preferences.startPlaces = refuseStart(preferences.startPlaces, spot.value!)
      refuse()
    },
  }
}
