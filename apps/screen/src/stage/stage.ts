import { computed, inject, onScopeDispose, reactive, readonly, ref, shallowRef, watch, type ComputedRef, type InjectionKey, type Ref, type ShallowRef } from 'vue'
import { useDisplay } from '../device'
import { useCar, useHandbrake, useIgnition, useSpeed } from '../car'
import { useNavigation } from '../navigation'
import { usePreferences } from '../preferences/preferences'
import { bootFrame, type BootFrame } from './boot'
import { bootLayout, guidedShowroom, layouts, mix, type HomeMode, type Layout } from './layouts'
import { createMovement, type Movement } from './movement'

export type AppName = 'media' | 'data' | 'settings'

/** off: display out. boot: the starting animation is playing, it cannot be skipped. home: car and map. app: one full-screen app. */
export type Phase = 'off' | 'boot' | 'home' | 'app'

export type Stage = {
  phase: ComputedRef<Phase>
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
  /** Without a `view`, the app opens on the page it was left on. */
  open(app: AppName, view?: string): void
  goHome(): void
  /** To choose where to go. Only at a standstill: when rolling, brings the home back and nothing more. */
  openPlan(): void
  /** Ends the current transition at once. */
  skip(): void
  /** The 3D car has its first picture: the starting animation waits for it. */
  carReady(): void
  /** Plays the starting animation again, from anywhere. */
  replayBoot(): void
}

export const TRANSITION_MS = 1100
const TICK_MS = 250
/** The starting animation holds for the 3D car, but a car that never comes must not leave the screen black. */
const CAR_WAIT_MS = 4000

const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2)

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
  const { status } = useCar()
  const { on: ignition } = useIgnition()
  const { on: lit } = useDisplay()
  const { destination } = useNavigation()
  const preferences = usePreferences()

  const detector = createMovement()
  const movement = ref<Movement>('parked')
  const timer = setInterval(() => {
    const input = { speed: speed.value, handbrake: handbrake.value === true, ignition: status.value === 'online' ? ignition.value : null }
    movement.value = detector.update(input, performance.now() / 1000)
  }, TICK_MS)

  const app = ref<AppName | null>(null)
  const views = reactive<Record<AppName, string | null>>({ media: null, data: null, settings: null })
  const planning = ref(false)
  const boot = shallowRef<BootFrame | null>(null)
  const revealed = ref(false)
  const phase = computed<Phase>(() => (!lit.value ? 'off' : boot.value ? 'boot' : app.value ? 'app' : 'home'))
  const mode = computed(() => homeMode(movement.value, planning.value))
  const placement = computed(() => (mode.value === 'showroom' && destination.value ? guidedShowroom : layouts[mode.value]))

  const listeners = new Set<(layout: Readonly<Layout>) => void>()
  const layout: Layout = { ...placement.value }
  const from: Layout = { ...layout }
  const moving = ref(false)
  let startedAt = 0
  let carIsReady = false
  let askedAt = 0
  let bootEnd = placement.value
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
    mix(from, placement.value, ease(progress), layout)
    publish()
    moving.value = progress < 1
    frame = moving.value ? requestAnimationFrame(glide) : 0
  }

  function start(now: number) {
    if (!carIsReady && now - askedAt < CAR_WAIT_MS) startedAt = now
    const next = bootFrame((now - startedAt) / 1000)
    // Chosen once and for all when the car starts to settle: it goes straight to its place, even when already driving.
    if (next.settle === 0) bootEnd = placement.value
    mix(bootLayout, bootEnd, ease(next.settle), layout)
    layout.badge = next.badge
    layout.carOpacity = next.car
    publish()
    revealed.value = next.revealed
    boot.value = next.done ? null : next
    if (!next.done) frame = requestAnimationFrame(start)
    // The place to be may have changed in the meantime.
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
    app.value = null
    planning.value = false
  }

  function playBoot() {
    goHome()
    revealed.value = false
    boot.value = bootFrame(0)
    askedAt = performance.now()
    run(start)
  }

  watch(movement, now => {
    if (now === 'rolling') planning.value = false
  })

  watch(placement, () => {
    if (!boot.value) glideHome()
  })

  watch(
    lit,
    on => {
      if (on && preferences.startAnimation) return playBoot()
      cancelAnimationFrame(frame)
      goHome()
      boot.value = null
      revealed.value = on
      if (on) glideHome()
    },
    { immediate: true },
  )

  onScopeDispose(() => {
    clearInterval(timer)
    cancelAnimationFrame(frame)
  })

  return {
    phase,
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
      goHome()
      app.value = name
      if (view !== undefined) views[name] = view
    },
    goHome,
    openPlan() {
      app.value = null
      planning.value = !boot.value && movement.value !== 'rolling'
    },
    skip,
    carReady: () => void (carIsReady = true),
    replayBoot: playBoot,
  }
}

export const stageKey: InjectionKey<Stage> = Symbol('stage')

export function useStage(): Stage {
  const stage = inject(stageKey)
  if (!stage) throw new Error('No stage provided')
  return stage
}
