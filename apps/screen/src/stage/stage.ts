import { computed, inject, onScopeDispose, reactive, readonly, ref, shallowRef, watch, type ComputedRef, type InjectionKey, type Ref, type ShallowRef } from 'vue'
import { useDisplay } from '../device'
import { useEngine, useHandbrake, useIgnition, useLock, useSpeed } from '../car'
import { usePreferences } from '../preferences/preferences'
import { bootFrame, LOGO_ALONE, type BootFrame } from './boot'
import { bootLayout, ease, layouts, mix, type HomeMode, type Layout } from './layouts'
import { createLighting, type Light } from './lighting'
import { createMovement, type Movement } from './movement'

export type AppName = 'media' | 'data' | 'settings'

/**
 * - off: a black screen, as long as the ignition has not been switched on, or with the display out. Nothing may run but what gets ready.
 * - boot: the starting animation is playing, it cannot be skipped
 * - home: car and map
 * - app: one full-screen app
 */
export type Phase = 'off' | 'boot' | 'home' | 'app'

export type Stage = {
  phase: ComputedRef<Phase>
  /** The key is gone: the light goes down, then `phase` is off. */
  fading: ComputedRef<boolean>
  /** The car and the map are there. Until then they prepare themselves, even with `phase` at off. */
  prepared: ComputedRef<boolean>
  movement: Readonly<Ref<Movement>>
  mode: ComputedRef<HomeMode>
  app: Readonly<Ref<AppName | null>>
  /** Which page of itself each app shows, null for its first one. Outlives the app: coming back finds the page that was left. */
  views: Readonly<Record<AppName, string | null>>
  /** False until the starting animation lets the figures in. */
  revealed: Readonly<Ref<boolean>>
  /** Something is on its way to its place. */
  moving: Readonly<Ref<boolean>>
  /** The starting animation at this instant, null the rest of the time. */
  boot: Readonly<ShallowRef<BootFrame | null>>
  /** The placement at this very instant. Changes in place: read it inside `onLayout`. */
  layout: Readonly<Layout>
  /** Called at each step of a transition, and once at the start. */
  onLayout(listener: (layout: Readonly<Layout>) => void): void
  /** Without a `view`, the app opens on the page it was left on. Nothing opens in the dark nor over the starting animation. */
  open(app: AppName, view?: string): void
  goHome(): void
  /** To choose where to go. Only at a standstill: when rolling, brings the home back and nothing more. */
  openPlan(): void
  /** Ends the current transition at once. */
  skip(): void
  /** The 3D car has its first picture, the map its first complete one: the starting animation waits for both. */
  carReady(): void
  mapReady(): void
  /** Plays the starting animation again, from anywhere. */
  replayBoot(): void
}

export const TRANSITION_MS = 1100
const TICK_MS = 250
/** The starting animation holds for the car and the map: without them it would freeze. Both also say so when they fail, this is only for one that hangs. */
const PREPARATION_MS = 15_000

/** The 3D car is only worth its place when the real one stands still. */
export function homeMode(movement: Movement, planning: boolean): HomeMode {
  if (movement === 'rolling') return 'drive'
  if (planning) return 'plan'
  return movement === 'parked' ? 'showroom' : 'split'
}

/** Decides what the screen shows and glides from one placement to the next. One per screen. */
export function createStage(): Stage {
  const { displayed: speed } = useSpeed()
  const { engaged: handbrake } = useHandbrake()
  const { terminal, awake, on: ignition } = useIgnition()
  const { running } = useEngine()
  const { locked } = useLock()
  const { on: displayed } = useDisplay()
  const preferences = usePreferences()

  const lighting = createLighting()
  const light = ref<Light>('dark')
  let later: ReturnType<typeof setTimeout> | undefined

  function followKey() {
    clearTimeout(later)
    const input = { terminal: terminal.value, running: running.value, awake: awake.value, locked: locked.value }
    const { light: next, again } = lighting.update(input, performance.now() / 1000)
    light.value = next
    if (again !== null) later = setTimeout(followKey, again * 1000)
  }
  watch([terminal, running, awake, locked], followKey, { immediate: true })

  const lit = computed(() => light.value !== 'dark' && displayed.value)

  const detector = createMovement()
  const movement = ref<Movement>('parked')
  watch(
    lit,
    (on, _, onCleanup) => {
      if (!on) return
      const timer = setInterval(() => {
        const input = { speed: speed.value, handbrake: handbrake.value === true, ignition: ignition.value }
        movement.value = detector.update(input, performance.now() / 1000)
      }, TICK_MS)
      onCleanup(() => clearInterval(timer))
    },
    { immediate: true },
  )

  const app = ref<AppName | null>(null)
  const views = reactive<Record<AppName, string | null>>({ media: null, data: null, settings: null })
  const planning = ref(false)
  const boot = shallowRef<BootFrame | null>(null)
  const revealed = ref(false)
  const phase = computed<Phase>(() => (!lit.value ? 'off' : boot.value ? 'boot' : app.value ? 'app' : 'home'))
  const mode = computed(() => homeMode(movement.value, planning.value))

  const listeners = new Set<(layout: Readonly<Layout>) => void>()
  const layout: Layout = { ...layouts[mode.value] }
  const from: Layout = { ...layout }
  const moving = ref(false)
  const carIsReady = ref(false)
  const mapIsReady = ref(false)
  const prepared = computed(() => carIsReady.value && mapIsReady.value)
  let startedAt = 0
  let askedAt = 0
  let holding = false
  /** The map was touched while the car was still settling: a touch is never lost, it is answered at the end. */
  let planAsked = false
  let bootEnd: HomeMode = 'showroom'
  let frame = 0

  const publish = () => listeners.forEach(listener => listener(layout))

  function run(next: (now: number) => void) {
    cancelAnimationFrame(frame)
    startedAt = performance.now()
    moving.value = true
    frame = requestAnimationFrame(next)
  }

  function glide(now: number) {
    const progress = Math.min(1, (now - startedAt) / TRANSITION_MS)
    mix(from, layouts[mode.value], ease(progress), layout)
    publish()
    moving.value = progress < 1
    frame = moving.value ? requestAnimationFrame(glide) : 0
  }

  function start(now: number) {
    if (holding) {
      startedAt = Math.max(startedAt, now - LOGO_ALONE * 1000)
      holding = !prepared.value && now - askedAt < PREPARATION_MS
    }
    const next = bootFrame((now - startedAt) / 1000)
    // Chosen once and for all when the car starts to settle: it goes straight to its place, even when already driving.
    if (next.settle === 0) bootEnd = mode.value
    mix(bootLayout, layouts[bootEnd], ease(next.settle), layout)
    layout.badge = next.badge
    layout.carOpacity = next.car
    publish()
    revealed.value = next.revealed
    boot.value = next.done ? null : next
    if (next.done && planAsked) openPlan()
    if (!next.done) frame = requestAnimationFrame(start)
    // The mode may have changed in the meantime.
    else glideHome()
  }

  function glideHome() {
    Object.assign(from, layout)
    run(glide)
  }

  function skip() {
    if (!moving.value || boot.value) return
    cancelAnimationFrame(frame)
    startedAt = -Infinity
    glide(performance.now())
  }

  function goHome() {
    planAsked = false
    app.value = null
    planning.value = false
  }

  function openPlan() {
    app.value = null
    planAsked = boot.value !== null && revealed.value
    planning.value = lit.value && !boot.value && movement.value !== 'rolling'
  }

  function playBoot() {
    goHome()
    cancelAnimationFrame(frame)
    startedAt = askedAt = performance.now()
    holding = true
    moving.value = true
    // At once, or the car would show for one picture where it stood before.
    start(startedAt)
  }

  watch(movement, now => {
    if (now === 'rolling') planning.value = false
  })

  watch(mode, () => {
    if (lit.value && !boot.value) glideHome()
  })

  watch(
    lit,
    on => {
      if (on && preferences.startAnimation) return playBoot()
      cancelAnimationFrame(frame)
      goHome()
      boot.value = null
      moving.value = false
      revealed.value = on
      if (on) glideHome()
    },
    { immediate: true },
  )

  onScopeDispose(() => {
    clearTimeout(later)
    cancelAnimationFrame(frame)
  })

  return {
    phase,
    fading: computed(() => light.value === 'fading'),
    prepared,
    movement: readonly(movement),
    mode,
    app: readonly(app),
    views: readonly(views),
    revealed: readonly(revealed),
    moving: readonly(moving),
    boot,
    layout,
    onLayout(listener) {
      listeners.add(listener)
      onScopeDispose(() => listeners.delete(listener))
      listener(layout)
    },
    open(name, view) {
      if (boot.value || !lit.value) return
      goHome()
      app.value = name
      if (view !== undefined) views[name] = view
    },
    goHome,
    openPlan,
    skip,
    carReady: () => void (carIsReady.value = true),
    mapReady: () => void (mapIsReady.value = true),
    replayBoot: playBoot,
  }
}

export const stageKey: InjectionKey<Stage> = Symbol('stage')

export function useStage(): Stage {
  const stage = inject(stageKey)
  if (!stage) throw new Error('No stage provided')
  return stage
}
