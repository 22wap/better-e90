import { computed, onScopeDispose, ref, shallowRef, watch } from 'vue'
import { useNavigation, type Route } from '.'
import { useIgnition } from '../car'
import { usePosition, useProjection } from '../device'
import { usePreferences } from '../preferences/preferences'
import { useStage } from '../stage/stage'
import { metresBetween } from './geometry'
import { createTripProposal, usualWay, type Proposal, type ProposalInput, type Usual } from './trip-proposal'

/** Metres driven since the road was computed, after which it is asked for again from where the car is. */
const STALE_AFTER = 150
const CONFIRMED_MS = 2500

/** The usual trip proposed at the start, and the road there once it is known. */
export function useTripProposal() {
  const { destination, start, roadTo } = useNavigation()
  const { position } = usePosition()
  const { terminal, on, awake } = useIgnition()
  const { shown: phoneOnTop } = useProjection()
  const { phase, mode, movement } = useStage()
  const preferences = usePreferences()

  const proposal = shallowRef<Proposal | null>(null)
  const road = shallowRef<Route | null>(null)
  let request: AbortController | null = null
  let runsOut: ReturnType<typeof setTimeout> | undefined
  const started = ref<Usual | null>(null)
  let farewell: ReturnType<typeof setTimeout> | undefined

  const machine = createTripProposal(to => {
    const from = road.value?.points[0]
    const here = position.value
    const fresh = from && here && metresBetween(from, [here.longitude, here.latitude]) < STALE_AFTER
    start(preferences[to]!, fresh ? road.value! : undefined)
    started.value = to
    clearTimeout(farewell)
    farewell = setTimeout(() => (started.value = null), CONFIRMED_MS)
  })

  const way = computed(() => {
    const { home, work, tripProposal } = preferences
    if (tripProposal === 'off' || !home || !work) return null
    return position.value ? usualWay(position.value, home, work) : undefined
  })
  const startsAlone = computed(() => preferences.tripProposal === 'start')

  const input = (): ProposalInput => ({
    lit: phase.value !== 'off',
    ignition: terminal.value === null ? null : on.value,
    parked: movement.value === 'parked',
    visible: awake.value && phase.value === 'home' && mode.value !== 'plan' && !phoneOnTop.value,
    guided: destination.value !== null,
    way: way.value,
    startsAlone: startsAlone.value,
  })

  function show(next: Proposal | null) {
    if (next === proposal.value) return
    clearTimeout(runsOut)
    request?.abort()
    proposal.value = next
    if (!next) return
    runsOut = setTimeout(() => update(next.until), next.until - performance.now())
    road.value = null
    const { signal } = (request = new AbortController())
    // Without a road the question stands all the same.
    roadTo(preferences[next.to]!, signal).then(
      found => {
        if (!signal.aborted) road.value = found
      },
      () => {},
    )
  }
  const update = (now: number) => show(machine.update(input(), now))

  watch(() => Object.values(input()), () => update(performance.now()), { immediate: true })
  onScopeDispose(() => {
    show(null)
    clearTimeout(farewell)
  })

  return {
    proposal,
    /** Said for a moment after the trip has started. Not when rolling: the guidance takes the place at once. */
    confirmed: computed(() => (destination.value && mode.value !== 'drive' ? started.value : null)),
    road,
    startsAlone,
    accept() {
      machine.accept()
      show(null)
    },
    refuse() {
      machine.refuse()
      show(null)
    },
  }
}
