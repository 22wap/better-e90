import { inject, readonly, ref, shallowRef, type InjectionKey, type Ref } from 'vue'
import type { Point } from '../navigation/types'

/**
 * - follow: the map keeps the car at the focus point of the stage
 * - free: moved by hand, stays where it was left
 * - overview: the whole route
 */
export type MapView = 'follow' | 'free' | 'overview'

export type MapControl = {
  view: Readonly<Ref<MapView>>
  follow(): void
  overview(): void
  /** Called by the map itself when a finger drags it. */
  release(): void
  /** Zoom steps asked by hand, added to the automatic zoom. */
  zoom: Readonly<Ref<number>>
  zoomBy(steps: number): void
  /** How many times a hand used the map since it last went back to the car. 0: nobody is using it. */
  touches: Readonly<Ref<number>>
  touch(): void
  /** The keyboard hides the lower part of the map. */
  covered: Readonly<Ref<boolean>>
  cover(on: boolean): void
  /** The place a finger was held on while choosing where to go, marked on the map until set back to null. */
  picked: Readonly<Ref<Point | null>>
  pick(point: Point | null): void
}

/** Pixels under which a finger is said not to have moved: in a car, it never lands and leaves at the very same place. */
export const HAND_SLACK = 14

/** Around the automatic zoom. Further, the map itself stops, and the next steps back would seem to do nothing. */
const ZOOM_RANGE = { out: -6, in: 3 }

/** What the map's surroundings may ask it, without knowing how it is drawn. */
export function createMapControl(): MapControl {
  const view = ref<MapView>('follow')
  const zoom = ref(0)
  const touches = ref(0)
  const covered = ref(false)
  const picked = shallowRef<Point | null>(null)

  const touch = () => void touches.value++
  function show(next: MapView) {
    view.value = next
    touch()
  }

  return {
    view: readonly(view),
    zoom: readonly(zoom),
    touches: readonly(touches),
    covered: readonly(covered),
    picked,
    follow() {
      view.value = 'follow'
      zoom.value = 0
      touches.value = 0
    },
    overview: () => show('overview'),
    release: () => show('free'),
    zoomBy(steps) {
      const next = zoom.value + steps
      zoom.value = view.value === 'follow' ? Math.min(ZOOM_RANGE.in, Math.max(ZOOM_RANGE.out, next)) : next
      touch()
    },
    touch,
    cover: on => void (covered.value = on),
    pick: point => void (picked.value = point),
  }
}

export const mapControlKey: InjectionKey<MapControl> = Symbol('map control')

export function useMapControl(): MapControl {
  const control = inject(mapControlKey)
  if (!control) throw new Error('No map control provided')
  return control
}
