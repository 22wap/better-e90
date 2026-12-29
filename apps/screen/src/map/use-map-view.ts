import { computed, getCurrentScope, onBeforeUnmount, onMounted, watch, type Ref } from 'vue'
import { useDangers } from '../danger'
import { usePosition } from '../device'
import { useNavigation, type Point } from '../navigation'
import { usePreferences } from '../preferences/preferences'
import { showsMap, type Layout } from '../stage/layouts'
import { useStage } from '../stage/stage'
import { createCameraMan, drivingZoom, fit, shift, steadyZoom, type Camera } from './camera'
import { HAND_SLACK, useMapControl } from './map-control'
import type { MapScene, Names } from './map-scene'
import { createRhythm } from './rhythm'
import { createRouteLine } from './route-line'
import { createTracker, offset, type Fix, type Pose } from './tracker'

const PARIS: Camera = { longitude: 2.349, latitude: 48.853, zoom: 10.5, bearing: 0, pitch: 0, focusX: 960, focusY: 360 }
/** The panel to choose a place keeps the left side, the buttons of the map the right one. */
const PLAN_FRAME = { left: 800, right: 1770, top: 90, bottom: 660 }
const DRIVE_FRAME = { left: 760, right: 1770, top: 110, bottom: 560 }
const OVERVIEW_ZOOM = 15.5
/** Parked at home: a still picture in the corner, a little turned. */
const RESTING = { zoom: 15.4, bearing: -24, pitch: 45 }
/** Choosing a place: a plain map to look around. */
const READING_ZOOM = 15
const TILT = 55
/** North up, the road ahead may be anywhere: the car goes up to the middle. */
const NORTH_FOCUS_Y = 380
/** In the middle of what the keyboard leaves of the map. */
const COVERED_FOCUS_Y = 120
/** Metres a parked car may seem to move by without the still picture following. */
const RESTING_SLACK = 25
/** Pixels: under a hand, only the marker moves, as gently as the car. */
const CALM_SHIFT = 1
const MAX_DT = 0.1
const KMH = 3.6
/** Metres of road marked before and after the next manoeuvre. */
const MANEUVER = { before: 45, after: 50 }
const BACK_TO_CAR_MS = 15_000
const HOLD_MS = 550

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
  const { marks: dangers } = useDangers()

  const planning = computed(() => stage.mode.value === 'plan')
  const active = computed(() => stage.phase.value !== 'off' && stage.app.value === null)
  /** At home and parked, the map is scenery: it must not cost a frame. */
  const resting = computed(() => stage.mode.value === 'showroom')
  /** Beside the car, the map is not moved by hand: touching it opens it. */
  const beside = computed(() => resting.value || stage.mode.value === 'split')
  const route = computed(() => navigation.route.value?.points ?? null)
  const line = computed(() => route.value && createRouteLine(route.value))
  const place = computed((): Point | null => {
    const target = navigation.previewed.value ?? navigation.destination.value
    return target && [target.longitude, target.latitude]
  })
  /** Until the road is known, where one is and where one goes. */
  const ends = computed((): Point[] | null => {
    if (route.value) return route.value
    return place.value && position.value && [[position.value.longitude, position.value.latitude], place.value]
  })
  const whole = computed(() => ends.value && fit(ends.value, planning.value ? PLAN_FRAME : DRIVE_FRAME, OVERVIEW_ZOOM))
  const names = computed((): Names => (navigation.destination.value && control.view.value === 'follow' && !planning.value ? 'few' : 'all'))
  const next = computed(() => navigation.progress.value?.next ?? null)

  const tracker = createTracker()
  const cameraMan = createCameraMan()
  const rhythm = createRhythm()
  const scope = getCurrentScope()!
  let scene: MapScene | null = null
  let loading = false
  let disposed = false
  /** The first complete picture is there. */
  let complete = false
  let followed: Fix | null = null
  let pose: Pose | null = null
  let zoom: number | null = null
  let drawn: Camera | null = null
  let drawnLine: typeof line.value = null
  let drivenStale = true
  let frame = 0
  let last = 0
  const fingers = new Set<number>()
  /** A finger that has not moved since it came down. */
  let holding: { x: number; y: number; timer?: ReturnType<typeof setTimeout> } | null = null
  let returning: ReturnType<typeof setTimeout> | undefined

  /** The map goes where it is led, unless a hand has it. */
  const led = () => control.view.value !== 'free' && fingers.size === 0

  function wake() {
    if (!scene || !active.value) return
    if (led()) scene.hold(true)
    frame ||= requestAnimationFrame(step)
  }

  function target(): Camera {
    if (!pose) return { ...PARIS, ...focus() }
    const here = { longitude: pose.longitude, latitude: pose.latitude }
    if (control.view.value === 'overview' && whole.value) return whole.value
    if (resting.value) return { ...here, ...RESTING, ...focus() }
    const byHand = control.zoom.value
    if (planning.value) return { ...here, zoom: READING_ZOOM + byHand, ...turned(), ...focus() }
    zoom = steadyZoom(zoom, drivingZoom(followed!.speed * KMH, navigation.progress.value?.nextDistance ?? null))
    return { ...here, zoom: zoom + byHand, ...turned(), ...focus() }
  }

  function turned(): Pick<Camera, 'bearing' | 'pitch'> {
    if (preferences.mapOrientation === 'north') return { bearing: 0, pitch: 0 }
    return { bearing: pose?.heading ?? 0, pitch: preferences.mapTilt && !planning.value ? TILT : 0 }
  }

  function focus(): Pick<Camera, 'focusX' | 'focusY'> {
    const { focusX, focusY }: Pick<Layout, 'focusX' | 'focusY'> = stage.layout
    if (control.covered.value) return { focusX, focusY: COVERED_FOCUS_Y }
    return { focusX, focusY: preferences.mapOrientation === 'north' ? Math.min(focusY, NORTH_FOCUS_Y) : focusY }
  }

  /** `now`: when the frame began, the same instant for all that moves on the screen. */
  function step(now: number) {
    frame = 0
    if (!scene) return
    const dt = Math.min(MAX_DT, last ? (now - last) / 1000 : 0)
    pose = tracker.at(now / 1000)
    const view = led() ? cameraMan.step(target(), dt) : null
    const moving = pose?.moving || (view !== null && (stage.moving.value || !cameraMan.settled))
    const moved = !view ? CALM_SHIFT : drawn ? shift(drawn, view) : Infinity
    if (drivenStale) drawDriven()
    if (rhythm.due(now, moved) || (!moving && moved > 0)) {
      if (view) scene.look(view)
      else placeMarker()
      drawn = view
    }
    scene.hold(active.value ? moving && view !== null : complete)
    last = moving ? now : 0
    if (moving) wake()
  }

  function drawDriven() {
    drivenStale = false
    const progress = navigation.progress.value
    if (line.value) scene!.setDriven(progress ? line.value.driven(progress.next.at, progress.nextDistance) : 0, control.zoom.value > 0)
  }

  function placeMarker() {
    if (!scene || !pose || !marker.value || !horizon.value) return
    const { x, y } = scene.onScreen([pose.longitude, pose.latitude])
    const { bearing, pitch } = scene.angles()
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

  /** Rolling, a map left alone goes back to the car. */
  function planReturn() {
    clearTimeout(returning)
    if (control.touches.value && stage.mode.value === 'drive') returning = setTimeout(control.follow, BACK_TO_CAR_MS)
  }

  /** Even in the dark: when the light comes, the map must be there. Only the size of its place is needed. */
  async function load() {
    if (loading || !container.value!.clientWidth) return
    loading = true
    const first = () => {
      pose = tracker.at(performance.now() / 1000)
      return target()
    }
    // Megabytes of map engine: they must not hold back the first picture of the screen.
    const created = await import('./map-scene')
      .then(({ createMapScene }) => createMapScene(container.value!, first, { ready, drawn: placeMarker, handled: control.release }))
      .catch((error: unknown) => {
        stage.mapReady()
        throw error
      })
    if (disposed) return created.dispose()
    scene = created
    scope.run(() => {
      watch([line, () => next.value?.at], drawRoute, { immediate: true })
      watch([place, control.picked], drawPins, { immediate: true })
      watch(names, created.setNames, { immediate: true })
      watch(dangers, created.setDangers, { immediate: true })
      watch(resting, on => created.dress(!on), { immediate: true })
    })
    cameraMan.cut()
    wake()
  }

  function ready() {
    complete = true
    stage.mapReady()
    if (!active.value) scene?.hold(true)
  }

  function drawRoute() {
    if (line.value !== drawnLine) scene!.setRoute(route.value)
    drawnLine = line.value
    const marked = line.value && next.value && next.value.maneuver !== 'arrive' && next.value.maneuver !== 'depart'
    scene!.setManeuver(marked ? line.value!.around(next.value!.at, MANEUVER.before, MANEUVER.after) : null)
  }

  function drawPins() {
    const pin = place.value ?? control.picked.value
    scene!.setPins(pin ? [pin] : [])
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
      tracker.update(followed, performance.now() / 1000)
      if (first) {
        cameraMan.cut()
        // In the dark, what is needed there is fetched all the same.
        if (!active.value) step(performance.now())
      }
      wake()
    },
    { immediate: true },
  )
  watch(stage.mode, () => {
    control.follow()
    wake()
  })
  watch([planning, place], ([on, chosen]) => {
    if (on) chosen ? control.overview() : control.follow()
  })
  watch([control.view, planning, control.covered], leave)
  watch([route, place], () => {
    if (control.view.value !== 'overview') return
    if (ends.value) leave()
    else control.follow()
  })
  watch(control.touches, planReturn)
  watch(control.zoom, (steps, before) => {
    drivenStale = true
    if (control.view.value === 'follow') return wake()
    control.release()
    scene?.zoomBy(steps - before)
  })
  watch([line, navigation.progress], () => {
    drivenStale = true
    wake()
  })
  watch([() => preferences.mapOrientation, () => preferences.mapTilt], () => {
    if (control.view.value !== 'free') return leave()
    const { bearing, pitch } = turned()
    scene?.turn(bearing, pitch)
  })
  watch(
    active,
    on => {
      if (!on) {
        cancelAnimationFrame(frame)
        frame = 0
        return scene?.hold(complete)
      }
      cameraMan.cut()
      void load()
      wake()
    },
    { flush: 'post' },
  )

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
    beside,
    estimated: computed(() => position.value?.source !== 'satellites'),
    /** Without a direction there is a place, but no arrow. */
    heading: computed(() => position.value?.heading ?? followed?.heading ?? null),
    located: computed(() => position.value !== null || followed !== null),
    credited: computed(() => planning.value || stage.mode.value === 'drive'),
    press(event: PointerEvent) {
      fingers.add(event.pointerId)
      release()
      if (fingers.size > 1) return
      const { offsetX: x, offsetY: y } = event
      const picks = planning.value && !navigation.destination.value
      const hold: typeof holding = { x, y }
      // At the next frame: on a busy screen, a move of the finger may still be waiting to be heard.
      const settle = () => requestAnimationFrame(() => holding === hold && scene && control.pick(scene.onMap(x, y)))
      if (picks) hold.timer = setTimeout(settle, HOLD_MS)
      holding = hold
    },
    drag(event: PointerEvent) {
      // Beside the car there is nothing to drag: a finger that slips still opens the map.
      if (holding && !beside.value && Math.hypot(event.offsetX - holding.x, event.offsetY - holding.y) > HAND_SLACK) release()
    },
    lift(event: PointerEvent) {
      const held = holding
      release()
      if (!fingers.delete(event.pointerId) || fingers.size) return
      if (control.view.value !== 'free') leave()
      if (!held || event.type !== 'pointerup' || stage.phase.value === 'off') return
      if (stage.mode.value === 'drive') control.touch()
      else if (beside.value && showsMap(stage.layout, held.x, held.y)) stage.openPlan()
    },
  }
}
