import type { Position } from '@e90/protocol'
import { ref, shallowRef, watch, type Ref } from 'vue'
import { createTracker } from './tracker'
import type { Doubt, Navigation, NavigationStatus, Place, PlaceFinder, Point, Progress, Route, RouteEngine, RouteOptions } from './types'

/** Between two requests made without being asked: leaving the road again and again must not flood the engine. */
const REQUEST_EVERY_MS = 10_000
const FIRST_RETRY_MS = 15_000
const LONGEST_RETRY_MS = 120_000
const ARRIVED_MS = 8000
/** After such a break one is likely parked near the destination: guiding there again would be a nuisance. */
const FORGET_AFTER_MS = 4 * 3_600_000
const SAVE_EVERY_MS = 60_000

/** A destination on its way, and the date when it was last being followed. */
export type Trip = { place: Place; seenAt: number }

export type GuidanceNeeds = {
  engine: RouteEngine
  finder: PlaceFinder
  position: Readonly<Ref<Position | null>>
  options(): RouteOptions
  /** Tells the head unit which road is followed, null when none is. */
  followRoute(points: Point[] | null): void
  /** What survives a reload. */
  trip: { load(): Trip | null; save(trip: Trip | null): void }
  started(place: Place): void
  /** Milliseconds that only go forward: the head unit sets its clock right while driving. */
  now(): number
  /** The date of the machine, for what is found again after a reload. */
  today(): number
  /** The time the driver sees, for the arrival: it need not be that of the machine. */
  clock(): Date
}

export const samePlace = (a: Place, b: Place) => a.longitude === b.longitude && a.latitude === b.latitude

export function createGuidance({ engine, finder, position, options, followRoute, trip, started, now, today, clock }: GuidanceNeeds) {
  const status = ref<NavigationStatus>('idle')
  const doubt = ref<Doubt | null>(position.value ? null : 'noPosition')
  const destination = shallowRef<Place | null>(null)
  const previewed = shallowRef<Place | null>(null)
  const route = shallowRef<Route | null>(null)
  const progress = shallowRef<Progress | null>(null)

  let tracker: ReturnType<typeof createTracker> | null = null
  let request: AbortController | null = null
  let waitingForPosition = false
  let requestedAt = -Infinity
  let retryAt = Infinity
  let retryDelay = FIRST_RETRY_MS
  let seenAt = now()
  let farewell: ReturnType<typeof setTimeout> | undefined

  function reset() {
    clearTimeout(farewell)
    request?.abort()
    request = null
    waitingForPosition = false
    retryAt = Infinity
    retryDelay = FIRST_RETRY_MS
    tracker = null
    destination.value = null
    previewed.value = null
    route.value = null
    progress.value = null
    if (doubt.value === 'offRoad') doubt.value = null
    status.value = 'idle'
  }

  const roadFrom = (here: Position, place: Place, signal: AbortSignal) =>
    engine.route([here.longitude, here.latitude], here.heading, [place.longitude, place.latitude], options(), signal)

  /** `quietly`: a new attempt after a failure, that the driver did not ask for. */
  async function compute(quietly = false) {
    const place = destination.value ?? previewed.value
    if (!place) return
    if (!quietly) status.value = 'computing'
    const here = position.value
    waitingForPosition = here === null
    if (!here) return
    request?.abort()
    const { signal } = (request = new AbortController())
    requestedAt = now()
    retryAt = Infinity
    try {
      const found = await roadFrom(here, place, signal)
      if (signal.aborted) return
      request = null
      retryDelay = FIRST_RETRY_MS
      route.value = found
      if (destination.value) follow(found)
      else status.value = 'ready'
    } catch {
      if (signal.aborted) return
      request = null
      status.value = 'failed'
      retryAt = now() + retryDelay
      retryDelay = Math.min(LONGEST_RETRY_MS, retryDelay * 2)
    }
  }

  function follow(found: Route) {
    tracker = createTracker(found)
    progress.value = null
    followRoute(found.points)
    status.value = 'guiding'
    if (position.value) advance(position.value)
  }

  function advance(here: Position) {
    if (!tracker) return
    const { progress: next, onRoad, lost, arrived } = tracker.update(here, now() / 1000, clock())
    doubt.value = onRoad ? null : 'offRoad'
    if (arrived) return arrive(next)
    if (onRoad) {
      progress.value = next
      if (status.value === 'guiding') return
      // Back on the road by itself while another one was being looked for.
      request?.abort()
      request = null
      retryAt = Infinity
      status.value = 'guiding'
    } else if (lost && status.value === 'guiding' && now() - requestedAt >= REQUEST_EVERY_MS) void compute()
  }

  function arrive(last: Progress) {
    request?.abort()
    tracker = null
    progress.value = last
    status.value = 'arrived'
    followRoute(null)
    trip.save(null)
    farewell = setTimeout(reset, ARRIVED_MS)
  }

  function stop() {
    if (destination.value && status.value !== 'arrived') {
      followRoute(null)
      trip.save(null)
    }
    reset()
  }

  function keepAlive(place: Place) {
    if (now() - seenAt > FORGET_AFTER_MS) return stop()
    if (now() - seenAt < SAVE_EVERY_MS) return
    seen(place)
  }

  function seen(place: Place) {
    seenAt = now()
    trip.save({ place, seenAt: today() })
  }

  watch(
    position,
    here => {
      if (!here) return void (doubt.value = 'noPosition')
      if (doubt.value === 'noPosition') doubt.value = null
      if (destination.value && status.value !== 'arrived') keepAlive(destination.value)
      if (waitingForPosition) void compute()
      else advance(here)
      if (now() >= retryAt) void compute(true)
    },
    { flush: 'sync' },
  )

  // Another choice of roads is for the current trip too.
  watch(
    () => Object.values(options()),
    () => {
      if (status.value !== 'idle' && status.value !== 'arrived') void compute()
    },
  )

  const saved = trip.load()
  if (saved && today() - saved.seenAt <= FORGET_AFTER_MS) {
    destination.value = saved.place
    void compute()
  }

  const navigation: Navigation = {
    status,
    doubt,
    destination,
    previewed,
    route,
    progress,
    preview(place) {
      stop()
      previewed.value = place
      void compute()
    },
    start(place, known) {
      const looked = !known && previewed.value && samePlace(previewed.value, place) ? status.value : null
      if (!looked) stop()
      previewed.value = null
      destination.value = place
      seen(place)
      started(place)
      if (known) route.value = known
      if (route.value) follow(route.value)
      else if (looked !== 'computing') void compute()
    },
    retry: () => void compute(),
    stop,
    roadTo: async (place, signal) => {
      if (!position.value) throw new Error('No position yet')
      return roadFrom(position.value, place, signal)
    },
    find: finder.find,
    describe: finder.describe,
  }

  return {
    navigation,
    /** For a head unit that has just come back, and knows nothing. */
    announce: () => followRoute(destination.value && status.value !== 'arrived' ? (route.value?.points ?? null) : null),
  }
}
