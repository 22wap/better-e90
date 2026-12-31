import type { Position } from '@e90/protocol'
import { computed, inject, shallowRef, watch, type InjectionKey, type Ref } from 'vue'
import { useSpeed } from '../car'
import { usePosition } from '../device'
import { useNavigation, type Point } from '../navigation'
import { usePreferences } from '../preferences/preferences'
import type { Stage } from '../stage/stage'
import { createAlert, type Alert } from './alert'
import type { Danger, Dangers } from './data'
import type { DangerSource } from './file'
import { createLine } from './line'
import { aheadOf, alongRoute, createLookout, type Notice, type Stretch } from './matching'
import { loadDangers, savedFile } from './stock'
import { createUpdate, type DangerUpdate, type Notes } from './update'

export type { Danger } from './data'
export type { DangerKind, DangerSource } from './file'

/** What the map draws. `zones`: stretches of road. `cameras`: exact places. One of the two is always empty. */
export type DangerMarks = { zones: Point[][]; cameras: Danger[]; /** Only what the route meets. */ onRoute: boolean }

export type DangerWatch = {
  /** The one that deserves a warning now. Never but when rolling. */
  notice: Readonly<Ref<Notice | null>>
  /** How much attention it deserves. */
  alert: Alert
  marks: Readonly<Ref<DangerMarks>>
  /** To be named wherever the dangers are shown, null while none are. */
  source: Readonly<Ref<DangerSource | null>>
  /** What is kept on board: null without any, undefined while reading it, which waits for them to be wanted. */
  onBoard: Readonly<Ref<{ source: DangerSource; count: number } | null | undefined>>
  /** null when the screen was built without a mirror. */
  update: DangerUpdate | null
}

export const dangersKey: InjectionKey<DangerWatch> = Symbol('dangers')

/** Where the mirror is, given to the build. */
const MIRROR = import.meta.env.VITE_MIRROR as string | undefined
const NOTES_KEY = 'e90.danger-update'

const NO_MARKS: DangerMarks = { zones: [], cameras: [], onRoute: false }

/** Must be called inside an app that provides the device and the navigation. */
export function createDangers({ mode }: Stage): DangerWatch {
  const { route, status, doubt, progress } = useNavigation()
  const { position } = usePosition()
  const preferences = usePreferences()
  const loaded = shallowRef<Dangers | null>()
  const shown = computed(() => (preferences.dangerZones === 'off' ? null : preferences.dangerZones))
  const dangers = computed(() => ((shown.value && loaded.value) || null))

  const line = computed(() => route.value && createLine(route.value.points))
  const onRoute = computed(() => (dangers.value && line.value ? alongRoute(dangers.value, line.value, shown.value!) : null))

  const marks = computed((): DangerMarks => {
    if (!dangers.value) return NO_MARKS
    const exact = shown.value === 'exact'
    if (onRoute.value) {
      const zones = exact ? [] : onRoute.value.map(({ start, end }) => line.value!.slice(start, end))
      return { zones, cameras: exact ? onRoute.value.map(({ danger }) => danger) : [], onRoute: true }
    }
    const zones = exact ? [] : dangers.value.all.flatMap(({ road, before, after }) => (road ? [road.line.slice(road.along - before, road.along + after)] : []))
    return { zones, cameras: exact ? dangers.value.all : [], onRoute: false }
  })

  const notice = shallowRef<Notice | null>(null)
  const alert = createAlert(notice, useSpeed().displayed)

  function stretches(here: Position): Stretch[] {
    if (!dangers.value) return []
    if (status.value !== 'guiding' || doubt.value || !onRoute.value || !progress.value) return aheadOf(dangers.value, here, shown.value!)
    const driven = line.value!.length - progress.value.distance
    return onRoute.value.map(stretch => ({ ...stretch, start: stretch.start - driven, end: stretch.end - driven }))
  }

  /** Every change goes through here. A sound would start here, when the danger is not the one before. */
  function warn(next: Notice | null) {
    notice.value = next
  }

  function lookOut() {
    const lookout = createLookout()
    return watch(
      [position, dangers],
      () => {
        const next = position.value && lookout.update(stretches(position.value), position.value.speed, performance.now() / 1000)
        if (next !== notice.value) warn(next)
      },
      { immediate: true },
    )
  }

  watch(
    () => mode.value === 'drive',
    (rolling, _, onCleanup) => {
      if (!rolling) return
      const stop = lookOut()
      onCleanup(() => {
        stop()
        warn(null)
      })
    },
    { immediate: true },
  )
  watch(
    shown,
    async wanted => {
      if (wanted && !loaded.value) loaded.value = await loadDangers()
    },
    { immediate: true },
  )

  const onBoard = computed(() => loaded.value && { source: loaded.value.source, count: loaded.value.all.length })
  const update = MIRROR
    ? createUpdate({
        mirror: MIRROR,
        onBoard,
        save: savedFile.write,
        adopt: next => void (loaded.value = next),
        notes: {
          load: () => JSON.parse(localStorage.getItem(NOTES_KEY) ?? 'null') as Notes | null,
          save: notes => localStorage.setItem(NOTES_KEY, JSON.stringify(notes)),
        },
      })
    : null

  return { notice, alert, marks, source: computed(() => dangers.value?.source ?? null), onBoard, update }
}

export function useDangers() {
  const dangers = inject(dangersKey)
  if (!dangers) throw new Error('No dangers provided')
  return dangers
}
