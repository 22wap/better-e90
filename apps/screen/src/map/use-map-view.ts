import { computed, onBeforeUnmount, onMounted, watch, type Ref } from 'vue'
import { usePosition } from '../device'
import { useNavigation } from '../navigation'
import { usePreferences } from '../preferences/preferences'
import type { Layout } from '../stage/layouts'
import { useStage } from '../stage/stage'
import { createCameraMan, drivingZoom, fit, shift, steadyZoom, type Camera } from './camera'
import { useMapControl } from './map-control'
import type { MapScene, Names } from './map-scene'
import { createRouteLine } from './route-line'
import { createTracker, offset, type Fix, type Pose } from './tracker'

const PARIS: Camera = { longitude: 2.349, latitude: 48.853, zoom: 10.5, bearing: 0, pitch: 0, focusX: 960, focusY: 360 }
/** The map app keeps its left side for its panel. */
const APP_FOCUS = { focusX: 1310, focusY: 470 }
const APP_FRAME = { left: 850, right: 1880, top: 60, bottom: 660 }
const HOME_FRAME = { left: 640, right: 1840, top: 70, bottom: 580 }
const OVERVIEW_ZOOM = 15.5
/** Parked at home: a still picture in the corner, a little turned. */
const RESTING = { zoom: 15.4, bearing: -24, pitch: 45 }
/** Parked in the map app: a plain map to look around. */
const READING = { zoom: 15, bearing: 0, pitch: 0 }
const TILT = 55
/** North up, the road ahead may be anywhere: the car goes up to the middle. */
const NORTH_FOCUS_Y = 380
/** Metres a parked car may seem to move by without the still picture following. */
const RESTING_SLACK = 25
/** Pixels under which a new picture would not be seen, and over which each one counts. Between the two, one frame in two is enough. */
const VISIBLE_SHIFT = 0.5
const FAST_SHIFT = 2.5
const CALM_PERIOD_MS = 30
const MAX_DT = 0.1
const KMH = 3.6
/** Metres of road marked before and after the next manoeuvre. */
const MANEUVER = { before: 45, after: 50 }
const BACK_TO_CAR_MS = 15_000
const HOLD_MS = 550
const HOLD_SLACK = 12

/** Puts the map to life in `container`, with `marker` standing where the car is and `horizon` darkening the far end when tilted. */
export function useMapView(
  container: Readonly<Ref<HTMLElement | null>>,
  marker: Readonly<Ref<SVGElement | null>>,
  horizon: Readonly<Ref<HTMLElement | null>>,
) {
  const stage = useStage()
  const control = useMapControl()
  const navigation = useNavigation()
  const preferences = usePreferences()
  const { position } = usePosition()

  const inApp = computed(() => stage.app.value === 'map')
  const active = computed(() => stage.phase.value !== 'off' && (stage.app.value === null || inApp.value))
  /** At home and parked, the map is scenery: it must not cost a frame. */
  const resting = computed(() => stage.mode.value === 'showroom' && !inApp.value)
  const parked = computed(() => stage.movement.value === 'parked')
  const route = computed(() => navigation.route.value?.points ?? null)
  const line = computed(() => route.value && createRouteLine(route.value))
  const whole = computed(() => route.value && fit(route.value, inApp.value ? APP_FRAME : HOME_FRAME, OVERVIEW_ZOOM))
  const names = computed((): Names => {
    if (resting.value) return 'none'
    return navigation.destination.value && control.view.value === 'follow' && !parked.value ? 'few' : 'all'
  })
  const next = computed(() => navigation.progress.value?.next ?? null)

  const tracker = createTracker()
  const cameraMan = createCameraMan()
  let scene: MapScene | null = null
  let loading = false
  let disposed = false
  let followed: Fix | null = null
  let pose: Pose | null = null
  let zoom: number | null = null
  let drawn: Camera | null = null
  let drawnAt = 0
  let drawnLine: typeof line.value = null
  let drivenStale = true
  let frame = 0
  let last = 0
  const fingers = new Set<number>()
  let holding: { x: number; y: number; timer: ReturnType<typeof setTimeout> } | null = null
  let returning: ReturnType<typeof setTimeout> | undefined

  const seconds = () => performance.now() / 1000

  function wake() {
    if (scene && active.value) frame ||= requestAnimationFrame(step)
  }

  function target(): Camera {
    if (!pose) return { ...PARIS, ...focus() }
    const place = { longitude: pose.longitude, latitude: pose.latitude }
    if (control.view.value === 'overview' && whole.value) return whole.value
    if (resting.value) return { ...place, ...RESTING, ...focus() }
    const byHand = control.zoom.value
    if (inApp.value && parked.value) return { ...place, ...READING, zoom: READING.zoom + byHand, ...focus() }
    zoom = steadyZoom(zoom, drivingZoom(followed!.speed * KMH, navigation.progress.value?.nextDistance ?? null))
    const north = preferences.mapOrientation === 'north'
    return {
      ...place,
      zoom: zoom + byHand,
      bearing: north ? 0 : (pose.heading ?? 0),
      pitch: preferences.mapTilt && !north ? TILT : 0,
      ...focus(),
    }
  }

  function focus(): Pick<Camera, 'focusX' | 'focusY'> {
    const { focusX, focusY }: Pick<Layout, 'focusX' | 'focusY'> = inApp.value ? APP_FOCUS : stage.layout
    return { focusX, focusY: preferences.mapOrientation === 'north' ? Math.min(focusY, NORTH_FOCUS_Y) : focusY }
  }

  function step(now: number) {
    frame = 0
    if (!scene || !active.value) return
    const dt = Math.min(MAX_DT, last ? (now - last) / 1000 : 0)
    pose = tracker.at(seconds())
    const led = control.view.value !== 'free' && fingers.size === 0
    if (led) {
      const view = cameraMan.step(target(), dt)
      const moved = drawn ? shift(drawn, view) : Infinity
      const due = moved > FAST_SHIFT || (moved > VISIBLE_SHIFT && now - drawnAt > CALM_PERIOD_MS)
      const arrived = moved > 0 && cameraMan.settled && !pose?.moving
      if (due || arrived) {
        scene.look(view)
        drawn = view
        drawnAt = now
      }
    }
    if (drivenStale) drawDriven()
    placeMarker()
    const moving = pose?.moving || (led && !cameraMan.settled)
    last = moving ? now : 0
    if (moving) wake()
  }

  function drawDriven() {
    drivenStale = false
    const progress = navigation.progress.value
    if (line.value) scene!.setDriven(progress ? line.value.driven(progress.next.at, progress.nextDistance) : 0)
  }

  function placeMarker() {
    if (!scene || !pose || !marker.value || !horizon.value) return
    const { x, y } = scene.onScreen([pose.longitude, pose.latitude])
    const { bearing, pitch } = scene.camera(x, y)
    const place = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`
    const turned = `rotateZ(${((pose.heading ?? 0) - bearing).toFixed(1)}deg)`
    marker.value.style.transform = `${place} rotateX(${pitch.toFixed(1)}deg) ${turned}`
    horizon.value.style.opacity = (pitch / TILT).toFixed(2)
  }

  /** The hand or another view had the map: leave from what is on screen. */
  function leave() {
    if (!scene) return
    const { focusX, focusY } = focus()
    cameraMan.glideFrom(scene.camera(focusX, focusY))
    wake()
  }

  function planReturn() {
    clearTimeout(returning)
    const wanted = control.view.value !== 'follow' && (!inApp.value || !parked.value)
    if (wanted) returning = setTimeout(() => (fingers.size ? planReturn() : control.follow()), BACK_TO_CAR_MS)
  }

  async function load() {
    if (loading || !active.value) return
    loading = true
    // Megabytes of map engine: they must not hold back the first picture of the screen.
    const { createMapScene } = await import('./map-scene')
    const created = await createMapScene(container.value!, target(), {
      drawn: placeMarker,
      handled() {
        if (control.view.value !== 'free') control.release()
        planReturn()
      },
    })
    if (disposed) return created.dispose()
    scene = created
    watch([line, () => next.value?.at], drawRoute, { immediate: true })
    watch([route, control.picked], drawPins, { immediate: true })
    watch(names, scene.setNames, { immediate: true })
    cameraMan.cut()
    wake()
  }

  function drawRoute() {
    if (line.value !== drawnLine) scene!.setRoute(route.value)
    drawnLine = line.value
    const marked = line.value && next.value && next.value.maneuver !== 'arrive' && next.value.maneuver !== 'depart'
    scene!.setManeuver(marked ? line.value!.around(next.value!.at, MANEUVER.before, MANEUVER.after) : null)
  }

  function drawPins() {
    const place = route.value?.at(-1) ?? control.picked.value
    scene!.setPins(place ? [place] : [])
  }

  watch(
    [position, resting],
    ([fix]) => {
      if (!fix) return
      const first = !followed
      if (!first && resting.value) {
        const { east, north } = offset(followed!, fix)
        if (Math.hypot(east, north) < RESTING_SLACK) return
      }
      followed = resting.value ? { ...fix, speed: 0 } : fix
      tracker.update(followed, seconds())
      if (first) cameraMan.cut()
      wake()
    },
    { immediate: true },
  )
  watch([control.view, inApp], leave)
  watch(route, () => control.view.value === 'overview' && leave())
  watch([control.view, inApp, parked], planReturn)
  watch(control.zoom, (steps, before) => {
    if (control.view.value === 'follow') return wake()
    control.release()
    scene?.zoomBy(steps - before)
  })
  watch([line, navigation.progress], () => {
    drivenStale = true
    wake()
  })
  watch([stage.mode, parked, () => preferences.mapOrientation, () => preferences.mapTilt], wake)
  watch(active, on => {
    if (!on) return
    cameraMan.cut()
    void load()
    wake()
  })

  onMounted(() => {
    stage.onLayout(wake)
    void load()
  })
  onBeforeUnmount(() => {
    disposed = true
    cancelAnimationFrame(frame)
    clearTimeout(returning)
    release()
    scene?.dispose()
  })

  function release() {
    clearTimeout(holding?.timer)
    holding = null
  }

  return {
    /** The map cannot be dragged from under the car while it is only guessed. */
    resting,
    estimated: computed(() => position.value?.source !== 'satellites'),
    /** Without a direction there is a place, but no arrow. */
    heading: computed(() => position.value?.heading ?? followed?.heading ?? null),
    located: computed(() => position.value !== null || followed !== null),
    credited: computed(() => inApp.value || stage.mode.value === 'guide'),
    press(event: PointerEvent) {
      fingers.add(event.pointerId)
      release()
      if (!inApp.value || fingers.size > 1) return
      const { offsetX: x, offsetY: y } = event
      const timer = setTimeout(() => scene && control.pick(scene.onMap(x, y)), HOLD_MS)
      holding = { x, y, timer }
    },
    drag(event: PointerEvent) {
      if (holding && Math.hypot(event.offsetX - holding.x, event.offsetY - holding.y) > HOLD_SLACK) release()
    },
    lift(event: PointerEvent) {
      release()
      if (fingers.delete(event.pointerId) && !fingers.size && control.view.value !== 'free') leave()
    },
  }
}
